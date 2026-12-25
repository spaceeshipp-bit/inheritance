// The new cast (?look=cast) on the turntable: one sheet of pictures. Not a test: for looking at.
//   npx tsx tests/e2e/castshots.ts out.jpg "emote=blow-kiss&t=0.5&views=body" "walk=2" …   [--cell 480x560] [--cols 5]
import path from 'node:path';
import { createServer } from 'vite';
import { REPO, launchBrowser } from './lib.js';
const args = process.argv.slice(2), opt = (k: string, d: string): string => { const i = args.indexOf(`--${k}`); return i >= 0 ? args.splice(i, 2)[1] : d; };
const [w, h] = opt('cell', '480x560').split('x').map(Number), cols = Number(opt('cols', '5')), [out, ...shots] = args;
const vite = await createServer({ configFile: path.join(REPO, 'vite.config.ts'), root: path.join(REPO, 'client'), logLevel: 'error', optimizeDeps: { include: ['three', 'three/examples/jsm/loaders/GLTFLoader.js', 'three/examples/jsm/utils/SkeletonUtils.js', 'three/examples/jsm/environments/RoomEnvironment.js'] }, server: { port: 40000 + Math.floor(Math.random() * 9000), hmr: false } });
await vite.listen();
const browser = await launchBrowser(), url = vite.resolvedUrls!.local[0], pics: string[] = new Array(shots.length);
let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /\[cast\]|GL_INVALID/.test(m.text())) console.log(m.text().slice(0, 600)); });
  while (next < shots.length) {
    const i = next++;
    await page.goto(`${url}claystudio.html?look=cast&${shots[i].includes('views=') ? '' : 'views=body&'}${shots[i]}`);
    await page.waitForFunction(() => (window as unknown as { __done?: unknown }).__done, undefined, { timeout: 60_000 }).catch((e: Error) => console.log(shots[i], e.message));
    pics[i] = (await page.screenshot({ type: 'jpeg', quality: 92 })).toString('base64');
  }
}));
const sheet = await browser.newPage({ viewport: { width: w * Math.min(cols, shots.length), height: h * Math.ceil(shots.length / cols) } });
await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${Math.min(cols, shots.length)},${w}px)">${pics.map((p) => `<img style="display:block" src="data:image/jpeg;base64,${p}">`).join('')}`);
await sheet.screenshot({ path: out, type: 'jpeg', quality: 92 });
process.exit(0);
