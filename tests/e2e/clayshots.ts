// The claymation sample (?look=clay) in the real client, against the offline
// mock: the title, a cousin's game, Nana's, the Storm, the low preset, another
// house and what the look costs. Not a test: for looking at.
//
//   npx tsx tests/e2e/clayshots.ts [--only title,cousin,…] [--size 1280x720] [--plain] [--look clay|cast]
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { REPO, SHOTS, launchBrowser, sleep } from './lib.js';

const arg = (k: string): string | null => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] ?? '' : null; };
const [w, h] = (arg('size') ?? '1280x720').split('x').map(Number), plain = process.argv.includes('--plain');
const look = arg('look') ?? 'clay', out = path.join(SHOTS, look);
fs.mkdirSync(out, { recursive: true });
const VIEWS: Record<string, string> = {
  title: 'gfx=high', cousin: 'mock=cousin&phase=visit&gfx=high', nana: 'mock=grandma&phase=visit&gfx=high', low: 'mock=cousin&phase=visit&gfx=low',
  reading: 'mock=cousin&phase=reading&gfx=high', cruise: 'gfx=high', back: 'gfx=high', storm: 'mock=cousin&phase=visit&storm=1&gfx=medium',
};
const names = (arg('only') ?? Object.keys(VIEWS).join(',')).split(',');
const vite = await createServer({ configFile: path.join(REPO, 'vite.config.ts'), root: path.join(REPO, 'client'), logLevel: 'error', optimizeDeps: { include: ['three', 'three/examples/jsm/loaders/GLTFLoader.js', 'three/examples/jsm/utils/SkeletonUtils.js'] }, server: { port: 40000 + Math.floor(Math.random() * 9000), hmr: false } });
await vite.listen();
const url = vite.resolvedUrls?.local[0] ?? '', browser = await launchBrowser();
await Promise.all(names.map(async (n) => {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => console.log(n, 'PAGE ERROR', e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /GL_INVALID|\[clay\]|\[cast\]/.test(m.text())) console.log(n, m.text().slice(0, 300)); });
  await page.addInitScript({ content: 'window.__name = window.__name || ((f) => f);' });
  await page.goto(`${url}?${plain ? '' : `look=${look}&`}${VIEWS[n]}`);
  await page.waitForFunction(() => (window as unknown as { __inh?: unknown }).__inh, undefined, { timeout: 90_000 });
  await sleep(Number(arg('wait') ?? 12) * 1000);
  // To another house (no clay there yet) and, for 'back', home again.
  for (const m of n === 'cruise' ? ['cruise'] : n === 'back' ? ['cruise', 'manor'] : []) { await page.evaluate((id) => (window as unknown as { __inh: { renderer: { setMap: (x: string) => void } } }).__inh.renderer.setMap(id), m); await sleep(4000); }
  // What a frame costs, all passes together (r.info counts everything since the last reset).
  const info = await page.evaluate(async () => {
    const g = (window as unknown as { __inh: { renderer: { mapId: string; renderer: { info: { autoReset: boolean; reset: () => void; programs: unknown[]; render: { calls: number; triangles: number } } } } } }).__inh.renderer, i = g.renderer.info;
    const next = () => new Promise<number>((r) => requestAnimationFrame(r));
    await next(); i.autoReset = false; i.reset(); const t0 = await next(); i.reset(); const t1 = await next(); const cost = { calls: i.render.calls, kTris: Math.round(i.render.triangles / 1000) }; i.autoReset = true;
    return { map: g.mapId, programs: i.programs.length, ...cost, frameMs: Math.round(t1 - t0) };
  });
  await page.screenshot({ path: path.join(out, `${n}${plain ? '-plain' : ''}.png`), timeout: 90_000 });
  console.log(n, JSON.stringify(info));
  await page.close();
}));
await browser.close();
await vite.close();
process.exit(0);
