// A short film of the new cast's gestures, for looking at. Frames go to a folder; join them with ffmpeg.
//   npx tsx tests/e2e/castfilm.ts <folder> [--size 720x720] [--fps 24] [--angle -0.12] [--reel "walk,0,2,1.2;blow-kiss,0,2,0"]
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { REPO, launchBrowser } from './lib.js';
const args = process.argv.slice(2), opt = (k: string, d: string): string => { const i = args.indexOf(`--${k}`); return i >= 0 ? args.splice(i, 2)[1] : d; };
const [w, h] = opt('size', '720x720').split('x').map(Number), fps = Number(opt('fps', '24')), angle = Number(opt('angle', '-0.12')), only = opt('reel', ''), dir = args[0];
/** Emote (or none), from, to (s into it), walking speed. */
const REEL: [string | null, number, number, number][] = only ? only.split(';').map((r) => { const [e, a, b, v] = r.split(','); return [/^(walk|stand)$/.test(e) ? null : e, +a, +b, +v]; }) : [
  [null, 0, 1.6, 1.6], [null, 0, 0.6, 0], ['blow-kiss', 0, 2.4, 0], ['watching-you', 0, 2.6, 0], ['slow-clap', 0.1, 3.4, 0], ['two-fingers', 0, 2.3, 0], ['our-secret', 0, 2.5, 0],
  ['charleston', 0, 2.7, 0], ['the-twist', 0, 2.5, 0], ['still-alive', 0, 2.7, 0],
];
fs.mkdirSync(dir, { recursive: true });
const vite = await createServer({ configFile: path.join(REPO, 'vite.config.ts'), root: path.join(REPO, 'client'), logLevel: 'error', optimizeDeps: { include: ['three', 'three/examples/jsm/loaders/GLTFLoader.js', 'three/examples/jsm/utils/SkeletonUtils.js', 'three/examples/jsm/environments/RoomEnvironment.js'] }, server: { port: 40000 + Math.floor(Math.random() * 9000), hmr: false } });
await vite.listen();
const browser = await launchBrowser();
let n = 0;
const clips = REEL.map((c) => { const from = n; n += Math.round((c[2] - c[1]) * fps); return { c, from, count: n - from }; });
let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => console.log(e.message));
  while (next < clips.length) {
    const i = next++, { c: [e, t0, , speed], from, count } = clips[i];
    await page.goto(`${vite.resolvedUrls!.local[0]}claystudio.html?look=cast&views=front&settle=40`);
    await page.waitForFunction(() => (window as unknown as { __done?: unknown }).__done, undefined, { timeout: 60_000 });
    for (let k = 0; k < count; k++) {
      await page.evaluate(([e, t, dt, s, a]) => (window as unknown as { __film: (...a: unknown[]) => void }).__film(e, t, dt, s, a), [e, t0 + k / fps, 1 / fps, speed, angle] as const);
      const url = await page.evaluate(() => document.querySelector('canvas')!.toDataURL('image/jpeg', 0.93));
      fs.writeFileSync(path.join(dir, `${String(from + k).padStart(5, '0')}.jpg`), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    }
  }
}));
console.log(n, 'frames');
process.exit(0);
