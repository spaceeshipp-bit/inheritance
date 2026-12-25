// The claymation cast: Nana, and one cousin (whoever has the briefcase),
// sculpted (sculpt.ts), dressed, and jointed like real stop-motion puppets with
// knees and elbows. A puppet hangs on CharacterModel's own skeleton, so gait,
// ragdoll, gestures, gravy, the camera fade and Nana's bad eyes all still work:
// each frame CharacterModel moves its joints, then pose() bends the limbs to
// suit and acts the face.
//
// Body frame: origin at the hips, facing -Z, +X its right hand side.
import * as THREE from 'three';
import type { EmoteId } from '../../../../shared/emotes.js';
import type { CharSnap } from '../../../../shared/types.js';
import { Sculpt, lumpy, type V3 } from './sculpt.js';
import { ClayMaterial, type ReliefOpts } from './material.js';

export type PuppetKind = 'nana' | 'schemer';

const lin = (h: string): V3 => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const v3 = (p: V3): THREE.Vector3 => new THREE.Vector3(...p);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const step = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Which way round the body (0 at the front, + to its right, ±PI behind). */
const around = (x: number, z: number): number => Math.atan2(x, -z);

const ROSY: V3 = [1.04, 0.66, 0.6];
const FOLD: V3 = [0.86, 0.66, 0.62];

// ───────────────────────── cloth prints ─────────────────────────

const prints = new Map<string, THREE.CanvasTexture>();
function print(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, rnd: () => number) => void): THREE.CanvasTexture {
  let t = prints.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  let s = 11;
  draw(c.getContext('2d') as CanvasRenderingContext2D, () => { s = (s * 16807) % 2147483647; return s / 2147483647; });
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  prints.set(key, t);
  return t;
}

/** Nana's shawl: sprigs of blossom on dusty pink. */
const blossom = (): THREE.CanvasTexture => print('blossom', 512, 512, (g, r) => {
  g.fillStyle = '#d3728a'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,190,200' : '150,50,80'},0.10)`; g.beginPath(); g.arc(r() * 512, r() * 512, 20 + r() * 40, 0, 7); g.fill(); }
  const flower = (x: number, y: number, R: number, c: string, turn: number): void => {
    for (const [ox, oy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) {
      g.save(); g.translate(x + ox, y + oy); g.rotate(turn);
      g.fillStyle = '#7f9a5c';
      for (const a of [0.5, 2.6, 4.4]) { g.save(); g.rotate(a); g.beginPath(); g.ellipse(R * 1.5, 0, R * 0.65, R * 0.26, 0.2, 0, 7); g.fill(); g.restore(); }
      for (let i = 0; i < 5; i++) { g.save(); g.rotate((i / 5) * Math.PI * 2); g.fillStyle = c; g.beginPath(); g.ellipse(R * 0.62, 0, R * 0.5, R * 0.42, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(140,40,70,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(R * 0.2, 0); g.lineTo(R * 0.8, 0); g.stroke(); g.restore(); }
      g.fillStyle = '#f0c35a'; g.beginPath(); g.arc(0, 0, R * 0.26, 0, 7); g.fill();
      g.restore();
    }
  };
  const cs = ['#fbe3e2', '#f7b9c3', '#fdf1e4', '#f3a3b4'];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) flower(((i + (j % 2) * 0.5) * 128 + (r() - 0.5) * 30 + 512) % 512, j * 128 + 40 + (r() - 0.5) * 30, 27 + r() * 13, cs[(i + j * 3) % 4], r() * 6);
  for (let i = 0; i < 22; i++) flower(r() * 512, r() * 512, 8 + r() * 5, cs[i % 4], r() * 6);
});

/** Nana's dress: plum, with a paler plum sprig woven in and a band of embroidery at the hem (v = 0). */
const plum = (): THREE.CanvasTexture => print('plum', 512, 1024, (g, r) => {
  g.fillStyle = '#57264b'; g.fillRect(0, 0, 512, 1024);
  const sprig = (x: number, y: number, s: number, c: string): void => {
    g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = g.fillStyle = c; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 26); g.quadraticCurveTo(-6, 4, 0, -14); g.stroke();
    for (const [lx, ly, a] of [[-9, 10, -0.7], [9, 2, 0.7], [-8, -6, -0.6], [0, -20, 0]]) { g.save(); g.translate(lx, ly); g.rotate(a); g.beginPath(); g.ellipse(0, 0, 4.5, 10, 0, 0, 7); g.fill(); g.restore(); }
    g.restore();
  };
  for (let j = 0; j < 9; j++) for (let i = 0; i < 5; i++) sprig(((i + (j % 2) / 2) * 102.4 + 30) % 512, j * 90 + 40, 0.9, 'rgba(150,84,128,0.42)');
  // The hem.
  g.fillStyle = 'rgba(66,22,52,0.55)'; g.fillRect(0, 850, 512, 130);
  g.strokeStyle = 'rgba(196,130,170,0.75)'; g.lineWidth = 5;
  for (const y of [848, 982]) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  g.lineWidth = 6; g.beginPath();
  for (let x = 0; x <= 512; x += 4) g.lineTo(x, 915 + Math.sin((x / 128) * Math.PI * 2) * 26);
  g.stroke();
  for (let i = 0; i < 8; i++) {
    const x = i * 64 + 32, y = 915 + (i % 2 ? 24 : -24);
    for (let k = 0; k < 6; k++) { g.save(); g.translate(x, y); g.rotate((k / 6) * 6.283); g.fillStyle = 'rgba(214,150,186,0.85)'; g.beginPath(); g.ellipse(11, 0, 9, 6, 0, 0, 7); g.fill(); g.restore(); }
    g.fillStyle = '#e4b877'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill();
  }
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '20,0,20' : '255,200,235'},${r() * 0.05})`; g.fillRect(r() * 512, r() * 1024, 2, 5); }
});

/** A chalk stripe on navy: one repeat = one stripe across. */
const pinstripe = (): THREE.CanvasTexture => print('pinstripe', 128, 256, (g, r) => {
  g.fillStyle = '#28324c'; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '8,10,24' : '150,165,205'},${r() * 0.12})`; g.fillRect(r() * 128, r() * 256, 2, 6); }
  for (let y = 0; y < 256; y += 4) { g.fillStyle = `rgba(190,200,222,${0.42 + r() * 0.3})`; g.fillRect(60 + (r() - 0.5) * 2, y, 7, 5); }
});

// ───────────────────────── materials ─────────────────────────

const mats = new Map<string, ClayMaterial>();
function clayMat(key: string, p: THREE.MeshStandardMaterialParameters, o: ReliefOpts): ClayMaterial {
  let m = mats.get(key);
  if (!m) mats.set(key, (m = new ClayMaterial(p, o)));
  return m;
}
const M = {
  skin: (tone: string) => clayMat(`skin${tone}`, { color: tone, roughness: 0.58 }, { depth: 0.0016, tile: 0.34, soft: 0.35, glow: '#ff9c7a' }),
  hair: (c: string) => clayMat(`hair${c}`, { color: c, roughness: 0.62 }, { depth: 0.0014, tile: 0.3, soft: 0.3, glow: '#fff0dc' }),
  plain: (c: string, rough = 0.7) => clayMat(`plain${c}${rough}`, { color: c, roughness: rough }, { depth: 0.002, tile: 0.28, soft: 0.2 }),
  cloth: (c: string) => clayMat(`cloth${c}`, { color: c, roughness: 0.92 }, { relief: 'weave', depth: 0.0011, tile: 0.2, soft: 0.6, glow: '#ffe6e0' }),
  shawl: () => clayMat('shawl', { map: blossom(), roughness: 0.95, side: THREE.DoubleSide }, { relief: 'knit', depth: 0.0035, tile: 0.17, soft: 0.8, glow: '#ffd9dc' }),
  plum: () => clayMat('plum', { map: plum(), roughness: 0.86 }, { relief: 'weave', depth: 0.0014, tile: 0.2, soft: 0.7, glow: '#ffb7dc' }),
  suit: () => clayMat('suit', { map: pinstripe(), roughness: 0.9 }, { relief: 'weave', depth: 0.0013, tile: 0.18, soft: 0.6, glow: '#b8c8ff' }),
  gold: () => clayMat('gold', { color: '#e0ae4a', roughness: 0.3, metalness: 0.85, vertexColors: false }, { depth: 0.001, tile: 0.1 }),
  pearl: () => clayMat('pearl', { color: '#f3ebe0', roughness: 0.22, vertexColors: false }, { depth: 0.0005, tile: 0.1, soft: 0.4 }),
  eye: () => clayMat('eye', { color: '#fbf7ef', roughness: 0.16, vertexColors: false }, { depth: 0, tile: 1 }),
  iris: (c: string) => clayMat(`iris${c}`, { color: c, roughness: 0.14, vertexColors: false }, { depth: 0, tile: 1 }),
  polish: (c: string) => clayMat(`polish${c}`, { color: c, roughness: 0.3 }, { depth: 0.0015, tile: 0.2 }),
};
/** The cousin's colour with its pattern, on cloth. */
export function bandMaterial(color: string, map: THREE.Texture | null): THREE.Material {
  return clayMat(`band${color}${map?.uuid ?? ''}`, { color, map, roughness: 0.85 }, { relief: 'weave', depth: 0.0012, tile: 0.2, soft: 0.7 });
}

// ───────────────────────── geometry ─────────────────────────

const geos = new Map<string, THREE.BufferGeometry>();
/** Everything sculpted so far, by name (for scripts/bake-clay.ts to fire and pack). */
export const sculpted = (): ReadonlyMap<string, THREE.BufferGeometry> => geos;
/** Shapes already sculpted, from the pack (pack.ts), so that nobody waits while they are made. */
export function useSculpted(from: Iterable<[string, THREE.BufferGeometry]>): void { for (const [k, g] of from) geos.set(k, g); }
/** Sculpted once, used by every puppet that needs it. */
function geo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geos.get(key);
  if (!g) geos.set(key, (g = make()));
  return g;
}
const sculpts = new Map<string, Sculpt>();
function sculpt(key: string, make: (s: Sculpt) => void): Sculpt {
  let s = sculpts.get(key);
  if (!s) { s = new Sculpt(); make(s); sculpts.set(key, s); }
  return s;
}
/** Where the front of a head is, at this height and distance across. */
const front = (s: Sculpt, x: number, y: number): THREE.Vector3 => s.hit([x, y, -0.6], [0, 0, 1]) ?? new THREE.Vector3(x, y, -0.1);

