// Makes the game's light copy of a model from Hyper3D: fewer triangles, four
// bones to a corner instead of twelve, small numbers, and WebP pictures.
//
//   npx tsx scripts/bake-cast.ts in.glb out.glb [--tris 26000] [--colour 2048] [--detail 1024] [--error 0.02]
//     --free-arms 0.13   sleeves this thick (model units) move with the arms, the side of the body does not
//     --plum 1           Nana's dress back to the plum it was drawn in (it comes out wine red)
//     --lining 1         and the pale cloth hidden under her arms and skirt dyed to match, for when she lifts them
//     --hollow 1         leave out everything near white (the glass of a pair of glasses)
//
// The originals live in the owner's Hyper3D account (docs/CAST.md has their ids).
import fs from 'node:fs';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { launchBrowser } from '../tests/e2e/lib.js';

const arg = (k: string, d: number): number => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? Number(process.argv[i + 1]) : d; };
const [src, dst] = process.argv.slice(2);

interface Accessor { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean }
interface Gltf {
  accessors: Accessor[]; bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[];
  materials: { pbrMetallicRoughness: { baseColorTexture?: { index: number }; metallicRoughnessTexture?: { index: number } }; normalTexture?: { index: number }; [k: string]: unknown }[];
  textures: { source: number }[]; images: { bufferView: number; mimeType: string }[]; skins?: { inverseBindMatrices: number; joints: number[] }[];
  nodes: unknown[]; scenes: unknown[]; scene?: number;
}
const file = fs.readFileSync(src), jsonLen = file.readUInt32LE(12);
const G = JSON.parse(file.subarray(20, 20 + jsonLen).toString()) as Gltf, bin = file.subarray(20 + jsonLen + 8);
const TYPE = { 5121: [1, 'readUInt8', 255], 5123: [2, 'readUInt16LE', 65535], 5125: [4, 'readUInt32LE', 1], 5126: [4, 'readFloatLE', 1] } as const;
const SIZE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function read(i: number): Float64Array {
  const a = G.accessors[i], v = G.bufferViews[a.bufferView], n = SIZE[a.type], [size, fn, max] = TYPE[a.componentType as 5126];
  const at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = v.byteStride ?? size * n, out = new Float64Array(a.count * n);
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = bin[fn](at + k * stride + c * size) / (a.normalized ? max : 1);
  return out;
}

if (G.meshes.length !== 1 || G.meshes[0].primitives.length !== 1) throw new Error('expected one mesh in one piece');
const prim = G.meshes[0].primitives[0], A = prim.attributes;
const pos = Float32Array.from(read(A.POSITION)), nor = read(A.NORMAL), uv = read(A.TEXCOORD_0), count = pos.length / 3;
let index = Uint32Array.from(read(prim.indices));
const before = index.length / 3;

/** Read a picture's colours, small, to judge triangles by. */
const browser = await launchBrowser(), page = await browser.newPage();
await page.evaluate('window.__name = (f) => f');
const urlOf = (tex: { index: number }): string => { const im = G.images[G.textures[tex.index].source], v = G.bufferViews[im.bufferView], at = v.byteOffset ?? 0; return `data:${im.mimeType};base64,${bin.subarray(at, at + v.byteLength).toString('base64')}`; };
if (arg('hollow', 0)) {
  const N = 512, px = await page.evaluate(async ([u, n]) => {
    const b = await createImageBitmap(await (await fetch(u as string)).blob(), { resizeWidth: n as number, resizeHeight: n as number }), c = document.createElement('canvas'); c.width = c.height = n as number;
    const g = c.getContext('2d')!; g.drawImage(b, 0, 0); return [...g.getImageData(0, 0, n as number, n as number).data];
  }, [urlOf(G.materials[prim.material].pbrMetallicRoughness.baseColorTexture!), N] as const);
  const keep: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const t = [index[i], index[i + 1], index[i + 2]], u = t.reduce((a, k) => a + uv[k * 2], 0) / 3, w = t.reduce((a, k) => a + uv[k * 2 + 1], 0) / 3;
    const o = (Math.min(N - 1, Math.floor(w * N)) * N + Math.min(N - 1, Math.floor(u * N))) * 4;
    if (Math.max(px[o], px[o + 1], px[o + 2]) - Math.min(px[o], px[o + 1], px[o + 2]) > 45 || px[o] < 150) keep.push(...t);
  }
  index = Uint32Array.from(keep);
}

// Fewer triangles, minding the shading and the seams.
await MeshoptSimplifier.ready;
const attrs = new Float32Array(count * 5);
for (let i = 0; i < count; i++) attrs.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]], i * 5);
const [slim, err] = MeshoptSimplifier.simplifyWithAttributes(index, pos, 3, attrs, 5, [0.4, 0.4, 0.4, 0.6, 0.6], null, Math.min(index.length, arg('tris', 26000) * 3), arg('error', 0.02));
index = slim as Uint32Array<ArrayBuffer>;
await MeshoptEncoder.ready;
const [remap, used] = MeshoptEncoder.reorderMesh(index, true, true); // (also renumbers `index`)

