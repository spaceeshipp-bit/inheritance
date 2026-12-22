// End-to-end: voice by a real TURN relay and nothing else. Starts coturn on this
// machine with a secret of its own, tells the game server about it (relay-only),
// and puts two real browsers in a lobby:
//   they connect by the relay, on both sides, and hear each other; neither is
//   ever sent an address that is not the relay's; the connection outlives the
//   credentials it was made with; with the relay gone they are told so and do
//   not go round it; with the relay back they find each other again, on renewed
//   credentials; and with the wrong secret nobody gets through.
//
// Needs coturn's `turnserver` on the PATH (apt-get install coturn); without it
// the suite says so and checks nothing. It is one machine and one network: it
// proves the credentials, the settings and the recovery, not that a relay is
// reachable through anyone's firewall.
//
//   npx tsx tests/e2e/turn.e2e.ts
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TurnConfig } from '../../server/turn.js';
import { Player, Report, gather, launchBrowser, sleep, startGameServer } from './lib.js';

/** Keep every connection the page makes, and every address it is sent, where the test can see them. */
function watchVoice(): void {
  const w = window as unknown as { __pcs: RTCPeerConnection[]; __sentAddrs: string[] };
  w.__pcs = [];
  w.__sentAddrs = [];
  const PC = window.RTCPeerConnection;
  window.RTCPeerConnection = class extends PC {
    constructor(c?: RTCConfiguration) { super(c); w.__pcs.push(this); }
  };
  const WS = window.WebSocket;
  window.WebSocket = class extends WS {
    constructor(url: string | URL, p?: string | string[]) {
      super(url, p);
      this.addEventListener('message', (e: MessageEvent) => {
        if (typeof e.data !== 'string' || !e.data.startsWith('{"t":"rtc"')) return;
        for (const c of e.data.match(/candidate:[^"\\]*/g) ?? []) if (/ typ /.test(c)) w.__sentAddrs.push(c);
      });
    }
  };
}

interface Pair { state: string; local: string; remote: string }
/** The pair of addresses each live connection has settled on, by kind. */
const pairs = (p: Player): Promise<Pair[]> => p.page.evaluate(async () => {
  const out: { state: string; local: string; remote: string }[] = [];
  for (const pc of (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs) {
    if (pc.connectionState === 'closed') continue;
    const stats = await pc.getStats();
    const by = new Map<string, Record<string, unknown>>();
    stats.forEach((s: { id: string }) => by.set(s.id, s as unknown as Record<string, unknown>));
    const t = [...by.values()].find((s) => s.type === 'transport');
    const pair = by.get(String(t?.selectedCandidatePairId));
    out.push({ state: pc.connectionState, local: String(by.get(String(pair?.localCandidateId))?.candidateType), remote: String(by.get(String(pair?.remoteCandidateId))?.candidateType) });
  }
  return out;
});

export async function run(): Promise<Report | null> {
  if (spawnSync('turnserver', ['--version'], { stdio: 'ignore' }).error) {
    console.log('SKIPPED  [turn] no turnserver on the PATH (apt-get install coturn): nothing was checked');
    return null;
  }
  const r = new Report('turn');
  // Browsers do not relay by loopback: use this machine's own address.
  const ip = Object.values(os.networkInterfaces()).flat().find((a) => a && a.family === 'IPv4' && !a.internal)?.address;
  if (!ip) { r.check('this machine has a network address', false); return r; }
  const secret = randomBytes(12).toString('hex');
  const port = 40000 + Math.floor(Math.random() * 9000);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inh-turn-'));
  let relay: ChildProcess | null = null;
  let log = '';
  const relayUp = async (): Promise<void> => {
    relay = spawn('turnserver', ['-n', '--use-auth-secret', `--static-auth-secret=${secret}`, '--realm=inheritance.test', `--listening-ip=${ip}`, `--relay-ip=${ip}`,
      `--listening-port=${port}`, '--min-port=50000', '--max-port=50200', '--no-tls', '--no-dtls', '--no-cli', '--fingerprint', '--log-file=stdout', '--simple-log', '--verbose',
      `--pidfile=${path.join(dir, 'pid')}`, `--userdb=${path.join(dir, 'db')}`], { stdio: ['ignore', 'pipe', 'pipe'] });
    const take = (d: Buffer): void => { log += d.toString(); };
    relay.stdout?.on('data', take);
    relay.stderr?.on('data', take);
    await sleep(1000);
  };
  const relayGone = async (): Promise<void> => {
    const p = relay;
    relay = null;
    if (!p || p.exitCode !== null) return;
    const over = new Promise((done) => p.once('exit', done));
    p.kill('SIGKILL');
    await over;
  };
  const turn: TurnConfig = { urls: [`turn:${ip}:${port}?transport=udp`], secret, ttl: 10, relayOnly: true };
  const [b1, b2] = [await launchBrowser(), await launchBrowser()];
  const lobby = async (t: TurnConfig) => {
    const srv = await startGameServer({ turn: t });
    const base = `http://127.0.0.1:${srv.port}`;
    const ann = await Player.open(b1, `${base}/?name=Ann`, 'Ann', 'turn-ann', { init: watchVoice });
    const bob = await Player.open(b2, `${base}/`, 'Bob', 'turn-bob', { init: watchVoice });
    await gather(ann, [bob], base);
    return { srv, ann, bob, close: async () => { await ann.close(); await bob.close(); await srv.close(); } };
  };
  const together = async (a: Player, b: Player): Promise<boolean> => {
    for (const p of [a, b]) { const v = await p.voice(); const ps = Object.values(v?.peers ?? {}); if (ps.length !== 1 || ps[0].connectionState !== 'connected' || !ps[0].dcOpen) return false; }
    return true;
  };
  const debug = (p: Player) => p.page.evaluate(() => (window as unknown as { __voiceDebug(): { relay: { expiresInMs: number } | null; relayDown: boolean; log: string[] } }).__voiceDebug());
  try {
    await relayUp();
    r.check('coturn is up', relay !== null && (relay as ChildProcess).exitCode === null, log.split('\n').slice(-2).join(' '));

    const { ann, bob, close } = await lobby(turn);
    r.check('two players connect with only the relay to go by', await ann.waitFor('the mesh', () => together(ann, bob), 20000), (await debug(ann)).log.slice(-3).join(' | '));
    const settled = [...await pairs(ann), ...await pairs(bob)];
    r.check('...by the relay at both ends', settled.length === 2 && settled.every((p) => p.local === 'relay' && p.remote === 'relay'), JSON.stringify(settled));
    r.check('coturn took the credentials this server made up', /realm <inheritance\.test> user <\d+:[\w-]+>/.test(log) && !/check_stun_auth: Cannot find credentials/.test(log));
    const heard = async (p: Player): Promise<boolean> => p.waitFor('a voice', async () => Object.values((await p.voice())?.peers ?? {}).some((x) => x.level > 0.1), 8000, 40);
    r.check('...and they hear each other', await heard(ann) && await heard(bob));
    const addrs = (await Promise.all([ann, bob].map((p) => p.page.evaluate(() => (window as unknown as { __sentAddrs: string[] }).__sentAddrs)))).flat();
    r.check("neither is ever sent an address but the relay's", addrs.length > 0 && addrs.every((c) => / typ relay\b/.test(c) && c.includes(` ${ip} `) && !/ raddr (?!0\.0\.0\.0)/.test(c)), addrs.find((c) => !/ typ relay\b/.test(c)) ?? `${addrs.length} candidates`);

    await sleep(turn.ttl * 1000 + 3000);
    r.check('a connection outlives the credentials it was made with', await together(ann, bob));
    r.check('...and they have been renewed meanwhile', ((await debug(ann)).relay?.expiresInMs ?? -1) > 0);

    await relayGone();
    const saysDown = (p: Player) => p.waitFor('the bad news', async () => (await p.page.locator('.mic-text').textContent())?.includes('cannot reach its relay') ?? false, 60000, 250);
    r.check('with the relay gone, both are told', await saysDown(ann) && await saysDown(bob));
    await ann.shot('relay-down');
    r.check('...and do not go round it', !(await together(ann, bob)) && [...await pairs(ann), ...await pairs(bob)].every((p) => p.state !== 'connected'));
    await relayUp();
    r.check('with the relay back they find each other by themselves', await ann.waitFor('the mesh again', () => together(ann, bob), 90000, 250), (await debug(ann)).log.slice(-4).join(' | '));
    r.check('...by the relay, and the notice goes', [...await pairs(ann), ...await pairs(bob)].every((p) => p.local === 'relay' && p.remote === 'relay') && await ann.waitFor('the notice gone', async () => !(await debug(ann)).relayDown, 5000));
    for (const p of [ann, bob]) r.check(`no page errors (${p.name})`, p.errors.length === 0, p.errors.slice(0, 3).join(' | '));
    await close();

    const wrong = await lobby({ ...turn, secret: 'not-the-secret' });
    r.check('with the wrong secret nobody gets through, and they are told', await saysDown(wrong.ann) && !(await together(wrong.ann, wrong.bob)));
    r.check('...and the page can say why', (await debug(wrong.ann)).log.some((l) => /did not answer \(401/.test(l)), (await debug(wrong.ann)).log.filter((l) => l.includes('did not answer')).slice(-1)[0] ?? 'nothing logged');
    await wrong.close();
    return r;
  } catch (err) {
    r.check('suite ran to the end', false, err instanceof Error ? `${err.message}\n${err.stack}` : String(err));
    return r;
  } finally {
    await b1.close();
    await b2.close();
    await relayGone();
    fs.rmSync(dir, { recursive: true, force: true });
    if (r.failed.length) console.log(`coturn said:\n${log.split('\n').slice(-30).join('\n')}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().then((r) => {
    if (r) console.log(`\n${r.checks.length - r.failed.length}/${r.checks.length} checks passed`);
    process.exit(r?.failed.length ? 1 : 0);
  }, (e) => { console.error(e); process.exit(1); });
}