/** The fingers and thumb of a right hand, hanging down from the wrist, palm to -X, thumb to -Z. */
type HandShape = 'rest' | 'flat' | 'grip' | 'point' | 'thumb';
function handGeo(shape: HandShape, side: 1 | -1, big: number, wrinkled: boolean): THREE.BufferGeometry {
  return geo(`hand-${shape}-${side}-${big}-${wrinkled}`, () => {
    const s = new Sculpt(), S = side, B = big;
    const P = (x: number, y: number, z: number): V3 => [x * S * B, y * B, z * B];
    s.ball(P(0, -0.045, 0), [0.021 * B, 0.044 * B, 0.037 * B]);
    s.roll(P(0, 0.02, 0), P(0, -0.02, 0), 0.023 * B, 0.024 * B, { k: 0.02 });
    // Curl: how far each joint bends towards the palm.
    const curl = shape === 'flat' ? 0.1 : shape === 'rest' ? 0.42 : 1.55;
    for (let i = 0; i < 4; i++) {
      const c = shape === 'point' && i === 0 ? 0.05 : curl + (shape === 'rest' ? i * 0.09 : 0);
      const z = -0.03 + i * 0.0198, len = [0.031, 0.035, 0.032, 0.026][i], fan = shape === 'flat' ? (i - 1.5) * 0.09 : (i - 1.5) * 0.04;
      let x = 0.002, y = -0.076, a = 0, zz = z;
      const pts: V3[] = [P(x, y, zz)];
      for (let j = 0; j < 3; j++) { a += c * (j === 0 ? 0.75 : 1); x -= Math.sin(a) * len * (1 - j * 0.12); y -= Math.cos(a) * len * (1 - j * 0.12); zz += fan * len; pts.push(P(x, y, zz)); }
      const r = [0.0118, 0.0124, 0.0118, 0.0105][i] * B;
      s.worm(pts, [r * 1.05, r * 1.06, r, r * 0.9], { k: 0.007 * B });
      s.rub(pts[3], 0.008 * B, [1.05, 0.8, 0.76], 0.02);
      // A nail.
      const tip = v3(pts[3]), back = new THREE.Vector3(Math.cos(a) * S, -Math.sin(a), 0);
      const nail = tip.addScaledVector(back, r * 0.78);
      s.ball([nail.x, nail.y, nail.z], [0.0055 * B, 0.0075 * B, 0.0065 * B], { k: 0.002, c: [1.12, 0.93, 0.9], rot: [0, 0, -a * S] });
    }
    const th: [V3, V3, V3] = shape === 'thumb' ? [P(-0.004, -0.03, -0.032), P(-0.006, -0.03, -0.07), P(-0.004, -0.022, -0.1)]
      : curl > 1 ? [P(-0.006, -0.028, -0.032), P(-0.028, -0.055, -0.047), P(-0.044, -0.078, -0.03)]
      : [P(-0.005, -0.022, -0.03), P(-0.016, -0.05, -0.056), P(-0.02, -0.084, -0.066)];
    s.worm(th, [0.0155 * B, 0.0145 * B, 0.0118 * B], { k: 0.016 * B });
    if (wrinkled) for (let i = 0; i < 3; i++) s.score(P(0.024, -0.03 - i * 0.012, -0.022), P(0.024, -0.034 - i * 0.012, 0.022), 0.0016, { c: FOLD });
    return s.mesh(0.0036, { crease: 0.6 });
  });
}

/** A limb of two halves with an elbow or knee at -`bend`, skinned to a pair of bones. */
class Limb {
  readonly g = new THREE.Group();
  readonly upper = new THREE.Bone();
  readonly lower = new THREE.Bone();
  readonly end = new THREE.Group();
  private x = new THREE.Vector3(); private y = new THREE.Vector3(); private z = new THREE.Vector3();
  private m = new THREE.Matrix4(); private d = new THREE.Vector3(); private e = new THREE.Vector3();
  constructor(readonly at: V3, readonly a: number, readonly b: number, parts: [THREE.BufferGeometry, THREE.Material][]) {
    this.g.position.set(...at);
    this.g.add(this.upper);
    this.upper.add(this.lower);
    this.lower.position.y = -a;
    this.lower.add(this.end);
    this.end.position.y = -b;
    this.g.updateMatrixWorld(true);
    const sk = new THREE.Skeleton([this.upper, this.lower]);
    for (const [geom, m] of parts) {
      if (!geom.attributes.skinIndex) {
        const p = geom.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
        for (let i = 0; i < p.count; i++) { const w = step(-a + 0.05, -a - 0.05, p.getY(i)); si[i * 4 + 1] = 1; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w; }
        geom.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
        geom.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      }
      const mesh = new THREE.SkinnedMesh(geom, m);
      mesh.frustumCulled = false;
      this.g.add(mesh);
      mesh.updateMatrixWorld(true);
      mesh.bind(sk);
    }
  }
  /** Reach for `to` (body frame) with the joint bending towards `pole`. */
  reach(to: THREE.Vector3, pole: V3): void {
    const { a, b, d, e, x, y, z, m } = this;
    d.set(to.x - this.at[0], to.y - this.at[1], to.z - this.at[2]);
    const L = Math.min(a + b - 0.002, Math.max(Math.abs(a - b) + 0.03, d.length()));
    d.normalize();
    e.set(...pole); e.addScaledVector(d, -e.dot(d));
    if (e.lengthSq() < 1e-5) e.set(0, 0, 1).addScaledVector(d, -d.z);
    e.normalize();
    const ca = (a * a + L * L - b * b) / (2 * a * L), A = Math.acos(Math.min(1, Math.max(-1, ca)));
    const cb = (a * a + b * b - L * L) / (2 * a * b), B = Math.PI - Math.acos(Math.min(1, Math.max(-1, cb)));
    // The upper half points along d, tipped A towards the pole; the lower tips back by B.
    y.copy(d).multiplyScalar(-Math.cos(A)).addScaledVector(e, -Math.sin(A));
    x.crossVectors(d, e).normalize();
    z.crossVectors(x, y);
    this.upper.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z));
    this.lower.rotation.set(-B, 0, 0);
  }
}

// ── Nana ──

const nanaHead = (): Sculpt => sculpt('nana-head', (s) => {
  s.ball([0, 0.265, 0.01], [0.172, 0.185, 0.172]);
  s.ball([0, 0.15, -0.045], [0.142, 0.1, 0.125], { k: 0.08 });
  for (const e of [-1, 1]) {
    s.ball([e * 0.083, 0.178, -0.105], [0.078, 0.07, 0.066], { k: 0.05, c: [1.02, 0.8, 0.76] });
    s.ball([e * 0.098, 0.112, -0.07], [0.055, 0.052, 0.062], { k: 0.05 }); // jowls
    s.dent([e * 0.066, 0.262, -0.176], [0.05, 0.043, 0.03], { k: 0.03 });
    s.worm([[e * 0.034, 0.226, -0.174], [e * 0.066, 0.213, -0.186], [e * 0.1, 0.226, -0.164]], [0.006, 0.0105, 0.006], { k: 0.016, c: [0.98, 0.8, 0.78] }); // bags
    s.ball([e * 0.172, 0.226, 0.012], [0.024, 0.05, 0.036], { k: 0.014, c: [1.02, 0.78, 0.72], rot: [0, e * 0.35, 0] });
    s.dent([e * 0.193, 0.232, -0.004], [0.013, 0.03, 0.019], { k: 0.012, c: FOLD });
    s.worm([[e * 0.041, 0.205, -0.2], [e * 0.066, 0.165, -0.196], [e * 0.074, 0.12, -0.166]], [0.001, 0.002, 0.001], { k: 0.001 });
    for (let i = 0; i < 3; i++) s.score([e * 0.128, 0.262 - i * 0.012, -0.124], [e * 0.152, 0.274 - i * 0.02, -0.092], 0.0018, { c: FOLD });
    s.score([e * 0.043, 0.207, -0.208], [e * 0.08, 0.13, -0.178], 0.0034, { c: FOLD, k: 0.012 });
    s.score([e * 0.05, 0.112, -0.17], [e * 0.062, 0.088, -0.15], 0.0024, { c: FOLD, k: 0.01 });
  }
  s.ball([0, 0.15, -0.142], [0.062, 0.042, 0.044], { k: 0.04 });
  s.ball([0, 0.092, -0.132], [0.044, 0.032, 0.034], { k: 0.03, c: [1.02, 0.88, 0.84] });
  s.roll([0, 0.272, -0.166], [0, 0.216, -0.2], 0.014, 0.021, { k: 0.026 });
  s.ball([0, 0.205, -0.21], [0.033, 0.029, 0.031], { k: 0.014, c: [1.04, 0.74, 0.68] });
  for (const e of [-1, 1]) { s.ball([e * 0.025, 0.198, -0.198], [0.0155, 0.015, 0.018], { k: 0.011, c: [1.04, 0.74, 0.68] }); s.dent([e * 0.013, 0.183, -0.216], [0.0066, 0.008, 0.009], { k: 0.005, c: [0.45, 0.2, 0.2] }); }
  for (let i = 0; i < 3; i++) { const y = 0.326 + i * 0.017, w = 0.058 - i * 0.008; for (const e of [-1, 1]) s.score([0, y + 0.004, -0.158 + i * 0.006], [e * w, y - 0.002, -0.146 + i * 0.006], 0.0018, { c: FOLD }); }
  s.roll([0, 0.09, 0.0], [0, -0.03, 0.01], 0.066, 0.075, { k: 0.05 });
  s.rub([-0.092, 0.182, -0.165], [0.03, 0.024, 0.02], ROSY, 0.045).rub([0.092, 0.182, -0.165], [0.03, 0.024, 0.02], ROSY, 0.045);
  s.comb((x, y, z) => lumpy(x * 34, y * 34, z * 34) * 0.0012);
});

