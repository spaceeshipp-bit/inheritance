// The game server: HTTP (health check + the built client from dist/client)
// and the WebSocket endpoint at /ws. PORT env (default 3000).
// INHERITANCE_FAST=1 shortens every phase (for end-to-end tests);
// INHERITANCE_VISIT_SECONDS=<n> then sets the visit length.
// TRUST_PROXY=1 (or the number of proxy hops) behind a reverse proxy or tunnel:
// per-address limits then use X-Forwarded-For (see server/limits.ts).
// INHERITANCE_NETSIM=<rtt ms>,<jitter ms>,<loss %> (e.g. 150,20,2) delays every
// connection as a slow, lossy network would (testing only; see shared/netsim.ts).
// TURN_URLS, TURN_SECRET (or TURN_SECRET_FILE), TURN_TTL and VOICE_RELAY_ONLY set up a
// voice relay (see server/turn.ts and the README).
// CLIENT_ADDRESS_HEADER=<header> instead, on a host whose own proxy passes the
// client's address in one header (see server/limits.ts). INHERITANCE_HOST sets the
// interface to listen on (default: all).
// INHERITANCE_METRICS=<file> sets where playtest records go, one JSON line per
// finished match and per survey answer (default data/playtests.jsonl; "off" = none;
// "log" = the server's own output, each line starting [playtest], for hosts whose
// disk does not last).
// INHERITANCE_SOURCEMAPS=1 serves the client's source maps (they are built, but kept back otherwise).
// On SIGTERM or Ctrl+C players are told the server is restarting before it stops.
import { existsSync, statSync, createReadStream, type Stats } from 'node:fs';
import { appendFile, mkdir } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { TICK_HZ } from '../shared/constants.js';
import { NetLink, parseNetSim, type NetSimConfig } from '../shared/netsim.js';
import { CLOSE_CODES, type ServerMsg } from '../shared/protocol.js';
import { clientAddress, clientAddressHeader, limitsWith, trustProxyHops, type Limits } from './limits.js';
import { RoomManager, type Session } from './room.js';
import { turnFromEnv, type TurnConfig } from './turn.js';
import { MAX_FRAME_BYTES } from './validate.js';

export interface ServerOptions {
  port?: number;
  host?: string;
  fast?: boolean;
  /** With `fast`: visit length in seconds (default 40). */
  visitSeconds?: number;
  /** Test-only: bots sit still. */
  botsIdle?: boolean;
  /** Directory with the built client (default: dist/client next to the repo root). */
  staticDir?: string;
  quiet?: boolean;
  seed?: number;
  /** Proxy hops in front of the server whose X-Forwarded-For entries are trusted (TRUST_PROXY). Default 0. */
  trustProxy?: number;
  /** A header the host's proxy sets to the client's address (CLIENT_ADDRESS_HEADER). Wins over trustProxy. Default none. */
  clientAddressHeader?: string;
  /** Override some abuse limits (tests); the rest come from LIMITS in server/limits.ts. */
  limits?: Partial<Limits>;
  /** Simulate a slow, lossy network on every connection, both ways (INHERITANCE_NETSIM). */
  netsim?: NetSimConfig;
  /** Append playtest records to this JSON-lines file (INHERITANCE_METRICS). Off when unset. */
  metricsFile?: string;
  /** Playtest records go here instead of a file (INHERITANCE_METRICS=log uses logRecords). */
  record?: (line: Record<string, unknown>) => void;
  /** Serve the client's .map files (default true; the server run from the command line keeps them back, see sourceMapsFromEnv). */
  sourceMaps?: boolean;
  /** A TURN relay for voice (TURN_URLS and the rest). None when unset: players connect directly. */
  turn?: TurnConfig | null;
}

/** A sink that appends each record as one JSON line, in order, creating the folder first. */
export function jsonLines(file: string, log: (m: string) => void): (line: Record<string, unknown>) => void {
  let chain: Promise<unknown> = mkdir(path.dirname(path.resolve(file)), { recursive: true });
  return (line) => {
    const text = `${JSON.stringify(line)}\n`;
    chain = chain.then(() => appendFile(file, text)).catch((err: unknown) => log(`could not write a playtest record to ${file}: ${String(err)}`));
  };
}

