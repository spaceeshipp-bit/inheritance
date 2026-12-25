// npm run share: play with friends from your own computer, for free.
//
// Builds the game if it needs it, starts the game server, opens a Cloudflare
// "quick tunnel" to it (https, no account) and prints one link to send round.
// Ctrl+C stops both. Needs cloudflared installed: see docs/PLAYTEST.md.
//
// Cloudflare says of quick tunnels: they are for testing, there is no uptime
// guarantee, the address is new every time, and anyone who has the address can
// reach the game. Fine for an evening with friends; not a permanent home.
//
//   PORT=3001 npm run share        a port of your choice (default: the first free one from 3000)
//   CLOUDFLARED=/path/to/cloudflared npm run share
//
// The server sees the tunnel as a local connection, which its per-address limits
// leave alone (server/limits.ts), so nothing needs setting for those.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DOWNLOADS = 'https://developers.cloudflare.com/tunnel/downloads/';
const TUNNEL_URL = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i;
/** A tunnel that keeps dropping is not coming back: stop after this many restarts. */
const MAX_TUNNEL_RESTARTS = 5;

/** The quick tunnel's address in a piece of cloudflared's output, or null. */
export function findTunnelUrl(text) {
  const m = TUNNEL_URL.exec(text);
  return m ? m[0].toLowerCase() : null;
}

/** How to get cloudflared, for this kind of computer. */
export function installHelp(platform = process.platform) {
  const lines = ['This needs a small free program from Cloudflare called "cloudflared", and it is not installed yet.', ''];
  if (platform === 'darwin') {
    lines.push('On a Mac, with Homebrew (https://brew.sh), type this and press Enter:', '', '    brew install cloudflared', '', `Without Homebrew, download it from ${DOWNLOADS}`);
  } else if (platform === 'win32') {
    lines.push(
      `On Windows, download the 64-bit "executable" from ${DOWNLOADS}`,
      'and move the downloaded file into this folder (the one with package.json in it).',
      'You can leave its name as it is (cloudflared-windows-amd64.exe).',
    );
  } else {
    lines.push(`Download it for your system from ${DOWNLOADS}`, 'and put it on your PATH, or put the file in this folder (the one with package.json in it).');
  }
  lines.push('', 'Then run "npm run share" again.');
  return lines.join('\n');
}

/** Names cloudflared may have when it was downloaded into the game's folder. */
export function localCandidates(platform = process.platform) {
  return platform === 'win32'
    ? ['cloudflared.exe', 'cloudflared-windows-amd64.exe', 'cloudflared-windows-386.exe']
    : ['cloudflared'];
}

/** The cloudflared to run: CLOUDFLARED, one in the game's folder, or the one on PATH. Null when there is none that runs. */
export function findCloudflared({ env = process.env, dir = repo, platform = process.platform } = {}) {
  const tries = [];
  if (env.CLOUDFLARED) tries.push(env.CLOUDFLARED);
  else {
    for (const name of localCandidates(platform)) if (fs.existsSync(path.join(dir, name))) tries.push(path.join(dir, name));
    tries.push('cloudflared');
  }
  for (const bin of tries) {
    const r = spawnSync(bin, ['--version'], { encoding: 'utf8', env, windowsHide: true });
    if (!r.error && r.status === 0) return bin;
  }
  return null;
}

/** Can this port be listened on right now? */
export function portFree(port) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once('error', () => resolve(false));
    s.listen(port, () => s.close(() => resolve(true)));
  });
}

/**
 * The port to use. A port asked for by name must be free (null if it is not);
 * otherwise the first free one of ten from 3000.
 */
export async function choosePort(asked, isFree = portFree) {
  if (asked) return (await isFree(asked)) ? asked : null;
  for (let p = 3000; p < 3010; p++) if (await isFree(p)) return p;
  return null;
}

function newestIn(dir) {
  let newest = 0;
  if (!fs.existsSync(dir)) return 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    newest = Math.max(newest, e.isDirectory() ? newestIn(p) : fs.statSync(p).mtimeMs);
  }
  return newest;
}

/** Is there no built game in `dir`, or one older than what it is built from? */
export function needsBuild(dir = repo) {
  const built = path.join(dir, 'dist/client/index.html');
  if (!fs.existsSync(built)) return true;
  const at = fs.statSync(built).mtimeMs;
  return Math.max(newestIn(path.join(dir, 'client')), newestIn(path.join(dir, 'shared'))) > at;
}