const nanaHair = (): THREE.BufferGeometry => geo('nana-hair', () => {
  const s = new Sculpt();
  s.ball([0, 0.335, 0.04], [0.19, 0.155, 0.172]);
  for (const e of [-1, 1]) {
    s.ball([e * 0.146, 0.312, -0.005], [0.084, 0.108, 0.108], { k: 0.05 });
    s.ball([e * 0.155, 0.24, 0.05], [0.05, 0.07, 0.06], { k: 0.05 });
    s.worm([[0, 0.405, -0.145], [e * 0.09, 0.392, -0.138], [e * 0.16, 0.33, -0.085], [e * 0.178, 0.262, -0.04]], [0.036, 0.042, 0.044, 0.026], { k: 0.03 });
  }
  s.ball([0, 0.24, 0.1], [0.155, 0.125, 0.105], { k: 0.05 });
  s.dent([0, 0.245, -0.2], [0.135, 0.14, 0.13], { k: 0.012 });
  s.ball([0, 0.475, 0.045], [0.06, 0.05, 0.06], { k: 0.03 });
  s.comb((x, y, z) => {
    // Drawn up from the face and neck to the crown.
    const a = Math.atan2(x, -(z - 0.045)) + Math.sin(y * 26) * 0.09;
    return Math.sin(a * 27 + Math.sin(a * 5) * 2) * 0.0036 + Math.sin(a * 61 + y * 20) * 0.0011;
  });
  return s.mesh(0.0058, { crease: 0.75 });
});
const nanaBun = (): THREE.BufferGeometry => geo('nana-bun', () => {
  const s = new Sculpt();
  s.ball([0, 0.528, 0.05], [0.112, 0.082, 0.106]);
  s.comb((x, y, z) => { const a = Math.atan2(x, z - 0.05), r = Math.hypot(x, z - 0.05); return Math.sin(a * 2 + r * 95 + (y - 0.53) * 70) * 0.0055 + Math.sin(a * 5 + r * 190 + y * 130) * 0.0012; });
  return s.mesh(0.0056, { crease: 0.75 });
});

const bodice = (): Sculpt => sculpt('nana-bodice', (s) => {
  s.ball([0, 0.09, -0.005], [0.236, 0.17, 0.205]);
  s.ball([0, 0.27, -0.03], [0.218, 0.14, 0.18], { k: 0.08 });
  s.ball([0, 0.4, 0.012], [0.19, 0.11, 0.128], { k: 0.09 });
  s.score([0, 0.45, -0.17], [0, 0.03, -0.235], 0.004);
  s.comb((x, y, z) => Math.sin(y * 62 + Math.sin(around(x, z) * 3) * 1.8) * 0.0022 * step(0.2, 0.05, y));
});
const skirtR = (a: number, y: number): number => {
  const t = step(0.08, -0.5, y), drop = Math.min(1, Math.max(0, (0.08 - y) / 0.58));
  const fold = Math.sin(a * 9 + Math.sin(a * 2) * 1.1) * 0.5 + Math.sin(a * 14 + 1.3) * 0.28;
  return mix(0.205, 0.372, Math.pow(drop, 0.62)) + fold * 0.026 * t + (y < -0.455 ? 0.012 * step(-0.455, -0.49, y) : 0);
};
const skirtGeo = (): THREE.BufferGeometry => geo('nana-skirt', () => {
  const s = new Sculpt(), y0 = -0.535, y1 = 0.07;
  s.shape((x, y, z) => {
    const a = around(x, z), r = Math.hypot(x, z * 1.1), out = (r - skirtR(a, y)) * 0.8;
    const low = y0 + Math.sin(a * 4) * 0.004 - y, shell = Math.max(out, low, y - y1);
    return Math.max(shell, -Math.max(out + 0.03, y + 0.12)) - 0.006;
  }, [-0.43, y0 - 0.02, -0.4], [0.43, y1 + 0.02, 0.4]);
  return s.mesh(0.0088, { crease: 0.8, wrap: 3, uv: (x, y, z) => [((around(x, z) / (Math.PI * 2)) + 0.5) * 3, (y - y0) / 0.62] });
});

/** Nana's shawl: how low its edge hangs, going round. */
const shawlEdge = (a: number): number => {
  const b = Math.abs(a);
  return b < 1 ? mix(-0.02, 0.17, step(0.3, 1.0, b)) : mix(0.17, 0.0, step(1.9, Math.PI, b));
};
const shawlForm = (): Sculpt => sculpt('nana-shawl-form', (s) => {
  s.ball([0, 0.3, -0.01], [0.262, 0.2, 0.212]);
  s.ball([0, 0.12, -0.02], [0.268, 0.2, 0.236], { k: 0.09 });
  for (const e of [-1, 1]) s.ball([e * 0.2, 0.36, 0.005], [0.105, 0.12, 0.105], { k: 0.08 });
  s.ball([0, 0.46, 0.03], [0.135, 0.075, 0.115], { k: 0.07 });
  s.comb((x, y, z) => { const a = around(x, z); return (Math.sin(a * 11 + y * 13) * 0.5 + Math.sin(a * 7 - y * 21) * 0.5) * 0.0125 * step(0.48, 0.12, y); });
});
const shawlGeo = (): THREE.BufferGeometry => geo('nana-shawl', () => {
  const f = shawlForm(), s = new Sculpt();
  s.shape((x, y, z) => {
    const a = around(x, z), d = Math.abs(f.dist(x, y, z)) - 0.0085;
    const open = z < 0 ? 0.052 + Math.max(0, 0.42 - y) * 0.17 - Math.abs(x) : -1; // the gap down the front
    const neck = 0.075 - Math.hypot(x, z - 0.02); // room for her neck
    return Math.max(d, (shawlEdge(a) - y) * 0.8, open, y > 0.42 ? neck : -1) - 0.0035;
  }, [-0.33, -0.05, -0.28], [0.33, 0.55, 0.26]);
  return s.mesh(0.0068, { crease: 0.7, wrap: 4, uv: (x, y, z) => [(around(x, z) / (Math.PI * 2) + 0.5) * 4, y * 2.6] });
});
const fringeGeo = (): THREE.BufferGeometry => geo('nana-fringe', () => {
  const f = shawlForm(), s = new Sculpt();
  for (let i = 0; i < 74; i++) {
    const a = ((i + 0.5) / 74) * Math.PI * 2 - Math.PI, y = shawlEdge(a) + 0.006;
    if (Math.abs(a) < 0.62) continue;
    const dir: V3 = [Math.sin(a), 0, -Math.cos(a)], h = f.hit([dir[0] * 0.6, y, dir[2] * 0.6], [-dir[0], 0, -dir[2]], 0.6);
    if (!h || (h.z < 0 && Math.abs(h.x) < 0.052 + Math.max(0, 0.42 - y) * 0.17 + 0.004)) continue;
    const w = Math.sin(i * 2.4) * 0.008, l = 0.05 + Math.sin(i * 5.1) * 0.007;
    s.worm([[h.x, y, h.z], [h.x + dir[0] * 0.006 + w, y - l * 0.5, h.z + dir[2] * 0.006], [h.x + w * 0.4, y - l, h.z + w]], [0.0062, 0.0055, 0.0068], { k: 0.002 });
  }
  return s.mesh(0.0042, { crease: 0.4 });
});

// ── The schemer ──

const schemerHead = (): Sculpt => sculpt('schemer-head', (s) => {
  s.ball([0, 0.325, 0.02], [0.142, 0.15, 0.158]);
  s.ball([0, 0.2, -0.025], [0.12, 0.165, 0.128], { k: 0.07 });
  s.ball([0, 0.085, -0.055], [0.088, 0.062, 0.088], { k: 0.06 });
  s.ball([0, 0.052, -0.118], [0.04, 0.034, 0.035], { k: 0.03 });
  s.dent([0, 0.05, -0.156], [0.004, 0.017, 0.012], { k: 0.012 });
  for (const e of [-1, 1]) {
    s.ball([e * 0.084, 0.208, -0.098], [0.042, 0.034, 0.042], { k: 0.04, c: [1.02, 0.8, 0.74] });
    s.dent([e * 0.102, 0.135, -0.1], [0.03, 0.045, 0.034], { k: 0.04 });
    s.dent([e * 0.057, 0.283, -0.156], [0.043, 0.037, 0.028], { k: 0.028 });
    s.worm([[e * 0.024, 0.245, -0.146], [e * 0.057, 0.234, -0.157], [e * 0.09, 0.247, -0.137]], [0.005, 0.009, 0.005], { k: 0.014, c: [0.92, 0.74, 0.74] });
    s.ball([e * 0.146, 0.245, 0.02], [0.02, 0.062, 0.044], { k: 0.012, c: [1.02, 0.76, 0.7], rot: [0, e * 0.75, e * -0.12] });
    s.dent([e * 0.172, 0.25, -0.004], [0.012, 0.038, 0.022], { k: 0.012, c: FOLD, rot: [0, e * 0.5, 0] });
    s.score([e * 0.036, 0.186, -0.168], [e * 0.083, 0.11, -0.13], 0.0036, { c: FOLD, k: 0.014 });
  }
  s.ball([0, 0.128, -0.118], [0.066, 0.05, 0.04], { k: 0.04 });
  // The nose. Generations of money went into that nose.
  s.worm([[0, 0.3, -0.142], [0, 0.262, -0.18], [0, 0.215, -0.222], [0, 0.182, -0.236]], [0.017, 0.022, 0.024, 0.029], { k: 0.022, c: [1.02, 0.9, 0.86] });
  s.ball([0, 0.176, -0.238], [0.0305, 0.028, 0.032], { k: 0.012, c: [1.04, 0.74, 0.68] });
  for (const e of [-1, 1]) { s.ball([e * 0.027, 0.18, -0.21], [0.016, 0.017, 0.022], { k: 0.012, c: [1.03, 0.8, 0.74] }); s.dent([e * 0.014, 0.16, -0.228], [0.007, 0.01, 0.012], { k: 0.006, c: [0.4, 0.2, 0.2] }); }
  for (let i = 0; i < 2; i++) for (const e of [-1, 1]) s.score([0, 0.352 + i * 0.016, -0.137], [e * 0.045, 0.35 + i * 0.016, -0.128], 0.0016, { c: FOLD });
  s.roll([0, 0.06, 0.01], [0, -0.06, 0.02], 0.052, 0.058, { k: 0.05 });
  s.ball([0, 0.0, -0.04], [0.014, 0.016, 0.014], { k: 0.02 });
  // Blue about the chin, by teatime.
  s.rub([0, 0.07, -0.09], [0.075, 0.045, 0.06], [0.8, 0.84, 0.92], 0.05);
  s.comb((x, y, z) => lumpy(x * 34, y * 34, z * 34) * 0.0012);
});
const schemerHair = (): Sculpt => sculpt('schemer-hair', (s) => {
  s.ball([0, 0.36, 0.045], [0.153, 0.13, 0.155]);
  s.ball([0, 0.27, 0.105], [0.124, 0.12, 0.08], { k: 0.05 });
  for (const e of [-1, 1]) s.roll([e * 0.139, 0.31, -0.02], [e * 0.13, 0.225, -0.032], 0.021, 0.012, { k: 0.025 });
  s.dent([0, 0.262, -0.185], [0.14, 0.102, 0.13], { k: 0.012 });
  s.worm([[-0.12, 0.405, -0.075], [-0.06, 0.418, -0.122], [0.06, 0.418, -0.122], [0.12, 0.405, -0.075]], [0.026, 0.03, 0.03, 0.026], { k: 0.02 });
  // The quiff, swept over and lacquered.
  s.worm([[-0.105, 0.44, -0.065], [-0.05, 0.495, -0.115], [0.03, 0.5, -0.12], [0.1, 0.465, -0.07], [0.12, 0.42, 0.0]], [0.035, 0.05, 0.054, 0.045, 0.028], { k: 0.035 });
  s.worm([[-0.09, 0.47, 0.0], [0.0, 0.51, -0.02], [0.09, 0.475, 0.02]], [0.04, 0.052, 0.04], { k: 0.035 });
  s.comb((x, y, z) => Math.sin((z * 0.9 + y * 0.55 - x * 0.35) * 210 + Math.sin(x * 22) * 1.4) * 0.0032 * step(0.24, 0.34, y));
});