/** What every playtest record printed to the server's output starts with. */
export const RECORD_PREFIX = '[playtest] ';

/** A sink that prints each record as one line of the server's output: for hosts whose disk does not last. */
export function logRecords(write: (text: string) => void = (t) => console.log(t)): (line: Record<string, unknown>) => void {
  return (line) => write(RECORD_PREFIX + JSON.stringify(line));
}

/** INHERITANCE_METRICS: unset = the default file, "off" = nowhere, "log" = the server's output, anything else = that file. */
export function metricsTarget(v: string | undefined): { kind: 'off' } | { kind: 'log' } | { kind: 'file'; file: string } {
  const t = (v ?? '').trim();
  if (t.toLowerCase() === 'off') return { kind: 'off' };
  if (t.toLowerCase() === 'log') return { kind: 'log' };
  return { kind: 'file', file: t || 'data/playtests.jsonl' };
}

/**
 * The server run from the command line keeps the client's source maps to itself
 * unless INHERITANCE_SOURCEMAPS=1 asks for them (`npm run dev` gets its maps from Vite).
 */
export function sourceMapsFromEnv(env: NodeJS.ProcessEnv): boolean {
  return env.INHERITANCE_SOURCEMAPS === '1';
}

/** What players are told when the server stops under them (the page then redials by itself). */
export const RESTART_MESSAGE = 'The game server is restarting. Stay on this page: it will put you back in the lobby, with the same room code, as soon as the server is up (about a minute). A match that was running is lost.';
/** WebSocket close code "service restart": the client redials on it. */
const CLOSE_RESTART = 1012;

export interface ServerHandle {
  port: number;
  rooms: RoomManager;
  /** Stop at once: sockets are cut without a word (tests). */
  close(): Promise<void>;
  /**
   * Stop politely: every player is sent `message` as an error line, their socket is
   * closed as "service restart" (their page redials), and the server closes once they
   * have gone or after `flushMs` (default 1000).
   */
  shutdown(message?: string, flushMs?: number): Promise<void>;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webp': 'image/webp',
  '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2',
};

const here = path.dirname(fileURLToPath(import.meta.url));

/** Text-like files worth compressing: the server answers `Vary: Accept-Encoding` for these. */
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.wasm', '.map']);
/** Prepared copies written next to each file by scripts/precompress.mjs, best first. */
const ENCODINGS = [{ name: 'br', ext: '.br' }, { name: 'gzip', ext: '.gz' }] as const;

/** The content codings a request accepts (a coding with q=0 is refused; `*` is not taken as a yes). */
export function acceptedEncodings(header: string | string[] | undefined): Set<string> {
  const out = new Set<string>();
  for (const part of (Array.isArray(header) ? header.join(',') : header ?? '').split(',')) {
    const [name, ...params] = part.split(';').map((x) => x.trim().toLowerCase());
    if (!name) continue;
    const q = params.find((x) => x.startsWith('q='));
    if (q && !(Number(q.slice(2)) > 0)) continue;
    out.add(name);
  }
  return out;
}

function fileStat(file: string): Stats | null {
  try { const st = statSync(file); return st.isFile() ? st : null; } catch { return null; }
}

