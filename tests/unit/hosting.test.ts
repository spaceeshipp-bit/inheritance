// Hosting: the client-address header, prepared compressed files, source maps,
// playtest records in the log, a polite stop, and the Render Blueprint.
import fs from 'node:fs';
import http, { type IncomingMessage } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { PROTOCOL_VERSION } from '../../shared/constants.js';
import type { ServerMsg } from '../../shared/protocol.js';
import {
  acceptedEncodings, logRecords, metricsTarget, sourceMapsFromEnv, startServer, RECORD_PREFIX, RESTART_MESSAGE, type ServerHandle,
} from '../../server/index.js';
import { clientAddress, clientAddressHeader } from '../../server/limits.js';
import { RoomManager, type Conn, type Session } from '../../server/room.js';

const repo = path.resolve(__dirname, '../..');

function req(remote: string, headers: Record<string, string | string[]>): IncomingMessage {
  return { socket: { remoteAddress: remote }, headers } as unknown as IncomingMessage;
}

describe('CLIENT_ADDRESS_HEADER', () => {
  it('accepts one plain header name and nothing else', () => {
    expect(clientAddressHeader(undefined)).toBe('');
    expect(clientAddressHeader('')).toBe('');
    expect(clientAddressHeader(' CF-Connecting-IP ')).toBe('cf-connecting-ip');
    expect(clientAddressHeader('true-client-ip')).toBe('true-client-ip');
    expect(clientAddressHeader('bad header')).toBe('');
    expect(clientAddressHeader('a,b')).toBe('');
    expect(clientAddressHeader('x'.repeat(80))).toBe('');
  });

  it('refuses X-Forwarded-For, whose left end the client writes', () => {
    expect(clientAddressHeader('X-Forwarded-For')).toBe('');
    expect(clientAddressHeader('forwarded')).toBe('');
  });

  it('is never read unless named', () => {
    const r = req('10.0.0.7', { 'cf-connecting-ip': '203.0.113.9', 'x-forwarded-for': '203.0.113.9' });
    expect(clientAddress(r, 0)).toBe('10.0.0.7');
    expect(clientAddress(r, 0, '')).toBe('10.0.0.7');
  });

  it('gives each player their own address when the host sets the header', () => {
    expect(clientAddress(req('10.0.0.7', { 'cf-connecting-ip': '203.0.113.9' }), 0, 'cf-connecting-ip')).toBe('203.0.113.9');
    expect(clientAddress(req('10.0.0.7', { 'cf-connecting-ip': '2001:db8:1:2:3:4:5:6' }), 0, 'cf-connecting-ip')).toBe('2001:db8:1:2::/64');
    expect(clientAddress(req('10.0.0.7', { 'cf-connecting-ip': '::ffff:203.0.113.9' }), 0, 'cf-connecting-ip')).toBe('203.0.113.9');
  });

  it('wins over TRUST_PROXY, so a forged X-Forwarded-For changes nothing', () => {
    const r = req('10.0.0.7', { 'cf-connecting-ip': '203.0.113.9', 'x-forwarded-for': '198.51.100.1, 198.51.100.2' });
    expect(clientAddress(r, 1, 'cf-connecting-ip')).toBe('203.0.113.9');
  });

  it('exempts the connection, rather than counting it against the proxy, when the header is missing or not one address', () => {
    const cases: Record<string, string | string[]>[] = [{}, { 'cf-connecting-ip': '' }, { 'cf-connecting-ip': 'unknown' }, { 'cf-connecting-ip': '203.0.113.9, 10.0.0.1' }, { 'cf-connecting-ip': ['203.0.113.9', '203.0.113.10'] }];
    for (const headers of cases) {
      expect(clientAddress(req('10.0.0.7', headers), 0, 'cf-connecting-ip')).toBe('');
    }
  });
});

