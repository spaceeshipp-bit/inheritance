// Gravy (the manor's dumbwaiter, which passes the stove): the glossy coat on
// whoever came down in it, the drips it leaves behind, and the splash as they
// land. A coat is poured over the head, the shoulders and the arms with runs
// down from each, garnished, and dries: it dulls, then flakes off in patches.
// Bands, sashes and faces stay clear of it, so a cousin is still themselves.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DUMBWAITER } from '../../../shared/constants.js';
import type { Vec3 } from '../../../shared/types.js';
import { clamp, rng } from '../util.js';

/** Fresh from the shaft, and as it dries. */
const WET = new THREE.Color('#573a14');
const DRY = new THREE.Color('#7a6240');
/** How strongly fresh gravy mirrors the room. */
const SHEEN = 1.15;

let sheenTex: THREE.CanvasTexture | null = null;
/** What fresh gravy reflects: a dim room with a bright window or two (nothing else in the house has reflections). */
function sheen(): THREE.CanvasTexture {
  if (sheenTex) return sheenTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const sky = g.createLinearGradient(0, 0, 0, 64);
  sky.addColorStop(0, '#6a5540');
  sky.addColorStop(0.5, '#241a14');
  sky.addColorStop(1, '#0c0806');
  g.fillStyle = sky;
  g.fillRect(0, 0, 128, 64);
  g.fillStyle = '#fff6e2';
  for (const x of [10, 52, 94]) { g.fillRect(x, 10, 8, 15); g.fillRect(x + 11, 10, 8, 15); }
  sheenTex = new THREE.CanvasTexture(c);
  sheenTex.colorSpace = THREE.SRGBColorSpace;
  sheenTex.mapping = THREE.EquirectangularReflectionMapping;
  return sheenTex;
}

let flakeTex: THREE.DataTexture | null = null;
/** Blotchy noise: the order the dried coat flakes off in (read by alphaTest). */
function flakes(): THREE.DataTexture {
  if (flakeTex) return flakeTex;
  const N = 64, r = rng(23), a = new Float32Array(N * N), d = new Uint8Array(N * N * 4);
  const spots = Array.from({ length: 70 }, () => [r() * N, r() * N, 3 + r() * 8, r()] as const);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0.45;
    for (const [sx, sy, sr, sv] of spots) {
      const dx = Math.min(Math.abs(x - sx), N - Math.abs(x - sx)), dy = Math.min(Math.abs(y - sy), N - Math.abs(y - sy));
      if (dx * dx + dy * dy < sr * sr) v = v * 0.4 + sv * 0.6;
    }
    a[y * N + x] = v;
  }
  a.forEach((v, i) => { d.set([255, Math.round(clamp(v, 0.02, 0.98) * 255), 255, 255], i * 4); });
  flakeTex = new THREE.DataTexture(d, N, N);
  flakeTex.wrapS = flakeTex.wrapT = THREE.RepeatWrapping;
  flakeTex.magFilter = flakeTex.minFilter = THREE.LinearFilter;
  flakeTex.needsUpdate = true;
  return flakeTex;
}

/** Every wet gravy material, so the Storm's dark can take the shine off them (their reflection is not lit by the lamps). */
const wet = new Map<THREE.MeshStandardMaterial, number>();
let lightNow = 1;
/** The house's light level (1 normally, low in a power cut). */
export function setGravyLight(level: number): void {
  if (Math.abs(level - lightNow) < 0.005) return;
  lightNow = level;
  for (const [m, k] of wet) m.envMapIntensity = k * level;
}
function shine(m: THREE.MeshStandardMaterial, k: number): void {
  wet.set(m, k);
  m.envMapIntensity = k * lightNow;
}
function forget(m: THREE.MeshStandardMaterial): void { wet.delete(m); m.dispose(); }

function wetMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: WET, roughness: 0.16, metalness: 0, envMap: sheen() });
  shine(m, SHEEN);
  return m;
}

let gravyMat: THREE.MeshStandardMaterial | null = null;
/** Gravy that stays wet: stains, drips, puddles, footprints. */
export function gravyMaterial(): THREE.MeshStandardMaterial {
  return (gravyMat ??= wetMaterial());
}

// ───────────────────────── the coat ─────────────────────────

/** A run of gravy: which way round (radians, 0 = the front, -Z), how far past the edge, how wide. */
type Run = readonly [phi: number, len: number, width: number];

/**
 * A shell poured over an ellipsoid: from its top down to `edge` (radians from
 * the top), further where a run goes down, thicker towards the lip. `column`:
 * past the widest point it hangs straight down (over a body) rather than
 * following the ball round (over a head).
 */