function serveStatic(dir: string | null, req: http.IncomingMessage, res: http.ServerResponse, sourceMaps: boolean): void {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { allow: 'GET, HEAD' }).end(); return; }
  if (!dir) {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Inheritance game server is running. Build the client with "npm run build", or use "npm run dev" for the Vite dev server.\n');
    return;
  }
  let pathname = '/';
  try { pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  const rel = path.normalize(pathname).replace(/^([/\\])+/, '');
  let file = path.join(dir, rel);
  if (!file.startsWith(dir)) { res.writeHead(403).end(); return; }
  const notFound = (): void => { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); };
  try {
    const asked = path.extname(rel).toLowerCase();
    // The prepared .br/.gz copies are only ever sent as their original; source maps only when allowed.
    if (asked === '.br' || asked === '.gz' || (asked === '.map' && !sourceMaps)) { notFound(); return; }
    let st = fileStat(file);
    if (!st) {
      // Single-page app: anything without an extension gets index.html.
      if (asked && rel !== '') { notFound(); return; }
      file = path.join(dir, 'index.html');
      st = fileStat(file);
      if (!st) { res.writeHead(404).end('Not found'); return; }
    }
    const ext = path.extname(file).toLowerCase();
    const immutable = /[/\\]assets[/\\]/.test(file);
    const headers: Record<string, string | number> = {
      'content-type': MIME[ext] ?? 'application/octet-stream',
      'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    };
    let send = file;
    let size = st.size;
    if (COMPRESSIBLE.has(ext)) {
      headers.vary = 'Accept-Encoding';
      const ok = acceptedEncodings(req.headers['accept-encoding']);
      for (const enc of ENCODINGS) {
        if (!ok.has(enc.name)) continue;
        // A copy older than its original is from another build: never send it.
        const pre = fileStat(file + enc.ext);
        if (!pre || pre.mtimeMs < st.mtimeMs) continue;
        headers['content-encoding'] = enc.name;
        send = file + enc.ext;
        size = pre.size;
        break;
      }
    }
    headers['content-length'] = size;
    res.writeHead(200, headers);
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(send).on('error', () => res.destroy()).pipe(res);
  } catch {
    res.writeHead(500).end();
  }
}