const jacketForm = (): Sculpt => sculpt('schemer-jacket-form', (s) => {
  s.ball([0, 0.09, 0], [0.158, 0.17, 0.118]);
  s.ball([0, 0.27, -0.008], [0.178, 0.16, 0.13], { k: 0.08 });
  s.roll([-0.142, 0.415, 0.012], [0.142, 0.415, 0.012], 0.066, 0.066, { k: 0.08 });
  s.ball([0, -0.02, 0.004], [0.178, 0.17, 0.142], { k: 0.07 });
  s.comb((x, y, z) => Math.sin(y * 48 + around(x, z) * 2 + Math.sin(x * 14) * 2) * 0.002 * step(0.24, 0.1, y) * step(-0.12, 0, y));
});
const jacketGeo = (): THREE.BufferGeometry => geo('schemer-jacket', () => {
  const f = jacketForm(), s = new Sculpt();
  s.shape((x, y, z) => {
    const d = f.dist(x, y, z);
    // Buttoned at the waist; open in a V above and cut away below; hollow under the hem.
    const vee = z < 0 ? Math.min((y - 0.17) * 0.3, 0.07) - Math.abs(x) : -1;
    const away = z < 0 ? (0.085 - y) * 0.42 - Math.abs(x) : -1;
    return Math.max(d, vee, away, -0.125 - y, y < -0.03 ? -(d + 0.018) : -1) - 0.004;
  }, [-0.23, -0.14, -0.17], [0.23, 0.5, 0.17]);
  for (const e of [-1, 1]) {
    // Lapels, turned back and pressed flat.
    const pts: V3[] = ([[0.012, 0.19], [0.05, 0.27], [0.082, 0.345], [0.077, 0.42], [0.06, 0.462]] as const).map(([x, y]) => { const h = front(f, e * (x + 0.013), y); return [h.x, h.y, h.z - 0.003]; });
    s.worm(pts, [0.008, 0.019, 0.026, 0.017, 0.011], { k: 0.004 });
    const n = front(f, e * 0.108, 0.352);
    s.score([n.x - e * 0.004, n.y - 0.004, n.z - 0.024], [n.x + e * 0.022, n.y + 0.012, n.z - 0.012], 0.0045);
  }
  s.ball([front(f, -0.1, 0.03).x, 0.03, front(f, -0.1, 0.03).z], [0.042, 0.011, 0.01], { k: 0.004 }).ball([0.1, 0.03, front(f, 0.1, 0.03).z], [0.042, 0.011, 0.01], { k: 0.004 });
  return s.mesh(0.0056, { crease: 0.7, wrap: 26, uv: (x, y, z) => [(around(x, z) / (Math.PI * 2) + 0.5) * 26, y * 3] });
});
/** Everything inside the jacket: shirt, collar, tie, waistcoat. */
const shirtGeo = (): THREE.BufferGeometry => geo('schemer-shirt', () => {
  const f = jacketForm(), s = new Sculpt(), white = lin('#efe8dc'), vest = lin('#3a3f38'), red = lin('#a81f2c'), redHi = lin('#c93642');
  s.shape((x, y, z) => f.dist(x, y, z) + 0.013, [-0.2, 0.0, -0.15], [0.2, 0.48, 0.15], { c: white });
  s.shape((x, y, z) => Math.max(f.dist(x, y, z) + 0.008, y - 0.25 - Math.abs(x) * 0.8, z), [-0.2, 0.0, -0.15], [0.2, 0.3, 0], { c: vest, k: 0.002 });
  s.dent([0, -0.1, 0], [0.3, 0.13, 0.3], { k: 0.01 });
  for (const e of [-1, 1]) s.worm([[e * 0.004, 0.452, -0.092], [e * 0.045, 0.478, -0.062], [e * 0.072, 0.488, 0.0], [e * 0.045, 0.49, 0.06], [0, 0.49, 0.078]], [0.015, 0.016, 0.014, 0.014, 0.014], { k: 0.003, c: white });
  const T = (x: number, y: number, o: number): V3 => { const h = front(f, x, y); return [h.x, h.y, h.z - o]; };
  s.ball([0, 0.438, -0.108], [0.021, 0.019, 0.017], { k: 0.003, c: redHi });
  s.worm([T(0, 0.42, -0.008), T(0.002, 0.36, -0.002), T(0, 0.3, 0.0), T(0, 0.24, -0.006)], [0.012, 0.02, 0.026, 0.02], { k: 0.003, c: red });
  return s.mesh(0.0052, { crease: 0.7 });
});

function trouserGeo(): THREE.BufferGeometry {
  return geo('schemer-leg', () => {
    const s = new Sculpt();
    s.roll([0, 0.03, 0], [0, -0.36, -0.006], 0.082, 0.064);
    s.roll([0, -0.36, -0.006], [0, -0.665, 0], 0.063, 0.057, { k: 0.02 });
    s.roll([0, -0.675, 0], [0, -0.7, 0], 0.063, 0.066, { k: 0.006 });
    s.dent([0, -0.775, 0], [0.1, 0.045, 0.1], { k: 0.006 });
    s.comb((x, y, z) => Math.sin(y * 74 + Math.sin(around(x, z) * 2) * 2.2) * (0.0028 * Math.exp(-(((y + 0.36) / 0.07) ** 2)) + 0.0036 * Math.exp(-(((y + 0.62) / 0.06) ** 2))));
    return s.mesh(0.0062, { crease: 0.6, wrap: 11, uv: (x, y, z) => [(around(x, z) / (Math.PI * 2) + 0.5) * 11, y * 3] });
  });
}
const shoeGeo = (key: string, len: number, color: string, heel: number): THREE.BufferGeometry => geo(`shoe-${key}`, () => {
  const s = new Sculpt(), c = lin(color), sole = lin('#1a1310');
  // The ankle is the origin; the floor is at -0.08.
  s.ball([0, -0.035, -len * 0.62], [0.052, 0.034, len * 0.42], { c });
  s.ball([0, -0.028, 0.0], [0.047, 0.047, 0.062], { c, k: 0.04 });
  s.ball([0, -0.02, -len * 0.98], [0.041, 0.03, 0.04], { c, k: 0.04 });
  s.shape((x, y, z) => Math.max(Math.hypot(x / 0.054, (z + len * 0.42) / (len * 0.86)) * 0.05 - 0.05, -0.08 - y, y + 0.064), [-0.06, -0.08, -len * 1.35], [0.06, -0.062, 0.08], { c: sole, k: 0.004 });
  s.shape((x, y, z) => Math.max(Math.hypot(x, z - 0.01) - 0.043, -0.08 - y, y + 0.08 - heel), [-0.05, -0.08, -0.04], [0.05, -0.05, 0.06], { c: sole, k: 0.004 });
  s.shape((_x, y) => Math.abs(y + 0.2) - 0.001, [0, -0.08, 0], [0, -0.08, 0]);
  for (let i = 0; i < 3; i++) s.roll([-0.02, 0.008 - i * 0.011, -len * 0.36 - i * 0.017], [0.02, 0.006 - i * 0.011, -len * 0.37 - i * 0.017], 0.0045, 0.0045, { c: sole, k: 0.003 });
  return s.mesh(0.0052, { crease: 0.6 });
});
function sleeveGeo(key: string, a: number, b: number, r0: number, r1: number, cuff: V3 | null, stripes: number): THREE.BufferGeometry {
  return geo(`sleeve-${key}`, () => {
    const s = new Sculpt();
    s.roll([0, 0, 0], [0, -a, 0.004], r0, (r0 + r1) / 2 + 0.002);
    s.roll([0, -a, 0.004], [0, -a - b + 0.03, 0], (r0 + r1) / 2 + 0.002, r1, { k: 0.02 });
    s.roll([0, -a - b + 0.042, 0], [0, -a - b + 0.022, 0], r1 * 1.02, r1 * 1.1, { k: 0.006 });
    s.dent([0, -a - b - 0.052, 0], [0.09, 0.034, 0.09], { k: 0.005 });
    if (cuff) s.roll([0, -a - b + 0.024, 0], [0, -a - b + 0.004, 0], r1 * 0.84, r1 * 0.86, { k: 0.002, c: cuff });
    s.comb((x, y, z) => Math.sin(y * 92 + Math.sin(around(x, z) * 2 + 1) * 2.1) * (0.003 * Math.exp(-(((y + a) / 0.055) ** 2)) + 0.0012));
    return s.mesh(0.0054, { crease: 0.6, wrap: stripes, uv: (x, y, z) => [(around(x, z) / (Math.PI * 2) + 0.5) * stripes, y * 3] });
  });
}

/** Lips along the front of a face: through `pts` (x, y), standing `out` proud of it. */
function along(s: Sculpt, pts: readonly (readonly [number, number])[], out: number): V3[] {
  return pts.map(([x, y]) => { const h = front(s, x, y); return [h.x, h.y, h.z - out]; });
}
type Mouth = 'rest' | 'grin' | 'kiss' | 'open' | 'cross';

