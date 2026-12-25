// npm run share (scripts/share.mjs), run for real against a stand-in cloudflared
// (tests/unit/fixtures/fake-cloudflared.mjs) that opens no tunnel. Nothing here
// leaves this machine: the "is the link reachable" check is pointed at the local
// server with SHARE_REACH_VIA.
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

const repo = path.resolve(__dirname, '../..');
const script = path.join(repo, 'scripts/share.mjs');
const posix = process.platform !== 'win32';

interface ShareLib {
  findTunnelUrl(text: string): string | null;
  installHelp(platform?: string): string;
  localCandidates(platform?: string): string[];
  findCloudflared(o: { env: NodeJS.ProcessEnv; dir?: string; platform?: string }): string | null;
  choosePort(asked: number, isFree?: (p: number) => Promise<boolean>): Promise<number | null>;
  portFree(port: number): Promise<boolean>;
  needsBuild(dir?: string): boolean;
  inviteText(url: string, o?: { checked?: boolean }): string;
  DOWNLOADS: string;
}
let lib: ShareLib;
beforeAll(async () => { lib = await import(/* @vite-ignore */ script as string) as ShareLib; });

const freePort = (): Promise<number> => new Promise((res) => {
  const s = net.createServer();
  s.listen(0, () => { const p = (s.address() as net.AddressInfo).port; s.close(() => res(p)); });
});
const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** A folder holding only a `cloudflared` that is the stand-in, to put first on PATH. */
function fakeBin(): { bin: string; state: string } {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'inh-fakecf-bin-'));
  const state = fs.mkdtempSync(path.join(os.tmpdir(), 'inh-fakecf-state-'));
  fs.copyFileSync(path.join(repo, 'tests/unit/fixtures/fake-cloudflared.mjs'), path.join(bin, 'cloudflared'));
  fs.chmodSync(path.join(bin, 'cloudflared'), 0o755);
  // The stand-in is a node script: its shebang needs node on PATH too.
  fs.symlinkSync(process.execPath, path.join(bin, 'node'));
  return { bin, state };
}

