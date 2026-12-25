// Sculpts the clay cast and packs it for the game (client/src/render/clay/cast.bin):
//   npx tsx scripts/bake-clay.ts
// Run it after changing any shape in client/src/render/clay/puppet.ts. The
// sculpting happens in a headless browser (the puppets' cloth needs a canvas);
// here each part is then thinned out where it is flat, and packed (pack.ts).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier } from 'meshoptimizer';
import { createServer } from 'vite';
import { COLOUR_TOP, type PackedPart } from '../client/src/render/clay/pack.js';
import { launchBrowser } from '../tests/e2e/lib.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
interface Raw { k: string; position: string; normal: string; color: string | null; uv: string; index: string }
const f32 = (s: string): Float32Array => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const u32 = (s: string): Uint32Array => { const b = Buffer.from(s, 'base64'); return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

const vite = await createServer({ configFile: path.join(ROOT, 'vite.config.ts'), server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await vite.listen();
const { port } = vite.httpServer!.address() as { port: number };
const browser = await launchBrowser();
// One browser page each: they sculpt side by side.
const raws = (await Promise.all(['nana', 'schemer'].map(async (who) => {
  const page = await browser.newPage({ viewport: { width: 200, height: 200 } });
  page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
  await page.goto(`http://127.0.0.1:${port}/claystudio.html?look=clay&who=${who}&sculpt=1&views=body`);
  await page.waitForFunction(() => (window as unknown as { __done?: unknown }).__done, undefined, { timeout: 180000 });
  return page.evaluate(() => (window as unknown as { __export: () => Raw[] }).__export());
}))).flat();
await browser.close();
await vite.close();

await MeshoptSimplifier.ready;
const parts: PackedPart[] = [], blobs: Buffer[] = [];
let before = 0, after = 0;
for (const r of raws) {
  if (parts.some((p) => p.k === r.k)) continue;
  const P = f32(r.position), N = f32(r.normal), UV = f32(r.uv), I = u32(r.index), n0 = P.length / 3;
  const C = r.color ? f32(r.color) : new Float32Array(P.length).fill(1);
  // Thin it where that moves the surface less than a third of a millimetre and hardly turns or tints it.
  const attrs = new Float32Array(n0 * 6);
  for (let i = 0; i < n0; i++) { attrs.set(N.subarray(i * 3, i * 3 + 3), i * 6); attrs.set(C.subarray(i * 3, i * 3 + 3), i * 6 + 3); }
  const hand = r.k.startsWith('hand') || r.k.startsWith('mouth') || r.k.startsWith('lid') || r.k.startsWith('lash');
  const smooth = /^(eye|specs|pearl|cane-)/.test(r.k);
  const [thin] = smooth ? [I] : MeshoptSimplifier.simplifyWithAttributes(I, P, 3, attrs, 6, [0.0032, 0.0032, 0.0032, 0.004, 0.004, 0.004], null, 0, hand ? 0.0004 : 0.0006, ['ErrorAbsolute']);
  before += I.length / 3; after += thin.length / 3;
  // Keep only the points still used, in the order the triangles want them.
  const map = new Map<number, number>(), order: number[] = [], idx = new Uint32Array(thin.length);
  thin.forEach((v, i) => { let w = map.get(v); if (w === undefined) { w = order.length; map.set(v, w); order.push(v); } idx[i] = w; });
  const n = order.length, lo = [0, 1, 2].map((a) => Math.min(...order.map((v) => P[v * 3 + a]))), hi = [0, 1, 2].map((a) => order.reduce((m, v) => Math.max(m, P[v * 3 + a]), -Infinity));
  const uvLo = [0, 1].map((a) => order.reduce((m, v) => Math.min(m, UV[v * 2 + a]), Infinity)), uvHi = [0, 1].map((a) => order.reduce((m, v) => Math.max(m, UV[v * 2 + a]), -Infinity));
  const size = hi.map((h, a) => h - lo[a] || 1e-6), uvSize = uvHi.map((h, a) => h - uvLo[a] || 1e-6);
  const q = new Uint16Array(n * 4), t = new Uint16Array(n * 2), nn = new Int8Array(n * 4), cc = new Uint8Array(n * 4);
  order.forEach((v, i) => {
    for (let a = 0; a < 3; a++) {
      q[i * 4 + a] = Math.round(((P[v * 3 + a] - lo[a]) / size[a]) * 65535);
      nn[i * 4 + a] = Math.round(N[v * 3 + a] * 127);
      cc[i * 4 + a] = Math.round(Math.sqrt(Math.min(1, Math.max(0, C[v * 3 + a]) / COLOUR_TOP)) * 255);
    }
    for (let a = 0; a < 2; a++) t[i * 2 + a] = Math.round(((UV[v * 2 + a] - uvLo[a]) / uvSize[a]) * 65535);
  });
  parts.push({ k: r.k, n, tris: idx.length / 3, lo, size, uvLo, uvSize });
  for (const a of [q, t, nn, cc, idx]) blobs.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
}
const head = Buffer.from(JSON.stringify(parts)), len = Buffer.alloc(4);
len.writeUInt32LE(head.length);
const out = zlib.gzipSync(Buffer.concat([len, head, ...blobs]), { level: 9 });
fs.writeFileSync(path.join(ROOT, 'client/src/render/clay/cast.bin'), out);
console.log(`${parts.length} shapes, ${Math.round(before / 1000)}k triangles thinned to ${Math.round(after / 1000)}k, ${(out.length / 1024).toFixed(0)} kB`);
console.log(parts.sort((a, b) => b.tris - a.tris).slice(0, 12).map((p) => `${p.k} ${p.tris}`).join(', '));
process.exit();
