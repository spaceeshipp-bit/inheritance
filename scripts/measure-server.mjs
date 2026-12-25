// Measures what the game server needs for one full room: its processor share and
// memory with 8 players connected over real WebSockets, idle in the lobby and then
// in a match (once with 8 people, once with 1 person and bots in the other seats).
// About a minute and a half. Linux only (it reads /proc). Not part of the tests.
//
//   node scripts/measure-server.mjs [seconds per match, default 20]
//
// The 8 pretend players run in this process, so their cost is not counted; only
// the server's own process is measured. They walk in circles and press things,
// which is busier than real people, who stand about and talk.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SECS = Number(process.argv[2]) || 20;
const PROTOCOL = Number(/PROTOCOL_VERSION\s*=\s*(\d+)/.exec(fs.readFileSync(path.join(repo, 'shared/constants.ts'), 'utf8'))?.[1]);
const TICK_HZ = 30;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (process.platform !== 'linux') { console.error('This reads /proc, so it only runs on Linux.'); process.exit(1); }

const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const CLK = 100; // USER_HZ on Linux
function cpuSeconds(pid) {
  const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
  const f = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
  return (Number(f[11]) + Number(f[12])) / CLK; // utime + stime
}
function rssMb(pid) {
  const m = /VmRSS:\s+(\d+) kB/.exec(fs.readFileSync(`/proc/${pid}/status`, 'utf8'));
  return m ? Number(m[1]) / 1024 : 0;
}

class Player {
  constructor(url, name) {
    this.name = name; this.seq = 0; this.bytes = 0; this.wire0 = 0; this.msgs = [];
    this.ws = new WebSocket(url);
    this.ws.on('message', (d) => {
      this.bytes += d.length;
      const s = d.toString();
      if (!s.startsWith('{"t":"snap"')) this.msgs.push(JSON.parse(s));
    });
  }
  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  async wait(t, ms = 10000) {
    const end = Date.now() + ms;
    while (Date.now() < end) { const m = this.msgs.find((x) => x.t === t); if (m) return m; await sleep(20); }
    throw new Error(`${this.name}: no ${t}`);
  }
  input(k, i) {
    const a = i / 40 + k;
    this.send({
      t: 'input', seq: ++this.seq, move: { x: Math.sin(a), z: Math.cos(a) }, yaw: a % 6.28, pitch: 0,
      run: i % 90 < 45, sneak: false, jump: i % 70 === 0, whisper: false,
      primary: i % 50 < 10, secondary: false, shove: i % 45 === 0, interact: i % 60 === 0, plant: false,
    });
    if (i % 60 === 0) this.send({ t: 'ping', ts: 0 });
  }
}

async function measure(pid, secs, each) {
  const c0 = cpuSeconds(pid); const t0 = Date.now(); let peak = 0; let i = 0;
  while (Date.now() - t0 < secs * 1000) { each?.(i++); peak = Math.max(peak, rssMb(pid)); await sleep(1000 / TICK_HZ); }
  return { cpu: ((cpuSeconds(pid) - c0) / ((Date.now() - t0) / 1000)) * 100, rss: rssMb(pid), peak };
}

async function scenario(label, humans, fillBots) {
  const port = await freePort();
  const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { cwd: repo, stdio: 'ignore', env: { ...process.env, PORT: String(port), INHERITANCE_METRICS: 'off' } });
  try {
    for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) break; } catch { /* not yet */ } await sleep(100); }
    const startRss = rssMb(child.pid);
    const url = `ws://127.0.0.1:${port}/ws`;
    const players = [];
    let room = '';
    for (let k = 0; k < humans; k++) {
      const p = new Player(url, `P${k + 1}`);
      await new Promise((res, rej) => { p.ws.once('open', res); p.ws.once('error', rej); });
      p.send({ t: 'hello', name: p.name, room, protocol: PROTOCOL });
      room = (await p.wait('welcome')).room;
      players.push(p);
    }
    const lobby = await measure(child.pid, 3);
    players[0].send({ t: 'lobby', willingGrandma: true, options: { fillBots, fullMatch: false, map: 'manor' } });
    await sleep(200);
    players[0].send({ t: 'start' });
    await players[0].wait('match');
    // Past the 12 s role reveal: the visit is where everything moves.
    for (let i = 0; !players[0].msgs.some((m) => m.t === 'phase' && m.phase === 'visit'); i++) {
      if (i > 20 * TICK_HZ) throw new Error('the visit never started');
      players.forEach((p, k) => p.input(k, i));
      await sleep(1000 / TICK_HZ);
    }
    for (const p of players) { p.bytes = 0; p.wire0 = p.ws._socket.bytesRead; }
    const match = await measure(child.pid, SECS, (i) => players.forEach((p, k) => p.input(k, i)));
    const kbps = players.reduce((n, p) => n + p.bytes, 0) / SECS / 1024;
    const wire = players.reduce((n, p) => n + p.ws._socket.bytesRead - p.wire0, 0) / SECS / 1024;
    console.log(`${label}`);
    console.log(`  just started:        ${startRss.toFixed(0)} MB`);
    console.log(`  lobby, ${humans} connected:  ${lobby.cpu.toFixed(1)}% of one core, ${lobby.rss.toFixed(0)} MB`);
    console.log(`  in a visit:          ${match.cpu.toFixed(1)}% of one core, ${match.rss.toFixed(0)} MB (peak ${match.peak.toFixed(0)} MB), ${wire.toFixed(0)} kB/s sent to all players together (${kbps.toFixed(0)} before compression)`);
    for (const p of players) p.ws.terminate();
  } finally {
    child.kill();
  }
}

console.log(`Measuring on ${fs.readFileSync('/proc/cpuinfo', 'utf8').match(/model name\s*:\s*(.*)/)?.[1] ?? 'an unknown processor'} (${SECS} s per match)`);
await scenario('8 people, no bots', 8, false);
await scenario('1 person, bots in the other seats', 1, true);