export function startServer(opts: ServerOptions = {}): Promise<ServerHandle> {
  const log = opts.quiet ? () => {} : (m: string) => console.log(`[server] ${m}`);
  const limits = limitsWith(opts.limits);
  const trustHops = Math.max(0, Math.floor(opts.trustProxy ?? 0));
  const addressHeader = clientAddressHeader(opts.clientAddressHeader);
  const sourceMaps = opts.sourceMaps ?? true;
  const record = opts.record ?? (opts.metricsFile ? jsonLines(opts.metricsFile, log) : undefined);
  const rooms = new RoomManager({ fast: opts.fast, visitSeconds: opts.visitSeconds, botsIdle: opts.botsIdle, seed: opts.seed, log, limits, record, turn: opts.turn });
  const defaultDir = path.resolve(here, '../dist/client');
  const dirCandidate = opts.staticDir ?? defaultDir;
  const staticDir = existsSync(path.join(dirCandidate, 'index.html')) ? dirCandidate : null;
  const started = Date.now();

  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://x');
      if (url.pathname === '/health') {
        let players = 0;
        for (const r of rooms.rooms.values()) players += r.connectedHumans().length;
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-cache' });
        res.end(JSON.stringify({ ok: true, rooms: rooms.rooms.size, players, uptime: Math.round((Date.now() - started) / 1000), fast: !!opts.fast }));
        return;
      }
      serveStatic(staticDir, req, res, sourceMaps);
    } catch {
      try { res.writeHead(500).end(); } catch { /* ignore */ }
    }
  });

  // Snapshots are JSON that hardly changes from one to the next: compressed against
  // the ones before (the default), they shrink several times over, which is what a full
  // room costs the host's upload and a hosting plan's bandwidth. Level 1 is enough;
  // clients' messages are small and come as they are. INHERITANCE_WS_COMPRESS=0 turns it off.
  const perMessageDeflate = process.env.INHERITANCE_WS_COMPRESS === '0' ? false
    : { threshold: 256, zlibDeflateOptions: { level: 1 }, clientNoContextTakeover: true };
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME_BYTES, perMessageDeflate });
  const sessions = new Map<WebSocket, Session>();
  const alive = new WeakMap<WebSocket, boolean>();
  /** Open sockets per client address (exempt addresses are not counted). */
  const perAddress = new Map<string, number>();
  let warnedProxy = false;
  let stopping = false;

  server.on('upgrade', (req, socket, head) => {
    let pathname = '';
    try { pathname = new URL(req.url ?? '/', 'http://x').pathname; } catch { /* bad url */ }
    if (pathname !== '/ws' || stopping) { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
    const ip = clientAddress(req, trustHops, addressHeader);
    if (!warnedProxy && addressHeader && !ip && !req.headers[addressHeader]) {
      warnedProxy = true;
      log(`a connection came without the ${addressHeader} header (CLIENT_ADDRESS_HEADER): such connections are not counted per address; the whole-server limits still hold`);
    } else if (!warnedProxy && !addressHeader && !trustHops && req.headers['x-forwarded-for']) {
      warnedProxy = true;
      log('requests carry X-Forwarded-For: behind a proxy or tunnel, set TRUST_PROXY=1 so per-address limits see real clients');
    }
    if (ip) {
      const n = perAddress.get(ip) ?? 0;
      if (n >= limits.socketsPerIp) {
        const refusal: ServerMsg = { t: 'error', message: 'Too many connections from your network. Close some tabs and try again.', refused: true };
        ws.send(JSON.stringify(refusal));
        ws.close(CLOSE_CODES.refused, 'Too many connections');
        return;
      }
      perAddress.set(ip, n + 1);
      ws.once('close', () => {
        const left = (perAddress.get(ip) ?? 1) - 1;
        if (left > 0) perAddress.set(ip, left);
        else perAddress.delete(ip);
      });
    }
    // A simulated network (testing): each direction delays its messages, in order.
    const sim = opts.netsim;
    const toClient = sim ? new NetLink(sim) : null;
    const fromClient = sim ? new NetLink(sim) : null;
    let gone = false;
    ws.once('close', () => { gone = true; });
    const later = (link: NetLink | null, fn: () => void): void => {
      if (!link) { fn(); return; }
      const now = performance.now() / 1000;
      setTimeout(() => { if (!gone) fn(); }, Math.max(0, (link.deliverAt(now) - now) * 1000));
    };
    const s = rooms.connect({
      send: (data) => later(toClient, () => {
        if (ws.readyState !== ws.OPEN) return;
        // Backpressure. A client that is not reading gets no more snapshots, and one
        // that has fallen a whole megabyte behind (whatever we were sending it) is
        // dropped: it can rejoin with its token, and the server's memory stays flat.
        const queued = ws.bufferedAmount;
        if (queued + data.length > limits.maxBacklog) { ws.terminate(); return; }
        if (queued > limits.snapBacklog && data.startsWith('{"t":"snap"')) return;
        ws.send(data);
      }),
      close: (code, reason) => later(toClient, () => ws.close(code, reason)),
    }, ip);
    sessions.set(ws, s);
    alive.set(ws, true);
    ws.on('pong', () => alive.set(ws, true));
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      const bytes = Buffer.isBuffer(data) ? data.length : Array.isArray(data) ? data.reduce((n, b) => n + b.length, 0) : data.byteLength;
      later(fromClient, () => rooms.onFrame(s, bytes, () => data.toString()));
    });
    ws.on('close', () => {
      sessions.delete(ws);
      rooms.onClose(s);
    });
    ws.on('error', () => { /* close follows */ });
  });

  // Fixed-rate loop: real elapsed time is fed to the rooms, which step their
  // matches in fixed ticks.
  let last = performance.now();
  const loop = setInterval(() => {
    const now = performance.now();
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    rooms.tick(dt);
  }, 1000 / TICK_HZ);

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (alive.get(ws) === false) { ws.terminate(); continue; }
      alive.set(ws, false);
      try { ws.ping(); } catch { /* ignore */ }
    }
  }, 15000);

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(opts.port ?? 3000, opts.host, () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : opts.port ?? 3000;
      log(`listening on http://localhost:${port} (WebSocket /ws${opts.fast ? ', FAST phases' : ''}${staticDir ? ', serving ' + staticDir : ''})`);
      let closing: Promise<void> | null = null;
      const close = (): Promise<void> => closing ??= new Promise<void>((done) => {
        stopping = true;
        clearInterval(loop);
        clearInterval(heartbeat);
        for (const r of rooms.rooms.values()) r.close();
        for (const ws of wss.clients) ws.terminate();
        wss.close();
        server.close(() => done());
        server.closeAllConnections?.();
      });
      const shutdown = async (message = RESTART_MESSAGE, flushMs = 1000): Promise<void> => {
        if (closing) return closing;
        stopping = true;
        const line = JSON.stringify({ t: 'error', message } satisfies ServerMsg);
        let told = 0;
        for (const ws of wss.clients) {
          if (ws.readyState !== ws.OPEN) continue;
          told++;
          try { ws.send(line); ws.close(CLOSE_RESTART, 'Server restarting'); } catch { /* gone */ }
        }
        if (told) log(`stopping: told ${told} connection${told === 1 ? '' : 's'} the server is restarting`);
        // Give the goodbyes a moment to leave; whoever has not closed by then is cut.
        const until = Date.now() + Math.max(0, flushMs);
        while (wss.clients.size > 0 && Date.now() < until) await new Promise((r) => setTimeout(r, 20));
        return close();
      };
      resolve({ port, rooms, close, shutdown });
    });
  });
}