interface Run { child: ChildProcess; out: () => string; exit: Promise<number | null>; waitFor(text: string | RegExp, ms?: number): Promise<void> }
const running: ChildProcess[] = [];
function share(env: Record<string, string>): Run {
  const child = spawn(process.execPath, [script], { cwd: repo, env: { HOME: os.tmpdir(), SHARE_SKIP_BUILD: '1', INHERITANCE_METRICS: 'off', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  running.push(child);
  let out = '';
  child.stdout!.on('data', (d: Buffer) => { out += d.toString(); });
  child.stderr!.on('data', (d: Buffer) => { out += d.toString(); });
  const exit = new Promise<number | null>((res) => child.once('exit', (code) => res(code)));
  const waitFor = async (text: string | RegExp, ms = 25000): Promise<void> => {
    const end = Date.now() + ms;
    const hit = (): boolean => (typeof text === 'string' ? out.includes(text) : text.test(out));
    while (!hit()) {
      if (Date.now() > end || child.exitCode !== null) throw new Error(`never printed ${String(text)}; output so far:\n${out}`);
      await sleep(50);
    }
  };
  return { child, out: () => out, exit, waitFor };
}
afterEach(() => { for (const c of running.splice(0)) if (c.exitCode === null) c.kill('SIGKILL'); });

describe('npm run share: the pieces', () => {
  it('finds the address in what cloudflared prints', () => {
    expect(lib.findTunnelUrl('INF |  https://Some-Random-words-here.trycloudflare.com    |')).toBe('https://some-random-words-here.trycloudflare.com');
    expect(lib.findTunnelUrl('INF Requesting new quick Tunnel on trycloudflare.com...')).toBeNull();
    expect(lib.findTunnelUrl('see https://developers.cloudflare.com/ and http://x.trycloudflare.com')).toBeNull();
  });

  it('says how to get cloudflared on each kind of computer, always with the official page', () => {
    expect(lib.installHelp('darwin')).toContain('brew install cloudflared');
    expect(lib.installHelp('win32')).toContain('cloudflared-windows-amd64.exe');
    for (const p of ['darwin', 'win32', 'linux']) {
      expect(lib.installHelp(p)).toContain('https://developers.cloudflare.com/tunnel/downloads/');
      expect(lib.installHelp(p)).toContain('npm run share');
    }
  });

  it('on Windows, takes the download as it is named, from the game folder', () => {
    expect(lib.localCandidates('win32')).toEqual(['cloudflared.exe', 'cloudflared-windows-amd64.exe', 'cloudflared-windows-386.exe']);
    expect(lib.localCandidates('linux')).toEqual(['cloudflared']);
  });

  it.runIf(posix)('finds a cloudflared in the game folder, on PATH or named by CLOUDFLARED, and none when there is none', () => {
    const { bin } = fakeBin();
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'inh-empty-'));
    expect(lib.findCloudflared({ env: { PATH: empty }, dir: empty })).toBeNull();
    expect(lib.findCloudflared({ env: { PATH: bin }, dir: empty })).toBe('cloudflared');
    expect(lib.findCloudflared({ env: { PATH: `${empty}${path.delimiter}${path.dirname(process.execPath)}` }, dir: bin })).toBe(path.join(bin, 'cloudflared'));
    expect(lib.findCloudflared({ env: { PATH: bin, CLOUDFLARED: path.join(bin, 'cloudflared') }, dir: empty })).toBe(path.join(bin, 'cloudflared'));
    // A wrong CLOUDFLARED is an error to report, not a reason to quietly use another.
    expect(lib.findCloudflared({ env: { PATH: bin, CLOUDFLARED: path.join(empty, 'nope') }, dir: empty })).toBeNull();
  });

  it('picks the port asked for only if it is free, else the first free one from 3000', async () => {
    const busy = new Set([3000, 3001]);
    const isFree = (p: number): Promise<boolean> => Promise.resolve(!busy.has(p));
    expect(await lib.choosePort(0, isFree)).toBe(3002);
    expect(await lib.choosePort(3001, isFree)).toBeNull();
    expect(await lib.choosePort(4000, isFree)).toBe(4000);
    expect(await lib.choosePort(0, () => Promise.resolve(false))).toBeNull();
    const s = net.createServer();
    const port = await new Promise<number>((res) => s.listen(0, () => res((s.address() as net.AddressInfo).port)));
    expect(await lib.portFree(port)).toBe(false);
    await new Promise((res) => s.close(res));
    expect(await lib.portFree(port)).toBe(true);
  });

  it('builds when there is no build, or the game changed since', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inh-build-'));
    fs.mkdirSync(path.join(dir, 'client/src'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'shared'));
    fs.writeFileSync(path.join(dir, 'client/src/main.ts'), 'x');
    expect(lib.needsBuild(dir)).toBe(true);
    fs.mkdirSync(path.join(dir, 'dist/client'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'dist/client/index.html'), 'x');
    const t = Date.now() / 1000;
    fs.utimesSync(path.join(dir, 'client/src/main.ts'), t - 100, t - 100);
    fs.utimesSync(path.join(dir, 'dist/client/index.html'), t - 50, t - 50);
    expect(lib.needsBuild(dir)).toBe(false);
    fs.writeFileSync(path.join(dir, 'shared/rules.ts'), 'y');
    expect(lib.needsBuild(dir)).toBe(true);
  });

  it('the invite says what Cloudflare says about quick tunnels, and how to stop', () => {
    const text = lib.inviteText('https://a-b-c.trycloudflare.com');
    expect(text).toContain('      https://a-b-c.trycloudflare.com\n');
    expect(text).toMatch(/new every time/);
    expect(text).toMatch(/Anyone who has the link can join/);
    expect(text).toMatch(/no promise it stays up/);
    expect(text).toMatch(/Ctrl/);
    expect(text).toMatch(/Chrome or Edge/);
    expect(text).not.toMatch(/could not open the link/);
    expect(lib.inviteText('https://a-b-c.trycloudflare.com', { checked: false })).toMatch(/could not open the link/);
  });
});

