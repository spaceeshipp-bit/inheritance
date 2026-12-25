// The manor's dumbwaiter, the parts that move: the doors (an upper and a lower
// leaf that meet in the middle, like a mouth), the bells on their springs, the
// pulleys and the rope. The cabinets round them are the map's (render/maps/manor.ts).
//
// All of it follows from who is `riding` in the snapshot, so somebody who has
// only just arrived sees the same shut doors as everybody else: every hatch
// shuts while there is a passenger (there is one car), the one they went in by
// rattles, and the end they come out of opens as they are tipped out.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../../../shared/types.js';
import { damp } from '../util.js';
import type { GravyFx } from './gravy.js';

/** The opening in a cabinet's front, in its own frame (x to the viewer's right, y up, z towards them; m). */
export const HATCH = { half: 0.46, y0: 0.9, y1: 1.92 } as const;
const LEAF = (HATCH.y1 - HATCH.y0) / 2;
/** How far each leaf slides (a brass lip stays in sight). */
const TRAVEL = LEAF - 0.05;
/** The delivery end stays open this long (s). */
const OPEN_SECS = 4.5;
const ROPE_SPEED = 1.5;
/** One repeat of the rope's twist (m), and the pulleys' radius. */
export const ROPE_TILE = 0.12;
export const PULLEY_R = 0.13;

export interface DumbwaiterEnd {
  /** The box's label: what `riding` names. */
  label: string;
  /** The wall behind it, at floor level, and which way it faces (rotation about y; 0 = +z). */
  at: Vec3;
  ry: number;
  /** How far out from the wall the doors are. */
  doorZ: number;
  /** Where its pulley and its bell are, in its own frame. */
  pulley: Vec3;
  bell: Vec3;
  /** Where people come out (its doors are shut until they do). */
  out: boolean;
}

interface End extends DumbwaiterEnd { root: THREE.Group; top: THREE.Mesh; low: THREE.Mesh; bellG: THREE.Group; wheel: THREE.Mesh; open: number; shutAt: number }

function painted(g: THREE.BufferGeometry, colour: string): THREE.BufferGeometry {
  const p = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(colour), n = p.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  p.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return p;
}
const slab = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: string): THREE.BufferGeometry =>
  painted(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), c);

const BRASS = '#d8b45a', WOOD = '#6e3820', WOOD_DARK = '#48200f';

/** One leaf, its bottom edge at y = 0 (`upper`: the lip it meets the other with is at the bottom). */
function leafGeometry(upper: boolean): THREE.BufferGeometry {
  const w = HATCH.half + 0.005, h = LEAF, f = 0.045;
  const lip = upper ? [0, 0.06] : [h - 0.06, h];
  return mergeGeometries([
    slab(-w, 0, 0, w, h, 0.02, WOOD),
    slab(-w + 0.12, 0.13, 0.02, w - 0.12, h - 0.13, 0.03, WOOD_DARK),
    slab(-w + 0.145, 0.155, 0.03, w - 0.145, h - 0.155, 0.036, WOOD),
    slab(-w, 0, 0.02, -w + f, h, 0.034, BRASS), slab(w - f, 0, 0.02, w, h, 0.034, BRASS),
    slab(-w, 0, 0.02, w, f, 0.034, BRASS), slab(-w, h - f, 0.02, w, h, 0.034, BRASS),
    // The lips, and a bar to haul it by.
    slab(-w, lip[0], 0.0, w, lip[1], 0.044, BRASS),
    ...[-0.14, 0.14].map((x) => slab(x - 0.012, upper ? 0.02 : h - 0.045, 0.044, x + 0.012, upper ? 0.045 : h - 0.02, 0.07, BRASS)),
    slab(-0.17, upper ? 0.02 : h - 0.045, 0.066, 0.17, upper ? 0.045 : h - 0.02, 0.085, BRASS),
  ], false) as THREE.BufferGeometry;
}