// The four strongest bones of each corner.
const J = [0, 1, 2].filter((s) => `JOINTS_${s}` in A).map((s) => [read(A[`JOINTS_${s}`]), read(A[`WEIGHTS_${s}`])]);
// The rig lets an arm drag the side of the body after it: keep the arm's pull to its own sleeve.
const sleeve = arg('free-arms', 0);
if (sleeve && J.length) {
  const nodes = G.nodes as { name?: string }[], joints = G.skins![0].joints, name = joints.map((j) => nodes[j].name ?? ''), ibm = read(G.skins![0].inverseBindMatrices);
  const where = (n: string): number[] => { const i = name.indexOf(n) * 16, M = [...ibm.slice(i, i + 16)], t = M.slice(12, 15), k = M[0] ** 2 + M[1] ** 2 + M[2] ** 2; return [0, 1, 2].map((c) => -(M[c * 4] * t[0] + M[c * 4 + 1] * t[1] + M[c * 4 + 2] * t[2]) / k); };
  const spine = name.indexOf('Spine1'), chest = name.indexOf('Spine2');
  for (const S of ['Left', 'Right']) {
    const P = [`${S}Arm`, `${S}ForeArm`, `${S}Hand`].map(where), mine = new Set(name.map((n, i) => (n.startsWith(S) && /Arm|Hand/.test(n) ? i : -1)));
    const off = (p: number[], a: number[], b: number[]): number => { const d = b.map((x, c) => x - a[c]), l = d.reduce((s, x) => s + x * x, 0), t = Math.max(0, Math.min(1, d.reduce((s, x, c) => s + x * (p[c] - a[c]), 0) / l)); return Math.hypot(...p.map((x, c) => x - a[c] - d[c] * t)); };
    for (let i = 0; i < count; i++) {
      const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      if (Math.abs(p[0]) > Math.abs(P[1][0]) + 0.06) continue; // past the elbow it can only be arm
      const far = Math.min(off(p, P[0], P[1]), off(p, P[1], P[2])), k = Math.max(0, Math.min(1, (far - sleeve) / 0.06)), low = p[1] < P[0][1] ? 1 : 0.35;
      if (k <= 0) continue;
      let freed = 0;
      for (const [j, w] of J) for (let c = 0; c < 4; c++) if (mine.has(j[i * 4 + c])) { const cut = w[i * 4 + c] * k * low; w[i * 4 + c] -= cut; freed += cut; }
      if (freed > 0) { // (the twelfth and weakest place is given up to the back)
        const [j, w] = J[J.length - 1]; let c = 0; for (let q = 1; q < 4; q++) if (w[i * 4 + q] < w[i * 4 + c]) c = q;
        j[i * 4 + c] = p[1] < 0 ? spine : chest; w[i * 4 + c] += freed;
      }
    }
  }
}
const stride = J.length ? 28 : 20, vb = Buffer.alloc(used * stride);
const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < count; i++) {
  const to = remap[i];
  if (to === undefined || to === 0xffffffff) continue;
  const o = to * stride;
  for (let c = 0; c < 3; c++) {
    const p = pos[i * 3 + c];
    vb.writeFloatLE(p, o + c * 4);
    lo[c] = Math.min(lo[c], p); hi[c] = Math.max(hi[c], p);
    vb.writeInt8(Math.round(Math.max(-1, Math.min(1, nor[i * 3 + c])) * 127), o + 12 + c);
  }
  for (let c = 0; c < 2; c++) vb.writeUInt16LE(Math.round(Math.max(0, Math.min(1, uv[i * 2 + c])) * 65535), o + 16 + c * 2);
  if (!J.length) continue;
  const all = J.flatMap(([j, w]) => [0, 1, 2, 3].map((k) => [j[i * 4 + k], w[i * 4 + k]])).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = all.reduce((s, x) => s + x[1], 0) || 1, q = all.map((x) => Math.floor((x[1] / sum) * 255));
  q[0] += 255 - q.reduce((s, x) => s + x, 0);
  all.forEach((x, k) => { vb.writeUInt8(q[k] ? x[0] : 0, o + 20 + k); vb.writeUInt8(q[k], o + 24 + k); });
}

