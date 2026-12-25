// Sculpting in clay, by arithmetic. A Sculpt is a list of lumps (ellipsoids,
// tapering rolls, rings, anything with a distance) pressed together so that they
// run into one another, or pressed into the whole to leave a dent. mesh() walks
// the surface with surface nets: one smooth skin, however many lumps went in.
// Each lump brings a tint, which blends where the lumps do.
//
// Tints multiply the material's colour, so one sculpted head serves every skin.
import * as THREE from 'three';

export type V3 = readonly [number, number, number];
type Dist = (x: number, y: number, z: number) => number;

export interface LumpOpts {
  /** How far it melts into what is already there (m). */
  k?: number;
  /** Its tint (multiplies the material colour). */
  c?: V3;
  /** Turn it (radians, applied x then y then z) about its own middle. */
  rot?: V3;
}
interface Lump { d: Dist; k: number; c: V3; op: 'add' | 'cut' | 'paint' }

const WHITE: V3 = [1, 1, 1];
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Cheap, smooth, repeatable noise, -1..1, for the unevenness of hand-made things. */
export function lumpy(x: number, y: number, z: number): number {
  return (Math.sin(x * 1.7 + Math.sin(y * 2.3) * 1.3) + Math.sin(y * 1.9 + Math.sin(z * 2.1 + 1) * 1.2) + Math.sin(z * 1.8 + Math.sin(x * 2.2 + 2) * 1.4)) / 3;
}

export class Sculpt {
  private lumps: Lump[] = [];
  private lo = [Infinity, Infinity, Infinity];
  private hi = [-Infinity, -Infinity, -Infinity];
  private ripple: Dist | null = null;

  private grow(x: number, y: number, z: number, r: number): void {
    const p = [x, y, z];
    for (let i = 0; i < 3; i++) { this.lo[i] = Math.min(this.lo[i], p[i] - r); this.hi[i] = Math.max(this.hi[i], p[i] + r); }
  }

  private put(op: Lump['op'], d: Dist, o: LumpOpts): this {
    this.lumps.push({ op, d, k: Math.max(1e-4, o.k ?? 0.02), c: o.c ?? WHITE });
    return this;
  }