/** A servants' bell on a coiled spring: it hangs from the origin (the bracket), out towards the viewer. */
function bellGeometry(): THREE.BufferGeometry {
  // The spring: a strip of steel coiled a turn and a half, then out and over to the bell.
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 26; i++) { const a = -Math.PI / 2 + (i / 26) * Math.PI * 3, r = 0.02 + (i / 26) * 0.035; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0.05)); }
  pts.push(new THREE.Vector3(0.02, 0.085, 0.06), new THREE.Vector3(-0.05, 0.08, 0.075), new THREE.Vector3(-0.075, 0.03, 0.08));
  const spring = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.0085, 5);
  const bell = new THREE.LatheGeometry([[0, 0.03], [0.025, 0.028], [0.04, 0.005], [0.046, -0.035], [0.06, -0.07], [0.074, -0.083], [0.07, -0.088], [0.05, -0.07]].map(([x, y]) => new THREE.Vector2(x, y)), 16).translate(-0.075, 0, 0.08);
  return mergeGeometries([
    painted(spring, '#cfc6b0'), painted(bell, BRASS), painted(new THREE.SphereGeometry(0.018, 8, 6).translate(-0.075, -0.09, 0.08), '#5a4420'),
    slab(-0.03, -0.045, 0, 0.03, 0.045, 0.012, BRASS), slab(-0.012, -0.012, 0.01, 0.012, 0.012, 0.055, BRASS),
  ], false) as THREE.BufferGeometry;
}

/** A pulley wheel (it turns about z): a grooved rim and five spokes. */
function pulleyGeometry(): THREE.BufferGeometry {
  const R = PULLEY_R - 0.02;
  return mergeGeometries([
    painted(new THREE.TorusGeometry(R, 0.018, 6, 22).translate(0, 0, 0.022), '#3a3230'),
    painted(new THREE.TorusGeometry(R, 0.018, 6, 22).translate(0, 0, -0.022), '#3a3230'),
    painted(new THREE.CylinderGeometry(0.032, 0.032, 0.08, 10).rotateX(Math.PI / 2), BRASS),
    ...Array.from({ length: 5 }, (_, i) => painted(new THREE.BoxGeometry(0.02, R, 0.018).translate(0, R / 2, 0).rotateZ((i / 5) * Math.PI * 2), i ? '#4a403c' : BRASS)),
  ], false) as THREE.BufferGeometry;
}

/** How far a rung bell swings (radians) `t` s after the pull. */
export function bellSwing(t: number, calm = false): number {
  return t < 0 || t > 2.5 ? 0 : Math.sin(t * 31) * Math.exp(-t * 2.4) * (calm ? 0.12 : 0.55);
}

/** How many leaves' worth of rattle the doors give: bangs from the inside, not a hum. */
export function doorRattle(t: number): number {
  const bang = Math.max(0, Math.sin(t * 5.1) * Math.sin(t * 1.9 + 0.7)) ** 2;
  return Math.sin(t * 61) * (0.18 + bang);
}

export class DumbwaiterRig {
  readonly root = new THREE.Group();
  private ends: End[];
  private rode = new Set<string>();
  private speed = 0;
  private ringAt = -Infinity;
  private openUntil = -Infinity;
  private deliveredAt = -Infinity;
  private settled = false;
  private nextDrip = 0;
  private v = new THREE.Vector3();

