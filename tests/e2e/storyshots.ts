// Screenshots of the end of a match (Nana's diary, the front page, the
// figures, and the saved PNG), from real simulated matches played by bots.
//
//   npx tsx tests/e2e/storyshots.ts [--out DIR] [--map ID] [--cousins 4..7] [--seed N] [--full] [--size 1280x720] [--names a,b,c] [--calm]
//
// Not a test: for looking at. The pages show in the dev client's mock
// (client/src/dev/mockStory.ts), with the match's real results put in it.
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { Match } from '../../server/match.js';
import { MAP_IDS, type MapId } from '../../shared/map.js';
import { REPO, SHOTS, launchBrowser, sleep } from './lib.js';

const arg = (k: string): string | null => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] ?? '' : null; };
const out = path.resolve(arg('out') ?? path.join(SHOTS, 'story'));
const maps = (arg('map') ? [arg('map')] : MAP_IDS) as MapId[];
const [w, h] = (arg('size') ?? '1280x720').split('x').map(Number);
const NAMES = (arg('names') ?? 'Agatha,Barnaby,Clementine,Dudley,Euphemia,Ferdinand,Gertrude').split(',');
fs.mkdirSync(out, { recursive: true });

function play(map: MapId, cousins: number, seed: number, full: boolean): Match {
  const m = new Match({
    players: [{ id: 'nana', name: 'Nana Dot (bot)', isBot: true }, ...NAMES.slice(0, cousins).map((n, i) => ({ id: `c${i}`, name: `${n} (bot)`, isBot: true }))],
    grandmaId: 'nana', options: { fullMatch: full, fillBots: true, pushGrandma: false, map }, seed, send: () => {},
  });
  m.start();
  while (!m.results && m.time < 3000) m.step(1 / 30);
  return m;
}

const vite = await createServer({ configFile: path.join(REPO, 'vite.config.ts'), root: path.join(REPO, 'client'), logLevel: 'error', server: { port: 40000 + Math.floor(Math.random() * 9000), strictPort: false, hmr: false } });
await vite.listen();
const url = vite.resolvedUrls?.local[0] ?? '';
const browser = await launchBrowser();
try {
  for (const [i, map] of maps.entries()) {
    const n = Number(arg('cousins') ?? 4 + (i % 4)), seed = Number(arg('seed') ?? 11 + i);
    const m = play(map, n, seed, process.argv.includes('--full'));
    const given = { cousins: m.cousinInfo(), names: Object.fromEntries([...m.chars.values()].map((c) => [c.id, c.name])), grandmaId: 'nana', map, result: m.results };
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, acceptDownloads: true });
    await ctx.addInitScript({ content: `window.__name = window.__name || ((f) => f); window.__mockEvening = ${JSON.stringify(given)};${process.argv.includes('--calm') ? "localStorage.setItem('inheritance.settings', JSON.stringify({ reducedMotion: true }));" : ''}` });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
    await page.goto(`${url}?mock=cousin&phase=results&gfx=low`);
    const tag = path.join(out, `${map}-${n}-${seed}`);
    await page.waitForSelector('.diary', { timeout: 60_000 });
    await page.addStyleTag({ content: '.diary * { opacity: 1 !important; transition: none !important; }' });
    await sleep(1200);
    await page.screenshot({ path: `${tag}-diary.png` });
    await page.keyboard.press('ArrowRight');
    await sleep(900);
    await page.screenshot({ path: `${tag}-paper.png` });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('KeyS')]);
    await dl.saveAs(`${tag}-saved.png`);
    await page.keyboard.press('ArrowRight');
    await sleep(400);
    await page.screenshot({ path: `${tag}-figures.png` });
    console.log(tag, dl.suggestedFilename());
    await ctx.close();
  }
} finally {
  await browser.close();
  await vite.close();
}