describe('behind a host whose proxy is the only address the server sees', () => {
  // Every socket here comes from 127.0.0.1, which is exempt anyway, so the limit is
  // exercised through the header: that is exactly what the server would count.
  let server: ServerHandle;
  const open = (headers: Record<string, string>): Promise<{ ws: WebSocket; refused: boolean }> => new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`, { headers });
    let refused = false;
    ws.on('message', (d) => { if ((JSON.parse(d.toString()) as ServerMsg & { refused?: boolean }).refused) refused = true; });
    ws.once('error', reject);
    ws.once('open', () => setTimeout(() => resolve({ ws, refused }), 60));
  });
  beforeAll(async () => {
    server = await startServer({ port: 0, host: '127.0.0.1', quiet: true, staticDir: '/nonexistent', clientAddressHeader: 'CF-Connecting-IP', limits: { socketsPerIp: 2 } });
  });
  afterAll(async () => { await server.close(); });

  it('counts sockets per player address, and lets a whole lobby in when the header is missing', async () => {
    const socks: WebSocket[] = [];
    const a1 = await open({ 'cf-connecting-ip': '203.0.113.1' });
    const a2 = await open({ 'cf-connecting-ip': '203.0.113.1' });
    const a3 = await open({ 'cf-connecting-ip': '203.0.113.1' });
    const b1 = await open({ 'cf-connecting-ip': '203.0.113.2' });
    socks.push(a1.ws, a2.ws, a3.ws, b1.ws);
    expect([a1.refused, a2.refused, a3.refused, b1.refused]).toEqual([false, false, true, false]);
    // No header at all (the host does not send it after all): nobody is refused.
    for (let i = 0; i < 9; i++) {
      const c = await open({});
      socks.push(c.ws);
      expect(c.refused).toBe(false);
    }
    for (const ws of socks) ws.terminate();
  });
});

describe('playtest records in the log', () => {
  it('reads INHERITANCE_METRICS', () => {
    expect(metricsTarget(undefined)).toEqual({ kind: 'file', file: 'data/playtests.jsonl' });
    expect(metricsTarget('')).toEqual({ kind: 'file', file: 'data/playtests.jsonl' });
    expect(metricsTarget('off')).toEqual({ kind: 'off' });
    expect(metricsTarget('log')).toEqual({ kind: 'log' });
    expect(metricsTarget(' LOG ')).toEqual({ kind: 'log' });
    expect(metricsTarget('/tmp/x.jsonl')).toEqual({ kind: 'file', file: '/tmp/x.jsonl' });
  });

  it('prints each record as one line that can be picked out and parsed', () => {
    const lines: string[] = [];
    const record = logRecords((t) => lines.push(t));
    record({ type: 'survey', q: 'laughed', a: 'yes', note: 'two\nlines' });
    record({ type: 'match', seconds: 300 });
    expect(lines).toHaveLength(2);
    for (const l of lines) {
      expect(l.startsWith(RECORD_PREFIX)).toBe(true);
      expect(l).not.toContain('\n');
    }
    expect(JSON.parse(lines[0].slice(RECORD_PREFIX.length))).toEqual({ type: 'survey', q: 'laughed', a: 'yes', note: 'two\nlines' });
  });

  it('a played match and a survey click reach the log with no name, player id, token or address in them', () => {
    let now = 1000;
    const lines: string[] = [];
    const mgr = new RoomManager({ now: () => now, fast: true, seed: 3, record: logRecords((t) => lines.push(t)) });
    const join = (name: string, room: string, ip: string): { s: Session; w: Extract<ServerMsg, { t: 'welcome' }> } => {
      const msgs: ServerMsg[] = [];
      const conn: Conn = { send: (d) => { msgs.push(JSON.parse(d) as ServerMsg); }, close: () => {} };
      const s = mgr.connect(conn, ip);
      mgr.onRaw(s, JSON.stringify({ t: 'hello', name, room, protocol: PROTOCOL_VERSION }));
      return { s, w: msgs.find((m) => m.t === 'welcome') as Extract<ServerMsg, { t: 'welcome' }> };
    };
    const ann = join('Zebedee Quince', '', '203.0.113.77');
    const bob = join('Ottoline Marsh', ann.w.room, '2001:db8:1:2::/64');
    mgr.onRaw(ann.s, JSON.stringify({ t: 'lobby', willingGrandma: true }));
    mgr.onRaw(ann.s, JSON.stringify({ t: 'start' }));
    const room = mgr.rooms.get(ann.w.room)!;
    expect(room.match).not.toBeNull();
    for (let i = 0; i < 400 * 30 && room.match; i++) {
      now += 1 / 30;
      mgr.tick(1 / 30);
      if (room.match?.phase === 'results') mgr.onRaw(bob.s, JSON.stringify({ t: 'survey', q: 'laughed', a: 'yes' }));
    }
    expect(room.match).toBeNull();
    const text = lines.join('\n');
    expect(lines.filter((l) => l.startsWith('[playtest] {"type":"match"'))).toHaveLength(1);
    expect(text).toContain('"type":"survey"');
    for (const secret of ['Zebedee', 'Quince', 'Ottoline', 'Marsh', '203.0.113', '2001:db8', ann.w.you, bob.w.you, ann.w.token, bob.w.token, ann.w.room]) {
      expect(text).not.toContain(secret);
    }
  });
});

describe('static files', () => {
  let server: ServerHandle;
  let quiet: ServerHandle;
  let dir = '';
  const js = `console.log(${JSON.stringify('inheritance '.repeat(600))});\n`;

  const get = (port: number, p: string, headers: Record<string, string> = {}, method = 'GET'): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> =>
    new Promise((resolve, reject) => {
      const r = http.request({ host: '127.0.0.1', port, path: p, method, headers }, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
      });
      r.on('error', reject);
      r.end();
    });

  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inh-static-'));
    fs.mkdirSync(path.join(dir, 'assets'));
    fs.writeFileSync(path.join(dir, 'index.html'), `<!doctype html><title>t</title>${'<p>hello</p>'.repeat(200)}`);
    fs.writeFileSync(path.join(dir, 'assets/app.js'), js);
    fs.writeFileSync(path.join(dir, 'assets/app.js.map'), '{"version":3}');
    fs.writeFileSync(path.join(dir, 'assets/pic.png'), Buffer.alloc(3000, 7));
    fs.writeFileSync(path.join(dir, 'assets/stale.js'), js);
    fs.writeFileSync(path.join(dir, 'assets/stale.js.br'), zlib.brotliCompressSync(Buffer.from('old build')));
    fs.utimesSync(path.join(dir, 'assets/stale.js.br'), new Date(Date.now() - 60000), new Date(Date.now() - 60000));
    fs.writeFileSync(path.join(dir, 'assets/plain.js'), js);
    const { precompress } = await import(/* @vite-ignore */ path.join(repo, 'scripts/precompress.mjs') as string) as { precompress: (d: string) => { files: number; raw: number; br: number; gz: number } };
    // Only what the build makes: the stale copy and plain.js are left as set up above.
    const stale = fs.readFileSync(path.join(dir, 'assets/stale.js.br'));
    const done = precompress(dir);
    expect(done.files).toBe(4);
    expect(done.br).toBeLessThan(done.gz);
    expect(done.gz).toBeLessThan(done.raw / 5);
    fs.writeFileSync(path.join(dir, 'assets/stale.js.br'), stale);
    fs.utimesSync(path.join(dir, 'assets/stale.js.br'), new Date(Date.now() - 60000), new Date(Date.now() - 60000));
    fs.rmSync(path.join(dir, 'assets/stale.js.gz'));
    fs.rmSync(path.join(dir, 'assets/plain.js.br'));
    fs.rmSync(path.join(dir, 'assets/plain.js.gz'));
    server = await startServer({ port: 0, host: '127.0.0.1', quiet: true, staticDir: dir });
    quiet = await startServer({ port: 0, host: '127.0.0.1', quiet: true, staticDir: dir, sourceMaps: false });
  });
  afterAll(async () => {
    await server.close();
    await quiet.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('precompress leaves pictures and source maps alone', () => {
    expect(fs.existsSync(path.join(dir, 'assets/app.js.br'))).toBe(true);
    expect(fs.existsSync(path.join(dir, 'assets/app.js.gz'))).toBe(true);
    expect(fs.existsSync(path.join(dir, 'index.html.br'))).toBe(true);
    expect(fs.existsSync(path.join(dir, 'assets/pic.png.br'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'assets/app.js.map.br'))).toBe(false);
  });

  it('parses Accept-Encoding, honouring q=0', () => {
    expect([...acceptedEncodings('gzip, deflate, br')]).toEqual(['gzip', 'deflate', 'br']);
    expect(acceptedEncodings('br;q=0, gzip;q=0.5').has('br')).toBe(false);
    expect(acceptedEncodings('br;q=0, gzip;q=0.5').has('gzip')).toBe(true);
    expect(acceptedEncodings(undefined).size).toBe(0);
    expect(acceptedEncodings('*').has('br')).toBe(false);
  });

  it('sends brotli to browsers that take it, and the bytes come back as the file', async () => {
    const r = await get(server.port, '/assets/app.js', { 'accept-encoding': 'gzip, deflate, br, zstd' });
    expect(r.status).toBe(200);
    expect(r.headers['content-encoding']).toBe('br');
    expect(r.headers.vary).toBe('Accept-Encoding');
    expect(r.headers['content-type']).toBe('text/javascript; charset=utf-8');
    expect(r.headers['cache-control']).toContain('immutable');
    expect(Number(r.headers['content-length'])).toBe(r.body.length);
    expect(r.body.length).toBeLessThan(js.length / 5);
    expect(zlib.brotliDecompressSync(r.body).toString()).toBe(js);
  });

  it('sends gzip when that is all the browser takes, and the file itself when it takes neither', async () => {
    const g = await get(server.port, '/assets/app.js', { 'accept-encoding': 'gzip' });
    expect(g.headers['content-encoding']).toBe('gzip');
    expect(zlib.gunzipSync(g.body).toString()).toBe(js);
    for (const h of [{}, { 'accept-encoding': 'identity' }, { 'accept-encoding': 'br;q=0, gzip;q=0' }] as Record<string, string>[]) {
      const p = await get(server.port, '/assets/app.js', h);
      expect(p.headers['content-encoding']).toBeUndefined();
      expect(p.headers.vary).toBe('Accept-Encoding');
      expect(p.body.toString()).toBe(js);
      expect(Number(p.headers['content-length'])).toBe(js.length);
    }
  });

  it('compresses the page itself, also when it stands in for a route', async () => {
    for (const p of ['/', '/index.html', '/some/route']) {
      const r = await get(server.port, p, { 'accept-encoding': 'br' });
      expect(r.status).toBe(200);
      expect(r.headers['content-encoding']).toBe('br');
      expect(r.headers['cache-control']).toBe('no-cache');
      expect(zlib.brotliDecompressSync(r.body).toString()).toContain('<title>t</title>');
    }
  });

  it('HEAD says what GET would send, without the body', async () => {
    const r = await get(server.port, '/assets/app.js', { 'accept-encoding': 'br' }, 'HEAD');
    const full = await get(server.port, '/assets/app.js', { 'accept-encoding': 'br' });
    expect(r.status).toBe(200);
    expect(r.body.length).toBe(0);
    expect(r.headers['content-encoding']).toBe('br');
    expect(r.headers['content-length']).toBe(full.headers['content-length']);
  });

  it('never sends a compressed copy from an older build, and works without any', async () => {
    for (const p of ['/assets/stale.js', '/assets/plain.js']) {
      const r = await get(server.port, p, { 'accept-encoding': 'br, gzip' });
      expect(r.headers['content-encoding']).toBeUndefined();
      expect(r.body.toString()).toBe(js);
    }
  });

  it('pictures are sent as they are, with no Vary', async () => {
    const r = await get(server.port, '/assets/pic.png', { 'accept-encoding': 'br, gzip' });
    expect(r.headers['content-encoding']).toBeUndefined();
    expect(r.headers.vary).toBeUndefined();
    expect(r.body.length).toBe(3000);
  });

  it('the prepared copies cannot be fetched by name', async () => {
    expect((await get(server.port, '/assets/app.js.br')).status).toBe(404);
    expect((await get(server.port, '/assets/app.js.gz')).status).toBe(404);
    expect((await get(server.port, '/index.html.br')).status).toBe(404);
  });

  it('source maps are served only where asked for', async () => {
    expect((await get(server.port, '/assets/app.js.map')).status).toBe(200);
    expect((await get(quiet.port, '/assets/app.js.map')).status).toBe(404);
    expect((await get(quiet.port, '/assets/app.js')).status).toBe(200);
    expect(sourceMapsFromEnv({})).toBe(false);
    expect(sourceMapsFromEnv({ NODE_ENV: 'development' })).toBe(false);
    expect(sourceMapsFromEnv({ INHERITANCE_SOURCEMAPS: '1' })).toBe(true);
  });

  it('other methods are refused', async () => {
    const r = await get(server.port, '/', {}, 'POST');
    expect(r.status).toBe(405);
  });
});

describe('a polite stop', () => {
  const join = async (port: number, hello: Record<string, unknown>): Promise<{ ws: WebSocket; msgs: ServerMsg[]; closed: Promise<number> }> => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const msgs: ServerMsg[] = [];
    ws.on('message', (d) => msgs.push(JSON.parse(d.toString()) as ServerMsg));
    const closed = new Promise<number>((res) => ws.once('close', (code) => res(code)));
    await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
    ws.send(JSON.stringify({ t: 'hello', protocol: PROTOCOL_VERSION, ...hello }));
    for (let i = 0; i < 100 && !msgs.some((m) => m.t === 'welcome'); i++) await new Promise((r) => setTimeout(r, 20));
    return { ws, msgs, closed };
  };

  it('tells every player before closing, in a way their page redials on, and the room code works again afterwards', async () => {
    const first = await startServer({ port: 0, host: '127.0.0.1', quiet: true, staticDir: '/nonexistent' });
    const port = first.port;
    const ann = await join(port, { name: 'Ann', room: '' });
    const w = ann.msgs.find((m) => m.t === 'welcome') as Extract<ServerMsg, { t: 'welcome' }>;
    const bob = await join(port, { name: 'Bob', room: w.room });
    const idle = new WebSocket(`ws://127.0.0.1:${port}/ws`); // connected, never said hello
    await new Promise((res) => idle.once('open', res));
    const idleClosed = new Promise<number>((res) => idle.once('close', (code) => res(code)));

    const t0 = Date.now();
    await first.shutdown();
    expect(Date.now() - t0).toBeLessThan(3000);
    for (const p of [ann, bob]) {
      // 1012 "service restart": not one of the codes the client stops redialling on.
      expect(await p.closed).toBe(1012);
      const last = p.msgs[p.msgs.length - 1];
      expect(last).toEqual({ t: 'error', message: RESTART_MESSAGE });
      expect((last as { refused?: boolean }).refused).toBeUndefined();
    }
    expect(await idleClosed).toBe(1012);
    // A second call is harmless.
    await first.shutdown();
    await first.close();

    // The server comes back with nothing in memory. The page redials with its old
    // token and room code: it is given a seat in a new lobby under the same code.
    const second = await startServer({ port, host: '127.0.0.1', quiet: true, staticDir: '/nonexistent' });
    try {
      const again = await join(port, { name: 'Ann', room: w.room, token: w.token });
      const w2 = again.msgs.find((m) => m.t === 'welcome') as Extract<ServerMsg, { t: 'welcome' }>;
      expect(w2.room).toBe(w.room);
      expect(w2.token).not.toBe(w.token);
      const bobAgain = await join(port, { name: 'Bob', room: w.room, token: 'whatever-bob-had' });
      await new Promise((r) => setTimeout(r, 50));
      const lobby = bobAgain.msgs.filter((m) => m.t === 'lobby').pop() as Extract<ServerMsg, { t: 'lobby' }>;
      expect(lobby.room).toBe(w.room);
      expect(lobby.phase).toBe('lobby');
      expect(lobby.players.map((p) => p.name).sort()).toEqual(['Ann', 'Bob']);
      again.ws.terminate();
      bobAgain.ws.terminate();
    } finally {
      await second.close();
    }
  });

  it('takes no new players once it is stopping, and still stops if a socket never closes', async () => {
    const s = await startServer({ port: 0, host: '127.0.0.1', quiet: true, staticDir: '/nonexistent' });
    const ann = await join(s.port, { name: 'Ann', room: '' });
    // A socket that will not answer the close: paused, so the handshake never completes.
    ann.ws.pause();
    const t0 = Date.now();
    const stopping = s.shutdown('bye', 300);
    const late = new WebSocket(`ws://127.0.0.1:${s.port}/ws`);
    const lateFailed = new Promise<boolean>((res) => { late.once('error', () => res(true)); late.once('open', () => res(false)); });
    await stopping;
    expect(Date.now() - t0).toBeLessThan(2500);
    expect(await lateFailed).toBe(true);
    ann.ws.terminate();
  });
});