export function pouredShell(o: { r: Vec3; at: Vec3; edge: number; runs: readonly Run[]; thick: number; column?: boolean; segs?: number; rows?: number }): THREE.BufferGeometry {
  const segs = o.segs ?? 44, rows = o.rows ?? 11;
  const edgeAt = (phi: number): number => {
    let e = o.edge + 0.05 * Math.sin(phi * 3 + 1) + 0.03 * Math.sin(phi * 7);
    for (const [p, len, w] of o.runs) {
      const d = Math.abs(Math.atan2(Math.sin(phi - p), Math.cos(phi - p))) / w;
      // Flat-sided with a round end, flaring where it leaves the edge.
      if (d < 1.6) e = Math.max(e, o.edge + len * (d < 1 ? Math.sqrt(1 - d * d) * 0.85 + 0.15 : 0.15 * (1.6 - d) / 0.6));
    }
    return e;
  };
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    for (let i = 0; i <= segs; i++) {
      const phi = (i / segs) * Math.PI * 2;
      const s = edgeAt(phi) * v;
      // Thin on top, a fat lip, and rounded under to nothing at the very end.
      const t = 1 + o.thick * (0.45 + 0.75 * v ** 3) * Math.sqrt(Math.max(0, 1 - v ** 10)) - (v === 1 ? 0.03 : 0);
      const over = o.column ? Math.max(0, s - Math.PI / 2) : 0;
      const a = s - over;
      pos.push(o.at.x - Math.sin(phi) * Math.sin(a) * o.r.x * t, o.at.y + Math.cos(a) * o.r.y * t - over * o.r.y, o.at.z - Math.cos(phi) * Math.sin(a) * o.r.z * t);
      uv.push((i / segs) * 3, s * 1.2);
      if (j < rows && i < segs) {
        const k = j * (segs + 1) + i, n = k + segs + 1;
        idx.push(k, n, k + 1, k + 1, n, n + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

interface CoatGeos { head: THREE.BufferGeometry; body: THREE.BufferGeometry; arm: THREE.BufferGeometry; garnish: THREE.BufferGeometry }
let coatGeos: CoatGeos | null = null;
/** The coat's shapes, made once and shared by everyone who is ever sent down. */
function geometries(): CoatGeos {
  if (coatGeos) return coatGeos;
  const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
  // Over the hair, down to the headband and past it in runs: one stops short of an eyebrow, the rest go down the sides and the back.
  const head = pouredShell({ r: v(0.192, 0.192, 0.192), at: v(0, 0.178, 0.008), edge: 1.1, thick: 0.1,
    runs: [[0.5, 0.52, 0.2], [-1.15, 1.0, 0.2], [1.5, 0.72, 0.24], [2.35, 1.05, 0.19], [3.2, 0.7, 0.26], [-2.35, 0.9, 0.22]] });
  // Over the shoulders and under the sash, which stands proud of it.
  const body = pouredShell({ r: v(0.243, 0.216, 0.158), at: v(0, 0.49, 0), edge: 1.42, thick: 0.05, column: true, segs: 56, rows: 12,
    runs: [[0.62, 1.25, 0.2], [-0.45, 0.7, 0.24], [-1.3, 1.5, 0.17], [1.55, 1.1, 0.19], [2.5, 1.45, 0.2], [3.3, 0.8, 0.26], [-2.4, 1.2, 0.19]] });
  const arm = pouredShell({ r: v(0.07, 0.07, 0.07), at: v(0, -0.052, 0), edge: 1.65, thick: 0.12, column: true, segs: 20, rows: 9,
    runs: [[0.4, 3.0, 0.55], [2.6, 4.6, 0.5], [-1.7, 1.9, 0.6]] });
  // Served with parsley, two peas and a slice of carrot.
  const bits: THREE.BufferGeometry[] = [];
  const bit = (g: THREE.BufferGeometry, colour: string, x: number, y: number, z: number, rx = 0, rz = 0) => {
    const p = g.index ? g.toNonIndexed() : g;
    p.rotateX(rx); p.rotateZ(rz); p.translate(x, y, z);
    const c = new THREE.Color(colour), n = p.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    p.setAttribute('color', new THREE.BufferAttribute(a, 3));
    bits.push(p);
  };
  bit(new THREE.CylinderGeometry(0.007, 0.007, 0.09, 5), '#5f9a35', 0.03, 0.415, 0, 0.15, -0.35);
  for (const [x, y, z, r, c] of [[0.055, 0.465, 0.0, 0.034, '#4d8f2b'], [0.02, 0.47, 0.022, 0.028, '#66ab3a'], [0.085, 0.445, -0.018, 0.027, '#66ab3a'], [0.045, 0.49, -0.018, 0.026, '#3f7a24']] as const) {
    bit(new THREE.IcosahedronGeometry(r, 0), c, x, y, z);
  }
  for (const [x, y, z] of [[-0.075, 0.352, -0.06], [-0.045, 0.362, -0.085]] as const) bit(new THREE.IcosahedronGeometry(0.019, 1), '#7dbb3c', x, y, z);
  bit(new THREE.CylinderGeometry(0.036, 0.036, 0.014, 10), '#f08a2a', -0.06, 0.37, 0.055, 0.35, 0.3);
  const garnish = mergeGeometries(bits, false) as THREE.BufferGeometry;
  return (coatGeos = { head, body, arm, garnish });
}

/** How dry a coat of this age (s) is, 0 fresh .. 1 as good as gone. */
export function dryness(age: number): number {
  const k = clamp((age / DUMBWAITER.gravy - 0.3) / 0.7, 0, 1);
  return k * k * (3 - 2 * k);
}

/**
 * How old a cousin's gravy is, from snapshots that only say whether it is
 * there: from when it first showed. Grandma stops being told while she cannot
 * tell who it is; when she can again, it is the same gravy, that much drier.
 */
export class GravyClock {
  on = false;
  age = Infinity;
  update(riding: boolean, gravy: boolean, dt: number): void {
    this.age += dt;
    // Going down again: the next coat is a fresh one.
    if (riding) { this.on = false; this.age = Infinity; return; }
    if (gravy && !this.on && !(this.age < DUMBWAITER.gravy)) this.age = 0;
    this.on = gravy;
  }
}

/** One cousin's coat: a mesh on each part it was poured over, and one material that dries. */
export class GravyCoat {
  private meshes: THREE.Mesh[] = [];
  private garnish: THREE.Mesh;
  private m = wetMaterial();
  private garnishM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, flatShading: true });
  private shown = -1;

  constructor(p: { head: THREE.Object3D; body: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D }) {
    const g = geometries();
    this.m.alphaMap = flakes();
    const add = (o: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.name = 'gravy';
      o.add(mesh);
      this.meshes.push(mesh);
      return mesh;
    };
    add(p.head, g.head, this.m);
    add(p.body, g.body, this.m);
    add(p.armL, g.arm, this.m).scale.x = -1;
    add(p.armR, g.arm, this.m);
    this.garnish = add(p.head, g.garnish, this.garnishM);
  }

  /** Draw it `k` dry (0..1), or not at all. */
  update(on: boolean, k: number): void {
    for (const mesh of this.meshes) mesh.visible = on;
    if (!on) return;
    this.garnish.visible = k < 0.75;
    if (Math.abs(k - this.shown) < 0.004) return;
    this.shown = k;
    this.m.color.lerpColors(WET, DRY, k);
    this.m.roughness = 0.16 + 0.8 * Math.min(1, k * 1.6);
    shine(this.m, SHEEN * Math.max(0, 1 - k * 1.8));
    // Flaking off, for the last of it.
    this.m.alphaTest = clamp((k - 0.78) / 0.22, 0, 0.99);
  }

  /** The shapes are everybody's (left alone); the materials are this coat's. */
  dispose(): void {
    for (const mesh of this.meshes) mesh.removeFromParent();
    forget(this.m);
    this.garnishM.dispose();
  }
}

// ───────────────────────── drips and splashes ─────────────────────────

interface Blob { p: THREE.Vector3; v: THREE.Vector3; r: number; floor: number; mark: boolean }
interface Spot { x: number; y: number; z: number; r: number; turn: number; t: number }

/** Most in the air, and most spots on the floor, at once. */
const MAX_BLOBS = 40, MAX_SPOTS = 48;
/** How long a spot stays on the floor (s). */
const SPOT_SECS = 14;

/** A splat, seen from above: a round blot with fingers. */
function splatGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape(), n = 40;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 0.72 + 0.2 * Math.max(0, Math.sin(a * 5 + 0.6)) ** 3 + 0.16 * Math.max(0, Math.sin(a * 3 + 2)) ** 2;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(s, 1).rotateX(-Math.PI / 2);
}

/** Gravy in the air and on the floor: two instanced meshes, neither drawn while there is none. */
export class GravyFx {
  private blobs: Blob[] = [];
  private spots: Spot[] = [];
  private air: THREE.InstancedMesh;
  private floor: THREE.InstancedMesh;
  private r = rng(61);
  private tm = new THREE.Matrix4();
  private tq = new THREE.Quaternion();
  private ts = new THREE.Vector3();
  private tp = new THREE.Vector3();
  /** The low graphics preset: half as much of everything. */
  low = false;

  constructor(scene: THREE.Scene) {
    this.air = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), gravyMaterial(), MAX_BLOBS);
    const fm = gravyMaterial().clone();
    fm.polygonOffset = true;
    fm.polygonOffsetFactor = -2;
    fm.polygonOffsetUnits = -2;
    shine(fm, 0.8);
    this.floor = new THREE.InstancedMesh(splatGeometry(), fm, MAX_SPOTS);
    this.air.name = 'gravy-drops';
    this.floor.name = 'gravy-spots';
    for (const m of [this.air, this.floor]) { m.frustumCulled = false; m.count = 0; m.visible = false; scene.add(m); }
  }

  clear(): void { this.blobs.length = 0; this.spots.length = 0; }

  /** One drop, let go at `p`, to land on `floor`. `mark`: it leaves a spot. */
  drip(p: Vec3, floor: number, r = 0.016, mark = true, v?: Vec3): void {
    if (this.blobs.length >= (this.low ? MAX_BLOBS / 2 : MAX_BLOBS)) return;
    this.blobs.push({ p: new THREE.Vector3(p.x, p.y, p.z), v: new THREE.Vector3(v?.x ?? 0, v?.y ?? 0, v?.z ?? 0), r, floor, mark });
  }

  /** A great deal of it at once, thrown the way `dir` (flat, unit) points. */
  splash(p: Vec3, dir: { x: number; z: number }, floor: number): void {
    const n = this.low ? 9 : 22, r = this.r;
    for (let i = 0; i < n; i++) {
      const side = (r() - 0.5) * 2.4, out = 0.6 + r() * 2.2;
      this.drip({ x: p.x + (r() - 0.5) * 0.6 * Math.abs(dir.z), y: p.y + r() * 0.35, z: p.z + (r() - 0.5) * 0.6 * Math.abs(dir.x) }, floor, 0.013 + r() ** 2 * 0.035, true,
        { x: dir.x * out - dir.z * side, y: 1 + r() * 2.2, z: dir.z * out + dir.x * side });
    }
    this.spot(p.x + dir.x * 0.75, floor, p.z + dir.z * 0.75, 0.42);
  }

  spot(x: number, y: number, z: number, r: number): void {
    if (this.spots.length >= MAX_SPOTS) this.spots.shift();
    this.spots.push({ x, y, z, r, turn: this.r() * 6.3, t: 0 });
  }

  update(dt: number): void {
    if (!this.blobs.length && !this.spots.length && !this.air.visible && !this.floor.visible) return;
    const { tm, tq, ts, tp } = this;
    let n = 0;
    for (let i = this.blobs.length - 1; i >= 0; i--) {
      const b = this.blobs[i];
      b.v.y -= 9.8 * dt;
      b.p.addScaledVector(b.v, dt);
      if (b.p.y <= b.floor) {
        this.blobs.splice(i, 1);
        if (b.mark) this.spot(b.p.x, b.floor, b.p.z, b.r * 2.6);
        continue;
      }
      // Drawn out as it falls.
      const s = 1 + Math.min(1.2, Math.abs(b.v.y) * 0.25);
      this.air.setMatrixAt(n++, tm.compose(b.p, tq.identity(), ts.set(b.r / Math.sqrt(s), b.r * s, b.r / Math.sqrt(s))));
    }
    this.air.count = n;
    this.air.visible = n > 0;
    if (n) this.air.instanceMatrix.needsUpdate = true;
    n = 0;
    for (const s of this.spots) s.t += dt;
    this.spots = this.spots.filter((s) => s.t < SPOT_SECS);
    this.spots.forEach((s, i) => {
      // Spreads as it lands, and dries up from the edges.
      const k = Math.min(1, 0.4 + s.t * 5) * Math.min(1, (SPOT_SECS - s.t) / 3);
      tq.setFromAxisAngle(UP, s.turn);
      this.floor.setMatrixAt(n++, tm.compose(tp.set(s.x, s.y + 0.014 + (i % 8) * 0.0004, s.z), tq, ts.setScalar(s.r * k)));
    });
    this.floor.count = n;
    this.floor.visible = n > 0;
    if (n) this.floor.instanceMatrix.needsUpdate = true;
  }
}
const UP = new THREE.Vector3(0, 1, 0);
