// The manor's front hall for the claymation look: the same hall, box for box
// (what you see is still what you bump into), with its joinery, stone and
// gilding made properly. maps/manor.ts asks for these pieces instead of its own
// while the look is on; ordinary rooms and the ordinary look never get here.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Ramp } from '../../../../shared/map.js';
import { addRelief } from './material.js';
import { clayWood, saintNana } from './textures.js';

type Mat = THREE.Material;
type P2 = readonly [number, number];
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Give a shape texture coordinates in metres, from whichever side each face looks at. `turn`: the grain runs across. */
export function planed(geo: THREE.BufferGeometry, tile = 1, at = V(0, 0, 0)): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, uv = new Float32Array(p.count * 2);
  const a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), n = V(0, 0, 0);
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.copy(b).sub(a).cross(c.clone().sub(a));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    [a, b, c].forEach((q, k) => { const u = ax > ay && ax > az ? q.z + at.z : q.x + at.x, v = ay >= ax && ay >= az ? q.z + at.z : q.y + at.y; uv[(i + k) * 2] = u / tile; uv[(i + k) * 2 + 1] = v / tile; });
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** A box with its edges softened, as anything made by hand has. */
export function softBox(w: number, h: number, d: number, tile = 1): THREE.BufferGeometry {
  if (Math.min(w, h, d) < 0.008) return planed(new THREE.BoxGeometry(w, h, d), tile);
  const r = Math.min(0.018, Math.min(w, h, d) * 0.28);
  return planed(new RoundedBoxGeometry(w, h, d, 1, r), tile);
}

/** A turned shape: (radius, height) points, rounded between. */
export function turned(pts: readonly P2[], seg = 28, smooth = true, fine = 3): THREE.BufferGeometry {
  const q = smooth ? new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(Math.round(pts.length * fine)) : pts.map(([r, y]) => new THREE.Vector2(r, y));
  for (const p of q) p.x = Math.max(0, p.x);
  return new THREE.LatheGeometry(q, seg);
}