/** What to print once the link works. */
export function inviteText(url, { checked = true } = {}) {
  const bar = '='.repeat(Math.max(40, url.length + 6));
  return [
    '',
    bar,
    '',
    '   Your game is on the internet. Send your friends this link:',
    '',
    `      ${url}`,
    '',
    bar,
    '',
    ...(checked ? [] : ['(This computer could not open the link itself to check it. Try it in your browser: it can take a minute to start working.)', '']),
    'What to do now:',
    '  1. Open the link yourself (Chrome or Edge), type a name and press "Create a new room".',
    '  2. In the lobby press "Copy invite link" and send THAT to your friends: it takes them straight to your room.',
    '     (Or send the link above and tell them the 5-character room code.)',
    '  3. When everyone is in, press Start.',
    '',
    'Good to know:',
    '  - Keep this window open and this computer awake. Closing it ends the game for everyone.',
    '  - The link is new every time you run this, and it stops working when you stop.',
    '  - Anyone who has the link can join, so only send it to the people you invited.',
    '  - This is a free Cloudflare "quick tunnel": meant for trying things out, with no promise it stays up.',
    '  - To stop: hold Ctrl and press C.',
    '',
  ].join('\n');
}

function say(text) { console.log(text); }

function waitExit(child, ms) {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null || child.signalCode !== null) { resolve(); return; }
    const t = setTimeout(resolve, ms);
    child.once('exit', () => { clearTimeout(t); resolve(); });
  });
}

async function healthy(origin, timeoutMs = 4000) {
  try {
    const r = await fetch(`${origin}/health`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return false;
    const body = await r.json();
    return body && body.ok === true;
  } catch { return false; }
}

async function until(fn, totalMs, everyMs, stillWanted = () => true) {
  const end = Date.now() + totalMs;
  while (Date.now() < end && stillWanted()) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, everyMs));
  }
  return false;
}