describe.runIf(posix)('npm run share: the whole thing, with a stand-in cloudflared', () => {
  it('starts the game and the tunnel, prints one link, and Ctrl+C stops both', async () => {
    const { bin, state } = fakeBin();
    const port = await freePort();
    const r = share({ PATH: bin, PORT: String(port), FAKE_CF_DIR: state, SHARE_REACH_VIA: `http://127.0.0.1:${port}` });
    await r.waitFor('Send your friends this link');
    const out = r.out();
    expect(out.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/g)).toEqual(['https://fake-tunnel-number-1.trycloudflare.com']);
    expect(out).not.toMatch(/could not open the link/);
    // cloudflared was asked for exactly the documented quick tunnel, to the port the game is on.
    expect(JSON.parse(fs.readFileSync(path.join(state, 'args-1'), 'utf8'))).toEqual(['tunnel', '--url', `http://localhost:${port}`]);
    const health = await (await fetch(`http://127.0.0.1:${port}/health`)).json() as { ok: boolean };
    expect(health.ok).toBe(true);
    const cf = Number(fs.readFileSync(path.join(state, 'pid-1'), 'utf8'));
    expect(alive(cf)).toBe(true);

    r.child.kill('SIGINT');
    expect(await r.exit).toBe(0);
    expect(r.out()).toContain('Stopping the game');
    await sleep(200);
    expect(alive(cf)).toBe(false);
    expect(await lib.portFree(port)).toBe(true);
  });

  it('without cloudflared it starts nothing and says how to get it', async () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'inh-empty-'));
    const port = await freePort();
    const r = share({ PATH: empty, PORT: String(port) });
    expect(await r.exit).toBe(1);
    expect(r.out()).toContain('not installed yet');
    expect(r.out()).toContain(lib.DOWNLOADS);
    expect(await lib.portFree(port)).toBe(true);
  });

  it('a port that is taken is reported in plain words, and nothing is started', async () => {
    const { bin, state } = fakeBin();
    const s = net.createServer();
    const port = await new Promise<number>((res) => s.listen(0, () => res((s.address() as net.AddressInfo).port)));
    try {
      const r = share({ PATH: bin, PORT: String(port), FAKE_CF_DIR: state });
      expect(await r.exit).toBe(1);
      expect(r.out()).toContain(`Port ${port} is being used by another program`);
      expect(fs.existsSync(path.join(state, 'pid-1'))).toBe(false);
    } finally {
      await new Promise((res) => s.close(res));
    }
  });

  it('when the tunnel dies mid-game the game stays up and a new link is printed', async () => {
    const { bin, state } = fakeBin();
    const port = await freePort();
    const r = share({ PATH: bin, PORT: String(port), FAKE_CF_DIR: state, FAKE_CF_MODE: 'drop', SHARE_REACH_VIA: `http://127.0.0.1:${port}` });
    await r.waitFor('fake-tunnel-number-1.trycloudflare.com');
    await r.waitFor('The link to your computer dropped');
    await r.waitFor(/The link has CHANGED[\s\S]*fake-tunnel-number-2\.trycloudflare\.com/);
    expect((await fetch(`http://127.0.0.1:${port}/health`)).ok).toBe(true);
    const cf2 = Number(fs.readFileSync(path.join(state, 'pid-2'), 'utf8'));
    r.child.kill('SIGTERM');
    expect(await r.exit).toBe(0);
    await sleep(200);
    expect(alive(cf2)).toBe(false);
    expect(await lib.portFree(port)).toBe(true);
  });

  it('when cloudflared cannot get a link, the game is stopped again and its words are shown', async () => {
    const { bin, state } = fakeBin();
    const port = await freePort();
    const r = share({ PATH: bin, PORT: String(port), FAKE_CF_DIR: state, FAKE_CF_MODE: 'nolink' });
    expect(await r.exit).toBe(1);
    expect(r.out()).toContain('cloudflared stopped before the link worked');
    expect(r.out()).toContain('no network (fake)');
    expect(await lib.portFree(port)).toBe(true);
  });
});