  private static ellD(p: V3, r: V3, rot?: V3): Dist {
    const [cx, cy, cz] = p, [rx, ry, rz] = r;
    const m = rot ? new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])).transpose().elements : null;
    return (x, y, z) => {
      let a = x - cx, b = y - cy, c = z - cz;
      if (m) { const u = m[0] * a + m[4] * b + m[8] * c, v = m[1] * a + m[5] * b + m[9] * c, w = m[2] * a + m[6] * b + m[10] * c; a = u; b = v; c = w; }
      const x1 = a / rx, y1 = b / ry, z1 = c / rz;
      const k0 = Math.sqrt(x1 * x1 + y1 * y1 + z1 * z1);
      const x2 = x1 / rx, y2 = y1 / ry, z2 = z1 / rz;
      const k1 = Math.sqrt(x2 * x2 + y2 * y2 + z2 * z2);
      return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
    };
  }

  private static rollD(a: V3, b: V3, ra: number, rb: number): Dist {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = dx * dx + dy * dy + dz * dz || 1e-9;
    return (x, y, z) => {
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      const t = clamp01((px * dx + py * dy + pz * dz) / L);
      return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t);
    };
  }

  /** A ball, squashed to radii `r`. */
  ball(p: V3, r: V3 | number, o: LumpOpts = {}): this {
    const rr: V3 = typeof r === 'number' ? [r, r, r] : r;
    this.grow(p[0], p[1], p[2], Math.max(...rr));
    return this.put('add', Sculpt.ellD(p, rr, o.rot), o);
  }

  /** A roll of clay from `a` to `b`, tapering. */
  roll(a: V3, b: V3, ra: number, rb = ra, o: LumpOpts = {}): this {
    this.grow(...a, ra); this.grow(...b, rb);
    return this.put('add', Sculpt.rollD(a, b, ra, rb), o);
  }

  /** A roll through several points, its thickness interpolated. */
  worm(pts: V3[], radii: number[], o: LumpOpts = {}): this {
    const f = pts.length - 1;
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const n = f * 4, R = (t: number): number => { const s = t * (radii.length - 1), i = Math.min(radii.length - 2, Math.floor(s)); return radii[i] + (radii[i + 1] - radii[i]) * (s - i); };
    const ds: Dist[] = [];
    for (let i = 0; i < n; i++) {
      const a = curve.getPoint(i / n), b = curve.getPoint((i + 1) / n);
      this.grow(a.x, a.y, a.z, R(i / n)); this.grow(b.x, b.y, b.z, R((i + 1) / n));
      ds.push(Sculpt.rollD([a.x, a.y, a.z], [b.x, b.y, b.z], R(i / n), R((i + 1) / n)));
    }
    return this.put('add', (x, y, z) => { let m = Infinity; for (const d of ds) { const v = d(x, y, z); if (v < m) m = v; } return m; }, o);
  }

  /** Any shape with a distance, inside the box `lo`..`hi`. */
  shape(d: Dist, lo: V3, hi: V3, o: LumpOpts = {}): this {
    this.grow(...lo, 0); this.grow(...hi, 0);
    return this.put('add', d, o);
  }

  /** Press a ball-shaped dent. */
  dent(p: V3, r: V3 | number, o: LumpOpts = {}): this { return this.put('cut', Sculpt.ellD(p, typeof r === 'number' ? [r, r, r] : r, o.rot), o); }
  /** Score a line with a tool. */
  score(a: V3, b: V3, r: number, o: LumpOpts = {}): this { return this.put('cut', Sculpt.rollD(a, b, r, r), { k: 0.008, ...o }); }
  /** Take away any shape. */
  cut(d: Dist, o: LumpOpts = {}): this { return this.put('cut', d, o); }
  /** Rub in some colour, no shape: fades out over `k` round the ball. */
  rub(p: V3, r: V3 | number, c: V3, k = 0.04): this { return this.put('paint', Sculpt.ellD(p, typeof r === 'number' ? [r, r, r] : r), { c, k }); }
  /** Unevenness over the whole surface (m, added to the distance): combed hair, folds, thumbed clay. */
  comb(f: Dist): this { this.ripple = f; return this; }

  dist(x: number, y: number, z: number): number {
    let d = 1e3;
    for (const l of this.lumps) {
      if (l.op === 'paint') continue;
      const e = l.d(x, y, z), k = l.k;
      if (l.op === 'add') { const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; }
      else { const h = Math.max(k - Math.abs(d + e), 0) / k; d = Math.max(d, -e) + h * h * k * 0.25; }
    }
    return this.ripple ? d + this.ripple(x, y, z) : d;
  }

  private tint(x: number, y: number, z: number, out: number[]): void {
    let d = 1e3, r = 1, g = 1, b = 1;
    for (const l of this.lumps) {
      const e = l.d(x, y, z), k = l.k;
      let t = 0;
      if (l.op === 'add') {
        const h = Math.max(k - Math.abs(d - e), 0) / k, m = h * h * 0.5;
        t = d < e ? m : 1 - m;
        d = Math.min(d, e) - h * h * k * 0.25;
        r += (l.c[0] - r) * t; g += (l.c[1] - g) * t; b += (l.c[2] - b) * t;
      } else if (l.op === 'cut') {
        const h = Math.max(k - Math.abs(d + e), 0) / k;
        d = Math.max(d, -e) + h * h * k * 0.25;
        t = l.c === WHITE ? 0 : clamp01(1 - e / k);
        r += (r * l.c[0] - r) * t; g += (g * l.c[1] - g) * t; b += (b * l.c[2] - b) * t;
      } else {
        t = clamp01(1 - e / k); t = t * t * (3 - 2 * t);
        r += (r * l.c[0] - r) * t; g += (g * l.c[1] - g) * t; b += (b * l.c[2] - b) * t;
      }
    }
    out[0] = r; out[1] = g; out[2] = b;
  }

  /**
   * The surface as a mesh, `cell` metres between points. Creases are shaded a
   * little darker (`crease` 0..1). `uv`: texture coordinates for a point;
   * `wrap`: u goes round and starts again at this value (the seam is cut).
   */
  mesh(cell: number, o: { crease?: number; uv?: (x: number, y: number, z: number) => [number, number]; wrap?: number } = {}): THREE.BufferGeometry {
    const pad = cell * 2.5;
    const x0 = this.lo[0] - pad, y0 = this.lo[1] - pad, z0 = this.lo[2] - pad;
    const nx = Math.ceil((this.hi[0] + pad - x0) / cell) + 1, ny = Math.ceil((this.hi[1] + pad - y0) / cell) + 1, nz = Math.ceil((this.hi[2] + pad - z0) / cell) + 1;
    const at = (i: number, j: number, k: number): number => i + nx * (j + ny * k);
    const D = new Float32Array(nx * ny * nz);
    // A block nowhere near the surface is one sum, not hundreds.
    const B = 6, far = B * cell * 1.9;
    for (let bk = 0; bk < nz; bk += B) for (let bj = 0; bj < ny; bj += B) for (let bi = 0; bi < nx; bi += B) {
      const mid = this.dist(x0 + (bi + B / 2) * cell, y0 + (bj + B / 2) * cell, z0 + (bk + B / 2) * cell);
      const skip = Math.abs(mid) > far;
      for (let k = bk; k < Math.min(nz, bk + B); k++) for (let j = bj; j < Math.min(ny, bj + B); j++) for (let i = bi; i < Math.min(nx, bi + B); i++) {
        D[at(i, j, k)] = skip ? mid : this.dist(x0 + i * cell, y0 + j * cell, z0 + k * cell);
      }
    }
    const idx = new Int32Array(nx * ny * nz).fill(-1);
    const pos: number[] = [];
    const off = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
    const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const c = at(i, j, k);
      let mask = 0;
      for (let q = 0; q < 8; q++) if (D[c + off[q]] < 0) mask |= 1 << q;
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (const [a, b] of E) {
        const da = D[c + off[a]], db = D[c + off[b]];
        if ((da < 0) === (db < 0)) continue;
        const t = da / (da - db);
        sx += (a & 1) + ((b & 1) - (a & 1)) * t;
        sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
        sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
        n++;
      }
      idx[c] = pos.length / 3;
      pos.push(x0 + (i + sx / n) * cell, y0 + (j + sy / n) * cell, z0 + (k + sz / n) * cell);
    }
    const tri: number[] = [];
    const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (flip) tri.push(a, c, b, a, d, c); else tri.push(a, b, c, a, c, d);
    };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const c = at(i, j, k), s = D[c] < 0;
      if (s !== D[c + 1] < 0) quad(idx[c - nx - nx * ny], idx[c - nx * ny], idx[c], idx[c - nx], !s);
      if (s !== D[c + nx] < 0) quad(idx[c - 1 - nx * ny], idx[c - 1], idx[c], idx[c - nx * ny], !s);
      if (s !== D[c + nx * ny] < 0) quad(idx[c - 1 - nx], idx[c - nx], idx[c], idx[c - 1], !s);
    }
    const N = pos.length / 3;
    const nor = new Float32Array(N * 3), col = new Float32Array(N * 3), uv = o.uv ? new Float32Array(N * 2) : null;
    const e = cell * 0.6, t3 = [1, 1, 1], crease = o.crease ?? 0.55;
    for (let q = 0; q < N; q++) {
      let x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2], gx = 0, gy = 1, gz = 0;
      for (let it = 0; it < 2; it++) {
        gx = this.dist(x + e, y, z) - this.dist(x - e, y, z);
        gy = this.dist(x, y + e, z) - this.dist(x, y - e, z);
        gz = this.dist(x, y, z + e) - this.dist(x, y, z - e);
        const l = Math.hypot(gx, gy, gz) || 1;
        gx /= l; gy /= l; gz /= l;
        if (it === 0) {
          // Settle onto the true surface (not far, or sharp edges fold over).
          const d = Math.max(-cell * 0.5, Math.min(cell * 0.5, this.dist(x, y, z)));
          x -= gx * d; y -= gy * d; z -= gz * d;
        }
      }
      pos[q * 3] = x; pos[q * 3 + 1] = y; pos[q * 3 + 2] = z;
      nor.set([gx, gy, gz], q * 3);
      this.tint(x, y, z, t3);
      const near = clamp01(this.dist(x + gx * 0.014, y + gy * 0.014, z + gz * 0.014) / 0.014), wide = clamp01(this.dist(x + gx * 0.05, y + gy * 0.05, z + gz * 0.05) / 0.05);
      const s = 1 - crease * (1 - near * 0.5 - wide * 0.5);
      // Dark in the creases, and warmer there: light goes some way into clay.
      col.set([t3[0] * Math.pow(s, 0.8), t3[1] * s, t3[2] * Math.pow(s, 1.1)], q * 3);
      if (uv) uv.set(o.uv!(x, y, z), q * 2);
    }
    const P = pos, NN = Array.from(nor), CC = Array.from(col), UV = uv ? Array.from(uv) : new Array<number>(N * 2).fill(0);
    if (uv && o.wrap) {
      // A triangle across the seam gets its own copies of the points on the far side.
      const twin = new Map<number, number>();
      for (let t = 0; t < tri.length; t += 3) {
        const us = [0, 1, 2].map((i) => UV[tri[t + i] * 2]), top = Math.max(...us);
        if (top - Math.min(...us) < o.wrap / 2) continue;
        for (let i = 0; i < 3; i++) {
          const v = tri[t + i];
          if (top - UV[v * 2] < o.wrap / 2) continue;
          let w = twin.get(v);
          if (w === undefined) {
            w = P.length / 3;
            for (let q = 0; q < 3; q++) { P.push(P[v * 3 + q]); NN.push(NN[v * 3 + q]); CC.push(CC[v * 3 + q]); }
            UV.push(UV[v * 2] + o.wrap, UV[v * 2 + 1]);
            twin.set(v, w);
          }
          tri[t + i] = w;
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(CC, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setIndex(tri);
    g.computeBoundingSphere();
    return g;
  }

  /** From `from` along `dir` (a unit vector) to the surface, or null if it misses. */
  hit(from: V3, dir: V3, far = 1): THREE.Vector3 | null {
    let t = 0;
    for (let i = 0; i < 90 && t < far; i++) {
      const d = this.dist(from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t);
      if (d < 4e-4) return new THREE.Vector3(from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t);
      t += d * 0.8;
    }
    return null;
  }

  /**
   * A strip of cloth wound once round the sculpt: a loop through `at`, square
   * to `axis`, `width` across, standing `off` clear with thickness `thick`.
   */
  band(at: V3, axis: V3, width: number, off: number, thick: number, repeatU = 1): THREE.BufferGeometry {
    const n = new THREE.Vector3(...axis).normalize();
    const u = new THREE.Vector3(0, 0, -1).addScaledVector(n, n.z).normalize(), v = new THREE.Vector3().crossVectors(n, u);
    const segs = 96, prof = [[-0.5, 0.15], [-0.46, 0.9], [-0.3, 1.1], [-0.05, 0.85], [0.2, 1.12], [0.44, 0.95], [0.5, 0.15], [0.45, -1], [-0.45, -1]];
    const R: number[][] = prof.map(() => []);
    const c = new THREE.Vector3(), d = new THREE.Vector3(), o = new THREE.Vector3();
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      d.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
      prof.forEach(([w], j) => {
        c.set(...at).addScaledVector(n, w * width);
        o.copy(c).addScaledVector(d, 0.6);
        const h = this.hit([o.x, o.y, o.z], [-d.x, -d.y, -d.z], 0.6);
        R[j].push(h ? h.distanceTo(c) : 0.05);
      });
    }
    // Cloth pulled tight bridges the hollows.
    for (const r of R) for (let k = 0; k < 14; k++) { const q = r.slice(); for (let i = 0; i < segs; i++) r[i] = Math.max(q[i], (q[(i + segs - 1) % segs] + q[(i + 1) % segs]) / 2); }
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], m = prof.length;
    let run = 0;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2, q = i % segs;
      d.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
      for (let j = 0; j <= m; j++) {
        const [w, h] = prof[j % m];
        c.set(...at).addScaledVector(n, w * width).addScaledVector(d, R[j % m][q] + off + h * thick * (1 + 0.25 * Math.sin(a * 5 + j)));
        pos.push(c.x, c.y, c.z);
        uv.push((run / width) * repeatU, w + 0.5);
      }
      run += (Math.PI * 2 * R[4][q]) / segs;
      if (i < segs) for (let j = 0; j < m; j++) { const k = i * (m + 1) + j, l = k + m + 1; idx.push(k, l, k + 1, k + 1, l, l + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array<number>(pos.length).fill(1), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
}