async function main() {
  const env = process.env;
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 20) {
    say(`This needs Node 20 or newer (you have ${process.versions.node}). Get the "LTS" one from https://nodejs.org and try again.`);
    return 1;
  }

  const cloudflared = findCloudflared({ env });
  if (!cloudflared) {
    say(env.CLOUDFLARED ? `CLOUDFLARED is set to "${env.CLOUDFLARED}", but that did not run. Check the path.\n` : '');
    say(installHelp());
    return 1;
  }

  const asked = env.PORT ? Number(env.PORT) : 0;
  if (env.PORT && !(Number.isInteger(asked) && asked > 0 && asked < 65536)) {
    say(`PORT should be a number from 1 to 65535 (it is "${env.PORT}").`);
    return 1;
  }
  const port = await choosePort(asked);
  if (!port) {
    say(asked
      ? `Port ${asked} is being used by another program (is the game already running in another window?). Close that, or leave PORT out and a free one is found for you.`
      : 'Ports 3000 to 3009 are all in use. Close other copies of the game (other terminal windows) and try again.');
    return 1;
  }

  if (!fs.existsSync(path.join(repo, 'node_modules'))) {
    say('Setting up for the first time (a minute or two)...');
    if (spawnSync('npm ci', { cwd: repo, stdio: 'inherit', shell: true }).status !== 0) {
      say('\nThat did not work. Check your internet connection and try "npm ci" yourself to see why.');
      return 1;
    }
  }
  if (env.SHARE_SKIP_BUILD !== '1' && needsBuild(repo)) {
    say('Building the game (about a minute)...');
    if (spawnSync('npm run build', { cwd: repo, stdio: 'inherit', shell: true }).status !== 0) {
      say('\nThe build failed (the reason is above). Nothing was started.');
      return 1;
    }
  }

  // The server's own chatter goes to a file; this window is for the link.
  const dataDir = path.join(repo, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const logFile = path.join(dataDir, 'share-server.log');
  const logOut = fs.openSync(logFile, 'w');
  const tail = (n = 15) => { try { return fs.readFileSync(logFile, 'utf8').trim().split('\n').slice(-n).join('\n'); } catch { return ''; } };

  let stopping = false;
  let server = null;
  let tunnel = null;
  const killAll = () => {
    for (const c of [tunnel, server]) { try { if (c && c.exitCode === null && c.signalCode === null) c.kill(); } catch { /* gone */ } }
  };
  process.on('exit', killAll);
  let finish;
  const done = new Promise((resolve) => { finish = resolve; });
  const stop = async (code, why) => {
    if (stopping) return;
    stopping = true;
    if (why) say(why);
    // The server tells the players it is going (SIGTERM) before it stops; then the tunnel goes.
    try { server?.kill(); } catch { /* gone */ }
    await waitExit(server, 4000);
    try { tunnel?.kill(); } catch { /* gone */ }
    await waitExit(tunnel, 3000);
    killAll();
    finish(code);
  };
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { void stop(0, '\nStopping the game and closing the link...'); });

  // node --import needs Node 20.6; older 20s go through tsx's own launcher.
  const tsxArgs = major > 20 || minor >= 6 ? ['--import', 'tsx', 'server/index.ts'] : [path.join('node_modules', 'tsx', 'dist', 'cli.mjs'), 'server/index.ts'];
  say(`Starting the game on this computer (port ${port})...`);
  server = spawn(process.execPath, tsxArgs, {
    cwd: repo, stdio: ['ignore', logOut, logOut], windowsHide: true,
    env: { ...env, PORT: String(port) },
  });
  server.once('error', (err) => { void stop(1, `The game server could not be started: ${err.message}`); });
  server.once('exit', (code) => {
    if (!stopping) void stop(1, `\nThe game server stopped by itself (code ${code}). Its last words (all of it is in ${logFile}):\n${tail()}\n`);
  });
  const local = `http://127.0.0.1:${port}`;
  if (!(await until(() => healthy(local, 1500), 30000, 250, () => !stopping))) {
    if (!stopping) await stop(1, `The game server did not start within 30 seconds. Its output is in ${logFile}:\n${tail()}`);
    return done;
  }

  let restarts = 0;
  const openTunnel = () => {
    if (stopping) return;
    say(restarts ? 'Opening a new link...' : 'Asking Cloudflare for a link (a few seconds)...');
    let out = '';
    let url = null;
    let announced = false;
    const child = spawn(cloudflared, ['tunnel', '--url', `http://localhost:${port}`], { cwd: repo, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env });
    tunnel = child;
    const giveUp = setTimeout(() => {
      if (!url && !stopping) void stop(1, `Cloudflare did not give a link within 45 seconds. Check your internet connection and try again. cloudflared said:\n${out.trim().split('\n').slice(-12).join('\n')}`);
    }, 45000);
    const onData = (chunk) => {
      out = (out + chunk.toString()).slice(-20000);
      if (url) return;
      url = findTunnelUrl(out);
      if (!url) return;
      clearTimeout(giveUp);
      const got = url;
      void (async () => {
        say('Got one. Checking that it works (up to a minute)...');
        // Tests check through a local address instead of the real internet (SHARE_REACH_VIA).
        const origin = env.SHARE_REACH_VIA || got;
        await new Promise((r) => setTimeout(r, env.SHARE_REACH_VIA ? 0 : 3000));
        const ok = await until(() => healthy(origin), 60000, 2000, () => !stopping && tunnel === child && child.exitCode === null);
        if (stopping || tunnel !== child || child.exitCode !== null) return;
        announced = true;
        if (restarts) say('\nThe link has CHANGED and the old one is dead. Open the new one yourself and send it to everyone.\nThe match that was running is over; if your room has closed too (it waits two minutes), make a new one.');
        say(inviteText(got, { checked: ok }));
      })();
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.once('error', (err) => { clearTimeout(giveUp); void stop(1, `cloudflared could not be started: ${err.message}`); });
    child.once('exit', (code) => {
      clearTimeout(giveUp);
      if (stopping || tunnel !== child) return;
      const last = out.trim().split('\n').slice(-12).join('\n');
      if (!announced && restarts === 0) {
        void stop(1, `\ncloudflared stopped before the link worked (code ${code}). It said:\n${last}\n\nIf you have used Cloudflare tunnels before, a config.yml in your .cloudflared folder can get in the way of quick tunnels.`);
        return;
      }
      if (++restarts > MAX_TUNNEL_RESTARTS) {
        void stop(1, `\nThe link keeps dropping (${MAX_TUNNEL_RESTARTS} times). Stopping. cloudflared said:\n${last}`);
        return;
      }
      say('\nThe link to your computer dropped (the game itself is still running here). Getting a new one...');
      setTimeout(openTunnel, 2000);
    });
  };
  openTunnel();
  return done;
}

const isMain = !!process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  main().then((code) => process.exit(code ?? 0), (err) => {
    console.error('npm run share failed:', err);
    process.exit(1);
  });
}