/** A strip of moulding: `profile` (out from the wall, up) run from `a` to `b`, standing out along `out`. */
export function mould(profile: readonly P2[], a: THREE.Vector3, b: THREE.Vector3, out: THREE.Vector3, up = V(0, 1, 0), tile = 1): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], L = a.distanceTo(b), dir = b.clone().sub(a).normalize();
  // The solid is on the side the profile closes round (its two ends joined up behind).
  let area = 0;
  for (let i = 0; i < profile.length; i++) { const [a0, b0] = profile[i], [a1, b1] = profile[(i + 1) % profile.length]; area += a0 * b1 - a1 * b0; }
  const face = area > 0 ? 1 : -1, e1 = V(0, 0, 0), e2 = V(0, 0, 0);
  let run = 0;
  for (let i = 0; i < profile.length - 1; i++) {
    const [o0, u0] = profile[i], [o1, u1] = profile[i + 1], l = Math.hypot(o1 - o0, u1 - u0);
    const n = out.clone().multiplyScalar((u1 - u0) * face).addScaledVector(up, (o0 - o1) * face).normalize();
    const p = (e: THREE.Vector3, o: number, u: number): THREE.Vector3 => e.clone().addScaledVector(out, o).addScaledVector(up, u);
    const q = [p(a, o0, u0), p(b, o0, u0), p(b, o1, u1), p(a, o1, u1)], t: P2[] = [[run / tile, 0], [run / tile, L / tile], [(run + l) / tile, L / tile], [(run + l) / tile, 0]];
    const flip = e1.copy(q[1]).sub(q[0]).cross(e2.copy(q[2]).sub(q[0])).dot(n) > 0;
    for (const k of flip ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { pos.push(...q[k].toArray()); nor.push(...n.toArray()); uv.push(...t[k]); }
    run += l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** A mitred frame round w × h (outside), its section given as (in from the edge, out from the wall). */
export function frameRing(w: number, h: number, section: readonly P2[], tile = 1): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [];
  const corner = (k: number, d: number, z: number): [number, number, number] => [(k === 0 || k === 3 ? -1 : 1) * (w / 2 - d), (k < 2 ? -1 : 1) * (h / 2 - d), z];
  let run = 0;
  for (let i = 0; i < section.length - 1; i++) {
    const [d0, z0] = section[i], [d1, z1] = section[i + 1], l = Math.hypot(d1 - d0, z1 - z0);
    for (let k = 0; k < 4; k++) {
      const m = (k + 1) % 4, q = [corner(k, d0, z0), corner(m, d0, z0), corner(m, d1, z1), corner(k, d1, z1)], L = k % 2 ? h : w;
      const t: P2[] = [[run / tile, 0], [run / tile, L / tile], [(run + l) / tile, (L - d1) / tile], [(run + l) / tile, d1 / tile]];
      for (const v of [0, 1, 2, 0, 2, 3]) { pos.push(...q[v]); uv.push(...t[v]); }
    }
    run += l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** A carved acanthus leaf: rooted at the origin, growing up `l`, curling out along +z at its tip. */
export function acanthus(w: number, l: number, curl: number, fine = 0): THREE.BufferGeometry {
  // Small ones are never seen close enough to count the lobes; only a leaf that stands clear of its ground needs a back.
  const big = fine || l * w > 0.03, nu = big ? 10 : l > 0.16 ? 6 : 4, nv = big ? 10 : l > 0.16 ? 7 : 5, g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getY(i) + 0.5;
    const edge = Math.sin(Math.PI * Math.pow(v, 0.75)) * 0.75 + 0.25 * (1 - v), lobes = 1 - 0.2 * Math.abs(Math.sin(v * 15)) * Math.abs(u);
    const bend = Math.pow(v, 3) * curl, up = v * l - Math.pow(v, 5) * l * 0.25;
    p.setXYZ(i, u * w * 0.5 * edge * lobes, up, bend + (1 - Math.abs(u)) * w * 0.16 * Math.sin(v * Math.PI) - Math.abs(Math.sin(u * 7)) * w * 0.03 + 0.004);
  }
  g.computeVertexNormals();
  if (curl < 0.045) return g.toNonIndexed();
  // Both sides, so that the curl has a back.
  const b = g.clone(), idx = b.index!.array as Uint16Array;
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
  b.computeVertexNormals();
  const A = g.toNonIndexed(), B = b.toNonIndexed(), out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv'] as const) { const x = A.attributes[k].array as Float32Array, y = B.attributes[k].array as Float32Array, z = new Float32Array(x.length + y.length); z.set(x); z.set(y, x.length); out.setAttribute(k, new THREE.BufferAttribute(z, A.attributes[k].itemSize)); }
  return out;
}

/** What manor.ts lends: where things go, and its materials. */
export interface HallKit {
  add: <T extends THREE.Object3D>(o: T, block?: boolean) => T;
  M: Record<'mahogany' | 'darkWood' | 'marble' | 'gilt' | 'brass' | 'white' | 'oak' | 'iron' | 'velvet' | 'crimsonCurtain' | 'walnut' | 'silver' | 'linen' | 'china' | 'blackMarble', THREE.MeshStandardMaterial>;
  glow: Record<'bulb' | 'candle' | 'crystal' | 'shade', THREE.MeshStandardMaterial>;
}

export class ClayHall {
  constructor(protected k: HallKit) { this.finishes(); }

  /** Wood with a grain and a wax polish, gilding with warmth, everything a little thumbed. */
  protected finishes(): void {
    const { M } = this.k, wood = clayWood();
    const polish = (m: THREE.MeshStandardMaterial, color: string, rough: number, depth = 0.0012): void => { m.map = wood; m.color.set(color); m.roughness = rough; addRelief(m, { depth, tile: 0.5 }); };
    polish(M.mahogany, '#74301c', 0.36); polish(M.darkWood, '#4a2014', 0.42); polish(M.walnut, '#5e3620', 0.45); polish(M.oak, '#a06a3c', 0.5);
    M.gilt.color.set('#d9a441'); M.gilt.metalness = 0.72; M.gilt.roughness = 0.36; addRelief(M.gilt, { depth: 0.0035, tile: 0.35 });
    M.brass.color.set('#dcae52'); M.brass.metalness = 0.85; M.brass.roughness = 0.26; addRelief(M.brass, { depth: 0.0008, tile: 0.3 });
    M.marble.roughness = 0.24; addRelief(M.marble, { depth: 0.0012, tile: 0.7 });
    M.velvet.color.set('#6a1826'); addRelief(M.velvet, { depth: 0.002, tile: 0.4, soft: 1.1, glow: '#ff9c9c' });
    addRelief(M.crimsonCurtain, { relief: 'weave', depth: 0.0014, tile: 0.25, soft: 0.8, glow: '#ff9a86' });
    M.crimsonCurtain.map = null; M.crimsonCurtain.color.set('#6e1824'); M.crimsonCurtain.side = THREE.DoubleSide;
  }

  protected put(g: THREE.Object3D, geo: THREE.BufferGeometry, m: Mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.Mesh {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    g.add(mesh);
    return mesh;
  }

  /** Panelling along a wall: rail, raised and fielded panels, a deep skirting. `at`, `dir`: where the wall's face is and which way it looks. */
  wainscot(axis: 'x' | 'z', at: number, dir: 1 | -1, a0: number, a1: number, floor: number, h: number): void {
    const { M, add } = this.k, wood = M.mahogany;
    const P = (s: number, y: number, o: number): THREE.Vector3 => (axis === 'x' ? V(at + dir * o, y, s) : V(s, y, at + dir * o));
    const out = axis === 'x' ? V(dir, 0, 0) : V(0, 0, dir), len = a1 - a0;
    const run = (profile: readonly P2[], y: number, m: Mat = wood): void => { add(new THREE.Mesh(mould(profile, P(a0, y, 0), P(a1, y, 0), out), m)); };
    run([[0, 0], [0.022, 0], [0.022, h], [0, h]], floor);
    run([[0, 0], [0.058, 0], [0.058, 0.13], [0.05, 0.15], [0.05, 0.17], [0.036, 0.2], [0.024, 0.225]], floor, M.darkWood);
    run([[0.02, -0.06], [0.034, -0.05], [0.036, -0.02], [0.058, 0], [0.074, 0.018], [0.074, 0.038], [0.05, 0.052], [0.05, 0.062], [0, 0.062]], floor + h);
    const n = Math.max(1, Math.round(len / 0.72)), w = len / n;
    if (w < 0.24) return;
    const ph = h - 0.225 - 0.06;
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      g.position.copy(P(a0 + (i + 0.5) * w, floor + 0.225 + ph / 2, 0.022));
      g.rotation.y = axis === 'x' ? dir * Math.PI / 2 : dir > 0 ? 0 : Math.PI;
      const pw = w - 0.13, hh = ph - 0.14;
      // A bead round it, a sunk field, then the panel's own bevel and flat.
      this.put(g, frameRing(pw, hh, [[-0.004, 0], [0.004, 0.014], [0.016, 0.019], [0.028, 0.012], [0.034, -0.006], [0.046, -0.006], [0.085, 0.015], [0.09, 0.0155]]), wood);
      const face = new THREE.PlaneGeometry(pw - 0.18, hh - 0.18);
      this.put(g, planed(face), wood, 0, 0, 0.0155);
      add(g);
    }
  }

  /** The cornice: a run of plaster mouldings, with gilt on the bead. */
  cornice(axis: 'x' | 'z', at: number, dir: 1 | -1, a0: number, a1: number, top: number, m: Mat): void {
    const { M, add } = this.k, P = (s: number): THREE.Vector3 => (axis === 'x' ? V(at, top, s) : V(s, top, at)), out = axis === 'x' ? V(dir, 0, 0) : V(0, 0, dir);
    add(new THREE.Mesh(mould([[0, -0.25], [0.025, -0.25], [0.025, -0.215], [0.014, -0.21], [0.014, -0.165], [0.04, -0.145], [0.05, -0.115], [0.1, -0.085], [0.14, -0.065], [0.165, -0.04], [0.2, -0.032], [0.2, 0]], P(a0), P(a1), out), m));
    add(new THREE.Mesh(mould([[0.03, -0.165], [0.046, -0.163], [0.053, -0.152], [0.046, -0.141], [0.03, -0.139]], P(a0), P(a1), out), M.gilt));
  }

  /** A marble column with an acanthus capital, standing in the box it always stood in. */
  column(g: THREE.Object3D, top: number): void {
    const { M } = this.k, m = M.marble;
    this.put(g, softBox(0.6, 0.16, 0.6), m, 0, 0.08, 0);
    this.put(g, planed(turned([[0, 0], [0.285, 0], [0.3, 0.035], [0.285, 0.07], [0.245, 0.085], [0.235, 0.115], [0.25, 0.135], [0.262, 0.16], [0.25, 0.185], [0.215, 0.2]], 36, true)), m, 0, 0.16, 0);
    // Entasis: it swells a very little on the way up, as if it had been at the sherry.
    const h = top - 0.36 - 0.5, shaft: P2[] = []; for (let i = 0; i <= 12; i++) { const t = i / 12; shaft.push([0.205 - 0.036 * Math.pow(t, 1.7) + 0.006 * Math.sin(t * Math.PI), t * h]); }
    this.put(g, planed(turned(shaft, 36)), m, 0, 0.36, 0);
    this.capital(g, 0, top - 0.5, 0, 0.17, 0.5);
  }
  protected capital(g: THREE.Object3D, x: number, y: number, z: number, r: number, h: number, half = false): void {
    const { M } = this.k, k = h / 0.5, wood = M.mahogany;
    this.put(g, turned([[r, 0], [r + 0.022, 0.012], [r + 0.026, 0.03], [r + 0.012, 0.046], [r, 0.05]].map(([a, b]) => [a, b * k] as const), 32), M.gilt, x, y, z);
    this.put(g, turned([[r, 0.04], [r + 0.004, 0.16], [r + 0.03, 0.28], [r + 0.085, 0.37]].map(([a, b]) => [a, b * k] as const), 32), wood, x, y, z);
    for (const [n, w, l, c, at, off] of [[8, 0.155, 0.2, 0.075, 0.05, 0], [8, 0.16, 0.31, 0.11, 0.05, 0.5]] as const) for (let i = 0; i < n; i++) {
      const a = ((i + off) / n) * Math.PI * 2;
      if (half && Math.cos(a) < -0.01) continue;
      const o = new THREE.Group(); o.position.set(x + Math.sin(a) * (r + 0.004 + off * 0.008), y + at * k, z + Math.cos(a) * (r + 0.004 + off * 0.008)); o.rotation.y = a;
      this.put(o, acanthus(w * (r / 0.17), l * k, c), wood); g.add(o);
    }
    for (const [sx, sz] of half ? [[-1, 1], [1, 1]] : [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      // Volutes at the corners.
      const o = new THREE.Group(); o.position.set(x + sx * (r + 0.05), y + 0.37 * k, z + sz * (r + 0.05)); o.rotation.y = Math.atan2(sx, sz);
      const pts: THREE.Vector3[] = []; for (let i = 0; i <= 26; i++) { const t = i / 26, a = t * 9, q = 0.052 * (1 - t * 0.8); pts.push(V(0, Math.sin(a) * q, Math.cos(a) * q)); }
      this.put(o, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 0.0135, 5), M.gilt); g.add(o);
    }
    const w = (r + 0.13) * 2, d = half ? r + 0.13 : w;
    this.put(g, softBox(w - 0.05, 0.045 * k, half ? d - 0.02 : d - 0.05), wood, x, y + 0.42 * k, half ? z + d / 2 : z);
    this.put(g, softBox(w, 0.05 * k, d), M.gilt, x, y + 0.47 * k, half ? z + d / 2 : z);
  }

  /** A fluted half-column against a wall (in a group facing the room). */
  pilaster(g: THREE.Object3D, h: number, marble: Mat): void {
    const { M } = this.k, wood = M.darkWood, w = 0.4;
    this.put(g, softBox(0.6, 0.34, 0.15), wood, 0, 0.17, 0.065);
    this.put(g, mould([[0.15, 0], [0.165, 0.02], [0.165, 0.05], [0.12, 0.09], [0.09, 0.1]], V(-0.28, 0.34, 0), V(0.28, 0.34, 0), V(0, 0, 1)), wood);
    // The shaft in section: flutes cut into a flat face.
    const sec: P2[] = [[-w / 2, 0], [-w / 2, 0.085]], n = 5, y0 = 0.42, y1 = h - 0.52;
    for (let i = 0; i < n; i++) { const c = -w / 2 + ((i + 0.5) * w) / n; for (let k = 0; k <= 6; k++) { const a = (k / 6) * Math.PI; sec.push([c - Math.cos(a) * 0.029, 0.085 - Math.sin(a) * 0.02]); } }
    sec.push([w / 2, 0.085], [w / 2, 0]);
    this.put(g, planed(mould(sec.map(([a, b]) => [b, a] as const), V(0, y0, 0), V(0, y1, 0), V(0, 0, 1), V(1, 0, 0))), marble);
    this.capital(g, 0, h - 0.54, 0, 0.15, 0.5, true);
  }

  /** A pedestal: moulded base and cap, a sunk panel in each side. `b` is the box it fills. */
  pedestal(x: number, z: number, y0: number, w: number, d: number, h: number, m: Mat): void {
    const { M, add } = this.k, g = new THREE.Group(); g.position.set(x, y0, z);
    const ring = (rows: readonly P2[], y: number): void => { for (let i = 0; i < 4; i++) { const W = i % 2 ? d : w, D = i % 2 ? w : d, o = new THREE.Group(); o.rotation.y = (i * Math.PI) / 2; o.position.y = y;
      for (let k = 0; k < rows.length - 1; k++) { const [a, ya] = rows[k], [b, yb] = rows[k + 1], q = new THREE.BufferGeometry(); const A = [-(W / 2 - a), ya, D / 2 - a], B = [W / 2 - a, ya, D / 2 - a], C = [W / 2 - b, yb, D / 2 - b], E = [-(W / 2 - b), yb, D / 2 - b]; q.setAttribute('position', new THREE.Float32BufferAttribute([...A, ...B, ...C, ...A, ...C, ...E], 3)); q.computeVertexNormals(); this.put(o, planed(q), m); } g.add(o); } };
    ring([[0, 0], [0, 0.11], [0.012, 0.125], [0.03, 0.13], [0.045, 0.16], [0.075, 0.18], [0.085, 0.2], [0.085, h - 0.2], [0.07, h - 0.17], [0.05, h - 0.15], [0.045, h - 0.12], [0.01, h - 0.085], [-0.02, h - 0.07], [-0.028, h - 0.055], [-0.028, h - 0.015], [-0.018, h]], 0);
    this.put(g, planed(new THREE.PlaneGeometry(w + 0.036, d + 0.036)), m, 0, h, 0, -Math.PI / 2);
    for (let i = 0; i < 4; i++) { const W = i % 2 ? d : w, D = i % 2 ? w : d, o = new THREE.Group(); o.rotation.y = (i * Math.PI) / 2; this.put(o, planed(frameRing(W - 0.27, h - 0.5, [[0, 0], [0.004, 0.012], [0.018, 0.014], [0.028, 0.004], [0.04, 0.001]])), m, 0, h / 2 + 0.005, D / 2 - 0.0845);
      this.put(o, acanthus(0.13, 0.17, 0.02), M.gilt, 0, h / 2 - 0.08, D / 2 - 0.082); g.add(o); }
    add(g, true);
  }

  private static BALUSTER: readonly P2[] = [[0.024, 0], [0.026, 0.05], [0.017, 0.075], [0.028, 0.095], [0.017, 0.115], [0.021, 0.15], [0.042, 0.24], [0.044, 0.3], [0.03, 0.4], [0.017, 0.5], [0.015, 0.56], [0.026, 0.585], [0.015, 0.61], [0.018, 0.7], [0.022, 0.78], [0.017, 0.82], [0.026, 0.84], [0.026, 0.88]];
  private bal: THREE.BufferGeometry | null = null;
  protected baluster(g: THREE.Object3D, x: number, y: number, z: number, h: number): void {
    this.bal ??= turned(ClayHall.BALUSTER, 9, true, 1.7);
    const m = this.put(g, this.bal, this.k.M.mahogany, x, y, z); m.scale.y = h / 0.88;
  }
  private static RAIL: readonly P2[] = [[-0.03, 0], [-0.034, 0.018], [-0.05, 0.026], [-0.054, 0.05], [-0.045, 0.076], [-0.022, 0.09], [0, 0.093], [0.022, 0.09], [0.045, 0.076], [0.054, 0.05], [0.05, 0.026], [0.034, 0.018], [0.03, 0], [-0.03, 0]];
  protected newel(g: THREE.Object3D, x: number, y: number, z: number, h: number): void {
    const { M } = this.k;
    this.put(g, softBox(0.2, 0.2, 0.2), M.mahogany, x, y + 0.1, z);
    this.put(g, softBox(0.165, h - 0.3, 0.165), M.mahogany, x, y + h / 2, z);
    for (let i = 0; i < 4; i++) { const o = new THREE.Group(); o.position.set(x, y + h / 2, z); o.rotation.y = (i * Math.PI) / 2; this.put(o, frameRing(0.125, h - 0.42, [[0, 0], [0.003, 0.007], [0.012, 0.009], [0.02, -0.002]]), M.darkWood, 0, 0, 0.083); this.put(o, acanthus(0.085, 0.26, 0.012), M.mahogany, 0, -(h - 0.42) / 2 + 0.03, 0.084); g.add(o); }
    this.put(g, softBox(0.225, 0.05, 0.225), M.mahogany, x, y + h - 0.13, z);
    this.put(g, turned([[0.09, 0], [0.095, 0.02], [0.05, 0.05], [0.045, 0.075], [0.08, 0.11], [0.112, 0.17], [0.112, 0.215], [0.08, 0.275], [0.035, 0.31], [0.022, 0.335], [0, 0.35]], 28), M.gilt, x, y + h - 0.105, z);
  }

  /** The balustrade along the gallery (its box). */
  balustrade(a: THREE.Vector3Like, c: THREE.Vector3Like): void {
    const { M, add } = this.k, g = new THREE.Group(), z = (a.z + c.z) / 2, y = a.y, H = c.y - a.y;
    this.put(g, softBox(c.x - a.x, 0.075, 0.13), M.mahogany, (a.x + c.x) / 2, y + 0.0375, z);
    add(new THREE.Mesh(mould(ClayHall.RAIL, V(a.x, c.y - 0.08, z), V(c.x, c.y - 0.08, z), V(0, 0, 1)), M.mahogany));
    const n = Math.round((c.x - a.x - 0.2) / 0.155);
    for (let i = 0; i <= n; i++) this.baluster(g, a.x + 0.1 + ((c.x - a.x - 0.2) * i) / n, y + 0.07, z, H - 0.14);
    for (const x of [a.x + 0.08, c.x - 0.08]) this.newel(g, x, y, z, H + 0.12);
    add(g);
  }

  /** The stair carpet over one step: across `cw`, from the back of the tread, over the nosing and down the riser. */
  protected runner(cx: number, cw: number, top: number, z0: number, D: number, rise: number, e: number, _step: number, carpet: Mat, edge: Mat): void {
    const { add } = this.k;
    const lap = (half: number, off: number, m: Mat, lift: number): void => {
      const prof: P2[] = [[-(D + 0.0), 0.014], [-0.0, 0.014], [0.02, 0.012], [0.034, 0.002], [0.038, -0.02], [0.032, -0.045], [0.014, -0.055], [0.012, -rise + 0.014]];
      add(new THREE.Mesh(mould(prof.map(([o, u]) => [o + lift * (o > -0.01 ? 1 : 0), u + lift] as const), V(cx + off - half, top, z0), V(cx + off + half, top, z0), V(0, 0, e)), m));
    };
    lap(cw / 2, 0, carpet, 0);
    for (const q of [-1, 1]) { lap(0.022, q * (cw / 2 - 0.075), edge, 0.0025); lap(0.008, q * (cw / 2 - 0.125), edge, 0.0025); }
  }

  /** The grand stair: oak treads with rounded nosings, a deep crimson runner edged in gold, brass rods, turned balusters. */
  stairs(r: Ramp, carpet: Mat, edge: Mat): void {
    const { M, add } = this.k, dz = (r.zEnd - r.zStart) / r.steps, rise = (r.yEnd - r.yStart) / r.steps, W = r.maxX - r.minX, cx = (r.minX + r.maxX) / 2, s = Math.sign(dz);
    for (let i = 0; i < r.steps; i++) {
      const g = new THREE.Group(), z0 = r.zStart + i * dz, top = r.yStart + (i + 1) * rise, D = Math.abs(dz);
      this.put(g, planed(new THREE.BoxGeometry(W, top - r.yStart - 0.04, D)), M.darkWood, cx, (top - 0.04 + r.yStart) / 2, z0 + dz / 2);
      this.put(g, softBox(W + 0.05, 0.045, D + 0.035), M.oak, cx, top - 0.0225, z0 + dz / 2 - s * 0.0175);
      add(g, true);
      // The runner: over the nosing in one soft piece.
      const c = new THREE.Group(), cw = W - 0.7, e = -s;
      this.runner(cx, cw, top, z0, D, rise, e, i, carpet, edge);
      if (i > 0) { this.put(c, new THREE.CylinderGeometry(0.011, 0.011, cw + 0.1, 10).rotateZ(Math.PI / 2), M.brass, cx, top - rise + 0.026, z0 + s * -0.026); for (const q of [-1, 1]) this.put(c, new THREE.SphereGeometry(0.021, 12, 10), M.brass, cx + q * (cw / 2 + 0.055), top - rise + 0.026, z0 - s * 0.026); }
      for (const x of [r.minX - 0.05, r.maxX + 0.05]) for (const f of [0.25, 0.75]) this.baluster(c, x, r.yStart + (i + f) * rise + 0.13, z0 + dz * f, 0.82);
      add(c);
    }
    for (const x of [r.minX - 0.05, r.maxX + 0.05]) {
      const a = V(x, r.yStart, r.zStart), b = V(x, r.yEnd, r.zEnd), d = b.clone().sub(a).normalize(), up = V(1, 0, 0).cross(d); if (up.y < 0) up.negate();
      add(new THREE.Mesh(mould(ClayHall.RAIL, a.clone().add(V(0, 0.93, 0)), b.clone().add(V(0, 0.93, 0)), V(1, 0, 0), up), M.mahogany));
      add(new THREE.Mesh(mould([[-0.045, -0.24], [-0.045, 0.08], [-0.03, 0.12], [0.03, 0.12], [0.045, 0.08], [0.045, -0.24], [-0.045, -0.24]], a.clone().add(V(0, 0.04, 0)), b.clone().add(V(0, 0.04, 0)), V(1, 0, 0), up), M.mahogany));
      add(new THREE.Mesh(mould([[-0.052, 0.0], [-0.052, 0.022], [0.052, 0.022], [0.052, 0], [-0.052, 0]], a.clone().add(V(0, 0.05, 0)), b.clone().add(V(0, 0.05, 0)), V(1, 0, 0), up), M.gilt));
      // Under the string: panelled in, floor to stair.
      const L = Math.abs(r.zEnd - r.zStart), side = x < cx ? -1 : 1, n = 6, wall = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(L, 0), new THREE.Vector2(L, r.yEnd - r.yStart - 0.12), new THREE.Vector2(0.12, 0)]);
      const u = new THREE.Group(); u.position.set(x + side * 0.012, r.yStart, r.zStart); u.rotation.y = side * Math.PI / 2; if (side > 0) u.scale.x = 1;
      const X = (d: number): number => (side > 0 ? d : -d), sg = planed(new THREE.ShapeGeometry(wall)); if (side < 0) { sg.scale(-1, 1, 1); const p = sg.attributes.position, nn = sg.attributes.normal; for (let i = 0; i < p.count; i += 3) { const t = V(p.getX(i), p.getY(i), 0); p.setXYZ(i, p.getX(i + 1), p.getY(i + 1), 0); p.setXYZ(i + 1, t.x, t.y, 0); } for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 0, 1); }
      this.put(u, sg, M.mahogany);
      this.put(u, softBox(L - 0.1, 0.2, 0.04), M.darkWood, X(L / 2 + 0.05), 0.1, 0.02);
      for (let i = 1; i < n; i++) { const w = L / n, h = (i * w * (r.yEnd - r.yStart)) / L - 0.5; if (h < 0.15) continue; this.put(u, frameRing(w - 0.16, h, [[-0.004, 0], [0.004, 0.014], [0.016, 0.019], [0.028, 0.012], [0.034, 0.001], [0.05, 0.001], [0.09, 0.015], [0.095, 0.0155]]), M.mahogany, X((i + 0.5) * w), 0.3 + h / 2, 0.002); if (h > 0.2) this.put(u, planed(new THREE.PlaneGeometry(w - 0.35, h - 0.19)), M.mahogany, X((i + 0.5) * w), 0.3 + h / 2, 0.0175); }
      add(u);
      const g = new THREE.Group(); this.newel(g, x, r.yStart, r.zStart - s * 0.02, 1.2); add(g);
    }
  }

  /** A carved and gilded frame (in a group facing the room), centred, round a w × h picture. */
  pictureFrame(g: THREE.Object3D, w: number, h: number): void {
    const { M } = this.k, f = 0.12, W = w + f * 2, H = h + f * 2;
    this.put(g, frameRing(W, H, [[0, 0], [0, 0.03], [0.01, 0.046], [0.024, 0.05], [0.034, 0.042], [0.045, 0.05], [0.066, 0.075], [0.082, 0.076], [0.094, 0.06], [0.1, 0.046], [0.112, 0.05], [0.12, 0.04], [0.124, 0.03]]), M.gilt);
    const bead = new THREE.SphereGeometry(0.0095, 5, 3);
    for (const [L, vert] of [[W, false], [H, true]] as const) for (const s of [-1, 1]) {
      const n = Math.round((L - 0.2) / 0.034), o = (vert ? W : H) / 2 - 0.018;
      for (let i = 0; i <= n; i++) { const t = -L / 2 + 0.1 + ((L - 0.2) * i) / n; this.put(g, bead, M.gilt, vert ? s * o : t, vert ? t : s * o, 0.05); }
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      // Corners: a shell of leaves.
      for (const [a, l] of [[0, 0.17], [0.62, 0.135], [-0.62, 0.135], [1.15, 0.15], [-1.15, 0.15]] as const) { const o = new THREE.Group(); o.position.set(sx * (W / 2 - 0.005), sy * (H / 2 - 0.005), 0.062); o.rotation.z = Math.atan2(sx, -sy) + a; this.put(o, acanthus(0.075, l, 0.014), M.gilt); g.add(o); }
      this.put(g, new THREE.SphereGeometry(0.027, 14, 10), M.gilt, sx * (W / 2 - 0.018), sy * (H / 2 - 0.018), 0.075);
    }
    for (const [x, y, a] of [[0, H / 2, Math.PI], [0, -H / 2, 0], [W / 2, 0, Math.PI / 2], [-W / 2, 0, -Math.PI / 2]] as const) for (const q of [-0.8, 0, 0.8]) { const o = new THREE.Group(); o.position.set(x * 0.985, y * 0.985, 0.06); o.rotation.z = a + q; this.put(o, acanthus(0.06, 0.095, 0.012), M.gilt); g.add(o); }
  }

  /** Curtains hanging in real folds either side of a window (in its group), with a swagged pelmet. */
  curtains(g: THREE.Object3D, w: number, top: number): void {
    const { M } = this.k, cloth = M.crimsonCurtain;
    for (const s of [-1, 1]) {
      const geo = new THREE.PlaneGeometry(1, 1, 60, 30), p = geo.attributes.position, W = 0.66, H = top + 0.3, tie = 0.36;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5, d = v - tie, pinch = 1 - 0.56 * Math.exp(-(d * d) / (d < 0 ? 0.05 : 0.09));
        const x = (u * W) * pinch, f = Math.sin(u * 34 + Math.sin(v * 5) * 0.6) * (0.036 + 0.014 * (1 - v)) * (0.55 + 0.45 * pinch);
        p.setXYZ(i, s * (w / 2 + 0.36 - x + 0.02 * Math.sin(v * 9)), v * H + 0.015, 0.14 + f + (1 - pinch) * 0.05);
      }
      geo.computeVertexNormals();
      this.put(g, geo, cloth);
      this.put(g, new THREE.TorusGeometry(0.13, 0.021, 10, 24).scale(1.15, 1, 0.75).rotateX(Math.PI / 2), M.gilt, s * (w / 2 + 0.21), H * tie + 0.02, 0.15);
      this.put(g, turned([[0, 0], [0.032, 0.004], [0.027, 0.1], [0.034, 0.12], [0.02, 0.145], [0.008, 0.165]], 14), M.gilt, s * (w / 2 + 0.05), H * tie - 0.19, 0.2);
    }
    const n = 3, W = w + 1.0;
    for (let k = 0; k < n; k++) {
      const geo = new THREE.PlaneGeometry(1, 1, 24, 18), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = 0.5 - p.getY(i), drop = (0.12 + 0.34 * (1 - u * u)) * v; p.setXYZ(i, -W / 2 + ((k + 0.5) * W) / n + u * (W / n) * 0.53, top + 0.42 - drop, 0.2 + Math.sin(v * 17) * 0.018 * (1 - u * u * 0.6) + (1 - u * u) * v * 0.085); }
      geo.computeVertexNormals();
      this.put(g, geo, cloth);
    }
    this.put(g, mould([[0.02, 0], [0.26, 0], [0.28, 0.03], [0.27, 0.06], [0.3, 0.09], [0.33, 0.12], [0.33, 0.15], [0.02, 0.16]], V(-W / 2 - 0.06, top + 0.38, 0), V(W / 2 + 0.06, top + 0.38, 0), V(0, 0, 1)), M.gilt);
    for (const s of [-1, 0, 1]) { const o = new THREE.Group(); o.position.set(s * (W / 2 - 0.06), top + 0.42, 0.3); this.put(o, acanthus(0.18, 0.28, 0.05), M.gilt); g.add(o); }
  }

  /** A window's joinery: moulded jambs, a sill, slender glazing bars. `panes`: the glass. */
  window(g: THREE.Object3D, w: number, y0: number, y1: number, panes: Mat, frame: Mat): void {
    const h = y1 - y0, cy = (y0 + y1) / 2;
    this.put(g, new THREE.PlaneGeometry(w, h), panes, 0, cy, 0.012);
    this.put(g, frameRing(w + 0.26, h + 0.26, [[0, 0], [0, 0.05], [0.03, 0.07], [0.06, 0.066], [0.075, 0.05], [0.1, 0.045], [0.13, 0.012]]), frame, 0, cy, 0);
    this.put(g, mould([[0, -0.07], [0.12, -0.07], [0.15, -0.045], [0.17, -0.03], [0.17, 0], [0, 0.004]], V(-w / 2 - 0.18, y0 - 0.1, 0), V(w / 2 + 0.18, y0 - 0.1, 0), V(0, 0, 1)), frame);
    const cols = Math.max(2, Math.round(w / 0.45)), rows = Math.max(2, Math.round(h / 0.55)), bar: P2[] = [[-0.017, 0], [-0.012, 0.03], [0, 0.036], [0.012, 0.03], [0.017, 0]];
    for (let i = 1; i < cols; i++) { const x = -w / 2 + (w * i) / cols; this.put(g, mould(bar.map(([a, b]) => [b, a] as const), V(x, y0, 0.01), V(x, y1, 0.01), V(0, 0, 1), V(1, 0, 0)), frame); }
    for (let i = 1; i < rows; i++) { const y = y0 + (h * i) / rows; this.put(g, mould(bar.map(([a, b]) => [b, a] as const), V(-w / 2, y, 0.01), V(w / 2, y, 0.01), V(0, 0, 1)), frame); }
  }

  protected saint(): THREE.Texture { return saintNana(); }
  /** Saint Nana, over the stairs: a round-headed window with a carved surround. In a group whose origin is the middle of its sill. */
  greatWindow(g: THREE.Object3D, w: number, h: number): THREE.MeshStandardMaterial {
    const { M } = this.k, r = w / 2, sp = h - r;
    const glass = new THREE.MeshStandardMaterial({ map: this.saint(), emissive: '#ffffff', emissiveMap: this.saint(), emissiveIntensity: 0.55, roughness: 0.25 });
    const s = new THREE.Shape(); s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, sp); s.absarc(0, sp, r, 0, Math.PI, false); s.lineTo(-r, 0);
    const geo = new THREE.ShapeGeometry(s, 40), p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h);
    this.put(g, geo, glass, 0, 0, 0.02);
    // The surround: a moulding swept up one side, round, and down the other.
    const sweep = (section: readonly P2[], m: Mat): void => {
      const path: [number, number, number, number][] = [[-r, 0, -1, 0], [-r, sp, -1, 0]]; for (let i = 1; i < 40; i++) { const a = Math.PI - (i / 40) * Math.PI; path.push([Math.cos(a) * r, sp + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); } path.push([r, sp, 1, 0], [r, 0, 1, 0]);
      const pos: number[] = [], idx: number[] = [], uvs: number[] = [], n = section.length; let run = 0;
      path.forEach(([x, y, ox, oy], i) => { if (i) run += Math.hypot(x - path[i - 1][0], y - path[i - 1][1]); section.forEach(([o, z], j) => { pos.push(x + ox * o, y + oy * o, z); uvs.push(j * 0.06, run); if (i < path.length - 1 && j < n - 1) { const k = i * n + j; idx.push(k, k + 1, k + n, k + 1, k + n + 1, k + n); } }); });
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); q.setIndex(idx); const f = q.toNonIndexed(); f.computeVertexNormals();
      this.put(g, f, m);
    };
    sweep([[0.3, 0], [0.3, 0.06], [0.27, 0.1], [0.24, 0.1], [0.22, 0.08], [0.12, 0.08], [0.1, 0.11], [0.06, 0.12], [0.03, 0.1], [0.02, 0.05], [0, 0.03]], M.mahogany);
    sweep([[0.215, 0.08], [0.2, 0.1], [0.17, 0.106], [0.14, 0.1], [0.125, 0.08]], M.gilt);
    this.put(g, mould([[0, -0.12], [0.1, -0.12], [0.14, -0.08], [0.2, -0.05], [0.22, -0.03], [0.22, 0.01], [0, 0.02]], V(-r - 0.4, 0, 0), V(r + 0.4, 0, 0), V(0, 0, 1)), M.mahogany);
    // Stone tracery: three lights and a transom, slim enough not to cross her face.
    const bar: P2[] = [[-0.022, 0.015], [-0.016, 0.05], [0, 0.058], [0.016, 0.05], [0.022, 0.015]];
    for (const x of [-r * 0.5, r * 0.5]) this.put(g, mould(bar.map(([a, b]) => [b, a] as const), V(x, 0, 0), V(x, sp + Math.sqrt(r * r - x * x), 0), V(0, 0, 1), V(1, 0, 0)), M.darkWood);
    const key = new THREE.Group(); key.position.set(0, h + 0.02, 0.1); this.put(key, acanthus(0.3, 0.36, 0.1), M.gilt); for (const q of [-0.7, 0.7]) { const o = new THREE.Group(); o.rotation.z = q; this.put(o, acanthus(0.22, 0.3, 0.06), M.gilt); key.add(o); } key.scale.y = 0.42; g.add(key);
    return glass;
  }

  /** Carved wood over a doorway: fluted jambs' cornice, a broken pediment and a cartouche. `P` as in wainscot. */
  doorHead(axis: 'x' | 'z', at: number, dir: 1 | -1, a0: number, a1: number, top: number, grand = true): void {
    const { M, add } = this.k, g = new THREE.Group(), w = a1 - a0;
    g.position.copy(axis === 'x' ? V(at, 0, (a0 + a1) / 2) : V((a0 + a1) / 2, 0, at)); g.rotation.y = axis === 'x' ? dir * Math.PI / 2 : dir > 0 ? 0 : Math.PI;
    const jam: P2[] = [[0, 0], [0.07, 0], [0.09, 0.02], [0.09, 0.05], [0.06, 0.06], [0.06, 0.13], [0.09, 0.14], [0.09, 0.17], [0.07, 0.19], [0, 0.19]];
    for (const s of [-1, 1]) {
      const x = s < 0 ? -w / 2 - 0.19 : w / 2;
      this.put(g, mould(jam, V(x, 0, 0), V(x, top + 0.02, 0), V(0, 0, 1), V(1, 0, 0)), M.mahogany);
      this.put(g, softBox(0.23, 0.26, 0.12), M.mahogany, x + 0.095, 0.13, 0.055);
      this.put(g, softBox(0.22, 0.22, 0.11), M.mahogany, x + 0.095, top + 0.11, 0.055);
      for (let i = 0; i < 6; i++) { const o = new THREE.Group(); o.position.set(x + 0.095, top + 0.11, 0.112); o.rotation.z = (i / 6) * Math.PI * 2; this.put(o, acanthus(0.05, 0.085, 0.008), M.gilt); g.add(o); }
    }
    this.put(g, mould(jam.map(([a, b]) => [a, b] as const), V(-w / 2, top + 0.015, 0), V(w / 2, top + 0.015, 0), V(0, 0, 1)), M.mahogany);
    this.put(g, mould([[0, 0], [0.06, 0], [0.06, 0.05], [0.09, 0.07], [0.13, 0.09], [0.17, 0.11], [0.17, 0.14], [0, 0.16]], V(-w / 2 - 0.27, top + 0.22, 0), V(w / 2 + 0.27, top + 0.22, 0), V(0, 0, 1)), M.mahogany);
    if (!grand) { add(g); return; }
    // Swan-neck scrolls meeting at a cartouche.
    for (const s of [-1, 1]) {
      const pts: THREE.Vector3[] = [], W = w / 2 + 0.2;
      for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(V(s * (W - t * (W - 0.24)), top + 0.42 + Math.pow(t, 1.6) * 0.27 - Math.sin(t * Math.PI) * 0.04, 0.09)); }
      const e = pts[pts.length - 1]; for (let i = 1; i <= 16; i++) { const a = (i / 16) * 7.5, q = 0.062 * (1 - i / 20); pts.push(V(e.x - s * Math.sin(a) * q, e.y - 0.062 + Math.cos(a) * q, 0.09)); }
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 70, 0.036, 10); this.put(g, tube, M.mahogany);
      for (let i = 0; i < 3; i++) { const o = new THREE.Group(); o.position.set(s * (W - 0.12 - i * (W - 0.4) / 3), top + 0.42 + i * 0.05, 0.12); o.rotation.z = s * 1.25; this.put(o, acanthus(0.12, 0.26, 0.035), M.mahogany); g.add(o); }
    }
    this.put(g, new THREE.SphereGeometry(0.1, 24, 16).scale(0.85, 1.15, 0.45), M.gilt, 0, top + 0.56, 0.08);
    for (const a of [-1.1, -0.55, 0, 0.55, 1.1, 2.4, -2.4, Math.PI]) { const o = new THREE.Group(); o.position.set(0, top + 0.56, 0.06); o.rotation.z = a; this.put(o, acanthus(0.1, 0.23, 0.05), M.gilt); g.add(o); }
    add(g);
  }

  /** The great chandelier: scrolled brass arms, candle cups, swags of crystal. */
  chandelier(x: number, y: number, z: number, r: number, arms: number, ceiling: number): void {
    const { M, glow, add } = this.k, g = new THREE.Group(); g.position.set(x, y, z);
    this.put(g, new THREE.CylinderGeometry(0.014, 0.014, ceiling - y - 0.75, 8), M.brass, 0, 0.75 + (ceiling - y - 0.75) / 2, 0);
    this.put(g, turned([[0, -0.05], [0.13, -0.045], [0.16, -0.02], [0.09, 0]], 24), M.brass, 0, ceiling - y, 0);
    this.put(g, turned([[0, -0.32], [0.03, -0.3], [0.055, -0.25], [0.03, -0.2], [0.09, -0.12], [0.15, -0.03], [0.13, 0.05], [0.05, 0.12], [0.04, 0.2], [0.09, 0.28], [0.1, 0.36], [0.045, 0.44], [0.035, 0.56], [0.075, 0.62], [0.05, 0.7], [0.015, 0.76]], 28), M.brass);
    const bead = new THREE.OctahedronGeometry(0.016), drop = new THREE.OctahedronGeometry(0.026).scale(0.8, 2, 0.8);
    for (const [R, n, base, lift] of [[r, arms, 0, 0], [r * 0.58, Math.round(arms / 2), 0.36, 0.2]] as const) {
      const cup = (a: number): THREE.Vector3 => V(Math.cos(a) * R, base + 0.1, Math.sin(a) * R);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + lift, c = Math.cos(a), s = Math.sin(a), P = (d: number, h: number): THREE.Vector3 => V(c * d, base + h, s * d);
        this.put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([P(0.06, 0.02), P(R * 0.3, -0.12), P(R * 0.62, -0.17), P(R * 0.9, -0.09), P(R, 0.08)]), 22, 0.0125, 7), M.brass);
        this.put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([P(R * 0.62, -0.16), P(R * 0.72, -0.04), P(R * 0.62, 0.03), P(R * 0.54, -0.03), P(R * 0.6, -0.07)]), 18, 0.0075, 6), M.brass);
        const e = cup(a);
        this.put(g, turned([[0, 0], [0.018, 0.005], [0.055, 0.03], [0.058, 0.036], [0.022, 0.04], [0.026, 0.075], [0, 0.076]], 16), M.brass, e.x, e.y - 0.03, e.z);
        this.put(g, new THREE.CylinderGeometry(0.0135, 0.0145, 0.12, 10), M.white, e.x, e.y + 0.1, e.z);
        this.put(g, turned([[0, 0], [0.012, 0.008], [0.017, 0.024], [0.01, 0.046], [0, 0.066]], 10), glow.bulb, e.x, e.y + 0.162, e.z);
        this.put(g, drop, glow.crystal, e.x, e.y - 0.085, e.z);
        const f = cup(a + (Math.PI * 2) / n);
        for (let k = 1; k < 9; k++) { const t = k / 9; this.put(g, bead, glow.crystal, e.x + (f.x - e.x) * t, e.y - 0.02 - Math.sin(t * Math.PI) * 0.12, e.z + (f.z - e.z) * t); }
        for (let k = 1; k < 9; k++) { const t = k / 9; this.put(g, bead, glow.crystal, e.x * (1 - t * 0.93), e.y + (base ? 0.2 : 0.42) * t - Math.sin(t * Math.PI) * 0.15, e.z * (1 - t * 0.93)); }
      }
    }
    this.put(g, drop, glow.crystal, 0, -0.38, 0).scale.setScalar(1.8);
    add(g);
  }

  /** A sconce: a leafy back plate and two scrolled arms. */
  sconce(g: THREE.Object3D): void {
    const { M, glow } = this.k;
    this.put(g, acanthus(0.13, 0.3, 0.02), M.brass, 0, -0.16, 0.004); this.put(g, new THREE.SphereGeometry(0.036, 14, 10), M.brass, 0, -0.06, 0.03);
    for (const s of [-1, 1]) {
      this.put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, -0.06, 0.03), V(s * 0.05, -0.12, 0.08), V(s * 0.11, -0.09, 0.12), V(s * 0.115, -0.02, 0.125)]), 14, 0.0085, 7), M.brass);
      this.put(g, turned([[0, 0], [0.04, 0.02], [0.042, 0.026], [0.015, 0.03], [0, 0.03]], 14), M.brass, s * 0.115, -0.025, 0.125);
      this.put(g, new THREE.CylinderGeometry(0.0125, 0.0125, 0.09, 8), M.white, s * 0.115, 0.045, 0.125);
      this.put(g, turned([[0, 0], [0.012, 0.008], [0.017, 0.024], [0.01, 0.046], [0, 0.066]], 10), glow.bulb, s * 0.115, 0.09, 0.125);
    }
  }

  /** Beams and bosses on the hall's ceiling. */
  ceiling(x0: number, z0: number, x1: number, z1: number, y: number, plaster: Mat): void {
    const { M, add } = this.k, nx = 8, nz = Math.round((z1 - z0) / 2), g = new THREE.Group(), dull = addRelief(M.darkWood.clone(), { depth: 0.0015, tile: 0.5 });
    dull.roughness = 0.9; dull.envMapIntensity = 0.35; dull.color.set('#43200f');
    this.put(g, planed(new THREE.PlaneGeometry(x1 - x0, z1 - z0)), plaster, (x0 + x1) / 2, y - 0.005, (z0 + z1) / 2, Math.PI / 2);
    const beam: P2[] = [[-0.15, 0], [-0.15, -0.05], [-0.12, -0.07], [-0.11, -0.13], [-0.08, -0.16], [0.08, -0.16], [0.11, -0.13], [0.12, -0.07], [0.15, -0.05], [0.15, 0]];
    for (let i = 0; i <= nx; i++) { const x = x0 + ((x1 - x0) * i) / nx; add(new THREE.Mesh(mould(beam, V(x, y, z0), V(x, y, z1), V(1, 0, 0)), dull)); }
    for (let j = 0; j <= nz; j++) { const z = z0 + ((z1 - z0) * j) / nz; add(new THREE.Mesh(mould(beam.map(([a, b]) => [a, b * 0.97] as const), V(x0, y, z), V(x1, y, z), V(0, 0, 1)), dull)); for (let i = 0; i <= nx; i++) this.put(g, new THREE.SphereGeometry(0.075, 14, 8).scale(1, 0.5, 1), M.gilt, x0 + ((x1 - x0) * i) / nx, y - 0.165, z); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) for (let k = 0; k < 8; k++) { const o = new THREE.Group(); o.position.set(x0 + (x1 - x0) * ((i + 0.5) / nx), y - 0.03, z0 + (z1 - z0) * ((j + 0.5) / nz)); o.rotation.set(Math.PI / 2, 0, (k / 8) * Math.PI * 2); this.put(o, acanthus(0.16, 0.3, 0.03), M.gilt); g.add(o); }
    add(g);
  }

  /** Nana's wing chair, buttoned and overstuffed (in a group facing the room, w wide). */
  wingChair(g: THREE.Object3D, w: number): void {
    const { M } = this.k, d = 0.8, m = M.velvet, pad = (x: number, y: number, z: number, a: number, b: number, c: number, r: number, rx = 0, ry = 0, rz = 0): void => { this.put(g, new RoundedBoxGeometry(a, b, c, 5, Math.min(r, a / 2, b / 2, c / 2) * 0.98), m, x, y, z, rx, ry, rz); };
    pad(0, 0.28, 0, w - 0.06, 0.3, d - 0.04, 0.05); pad(0, 0.48, 0.06, w - 0.3, 0.2, d - 0.16, 0.09);
    pad(0, 0.88, -d / 2 + 0.13, w - 0.16, 0.95, 0.24, 0.11, -0.08); pad(0, 1.33, -d / 2 + 0.075, w - 0.26, 0.17, 0.2, 0.085, -0.08);
    for (const s of [-1, 1]) {
      pad(s * (w / 2 - 0.1), 0.52, 0.03, 0.17, 0.32, d - 0.1, 0.06);
      this.put(g, new THREE.CapsuleGeometry(0.105, d - 0.26, 8, 18).rotateX(Math.PI / 2), m, s * (w / 2 - 0.08), 0.69, 0.05);
      this.put(g, new THREE.SphereGeometry(0.03, 12, 8).scale(1, 1, 0.5), M.brass, s * (w / 2 - 0.08), 0.69, d / 2 + 0.052);
      pad(s * (w / 2 - 0.09), 1.0, -d / 2 + 0.26, 0.13, 0.66, 0.4, 0.06, -0.08, s * -0.18);
      for (const z of [-d / 2 + 0.08, d / 2 - 0.08]) this.put(g, turned([[0, 0], [0.03, 0], [0.035, 0.03], [0.022, 0.07], [0.045, 0.12], [0.04, 0.15]], 14), M.darkWood, s * (w / 2 - 0.1), 0, z);
    }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3 + (j % 2); i++) this.put(g, new THREE.SphereGeometry(0.017, 10, 8).scale(1, 1, 0.6), M.velvet, (i - 1 - (j % 2) * 0.5) * 0.23, 0.74 + j * 0.19, -d / 2 + 0.262 - j * 0.016);
    for (let i = 0; i < 22; i++) this.put(g, new THREE.SphereGeometry(0.011, 8, 6), M.brass, -w / 2 + 0.06 + ((w - 0.12) * i) / 21, 0.17, d / 2 - 0.018);
  }
}