function mouths(kind: PuppetKind): Record<Mouth, THREE.BufferGeometry> {
  const f = kind === 'nana' ? nanaHead() : schemerHead();
  const lip: V3 = lin(kind === 'nana' ? '#c23f52' : '#b5665c'), dark: V3 = lin('#3a0d12'), ivory: V3 = lin(kind === 'nana' ? '#f6efe0' : '#f4ecd8'), tongue: V3 = lin('#c4545c');
  const y = kind === 'nana' ? 0.146 : 0.116, W = kind === 'nana' ? 0.044 : 0.066;
  const make = (key: string, fn: (s: Sculpt) => void): THREE.BufferGeometry => geo(`mouth-${kind}-${key}`, () => { const s = new Sculpt(); fn(s); return s.mesh(0.0032, { crease: 0.55 }); });
  const smile = (up: number, tilt = 0): [number, number][] => [-1, -0.6, 0, 0.6, 1].map((t) => [t * W, y + up * t * t * 0.02 + tilt * t * 0.01]);
  const shift = (p: [number, number][], d: number): [number, number][] => p.map(([a, b], i) => [a * 0.96, b + d * [0, 0.8, 1, 0.8, 0][i]]);
  return {
    rest: make('rest', (s) => {
      const p = smile(kind === 'nana' ? 0.6 : 0.8, kind === 'nana' ? 0 : 0.5);
      s.worm(along(f, shift(p, 0.006), 0.001), [0.003, 0.006, 0.0055, 0.006, 0.003], { c: lip });
      s.worm(along(f, shift(p, -0.006), 0.002), [0.003, 0.0065, 0.008, 0.0065, 0.003], { c: lip, k: 0.002 });
    }),
    cross: make('cross', (s) => {
      const p = smile(-0.9);
      s.worm(along(f, shift(p, 0.004), 0.001), [0.003, 0.005, 0.0055, 0.005, 0.003], { c: lip });
      s.worm(along(f, shift(p, -0.006), 0.002), [0.003, 0.0055, 0.008, 0.0055, 0.003], { c: lip, k: 0.002 });
    }),
    grin: make('grin', (s) => {
      const p = smile(1.5, kind === 'nana' ? 0 : 0.45), fat = kind === 'nana' ? 0.012 : 0.0165;
      s.worm(along(f, shift(p, -0.008), -0.003), [0.003, fat, fat * 1.15, fat, 0.003], { c: dark });
      s.worm(along(f, shift(p, -0.004), 0.0), [0.002, fat * 0.84, fat * 0.98, fat * 0.84, 0.002], { c: ivory, k: 0.002 });
      for (let i = -3; i <= 3; i++) { const x = (i / 3.6) * W, h = front(f, x, y - 0.004); s.score([x, y + 0.03, h.z - fat - 0.001], [x, y - 0.045, h.z - fat - 0.001], 0.0011, { c: [0.6, 0.45, 0.35], k: 0.004 }); }
      s.worm(along(f, shift(p, fat * 0.95), 0.003), [0.004, 0.0052, 0.0055, 0.0052, 0.004], { c: lip, k: 0.002 });
      s.worm(along(f, shift(p, -fat * 1.75), 0.003), [0.004, 0.0055, 0.0068, 0.0055, 0.004], { c: lip, k: 0.002 });
    }),
    open: make('open', (s) => {
      const c = front(f, 0, y - 0.008), w = W * 0.72;
      s.ball([0, c.y, c.z + 0.004], [w, 0.026, 0.011], { c: dark });
      s.ball([0, c.y - 0.014, c.z + 0.0], [w * 0.62, 0.0115, 0.011], { c: tongue, k: 0.002 });
      s.ball([0, c.y + 0.016, c.z + 0.001], [w * 0.72, 0.0085, 0.0105], { c: ivory, k: 0.002 });
      const ring: V3[] = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; ring.push([Math.cos(a) * w, c.y + Math.sin(a) * 0.027, c.z + 0.001 + Math.abs(Math.cos(a)) * 0.008]); }
      s.worm(ring, [0.0055, 0.0052, 0.0055, 0.0068, 0.0055], { c: lip, k: 0.002 });
    }),
    kiss: make('kiss', (s) => {
      const c = front(f, 0, y);
      s.ball([0, c.y, c.z + 0.002], [0.021, 0.02, 0.013], { c: lip.map((q) => q * 0.9) as unknown as V3 });
      s.ball([0, c.y + 0.0085, c.z - 0.009], [0.0155, 0.009, 0.011], { c: lip, k: 0.005 });
      s.ball([0, c.y - 0.0085, c.z - 0.0085], [0.0145, 0.0095, 0.011], { c: lip, k: 0.004 });
      s.dent([0, c.y, c.z - 0.02], [0.0042, 0.0032, 0.008], { k: 0.004, c: [0.35, 0.2, 0.2] });
      for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + 0.3; s.score([Math.cos(a) * 0.006, c.y + Math.sin(a) * 0.006, c.z - 0.021], [Math.cos(a) * 0.018, c.y + Math.sin(a) * 0.016, c.z - 0.012], 0.0009, { k: 0.003 }); }
    }),
  };
}

// ───────────────────────── acting ─────────────────────────

interface Face { mouth: Mouth; lid: number; low: number; brow: number; tilt: number; lift: number; gx: number; gy: number }
/** What a face does with an emote: lids (1 wide .. 0 shut), brows up, brows crossed (+) or pleading (-), one brow up, and where it looks. */
function acting(kind: PuppetKind, e: EmoteId | null, t: number, c: CharSnap): Face {
  const n = kind === 'nana';
  const f: Face = n ? { mouth: 'rest', lid: 0.62, low: 0.75, brow: 0.2, tilt: -0.1, lift: 0, gx: 0, gy: 0 } : { mouth: 'rest', lid: 0.5, low: 0.8, brow: 0.1, tilt: 0.25, lift: 0.5, gx: 0, gy: 0 };
  switch (e) {
    case 'blow-kiss': return { ...f, mouth: t < 1.5 ? 'kiss' : 'grin', lid: 0.02, low: 0.3, brow: 0.6, tilt: -0.3 };
    case 'coffin-measure': return { ...f, mouth: 'grin', lid: 0.55, low: 0.55, brow: 0.35, tilt: 0.4, lift: 1, gx: t < 2.3 ? -0.45 : 0, gy: -0.1 };
    case 'heart-hands': return { ...f, mouth: 'grin', lid: 0.9, low: 0.6, brow: 0.8, tilt: -0.6, lift: 0 };
    case 'money-count': return { ...f, mouth: 'grin', lid: 0.55, low: 0.6, brow: 0.3, tilt: 0.2, gy: -0.5 };
    case 'crocodile-tears': return { ...f, mouth: 'open', lid: 0.3, low: 0.5, brow: 0.9, tilt: -1, lift: 0 };
    case 'raspberry': case 'charleston': case 'still-alive': return { ...f, mouth: 'open', lid: 0.85, low: 0.6, brow: 0.8, tilt: -0.1 };
    case 'cane-shake': case 'wag-finger': return { ...f, mouth: Math.sin(t * 14) > 0 ? 'open' : 'cross', lid: 0.6, low: 0.6, brow: -0.6, tilt: 1 };
    case 'watching-you': return { ...f, mouth: 'cross', lid: 0.42, low: 0.45, brow: -0.6, tilt: 1 };
    case 'our-secret': return { ...f, mouth: 'kiss', lid: 0.7, low: 0.6, brow: 0.7, gx: t < 0.8 ? Math.sin(t * 6) * 0.6 : 0 };
    case 'clutch-pearls': case 'fake-faint': return { ...f, mouth: 'open', lid: e === 'fake-faint' && t > 1 && t < 2.4 ? 0 : 1, low: 1, brow: 1.2, tilt: -0.8 };
    case null: break;
    default: return { ...f, mouth: 'grin', lid: 0.7, brow: 0.5 };
  }
  if (c.charge > 0 || c.plant > 0) return { ...f, mouth: 'grin', tilt: 0.8, lid: 0.5, brow: -0.2 };
  if (c.running) return { ...f, mouth: 'open', lid: 0.9, brow: 0.6, tilt: -0.2 };
  return f;
}

/** Where a hand goes, which way its fingers point and its palm faces (body frame), and what it is doing. */
interface Hand { p: V3; f?: V3; n?: V3; shape: HandShape }
/** Hands for the gestures these two were made for; the rest follow the old arms. */
function handsFor(kind: PuppetKind, e: EmoteId | null, t: number): { L?: Hand; R?: Hand; cane?: V3 } {
  if (kind === 'nana') {
    const cane: Hand = { p: [0.33, 0.14, -0.2], shape: 'grip', f: [0, -0.5, -1], n: [0, -1, 0.3] };
    switch (e) {
      case 'blow-kiss': {
        const k = step(0.75, 1.5, t);
        return { L: { p: [mix(-0.085, -0.2, k), mix(0.445, 0.5, k), mix(-0.3, -0.46, k)], f: [mix(0.35, -0.2, k), 1, mix(-0.12, -0.9, k)], n: [0.1, mix(0.1, 0.9, k), mix(1, -0.3, k)], shape: 'flat' }, R: cane };
      }
      case 'our-secret': return { L: { p: [-0.05, 0.47, -0.32], f: [0.2, 1, 0.05], n: [1, -0.2, 0.3], shape: 'point' }, R: cane };
      case 'clutch-pearls': return { L: { p: [-0.08, 0.37, -0.23], f: [1, 0.35, 0.1], n: [0, 0, 1], shape: 'flat' }, R: cane };
      case 'wag-finger': return { L: { p: [-0.2 + 0.05 * Math.sin(t * 28), 0.55, -0.36], f: [0.35 * Math.sin(t * 28), 1, -0.15], n: [0.2, 0, -1], shape: 'point' }, R: cane };
      case 'watching-you': return t < 1 ? { L: { p: [-0.07, 0.66, -0.3], f: [0, 0.8, 0.5], n: [0, -0.5, 1], shape: 'point' }, R: cane } : { R: { p: [0.2, 0.42, -0.5], shape: 'grip' }, cane: [-0.1, 0.05, -1] };
      case 'cane-shake': return { R: { p: [0.3 + 0.05 * Math.sin(t * 40), 0.78, -0.2], shape: 'grip' }, cane: [0.2 * Math.sin(t * 40) - 0.2, 1, -0.2] };
      case null: return { R: cane };
      default: return {};
    }
  }
  switch (e) {
    case 'coffin-measure':
      if (t < 1.3) return { L: { p: [-0.34, 0.32, -0.3], f: [0.3, -0.2, -1], n: [1, 0, 0.2], shape: 'grip' }, R: { p: [0.34, 0.36, -0.3], f: [-0.3, 0.1, -1], n: [-1, 0, 0.2], shape: 'grip' } };
      if (t < 2.3) return { L: { p: [-0.08, 0.0, -0.36], f: [0.5, -0.3, -1], n: [0.6, -1, 0], shape: 'grip' }, R: { p: [0.1, 0.62, -0.38], f: [-0.4, 0.5, -1], n: [-1, 0.2, 0], shape: 'grip' } };
      return { R: { p: [0.2, 0.36, -0.36], f: [-0.7, 0, -0.7], n: [-0.7, 0, 0.7], shape: 'thumb' } };
    case 'heart-hands': return { L: { p: [-0.1, 0.24, -0.26], f: [0.6, 0.9, -0.2], n: [0.8, -0.5, 0], shape: 'rest' }, R: { p: [0.1, 0.24, -0.26], f: [-0.6, 0.9, -0.2], n: [-0.8, -0.5, 0], shape: 'rest' } };
    case 'money-count': return { L: { p: [-0.07, 0.24, -0.3], f: [0.4, 0.1, -1], n: [0.4, 1, 0], shape: 'rest' }, R: { p: [0.09, 0.3 + 0.05 * Math.sin(t * 19), -0.32], f: [-0.7, -0.2, -0.7], n: [-0.4, -1, 0], shape: 'rest' } };
    case 'nose-thumb': return { L: { p: [-0.03, 0.62, -0.5], f: [0, 0.8, -0.6], n: [1, 0, 0], shape: 'flat' }, R: { p: [0.03, 0.68, -0.32], f: [0, 0.8, -0.6], n: [-1, 0, 0], shape: 'flat' } };
    default: return {};
  }
}

