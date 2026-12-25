// Runs at the end of `npm run build`: writes a Brotli (.br) and a gzip (.gz) copy
// next to every text file in dist/client, so the game server (server/index.ts)
// can send the small copy without spending any processor time while a match runs.
// A copy is only kept when it is smaller than its original. Source maps are left
// alone: they are not served in production.
//
//   node scripts/precompress.mjs [folder]     (default dist/client)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Keep in step with COMPRESSIBLE in server/index.ts (.map is served, when allowed, as it is). */
export const PRECOMPRESS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.wasm']);
/** Smaller files than this fit in one packet either way. */
const MIN_BYTES = 1024;

function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (e.isFile()) yield p;
  }
}

/** Write the copies for every file under `dir`. Returns what was done, for the build's last line and the tests. */
export function precompress(dir) {
  const out = { files: 0, raw: 0, br: 0, gz: 0 };
  for (const file of [...walk(dir)]) {
    if (!PRECOMPRESS.has(path.extname(file).toLowerCase())) continue;
    const data = fs.readFileSync(file);
    if (data.length < MIN_BYTES) continue;
    const br = zlib.brotliCompressSync(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: data.length } });
    const gz = zlib.gzipSync(data, { level: 9 });
    const keep = (ext, buf) => {
      if (buf.length < data.length) { fs.writeFileSync(file + ext, buf); return buf.length; }
      fs.rmSync(file + ext, { force: true });
      return data.length;
    };
    out.files++;
    out.raw += data.length;
    out.br += keep('.br', br);
    out.gz += keep('.gz', gz);
  }
  return out;
}

const isMain = !!process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dir = path.resolve(process.argv[2] ?? path.join(repo, 'dist/client'));
  if (!fs.existsSync(dir)) {
    console.error(`precompress: ${dir} does not exist (run the client build first)`);
    process.exit(1);
  }
  const r = precompress(dir);
  const kb = (n) => `${(n / 1024).toFixed(0)} kB`;
  console.log(`precompressed ${r.files} files: ${kb(r.raw)} as they are, ${kb(r.gz)} gzip, ${kb(r.br)} brotli`);
}
