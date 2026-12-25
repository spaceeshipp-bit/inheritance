// Photographs of the clay puppets for sculpting (dev only):
//   npx tsx tests/e2e/claystudio.ts out.png 'who=nana&emote=blow-kiss&views=body,face' [out2.png '…' …]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchBrowser } from './lib.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const a = process.argv.slice(2);
const vite = await createServer({ configFile: path.join(ROOT, 'vite.config.ts'), server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await vite.listen();
const addr = vite.httpServer!.address() as { port: number };
const browser = await launchBrowser();
await Promise.all(Array.from({ length: a.length / 2 }, async (_, i) => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 800 } });
  page.on('pageerror', (e) => console.log('page error', e.message, e.stack?.slice(0, 600)));
  page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 1500)); });
  await page.goto(`http://127.0.0.1:${addr.port}/claystudio.html?look=clay&${a[i * 2 + 1]}`);
  await page.waitForFunction(() => (window as unknown as { __done?: unknown }).__done, undefined, { timeout: 150000 });
  console.log(a[i * 2], JSON.stringify(await page.evaluate(() => (window as unknown as { __done: unknown }).__done)));
  await page.screenshot({ path: a[i * 2] });
}));
await browser.close();
await vite.close();
process.exit(0);
