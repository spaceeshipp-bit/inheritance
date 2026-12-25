// Makes the game's light copies of the hall's drawn pictures (Higgsfield, 2K): materials evened out so that they
// repeat without a seam, and the oil paintings all on one sheet.
//
//   npx tsx scripts/bake-pictures.ts <folder of originals> client/src/render/cast/hall
//
// Originals: damask, wood, floor, marble, carpet, rug, window (.png) and port1..port4 (four paintings to each).
import fs from 'node:fs';
import path from 'node:path';
import { launchBrowser } from '../tests/e2e/lib.js';

const [src, dst] = process.argv.slice(2);
fs.mkdirSync(dst, { recursive: true });
const url = (n: string): string => `data:image/png;base64,${fs.readFileSync(path.join(src, `${n}.png`)).toString('base64')}`;
/** Patterns drawn bolder than the owner's picture has them: how much of the contrast is kept (the carpet's gold edges keep all of theirs). */
const QUIET: Record<string, number> = { damask: 0.42, carpet: 0.4 };
/** name: width, height, WebP quality, how much of the slow light and dark across it to take out (repeating ones), trim (share of each side). */
const MAPS: Record<string, [number, number, number, number, number]> = {
  damask: [1024, 1024, 0.86, 1, 0], wood: [1024, 1024, 0.84, 0.9, 0], floor: [2048, 2048, 0.86, 0, 0], marble: [1024, 1024, 0.84, 0.9, 0],
  carpet: [512, 512, 0.88, 0.7, 0], rug: [2048, 1536, 0.72, 0, 0.012], window: [1024, 820, 0.86, 0, 0.004],
};
const browser = await launchBrowser(), page = await browser.newPage();
await page.evaluate('window.__name = (f) => f');
const save = (n: string, data: string): void => { const b = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'); fs.writeFileSync(path.join(dst, `${n}.webp`), b); console.log(n, `${Math.round(b.length / 1024)} kB`); };
for (const [n, m] of Object.entries(MAPS)) {
  save(n, await page.evaluate(async ([u, [w, h, q, even, trim], quiet, edges]) => {
    const b = await createImageBitmap(await (await fetch(u)).blob()), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high';
    g.drawImage(b, b.width * trim, b.height * trim, b.width * (1 - trim * 2), b.height * (1 - trim * 2), 0, 0, w, h);
    if (even) {
      // The slow drift: a wide blur that wraps round the edges. Each corner of the grid is the mean of a wide square about it.
      const im = g.getImageData(0, 0, w, h), d = im.data, N = 8, lum = new Float64Array(N * N * 3), all = [0, 0, 0], sx = w / N, sy = h / N;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, k = (Math.floor(y / sy) * N + Math.floor(x / sx)) * 3; for (let ch = 0; ch < 3; ch++) { lum[k + ch] += d[i + ch] / (sx * sy); all[ch] += d[i + ch] / (w * h); } }
      const wide = new Float64Array(N * N * 3);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let ch = 0; ch < 3; ch++) { let s = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) s += lum[(((y + j - 2 + N) % N) * N + ((x + i - 2 + N) % N)) * 3 + ch]; wide[(y * N + x) * 3 + ch] = s / 16; }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const fx = x / sx, fy = y / sy, x0 = Math.floor(fx), y0 = Math.floor(fy), a = fx - x0, e = fy - y0, i = (y * w + x) * 4;
        for (let ch = 0; ch < 3; ch++) {
          const at = (p: number, r: number): number => wide[((r % N) * N + (p % N)) * 3 + ch];
          const v = (at(x0, y0) * (1 - a) + at(x0 + 1, y0) * a) * (1 - e) + (at(x0, y0 + 1) * (1 - a) + at(x0 + 1, y0 + 1) * a) * e;
          d[i + ch] *= 1 + (all[ch] / Math.max(v, 4) - 1) * even;
        }
      }
      g.putImageData(im, 0, 0);
      // And the last few points of each edge melted into the opposite one.
      const o = document.createElement('canvas'); o.width = w; o.height = h; const p = o.getContext('2d')!; p.drawImage(c, 0, 0);
      const M = Math.round(w / 64);
      for (let k = 0; k < M; k++) { g.globalAlpha = 0.5 * (1 - k / M); g.drawImage(o, w - 1 - k, 0, 1, h, k, 0, 1, h); g.drawImage(o, k, 0, 1, h, w - 1 - k, 0, 1, h); g.drawImage(o, 0, h - 1 - k, w, 1, 0, k, w, 1); g.drawImage(o, 0, k, w, 1, 0, h - 1 - k, w, 1); }
      g.globalAlpha = 1;
    }
    if (quiet < 1) {
      const im = g.getImageData(0, 0, w, h), d = im.data, mean = [0, 0, 0], a = edges ? Math.round(w * 0.125) : 0; let num = 0;
      for (let y = 0; y < h; y += 3) for (let x = a; x < w - a; x += 3) { const i = (y * w + x) * 4; num++; for (let ch = 0; ch < 3; ch++) mean[ch] += d[i + ch]; }
      for (let y = 0; y < h; y++) for (let x = a; x < w - a; x++) { const i = (y * w + x) * 4; for (let ch = 0; ch < 3; ch++) { const mid = mean[ch] / num; d[i + ch] = mid + (d[i + ch] - mid) * quiet; } }
      g.putImageData(im, 0, 0);
    }
    return c.toDataURL('image/webp', q);
  }, [url(n), m, QUIET[n] ?? 1, n === 'carpet'] as const));
}
// Four sheets of four become one of sixteen (each cell 512 × 512 whatever its shape: the frame stretches it back).
save('portraits', await page.evaluate(async (urls) => {
  const c = document.createElement('canvas'); c.width = c.height = 2048; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high';
  for (const [s, u] of urls.entries()) { const b = await createImageBitmap(await (await fetch(u)).blob()), W = b.width / 2, H = b.height / 2; for (let i = 0; i < 4; i++) g.drawImage(b, ((i % 2) + 0.014) * W, (Math.floor(i / 2) + 0.014) * H, W * 0.972, H * 0.972, i * 512, s * 512, 512, 512); }
  return c.toDataURL('image/webp', 0.86);
}, [1, 2, 3, 4].map((i) => url(`port${i}`))));
await browser.close();