describe('render.yaml', () => {
  const text = fs.readFileSync(path.join(repo, 'render.yaml'), 'utf8');
  /** `key: value` lines of the one service (the file is flat enough to read this way; a real YAML parser checks it in review). */
  const field = (key: string): string | undefined => new RegExp(`^\\s{4}${key}:\\s*(.+?)\\s*$`, 'm').exec(text)?.[1];
  const envVar = (key: string): string | undefined => new RegExp(`- key: ${key}\\n\\s+value:\\s*(.+?)\\s*$`, 'm').exec(text)?.[1];

  it('is one node web service with a health check the server answers', () => {
    expect(text.match(/^\s*- type:/gm)).toHaveLength(1);
    expect(text).toMatch(/^\s*- type: web$/m);
    expect(field('runtime')).toBe('node');
    expect(field('healthCheckPath')).toBe('/health');
    expect(['free', '0.5c-512mb']).toContain(field('plan'));
    expect(['oregon', 'ohio', 'virginia', 'frankfurt', 'singapore']).toContain(field('region'));
  });

  it('never redeploys on a push, and "off" is a string, not a YAML boolean', () => {
    expect(field('autoDeployTrigger')).toBe('"off"');
    expect(text).not.toMatch(/^\s*autoDeploy:/m);
  });

  it('runs exactly one instance: nothing scales it', () => {
    const n = field('numInstances');
    expect(n === undefined || n === '1').toBe(true);
    expect(text).not.toMatch(/^\s*scaling:/m);
  });

  it('installs the build tools whatever NODE_ENV says, and starts node directly so SIGTERM reaches the server', () => {
    expect(field('buildCommand')).toBe('npm ci --include=dev && npm run build');
    expect(field('startCommand')).toBe('node --import tsx server/index.ts');
    const pkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8')) as { dependencies: Record<string, string>; scripts: Record<string, string> };
    // What the start command needs at run time must not be a devDependency.
    expect(Object.keys(pkg.dependencies)).toEqual(expect.arrayContaining(['tsx', 'ws']));
    expect(pkg.scripts.build).toContain('precompress');
    expect(pkg.scripts.share).toBe('node scripts/share.mjs');
  });

  it('pins Node, sends playtest records to the log and names an address header the server accepts', () => {
    expect(envVar('NODE_VERSION')).toMatch(/^2[2-9]\.\d+\.\d+$/);
    expect(envVar('INHERITANCE_HOST')).toBe('0.0.0.0');
    expect(metricsTarget(envVar('INHERITANCE_METRICS'))).toEqual({ kind: 'log' });
    expect(clientAddressHeader(envVar('CLIENT_ADDRESS_HEADER'))).toBe('cf-connecting-ip');
    expect(text).not.toMatch(/TRUST_PROXY/);
    const delay = Number(field('maxShutdownDelaySeconds'));
    expect(delay).toBeGreaterThanOrEqual(1);
    expect(delay).toBeLessThanOrEqual(300);
  });

  it('holds no secret', () => {
    expect(text).not.toMatch(/^\s*- key: .*(SECRET|TOKEN|PASSWORD)/m);
  });
});
