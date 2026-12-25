#!/usr/bin/env node
// A stand-in for cloudflared in tests/unit/share.test.ts: it opens no tunnel and
// talks to nobody. It prints what the real one prints (a trycloudflare.com address
// in a box on stderr) and then behaves as FAKE_CF_MODE says:
//   ok       stay up until killed (default)
//   drop     the first run exits after 600 ms, later runs stay up
//   nolink   exit 1 without ever printing an address
// FAKE_CF_DIR: a folder where it leaves its pid (pid-<n>) and counts its runs.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
if (args[0] === '--version') { console.log('cloudflared version 0.0.0-fake'); process.exit(0); }
const dir = process.env.FAKE_CF_DIR;
const mode = process.env.FAKE_CF_MODE ?? 'ok';
let run = 1;
if (dir) {
  const counter = path.join(dir, 'runs');
  run = (fs.existsSync(counter) ? Number(fs.readFileSync(counter, 'utf8')) : 0) + 1;
  fs.writeFileSync(counter, String(run));
  fs.writeFileSync(path.join(dir, `pid-${run}`), String(process.pid));
  fs.writeFileSync(path.join(dir, `args-${run}`), JSON.stringify(args));
}
if (mode === 'nolink') {
  console.error('ERR failed to request quick Tunnel: no network (fake)');
  process.exit(1);
}
console.error('INF Requesting new quick Tunnel on trycloudflare.com...');
console.error('INF +--------------------------------------------------------------------------------------------+');
console.error('INF |  Your quick Tunnel has been created! Visit it at (it may take some time to be reachable):  |');
console.error(`INF |  https://fake-tunnel-number-${run}.trycloudflare.com                                          |`);
console.error('INF +--------------------------------------------------------------------------------------------+');
if (mode === 'drop' && run === 1) setTimeout(() => process.exit(1), 600);
else setInterval(() => {}, 1000);