const isMain = !!process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const port = Number(process.env.PORT) || 3000;
  const visitSeconds = Number(process.env.INHERITANCE_VISIT_SECONDS) || undefined;
  const trustProxy = trustProxyHops(process.env.TRUST_PROXY);
  const netsim = parseNetSim(process.env.INHERITANCE_NETSIM) ?? undefined;
  if (process.env.INHERITANCE_NETSIM && !netsim) console.warn('[server] INHERITANCE_NETSIM should look like 150,20,2 (round trip ms, jitter ms, loss %); ignored');
  if (netsim) console.log(`[server] simulating the network: ${netsim.rtt * 1000} ms round trip, ±${netsim.jitter * 1000} ms, ${netsim.loss * 100}% loss`);
  const headerEnv = process.env.CLIENT_ADDRESS_HEADER;
  const addressHeader = clientAddressHeader(headerEnv);
  if (headerEnv && !addressHeader) console.warn('[server] CLIENT_ADDRESS_HEADER should name one header that holds one address (not X-Forwarded-For: use TRUST_PROXY for that); ignored');
  if (addressHeader) console.log(`[server] client addresses are read from the ${addressHeader} header`);
  const metrics = metricsTarget(process.env.INHERITANCE_METRICS);
  const metricsFile = metrics.kind === 'file' ? metrics.file : undefined;
  if (metricsFile) console.log(`[server] playtest records go to ${metricsFile} (INHERITANCE_METRICS=off to stop, =log to print them here)`);
  if (metrics.kind === 'log') console.log(`[server] playtest records are printed here, one line each, starting ${RECORD_PREFIX.trim()}`);
  let turn: TurnConfig | null = null;
  try { turn = turnFromEnv(process.env); } catch (err) {
    // Better no server than one that hands out addresses it was told to hide.
    console.error(`[server] the voice relay is not set up right: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
  if (turn) console.log(`[server] voice relay: ${turn.urls.join(', ')}${turn.relayOnly ? ' (relay only: players never connect directly)' : ''}`);
  startServer({
    port, host: process.env.INHERITANCE_HOST || undefined, turn, fast: process.env.INHERITANCE_FAST === '1', visitSeconds, trustProxy, clientAddressHeader: addressHeader,
    netsim, metricsFile, record: metrics.kind === 'log' ? logRecords() : undefined, sourceMaps: sourceMapsFromEnv(process.env),
  }).then((h) => {
    let stopped = false;
    const stop = (): void => {
      if (stopped) return;
      stopped = true;
      // Whatever happens, be gone well inside a host's shutdown window.
      setTimeout(() => process.exit(0), 5000).unref();
      void h.shutdown().then(() => process.exit(0));
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  }).catch((err) => {
    console.error('[server] failed to start:', err);
    process.exit(1);
  });
}