interface ArmRig { limb: Limb; hand: THREE.Group; shapes: Partial<Record<HandShape, THREE.Mesh>>; side: 1 | -1; p: THREE.Vector3; f: THREE.Vector3; n: THREE.Vector3 }
interface EyeRig { ball: THREE.Group; up: THREE.Object3D; low: THREE.Object3D; brow: THREE.Object3D; browAt: THREE.Vector3; side: 1 | -1 }

/** What CharacterModel hands over for each frame's pose. */
export interface PuppetFrame {
  c: CharSnap;
  dt: number;
  emote: EmoteId | null;
  emoteT: number;
  mouth: number;
  holding: boolean;
  /** Limp: the limbs go where the springs throw them. */
  limp: boolean;
  /** The old skeleton's joint angles, already sprung. */
  joints: Record<'armL' | 'armR' | 'legL' | 'legR', { rx: number; rz: number }>;
}

const DIMS = {
  nana: { hip: 0.62, neck: 0.455, shoulder: [0.205, 0.405] as const, arm: [0.215, 0.2] as const, hipX: 0.1, leg: [0.27, 0.27] as const, head: 1.28, big: 1.2 },
  schemer: { hip: 0.8, neck: 0.47, shoulder: [0.18, 0.415] as const, arm: [0.27, 0.255] as const, hipX: 0.085, leg: [0.36, 0.36] as const, head: 1.3, big: 1.14 },
};

export class ClayPuppet {
  /** Where this one's joints go. */
  static dims(kind: PuppetKind): (typeof DIMS)[PuppetKind] { return DIMS[kind]; }
  readonly dims: (typeof DIMS)[PuppetKind];
  /** Where to pour gravy. */
  readonly pour: { head: THREE.Object3D; body: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D };
  /** Hung on the head joint, sized so that things made for the old head (gravy, tongue, tears) fit this one. */
  readonly headFit = new THREE.Group();
  readonly hands: THREE.Object3D[] = [];
  readonly ash: THREE.Mesh[] = [];
  readonly bands: THREE.Mesh[] = [];
  specs: THREE.Object3D | null = null;
  private arms: ArmRig[] = [];
  private legs: { limb: Limb; foot: THREE.Group; side: 1 | -1 }[] = [];
  private eyes: EyeRig[] = [];
  private mouthOf = {} as Record<Mouth, THREE.Mesh>;
  private skirt: THREE.Object3D | null = null;
  private tails: { o: THREE.Object3D; a: number; v: number; rest: number }[] = [];
  private cane: THREE.Group | null = null;
  private caneDir = new THREE.Vector3(0, -1, 0);
  private face: Face | null = null;
  private blink = 2;
  private clock = 0;
  private yaw = 0;
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private n = new THREE.Vector3(); private q = new THREE.Quaternion(); private m = new THREE.Matrix4();

  private head = new THREE.Group();

  constructor(readonly kind: PuppetKind, private body: THREE.Object3D, neck: THREE.Object3D, band: THREE.Material | null) {
    this.dims = DIMS[kind];
    // Heads are big: it is where the acting is.
    this.head.scale.setScalar(this.dims.big);
    neck.add(this.head);
    this.head.add(this.headFit);
    this.headFit.scale.setScalar(this.dims.head);
    if (kind === 'nana') this.dressNana(); else this.dressSchemer(band!);
    const trunk = new THREE.Group();
    trunk.scale.set(kind === 'nana' ? 1.26 : 0.93, 0.9, kind === 'nana' ? 1.5 : 1.02);
    trunk.position.y = -0.02;
    body.add(trunk);
    this.pour = { head: this.headFit, body: trunk, armL: this.arms[0].limb.upper, armR: this.arms[1].limb.upper };
  }

  private add(to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, at: V3 = [0, 0, 0]): THREE.Mesh {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(...at);
    to.add(mesh);
    return mesh;
  }