// The pictures.
/** Corners (0..1 on the picture) of the triangles in the armpits and up the skirt. */
const lining: number[] = [];
if (arg('lining', 0)) {
  // Hidden: a ray straight out from it soon meets more of her. (Met on a coarse copy: quick enough by plain arithmetic.)
  const full = read(prim.indices), [coarse] = MeshoptSimplifier.simplify(Uint32Array.from(full), pos, 3, 2500 * 3, 0.05);
  const P = (i: number): [number, number, number] => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  const cross = (a: number[], b: number[]): number[] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: number[], b: number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const wall = Array.from({ length: coarse.length / 3 }, (_, i) => { const [a, b, c] = [0, 1, 2].map((k) => P(coarse[i * 3 + k])); return [a, b.map((x, k) => x - a[k]), c.map((x, k) => x - a[k])]; });
  const met = (o: number[], d: number[], far: number): boolean => wall.some(([a, e, f]) => {
    const h = cross(d, f), det = dot(e, h); if (Math.abs(det) < 1e-9) return false;
    const s = o.map((x, k) => x - a[k]), u = dot(s, h) / det; if (u < 0 || u > 1) return false;
    const q = cross(s, e), v = dot(d, q) / det; if (v < 0 || u + v > 1) return false;
    const t = dot(f, q) / det; return t > 0 && t < far;
  });
  const hidden = (t: number[], far: number): boolean => {
    const [a, b, c] = t.map(P), n = cross(b.map((x, k) => x - a[k]), c.map((x, k) => x - a[k])), l = Math.hypot(...n) || 1, m = a.map((x, k) => (x + b[k] + c[k]) / 3 + (n[k] / l) * 0.02);
    return met(m, n.map((x) => x / l), far);
  };
  // Up the skirt: well inside its widest, all the way round, height by height.
  const girth = new Map<string, number>(), at = (x: number, y: number, z: number): [string, number] => [`${Math.floor(y / 0.03)},${Math.floor(((Math.atan2(z, x) / Math.PI + 1) / 2) * 23.99)}`, Math.hypot(x, z)];
  for (let i = 0; i < count; i++) { const [x, y, z] = P(i); if (y < -0.3 && y > -0.8 && Math.abs(x) < 0.55) { const [k, r] = at(x, y, z); girth.set(k, Math.max(girth.get(k) ?? 0, r)); } }
  for (let i = 0; i < full.length; i += 3) {
    const t = [full[i], full[i + 1], full[i + 2]], [x, y, z] = [0, 1, 2].map((c) => t.reduce((a, k) => a + pos[k * 3 + c], 0) / 3);
    const armpit = Math.abs(x) > 0.2 && Math.abs(x) < 0.5 && y > -0.5 && y < 0.2 && Math.abs(z) < 0.24, skirt = y > -0.75 && y < -0.3 && Math.abs(x) < 0.47;
    if ((armpit && hidden(t, 0.35)) || (skirt && at(x, y, z)[1] < (girth.get(at(x, y, z)[0]) ?? 0) * 0.86)) for (const k of t) lining.push(uv[k * 2], uv[k * 2 + 1]);
  }
}
const m = G.materials[prim.material], pbr = m.pbrMetallicRoughness;
const shrink = async (tex: { index: number } | undefined, size: number, quality: number, plum = false): Promise<Buffer | null> => {
  if (!tex) return null;
  const out = await page.evaluate(async ([u, s, q, plum, lining]) => {
    const b = await createImageBitmap(await (await fetch(u as string)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: s as number, resizeHeight: s as number, resizeQuality: 'high' });
    const c = document.createElement('canvas'); c.width = c.height = s as number;
    const g = c.getContext('2d')!;
    g.drawImage(b, 0, 0);
    if (plum) {
      const im = g.getImageData(0, 0, s as number, s as number), d = im.data;
      const ramp = (a: number, b: number, x: number): number => Math.max(0, Math.min(1, (x - a) / (b - a)));
      for (let i = 0; i < d.length; i += 4) {
        const [r, v, l] = [d[i], d[i + 1], d[i + 2]];
        const k = ramp(12, 30, r - v) * ramp(112, 88, v) * ramp(-2, 10, l - v) * ramp(185, 160, r); // wine, not skin, lips, shawl or eyes
        d[i] = r * (1 - 0.36 * k); d[i + 1] = v * (1 - 0.3 * k); d[i + 2] = l * (1 - 0.12 * k);
      }
      g.putImageData(im, 0, 0);
      // Only where it is neither plum already nor the shawl's pink.
      const S = s as number, L = lining as number[], mask = document.createElement('canvas'); mask.width = mask.height = S;
      const h = mask.getContext('2d')!; h.fillStyle = h.strokeStyle = '#fff'; h.lineWidth = 3;
      for (let i = 0; i < L.length; i += 6) { h.beginPath(); h.moveTo(L[i] * S, L[i + 1] * S); h.lineTo(L[i + 2] * S, L[i + 3] * S); h.lineTo(L[i + 4] * S, L[i + 5] * S); h.closePath(); h.fill(); h.stroke(); }
      const on = h.getImageData(0, 0, S, S).data;
      for (let i = 0; i < d.length; i += 4) if (on[i + 3] > 100 && d[i + 1] > 50) { const k = 0.6 + 0.4 * (d[i] / 255); d[i] = 78 * k; d[i + 1] = 38 * k; d[i + 2] = 62 * k; }
      g.putImageData(im, 0, 0);
    }
    return c.toDataURL('image/webp', q as number);
  }, [urlOf(tex), size, quality, plum, plum ? lining : []] as const);
  return Buffer.from(out.slice(out.indexOf(',') + 1), 'base64');
};
const pics = [await shrink(pbr.baseColorTexture, arg('colour', 2048), 0.86, !!arg('plum', 0)), await shrink(m.normalTexture, arg('detail', 1024), 0.88), await shrink(pbr.metallicRoughnessTexture, arg('detail', 1024), 0.8)];
await browser.close();