  constructor(ends: DumbwaiterEnd[], private rope: THREE.Texture) {
    this.root.name = 'live-dumbwaiter';
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.25 });
    const topG = leafGeometry(true), lowG = leafGeometry(false), bellG = bellGeometry(), wheelG = pulleyGeometry();
    this.ends = ends.map((e) => {
      const root = new THREE.Group();
      root.position.set(e.at.x, e.at.y, e.at.z);
      root.rotation.y = e.ry;
      const mesh = (g: THREE.BufferGeometry, name: string, to: THREE.Object3D = root) => { const x = new THREE.Mesh(g, m); x.name = `live-dumbwaiter-${name}`; to.add(x); return x; };
      const top = mesh(topG, 'door'), low = mesh(lowG, 'door'), wheel = mesh(wheelG, 'pulley');
      wheel.position.set(e.pulley.x, e.pulley.y, e.pulley.z);
      const bell = new THREE.Group();
      bell.position.set(e.bell.x, e.bell.y, e.bell.z);
      mesh(bellG, 'bell', bell);
      root.add(bell);
      this.root.add(root);
      const end: End = { ...e, root, top, low, bellG: bell, wheel, open: e.out ? 0 : 1, shutAt: -Infinity };
      this.place(end, 0, 0);
      return end;
    });
  }

  private place(e: End, shake: number, tilt: number): void {
    e.top.position.set(0, HATCH.y0 + LEAF + e.open * TRAVEL + shake, e.doorZ);
    e.low.position.set(0, HATCH.y0 - e.open * TRAVEL + shake * 0.6, e.doorZ);
    e.top.rotation.z = tilt;
    e.low.rotation.z = -tilt * 0.7;
  }

  /** The floor in front of the hatch `label`: where a passenger's own camera waits for them. */
  waitingAt(label: string): Vec3 | null {
    const e = this.ends.find((x) => x.label === label);
    return e ? { x: e.at.x + Math.sin(e.ry) * 1.1, y: e.at.y, z: e.at.z + Math.cos(e.ry) * 1.1 } : null;
  }

  /** The bell was pulled (one wire: they all jump). */
  ring(time: number): void { this.ringAt = time; }

  /** Somebody is tipped out: the far doors fly open and a good deal of gravy comes too. */
  deliver(time: number, fx: GravyFx | null): void {
    if (time - this.deliveredAt < 2) return;
    this.deliveredAt = time;
    this.openUntil = time + OPEN_SECS;
    if (!fx) return;
    for (const e of this.ends) if (e.out) {
      this.v.set(0, HATCH.y0 + 0.25, e.doorZ + 0.15);
      e.root.updateMatrixWorld();
      const p = e.root.localToWorld(this.v);
      fx.splash(p, { x: Math.sin(e.ry), z: Math.cos(e.ry) }, e.at.y);
    }
  }

  /** Every frame: `riding` is the hatch of everyone on their way down. `calm`: reduced motion (nothing rattles). */
  update(riding: ReadonlySet<string>, time: number, dt: number, calm: boolean, fx: GravyFx | null): void {
    const busy = riding.size > 0;
    // The ride ended (whether or not we were told): out they come.
    if (this.rode.size && !busy) this.deliver(time, fx);
    this.rode = new Set(riding);
    this.speed += ((busy ? ROPE_SPEED * (calm ? 0.4 : 1) : 0) - this.speed) * damp(busy ? 6 : 3, dt);
    if (this.speed > 0.01) this.rope.offset.y = (this.rope.offset.y + (this.speed * dt) / ROPE_TILE) % 1;
    const swing = bellSwing(time - this.ringAt, calm);
    for (const e of this.ends) {
      const want = e.out ? time < this.openUntil : !busy;
      const was = e.open;
      if (!this.settled) e.open = want ? 1 : 0;
      else if (want) e.open += (1 - e.open) * damp(e.out ? 14 : 5, dt);
      else e.open = Math.max(0, e.open - dt * (e.out ? 2.2 : 8));
      if (this.settled && was > 0 && e.open === 0) e.shutAt = time;
      // Shut: a bounce as the lips meet, then whoever is inside makes their feelings known.
      const k = time - e.shutAt;
      const bounce = !calm && k < 0.35 ? Math.abs(Math.sin(k * 18)) * 0.03 * (1 - k / 0.35) : 0;
      const rattle = !calm && riding.has(e.label) ? doorRattle(time) : 0;
      this.place(e, bounce + rattle * 0.012, rattle * 0.012);
      e.bellG.rotation.z = swing;
      e.wheel.rotation.z -= (this.speed * dt) / PULLEY_R;
    }
    this.settled = true;
    // The scullery end never quite stops dripping.
    if (fx && time > this.nextDrip) {
      const fresh = time - this.deliveredAt;
      if (this.nextDrip) for (const e of this.ends) if (e.out) {
        this.v.set(-0.21, HATCH.y0 - 0.33, 0.545);
        fx.drip(e.root.localToWorld(this.v), e.at.y + 0.012, fresh < 12 ? 0.022 : 0.016, false);
      }
      this.nextDrip = time + (fresh < 12 ? 0.35 + fresh * 0.12 : 3.5);
    }
  }
}