  private dressNana(): void {
    const B = this.body, skin = M.skin('#eebc9a');
    this.add(B, geo('nana-bodice', () => bodice().mesh(0.0085, { crease: 0.6, wrap: 3, uv: (x, y, z) => [(around(x, z) / (Math.PI * 2) + 0.5) * 3, 0.3 + y] })), M.plum());
    this.skirt = this.add(B, skirtGeo(), M.plum());
    this.add(B, shawlGeo(), M.shawl());
    this.add(B, fringeGeo(), M.cloth('#f0a9b6'));
    // Her buttons, brooch and pearls.
    const f = bodice();
    this.add(B, geo('nana-buttons', () => { const s = new Sculpt(); for (let i = 0; i < 4; i++) { const h = front(f, 0, 0.29 - i * 0.062); s.ball([h.x, h.y, h.z - 0.002], [0.0125, 0.0125, 0.007]); s.dent([h.x, h.y, h.z - 0.012], [0.005, 0.005, 0.005], { k: 0.003 }); } return s.mesh(0.003); }), M.polish('#3d1530'));
    this.add(B, geo('nana-collar', () => { const s = new Sculpt(), c = lin('#f3e9dc'); for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, r = 0.098 + (i % 2) * 0.004; s.ball([Math.sin(a) * r, 0.468 - Math.max(0, Math.cos(a)) * 0.03, 0.008 - Math.cos(a) * r * 0.98], [0.0165, 0.009, 0.0165], { c, k: 0.006 }); } return s.mesh(0.0042); }), M.cloth('#ffffff'));
    this.add(B, geo('nana-brooch', () => {
      const s = new Sculpt(), h: V3 = [0, 0.395, -0.158], p = lin('#e0567c'), q = lin('#f58aa6');
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; s.ball([Math.cos(a) * 0.0195, h[1] + Math.sin(a) * 0.0195, h[2]], [0.0135, 0.0135, 0.008], { c: i % 2 ? p : q, k: 0.002 }); }
      s.ball([0, h[1], h[2] - 0.006], [0.0098, 0.0098, 0.008], { c: lin('#f2c14e'), k: 0.001 });
      for (const e of [-1, 1]) s.ball([e * 0.034, h[1] - 0.02, h[2] + 0.004], [0.017, 0.0075, 0.005], { c: lin('#6f8f52'), rot: [0, 0, e * -0.5], k: 0.001 });
      return s.mesh(0.0032);
    }), M.plain('#ffffff', 0.5));
    const pearl = geo('pearl', () => new THREE.SphereGeometry(0.0115, 14, 10));
    for (let i = 0; i < 25; i++) { const a = ((i + 0.5) / 25) * Math.PI * 2, d = Math.max(0, Math.cos(a)); this.add(B, pearl, M.pearl(), [Math.sin(a) * (0.092 + d * 0.004), 0.492 - d * d * 0.055, 0.008 - Math.cos(a) * (0.09 + d * 0.028)]); }
    this.makeHead(skin, nanaHead(), 'nana-head-skin', '#7b8fa8', 0.066, 0.263, 0.0395, '#c9ccd0');
    this.add(this.head, nanaHair(), M.hair('#c9ccd2'));
    this.add(this.head, nanaBun(), M.hair('#c9ccd2'));
    for (const e of [-1, 1] as const) {
      this.add(this.head, geo('nana-drop', () => { const s = new Sculpt(); s.ball([0, 0, 0], 0.0095).roll([0, -0.008, 0], [0, -0.026, 0], 0.004, 0.0085, { k: 0.006 }); return s.mesh(0.0026); }), M.gold(), [e * 0.19, 0.17, 0.004]);
      this.addArm(e, sleeveGeo('nana', 0.215, 0.2, 0.072, 0.047, lin('#f3e9dc').map((q) => q * 4) as unknown as V3, 1), M.plum(), skin, 1.04, true);
      this.addLeg(e, geo('nana-leg', () => { const s = new Sculpt(); s.roll([0, 0.02, 0], [0, -0.27, 0], 0.07, 0.052).roll([0, -0.27, 0], [0, -0.53, 0], 0.052, 0.038, { k: 0.02 }); s.comb((_x, y) => Math.sin(y * 150) * 0.0025 * step(-0.42, -0.5, y)); return s.mesh(0.0075); }), M.cloth('#8d7a80'), shoeGeo('nana', 0.105, '#4a2436', 0.024), M.polish('#ffffff'));
    }
    this.specs = this.makeSpecs();
    // The stick: black, a crook, a gold collar, a rubber foot.
    const cane = (this.cane = new THREE.Group());
    this.add(cane, geo('cane', () => { const s = new Sculpt(); s.roll([0, 0, 0], [0, -0.745, 0], 0.0135, 0.0105).worm([[0, 0, 0], [0, 0.034, -0.008], [0, 0.056, -0.04], [0, 0.048, -0.078], [0, 0.014, -0.092]], [0.0135, 0.0145, 0.015, 0.0145, 0.0135], { k: 0.004 }); s.comb((x, y, z) => lumpy(x * 60, y * 22, z * 60) * 0.0012); return s.mesh(0.0045); }), M.polish('#2a1c18'));
    this.add(cane, geo('cane-collar', () => new THREE.CylinderGeometry(0.0165, 0.0165, 0.024, 20)), M.gold(), [0, -0.05, 0]);
    this.add(cane, geo('cane-foot', () => new THREE.CylinderGeometry(0.0135, 0.018, 0.035, 16)), M.plain('#1c1a1a', 0.95), [0, -0.735, 0]);
    B.add(cane);
  }

  private dressSchemer(band: THREE.Material): void {
    const B = this.body, skin = M.skin('#e0a47c'), hair = '#4a2a19';
    this.add(B, jacketGeo(), M.suit());
    this.add(B, shirtGeo(), M.cloth('#ffffff'));
    this.add(B, geo('schemer-seat', () => { const s = new Sculpt(); s.ball([0, -0.02, 0.0], [0.142, 0.1, 0.105]); return s.mesh(0.008, { wrap: 22, uv: (x, y, z) => [(around(x, z) / (Math.PI * 2) + 0.5) * 22, y * 3] }); }), M.suit());
    const f = jacketForm();
    this.add(B, geo('schemer-buttons', () => { const s = new Sculpt(); for (const y of [0.155, 0.105]) { const h = front(f, 0.002, y); s.ball([h.x, h.y, h.z - 0.005], [0.0115, 0.0115, 0.007]); s.dent([h.x, h.y, h.z - 0.014], [0.0045, 0.0045, 0.005], { k: 0.003 }); } return s.mesh(0.003); }), M.polish('#6a4a2a'));
    this.add(B, geo('schemer-hanky', () => { const s = new Sculpt(), h = front(f, -0.112, 0.31); s.roll([h.x - 0.012, h.y, h.z - 0.001], [h.x - 0.016, h.y + 0.028, h.z - 0.002], 0.009, 0.0035).roll([h.x + 0.006, h.y, h.z - 0.003], [h.x + 0.012, h.y + 0.036, h.z - 0.004], 0.01, 0.003, { k: 0.004 }); s.score([h.x - 0.03, h.y - 0.008, h.z - 0.004], [h.x + 0.03, h.y - 0.008, h.z - 0.006], 0.004); return s.mesh(0.0032); }), M.cloth('#f4efe6'));
    // The sash: over his left shoulder, down to his right hip.
    this.bands.push(this.add(B, geo('schemer-sash', () => f.band([0, 0.2, 0], [0.72, 0.69, 0], 0.088, 0.008, 0.007)), band));
    // Band round the head, a knot behind one ear, tails.
    const skull = sculpt('schemer-skull', (s) => { const a = schemerHead(), b = schemerHair(); s.shape((x, y, z) => Math.min(a.dist(x, y, z), b.dist(x, y, z)), [-0.17, 0.2, -0.2], [0.17, 0.5, 0.2]); });
    this.makeHead(skin, schemerHead(), 'schemer-head-skin', '#5b6b35', 0.056, 0.283, 0.034, hair);
    this.add(this.head, geo('schemer-hair', () => schemerHair().mesh(0.0056, { crease: 0.75 })), M.hair(hair));
    this.bands.push(this.add(this.head, geo('schemer-headband', () => skull.band([0, 0.372, 0.02], [0, 1, 0.16], 0.056, 0.004, 0.006)), band));
    const knot = new THREE.Group();
    knot.position.set(0.158, 0.36, 0.05);
    this.head.add(knot);
    this.add(knot, geo('band-knot', () => { const s = new Sculpt(); s.ball([0, 0, 0], [0.024, 0.026, 0.024]); s.score([0.02, 0.03, -0.01], [0.024, -0.03, 0.01], 0.004); return s.mesh(0.004); }), band);
    for (const [i, rest] of [[0, 0.95], [1, 0.45]] as const) {
      const o = new THREE.Group();
      knot.add(o);
      this.add(o, geo(`band-tail-${i}`, () => {
        const s = new Sculpt();
        s.shape((x, y, z) => { const t = -y / 0.17, w = mix(0.012, 0.034, Math.min(1, t * 1.6)); return Math.max(Math.abs(x + Math.sin(t * 5 + i * 2) * 0.012 * t) - 0.0035, Math.abs(z) - w, -y - 0.17 + Math.abs(z) * (i ? 0.6 : -0.6), y) * 0.7 - 0.0015; }, [-0.03, -0.2, -0.045], [0.03, 0.01, 0.045]);
        return s.mesh(0.0045, { uv: (_x, y, z) => [y * 16, z * 14 + 0.5] });
      }), band);
      o.rotation.set(0.5 + i * 0.35, 0, rest);
      this.tails.push({ o, a: 0, v: 0, rest });
    }
    for (const e of [-1, 1] as const) {
      this.addArm(e, sleeveGeo('suit', 0.27, 0.255, 0.066, 0.05, lin('#f4efe6').map((q) => q * 16) as unknown as V3, 9), M.suit(), skin, 1.1, false);
      this.addLeg(e, trouserGeo(), M.suit(), shoeGeo('schemer', 0.15, '#2a1a14', 0.026), M.polish('#ffffff'));
    }
  }

  private makeHead(skin: THREE.Material, s: Sculpt, key: string, iris: string, ex: number, ey: number, r: number, browC: string): void {
    const H = this.head;
    this.add(H, geo(key, () => s.mesh(0.0052, { crease: 0.6 })), skin);
    const kind = this.kind;
    for (const e of [-1, 1] as const) {
      const at = front(s, e * ex, ey);
      const c: V3 = [at.x, at.y, at.z + r * 0.42];
      const socket = new THREE.Group();
      socket.position.set(...c);
      socket.rotation.y = e * -0.16;
      H.add(socket);
      const ball = new THREE.Group();
      socket.add(ball);
      this.add(ball, geo(`eye-${r}`, () => new THREE.SphereGeometry(r, 32, 24)), M.eye());
      const cap = (k: string, a: number, lift: number): THREE.BufferGeometry => geo(`eye-${k}-${r}`, () => new THREE.SphereGeometry(r * lift, 28, 10, 0, Math.PI * 2, 0, a).rotateX(-Math.PI / 2));
      this.add(ball, cap('ring', 0.5, 1.004), M.iris('#241a16'));
      this.add(ball, cap('iris', 0.45, 1.01), M.iris(iris));
      this.add(ball, cap('pupil', 0.24, 1.018), M.iris('#0c0908'));
      const glint = this.add(socket, geo(`eye-glint-${r}`, () => new THREE.SphereGeometry(r * 0.12, 10, 8)), GLINT);
      glint.position.set(-r * 0.27, r * 0.33, -r * 0.94);
      // Lids: half shells that turn on the eye's own centre, lashes on the upper.
      const lid = (up: boolean): THREE.Object3D => {
        const o = new THREE.Group();
        socket.add(o);
        this.add(o, geo(`lid-${kind}-${up}`, () => {
          const q = new Sculpt(), R = r * 1.13;
          q.shape((x, y, z) => Math.max(Math.abs(Math.hypot(x, y, z) - R) - r * 0.055, up ? -y : y) - r * 0.03, [-R * 1.1, up ? -0.01 : -R * 1.1, -R * 1.1], [R * 1.1, up ? R * 1.1 : 0.01, R * 1.1], { c: up ? (kind === 'nana' ? [0.98, 0.74, 0.76] : [0.88, 0.72, 0.7]) : [0.98, 0.82, 0.78] });
          return q.mesh(0.0036, { crease: 0 });
        }), skin);
        if (up) this.add(o, geo(`lash-${kind}`, () => {
          const q = new Sculpt(), R = r * 1.17, pts: V3[] = [];
          for (let i = 0; i <= 8; i++) { const a = (i / 8 - 0.5) * 2.3; pts.push([Math.sin(a) * R, 0.0005, -Math.cos(a) * R]); }
          q.worm(pts, [0.0012, 0.0028, 0.003, 0.0028, 0.0012]);
          if (kind === 'nana') for (const a of [0.75, 0.95, 1.15]) q.roll([Math.sin(a * e) * R, 0, -Math.cos(a) * R], [Math.sin(a * e) * R * 1.2, -0.003, -Math.cos(a) * R * 1.2], 0.0022, 0.0009, { k: 0.002 });
          return q.mesh(0.0021, { crease: 0 });
        }), M.plain('#2a1a16'));
        return o;
      };
      const up = lid(true), low = lid(false);
      const bAt = front(s, e * (ex + 0.004), ey + r * 1.5);
      const brow = new THREE.Group();
      brow.position.copy(bAt);
      H.add(brow);
      this.add(brow, geo(`brow-${kind}-${e}`, () => {
        const q = new Sculpt(), w = kind === 'nana' ? 0.034 : 0.044, k = kind === 'nana' ? 0.0075 : 0.0125;
        const pts: V3[] = [-1, -0.4, 0.3, 1].map((t, i) => { const h = front(s, e * (ex + 0.004 + t * w), ey + r * 1.5 + [-0.002, 0.007, 0.009, -0.004][i]); return [h.x - bAt.x, h.y - bAt.y, h.z - bAt.z - 0.002]; });
        q.worm(pts, [k * 0.8, k * 1.05, k * 0.9, k * 0.4]);
        q.comb((x, y) => Math.sin(x * 330 * e + y * 260) * 0.0006);
        return q.mesh(0.0028);
      }), M.hair(browC));
      this.eyes.push({ ball, up, low, brow, browAt: bAt.clone(), side: e });
    }
    const ms = mouths(kind), mm = M.plain('#ffffff', 0.42);
    for (const k of Object.keys(ms) as Mouth[]) { this.mouthOf[k] = this.add(H, ms[k], mm); this.mouthOf[k].visible = k === 'rest'; }
  }

  private makeSpecs(): THREE.Object3D {
    const g = new THREE.Group(), gold = M.gold(), y = 0.243, z = -0.232, R = 0.0465;
    for (const e of [-1, 1]) {
      const rim = this.add(g, geo('specs-rim', () => new THREE.TorusGeometry(R, 0.0039, 10, 40)), gold, [e * 0.061, y, z + 0.006]);
      rim.rotation.y = e * -0.2;
      this.add(g, geo(`specs-arm${e}`, () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.106, y + 0.01, z + 0.016], [0.15, y + 0.013, -0.13], [0.18, y + 0.006, -0.02], [0.183, y - 0.02, 0.03]].map(([a, b, c]) => new THREE.Vector3(a * e, b, c))), 20, 0.0034, 8)), gold);
      const lens = this.add(g, geo('specs-lens', () => new THREE.CircleGeometry(R, 32).rotateY(Math.PI)), LENS, [e * 0.061, y, z + 0.006]);
      lens.rotation.y = e * -0.2;
    }
    this.add(g, geo('specs-bridge', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.0165, y + 0.006, z], [0, y + 0.017, z - 0.006], [0.0165, y + 0.006, z]].map((p) => new THREE.Vector3(...p))), 12, 0.0036, 8)), gold);
    this.head.add(g);
    return g;
  }

  private addArm(e: 1 | -1, sleeve: THREE.BufferGeometry, cloth: THREE.Material, skin: THREE.Material, big: number, old: boolean): void {
    const D = this.dims;
    const limb = new Limb([e * D.shoulder[0], D.shoulder[1], 0.005], D.arm[0], D.arm[1], [[sleeve, cloth]]);
    this.body.add(limb.g);
    const hand = new THREE.Group(), shapes: ArmRig['shapes'] = {};
    limb.end.add(hand);
    for (const k of ['rest', 'flat', 'grip', 'point', 'thumb'] as const) {
      if (k === 'thumb' && old) continue;
      const m = this.add(hand, handGeo(k, e, big, old), skin);
      m.visible = k === 'rest';
      shapes[k] = m;
    }
    const mark = new THREE.Object3D();
    mark.position.y = -0.07;
    hand.add(mark);
    const i = e < 0 ? 0 : 1;
    this.hands[i] = mark;
    this.arms[i] = { limb, hand, shapes, side: e, p: new THREE.Vector3(e * 0.3, 0, -0.05), f: new THREE.Vector3(0, -1, 0), n: new THREE.Vector3(-e, 0, 0) };
  }

  private addLeg(e: 1 | -1, g: THREE.BufferGeometry, m: THREE.Material, shoe: THREE.BufferGeometry, sm: THREE.Material): void {
    const D = this.dims, i = e < 0 ? 0 : 1;
    const limb = new Limb([e * D.hipX, 0, 0], D.leg[0], D.leg[1], [[g, m]]);
    this.body.add(limb.g);
    const foot = new THREE.Group();
    limb.end.add(foot);
    this.add(foot, shoe, sm);
    // Grandpa, on someone's shoes.
    const ash = this.add(foot, shoe, M.plain('#aaa59d', 1));
    ash.scale.setScalar(1.05);
    ash.position.y = -0.002;
    ash.visible = false;
    this.ash[i] = ash;
    this.legs[i] = { limb, foot, side: e };
  }

  /** After the skeleton has moved: bend the limbs to it, and act. */
  pose(f: PuppetFrame): void {
    const { c, dt } = f, k = 1 - Math.exp(-dt * 13);
    this.clock += dt;
    const breath = Math.sin(this.clock * 1.7);
    const want = f.limp ? {} : handsFor(this.kind, f.emote, f.emoteT);
    const nana = this.kind === 'nana', D = this.dims, len = D.arm[0] + D.arm[1];
    const speed = Math.hypot(c.vel.x, c.vel.z);
    for (const A of this.arms) {
      const j = A.side < 0 ? f.joints.armL : f.joints.armR, [sx, sy, sz] = A.limb.at;
      // The old arm was a straight rod: point the same way, but with a bend in it.
      const cz = Math.cos(j.rz), dir = this.a.set(Math.sin(j.rz), -cz * Math.cos(j.rx), -cz * Math.sin(j.rx));
      let h = A.side < 0 ? want.L : want.R;
      const busy = f.holding || c.charge > 0 || c.plant > 0 || c.parchmentOpen;
      if (h && busy && !f.emote) h = undefined;
      const bend = f.limp ? 0.97 : f.holding ? 0.86 : 0.93;
      const to = this.b.set(sx + dir.x * len * bend, sy + dir.y * len * bend, sz + dir.z * len * bend);
      if (!f.limp && !h && to.y < 0.25) to.x += A.side * (nana ? 0.13 : 0.055); // clear of the hips
      if (f.holding && c.charge <= 0) to.set(A.side * 0.13, 0.2, -0.4);
      if (h) {
        to.set(...h.p);
        if (nana && !f.emote && A.side > 0) { to.z -= Math.sin(this.clock * 5) * 0.09 * Math.min(1, speed / 2); to.y += Math.max(0, Math.cos(this.clock * 5)) * 0.05 * Math.min(1, speed / 2); }
      }
      to.y += breath * 0.003;
      if (f.limp) A.p.copy(to); else A.p.lerp(to, k);
      A.limb.reach(A.p, h && h.p[1] > 0.3 ? [A.side * 0.8, -1, 0.35] : [A.side * 0.45, -0.25, 1]);
      // The hand: carried on along the forearm, unless it has something to show.
      this.q.copy(A.limb.upper.quaternion).multiply(A.limb.lower.quaternion);
      const fore = this.a.set(0, -1, 0).applyQuaternion(this.q);
      const fx = h?.f ? this.b.set(...h.f).normalize() : this.b.copy(fore);
      A.f.lerp(fx, k).normalize();
      A.n.lerp(h?.n ? this.n.set(...h.n) : this.n.set(-A.side, 0, 0.15), k).normalize();
      const y = this.a.copy(A.f).negate(), x = this.n.copy(A.n).multiplyScalar(-A.side);
      x.addScaledVector(y, -x.dot(y));
      if (x.lengthSq() < 1e-4) x.set(A.side, 0, 0).addScaledVector(y, -A.side * y.x);
      x.normalize();
      const z = this.b.crossVectors(x, y);
      A.hand.quaternion.copy(this.q.invert()).multiply(this.q2.setFromRotationMatrix(this.m.makeBasis(x, y, z)));
      const shape: HandShape = h?.shape ?? (nana && A.side > 0 ? 'grip' : busy ? 'grip' : 'rest');
      for (const s of Object.keys(A.shapes) as HandShape[]) A.shapes[s]!.visible = s === (A.shapes[shape] ? shape : 'grip');
    }
    this.poseLegs(f, speed);
    if (this.cane) {
      const A = this.arms[1], j = f.joints.armR;
      const d = want.cane ? this.a.set(...want.cane) : !f.limp && (want.R || j.rx < 0.9) ? this.a.set(0.02, -1, -0.03) : this.a.copy(A.f);
      this.caneDir.lerp(d.normalize(), f.limp ? 1 : k).normalize();
      this.b.copy(this.caneDir).negate();
      this.cane.quaternion.setFromUnitVectors(UP, this.b);
      // Gripped by the crook: the palm is over the top of it.
      this.a.set(0, -0.052, 0).applyQuaternion(A.hand.quaternion);
      this.cane.position.set(A.f.x * 0.052, A.f.y * 0.052, A.f.z * 0.052).add(A.p).addScaledVector(A.n, 0.024);
      this.a.set(0, 0.046, -0.042).applyQuaternion(this.cane.quaternion);
      this.cane.position.sub(this.a);
    }
    if (this.skirt) {
      const s = Math.sin(this.clock * 5) * Math.min(1, speed / 2.5);
      this.skirt.rotation.set(Math.min(0.12, speed * 0.02), 0, s * 0.05);
    }
    // The headband's tails lag behind the head.
    const turn = dt > 0 ? Math.atan2(Math.sin(c.yaw - this.yaw), Math.cos(c.yaw - this.yaw)) / dt : 0;
    this.yaw = c.yaw;
    this.tails.forEach((t, i) => {
      const aim = Math.min(0.9, speed * 0.16) + Math.max(-0.6, Math.min(0.6, turn * 0.08)) + Math.sin(this.clock * (2.1 + i) + i) * 0.05;
      const h = Math.min(dt, 0.03);
      t.v += ((aim - t.a) * 90 - t.v * 7) * h;
      t.a += t.v * h;
      t.o.rotation.z = t.rest + t.a * 0.5;
      t.o.rotation.x = 0.5 + i * 0.35 - t.a * 0.7;
    });
    this.act(f);
  }
  private q2 = new THREE.Quaternion();

  private poseLegs(f: PuppetFrame, speed: number): void {
    const D = this.dims, L = D.leg[0] + D.leg[1];
    // Planted feet carry on standing on the floor when the body leans or crouches.
    const lean = f.limp ? 0 : this.body.rotation.x;
    for (const g of this.legs) {
      const j = g.side < 0 ? f.joints.legL : f.joints.legR;
      const rx = j.rx - (f.emote === 'moon' ? 0 : lean);
      const lift = f.limp ? 0.03 : 0.004 + Math.max(0, -Math.sin(rx)) * 0.12 * Math.min(1, speed / 2) + Math.max(0, rx - 0.5) * 0.14;
      const l = Math.min(L * (1 - lift), !f.limp && !f.emote && f.c.sneaking ? L * 0.86 : L);
      this.a.set(g.side * D.hipX + Math.sin(j.rz) * l + g.side * 0.012, -Math.cos(rx) * Math.cos(j.rz) * l, -Math.sin(rx) * l);
      g.limb.reach(this.a, [g.side * 0.12, 0, -1]);
      // Feet stay flat unless the leg is off the ground.
      this.q.copy(g.limb.upper.quaternion).multiply(g.limb.lower.quaternion).invert();
      this.q2.setFromEuler(this.eu.set(f.limp ? 0.5 : -lean + Math.min(0, rx) * 0.8, g.side * -0.2, 0));
      g.foot.quaternion.copy(this.q).multiply(this.q2);
    }
  }
  private eu = new THREE.Euler(0, 0, 0, 'YXZ');

  private act(f: PuppetFrame): void {
    const w = acting(this.kind, f.emote, f.emoteT, f.c), k = 1 - Math.exp(-f.dt * 16);
    const g = (this.face ??= { ...w });
    for (const q of ['lid', 'low', 'brow', 'tilt', 'lift', 'gx', 'gy'] as const) g[q] += (w[q] - g[q]) * k;
    if (f.limp) g.lid += ((f.c.state === 'sleeping' || f.c.dead ? 0 : 1) - g.lid) * k;
    this.blink -= f.dt;
    if (this.blink < -0.13) this.blink = 1.6 + ((Math.sin(this.clock * 91.7) + 1) / 2) * 3.4;
    const open = this.blink < 0 ? 0 : g.lid;
    for (const e of this.eyes) {
      e.up.rotation.x = mix(-0.42, 0.92, open);
      e.low.rotation.x = -mix(-0.12, 0.95, Math.min(1, g.low));
      if (open < 0.1) e.low.rotation.x = Math.min(e.low.rotation.x, -0.5);
      e.ball.rotation.set(g.gy * 0.4, -g.gx * 0.5 + e.side * 0.16, 0);
      const one = e.side > 0 ? g.lift : -g.lift * 0.35;
      e.brow.position.set(e.browAt.x, e.browAt.y + (g.brow + one) * 0.0125, e.browAt.z);
      e.brow.rotation.z = e.side * g.tilt * 0.34;
    }
    const talk = f.mouth > 0.08 && w.mouth !== 'kiss', show: Mouth = talk ? 'open' : f.limp ? 'open' : w.mouth;
    for (const m of Object.keys(this.mouthOf) as Mouth[]) this.mouthOf[m].visible = m === show;
  }
}
const UP = new THREE.Vector3(0, 1, 0);
const GLINT = new THREE.MeshBasicMaterial({ color: '#ffffff' });
const LENS = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.1, roughness: 0.05, depthWrite: false });