// Out again, as one tidy file.
const chunks: Buffer[] = [], views: object[] = [], accessors: object[] = [];
let size = 0;
const add = (b: Buffer, extra: object = {}): number => { const pad = Buffer.alloc((4 - (b.length % 4)) % 4); views.push({ buffer: 0, byteOffset: size, byteLength: b.length, ...extra }); chunks.push(b, pad); size += b.length + pad.length; return views.length - 1; };
const v0 = add(vb, { byteStride: stride, target: 34962 });
const acc = (o: object): number => accessors.push(o) - 1;
const attributes: Record<string, number> = {
  POSITION: acc({ bufferView: v0, byteOffset: 0, componentType: 5126, count: used, type: 'VEC3', min: lo, max: hi }),
  NORMAL: acc({ bufferView: v0, byteOffset: 12, componentType: 5120, normalized: true, count: used, type: 'VEC3' }),
  TEXCOORD_0: acc({ bufferView: v0, byteOffset: 16, componentType: 5123, normalized: true, count: used, type: 'VEC2' }),
};
if (J.length) {
  attributes.JOINTS_0 = acc({ bufferView: v0, byteOffset: 20, componentType: 5121, count: used, type: 'VEC4' });
  attributes.WEIGHTS_0 = acc({ bufferView: v0, byteOffset: 24, componentType: 5121, normalized: true, count: used, type: 'VEC4' });
}
const ib = Buffer.from(used < 65536 ? Uint16Array.from(index).buffer : Uint32Array.from(index).buffer);
const indices = acc({ bufferView: add(ib, { target: 34963 }), componentType: used < 65536 ? 5123 : 5125, count: index.length, type: 'SCALAR' });
const skins = G.skins?.map((s) => ({ ...s, inverseBindMatrices: acc({ bufferView: add(Buffer.from(Float32Array.from(read(s.inverseBindMatrices)).buffer)), componentType: 5126, count: s.joints.length, type: 'MAT4' }) }));
const images: object[] = [], textures: object[] = [];
const tex = (b: Buffer | null): { index: number } | undefined => { if (!b) return undefined; images.push({ bufferView: add(b), mimeType: 'image/webp' }); textures.push({ extensions: { EXT_texture_webp: { source: images.length - 1 } } }); return { index: textures.length - 1 }; };
const [colour, normal, orm] = pics.map(tex);
const out = {
  asset: { version: '2.0', generator: 'inheritance bake-cast' }, extensionsUsed: ['EXT_texture_webp', 'KHR_mesh_quantization'], extensionsRequired: ['EXT_texture_webp', 'KHR_mesh_quantization'],
  scene: G.scene ?? 0, scenes: G.scenes, nodes: G.nodes, ...(skins ? { skins } : {}),
  meshes: [{ primitives: [{ attributes, indices, material: 0 }] }],
  materials: [{ pbrMetallicRoughness: { baseColorTexture: colour, metallicRoughnessTexture: orm }, normalTexture: normal }],
  textures, images, accessors, bufferViews: views, buffers: [{ byteLength: size }],
};
const js = Buffer.from(JSON.stringify(out)), jp = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]), body = Buffer.concat(chunks);
const head = Buffer.alloc(20), mid = Buffer.alloc(8);
head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + jp.length + body.length, 8); head.writeUInt32LE(jp.length, 12); head.write('JSON', 16);
mid.writeUInt32LE(body.length, 0); mid.write('BIN\0', 4, 'latin1');
fs.writeFileSync(dst, Buffer.concat([head, jp, mid, body]));
console.log(`${dst}: ${before} -> ${index.length / 3} triangles (off by ${(err * 100).toFixed(2)}%), ${used} corners, pictures ${pics.map((b) => Math.round((b?.length ?? 0) / 1024)).join('+')} kB, ${Math.round((28 + jp.length + body.length) / 1024)} kB in all`);
process.exit(0);
