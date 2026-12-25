// Paints the manor's ancestors for the claymation look (client/src/render/clay/portraits.webp):
//   npx tsx scripts/paint-portraits.ts [one key, to try it: writes nothing but the preview] [preview.png]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchBrowser } from '../tests/e2e/lib.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const only = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2] : '1', preview = process.argv[3];
const vite = await createServer({ configFile: path.join(ROOT, 'vite.config.ts'), server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await vite.listen();
const { port } = vite.httpServer!.address() as { port: number };
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1024, height: 1066 } });
page.on('pageerror', (e) => { if (e.message === 'sat') return; console.error(e); process.exitCode = 1; });
await page.goto(`http://127.0.0.1:${port}/claystudio.html?look=clay&portraits=${only}`);
await page.waitForFunction(() => (window as unknown as { __sheet?: unknown }).__sheet, undefined, { timeout: 170000 });
const save = async (type: string, file: string): Promise<void> => {
  const url = await page.evaluate((t) => (window as unknown as { __sheet: HTMLCanvasElement }).__sheet.toDataURL(t, 0.9), type);
  fs.writeFileSync(file, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  console.log(file, `${(fs.statSync(file).size / 1024).toFixed(0)} kB`);
};
if (preview) await save('image/png', preview);
if (only === '1') await save('image/webp', path.join(ROOT, 'client/src/render/clay/portraits.webp'));
await browser.close();
await vite.close();
process.exit();
