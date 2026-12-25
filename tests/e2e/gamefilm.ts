// A film of a real match in the real client, for machines too slow to play it: the server's and the page's clocks
// are stopped, moved on a frame at a time, and each frame photographed with everything on the screen. The player's
// keys are pressed by a script (tests/e2e/gamefilm-player.js). Join the frames with ffmpeg.
//   npx tsx tests/e2e/gamefilm.ts <folder> [--size 1280x720] [--fps 24] [--from 0] [--to 30] [--seed 7] [--gfx high] [--dry]
import { fork } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO, buildClient, launchBrowser, sleep } from './lib.js';
const args = process.argv.slice(2), opt = (k: string, d: string): string => { const i = args.indexOf(`--${k}`); return i >= 0 ? args.splice(i, 2)[1] : d; };
const dry = args.includes('--dry'), [w, h] = opt('size', dry ? '240x136' : '1280x720').split('x').map(Number), fps = Number(opt('fps', '24')), from = Number(opt('from', '0')), to = Number(opt('to', '30')), seed = opt('seed', '7'), every = Number(opt('every', '1')), gfx = opt('gfx', dry ? 'low' : 'high'), look = opt('look', 'cast'), dir = args.find((a) => !a.startsWith('--'))!;
fs.mkdirSync(dir, { recursive: true });
const port = 40000 + Math.floor(Math.random() * 9000), client = await buildClient();
const server = fork(path.join(REPO, 'tests/e2e/gamefilm-server.ts'), { execArgv: ['--import', 'tsx'], env: { ...process.env, FILM_PORT: String(port), FILM_CLIENT: client, FILM_SEED: seed } });
await new Promise((r) => server.once('message', r));
const browser = await launchBrowser(), page = await browser.newPage({ viewport: { width: w, height: h } });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
page.on('console', (m) => { if (m.text().startsWith('[film]')) console.log(m.text()); });
await page.addInitScript({ content: `(() => {
  let now = 1000, id = 1e6; const jobs = new Map(), frames = new Map(), R = { raf: window.requestAnimationFrame.bind(window), int: window.setInterval.bind(window), offInt: window.clearInterval.bind(window), offT: window.clearTimeout.bind(window) };
  performance.now = () => now;
  const realTimeout = window.setTimeout.bind(window), W = window.WebSocket; window.__sent = 0; window.__got = 0;
  window.WebSocket = class extends W { constructor(...a) { super(...a); this.addEventListener('message', () => { window.__got++; }); } send(d) { window.__sent++; super.send(d); } };
  window.__heard = async (n) => { for (let i = 0; window.__got < n && i < 2000; i++) await new Promise((r) => realTimeout(r, 1)); };
  window.setTimeout = (fn, ms = 0, ...a) => { const k = id++; jobs.set(k, { fn: () => fn(...a), at: now + ms, every: 0 }); return k; };
  window.setInterval = (fn, ms = 0, ...a) => { const k = id++; jobs.set(k, { fn: () => fn(...a), at: now + ms, every: Math.max(1, ms) }); return k; };
  window.clearTimeout = window.clearInterval = (k) => { jobs.delete(k); };
  window.requestAnimationFrame = (fn) => { const k = id++; frames.set(k, fn); return k; };
  window.cancelAnimationFrame = (k) => { frames.delete(k); };
  Object.defineProperty(document, 'pointerLockElement', { get: () => window.__locked ? document.querySelector('canvas') : null });
  const moved = new WeakMap();
  window.__step = async (ms) => {
    const to = now + ms;
    for (;;) { let k = 0, n = null; for (const [i, j] of jobs) if (j.at <= to && (!n || j.at < n.at)) { n = j; k = i; } if (!n) break; now = Math.max(now, n.at); if (n.every) n.at += n.every; else jobs.delete(k); n.fn(); await null; }
    now = to;
    for (const a of document.getAnimations()) { if (!moved.has(a)) { moved.set(a, 0); a.pause(); } const t = moved.get(a) + ms; moved.set(a, t); const end = a.effect && a.effect.getComputedTiming().endTime; if (end !== undefined && t >= end) a.finish(); else a.currentTime = t; }
    const f = [...frames.values()]; frames.clear(); for (const g of f) g(now);
  };
})();` });
await page.addInitScript({ path: path.join(REPO, 'tests/e2e/gamefilm-player.js') });
await page.goto(`http://127.0.0.1:${port}/?look=${look}&gfx=${gfx}&coach=off`);
const tick = async (ms: number): Promise<void> => {
  const sent = await page.evaluate(async (x) => { const w = window as unknown as { __step: (n: number) => Promise<void>; __sent: number }; await w.__step(x); return w.__sent; }, ms);
  const back = await new Promise<number>((r) => { server.once('message', (n) => r(n as number)); server.send({ ms, from: sent }); });
  await page.evaluate((n) => (window as unknown as { __heard: (n: number) => Promise<void> }).__heard(n), back);
};
const began = Date.now(), say = (x: string): void => console.log(`${((Date.now() - began) / 1000).toFixed(1)}s ${x}`);
const until = async (js: string, ms = 100): Promise<void> => { for (let i = 0; i < 900; i++) { if (await page.evaluate(js)) return; await tick(ms); if (!ms) await sleep(50); } await page.screenshot({ path: path.join(dir, 'stuck.png') }); say(await page.evaluate('document.body.innerText.slice(0,600)')); throw new Error(`never: ${js}`); };
await until('!!window.__inh', 0); say('client up');
// (Nothing is drawn until there is a frame to keep.)
const draw = (on: boolean): Promise<unknown> => page.evaluate((x) => { const r = (window as unknown as { __inh: { renderer: { renderer: { render: unknown; __r?: unknown } } } }).__inh.renderer.renderer; r.__r ??= r.render; r.render = x ? r.__r : () => {}; }, on);
await draw(false);

await page.evaluate(`document.querySelector('input.text-in:not(.code)').value = 'Percy'; [...document.querySelectorAll('button')].find((b) => /Create a new room/.test(b.textContent)).click()`);
await until('!!window.__inh.state.lobby'); say('in the lobby');
await page.evaluate(`window.__inh.net.send({ t: 'lobby', willingGrandma: false, options: { map: 'manor', fillBots: true } }); window.__inh.net.send({ t: 'start' })`);
await until(`window.__inh.state.phase === 'visit'`);
const t0 = Date.now(), n = Math.round(to * fps); say('the visit begins');
for (let i = 0; i < n; i++) {
  const keep = !dry && i >= from * fps && i % every === 0;
  await draw(keep);
  await page.evaluate(([t, dt]) => (window as unknown as { __play: (t: number, dt: number) => void }).__play(t, dt), [i / fps, 1 / fps] as const);
  await tick(1000 / fps);
  if (keep) await page.screenshot({ path: path.join(dir, `${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 93, timeout: 90_000 });
}
console.log(n, 'frames,', Math.round((Date.now() - t0) / n), 'ms each');
server.kill(); await browser.close(); process.exit(0);
