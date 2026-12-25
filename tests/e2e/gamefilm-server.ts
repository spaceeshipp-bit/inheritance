// The game server on a clock that only moves when told to (for gamefilm.ts, which starts this as a child process).
import { WebSocket } from 'ws';
type Job = { fn: () => void; at: number; every: number };
const jobs = new Map<number, Job>(), real = { set: globalThis.setTimeout, every: globalThis.setInterval, off: globalThis.clearTimeout, offEvery: globalThis.clearInterval };
let now = 1000, id = 1e6;
const add = (fn: () => void, ms: number, every: number): unknown => { const k = id++; jobs.set(k, { fn, at: now + (ms || 0), every }); return { k, unref: () => ({ k }), ref: () => ({ k }), [Symbol.toPrimitive]: () => k }; };
const { startServer } = await import('../../server/index.js');
// (Only what the game itself times: its loop is set up inside startServer, below.)
performance.now = () => now;
globalThis.setInterval = ((fn: () => void, ms: number) => add(fn, ms, ms || 1)) as unknown as typeof setInterval;
globalThis.clearInterval = ((h: { k?: number } | undefined) => { if (h?.k) jobs.delete(h.k); else real.offEvery(h as never); }) as typeof clearInterval;
const s = await startServer({ port: Number(process.env.FILM_PORT), staticDir: process.env.FILM_CLIENT!, quiet: true, fast: true, visitSeconds: 240, seed: Number(process.env.FILM_SEED ?? 7) });
// Both ends count what they send, and wait for what the other has sent, so that a film is the same however busy the computer is.
let sent = 0, got = 0;
const P = WebSocket.prototype as unknown as { send: (...a: unknown[]) => void; emit: (e: string, ...a: unknown[]) => boolean }, send = P.send, emit = P.emit;
P.send = function (...a) { sent++; return send.apply(this, a); };
P.emit = function (e, ...a) { const r = emit.call(this, e, ...a); if (e === 'message') got++; return r; };
process.on('message', async ({ ms, from }: { ms: number; from: number }) => {
  for (let i = 0; got < from && i < 2000; i++) await new Promise((r) => real.set(r, 1));
  const to = now + ms;
  for (;;) {
    let next: Job | null = null;
    for (const j of jobs.values()) if (j.at <= to && (!next || j.at < next.at)) next = j;
    if (!next) break;
    now = Math.max(now, next.at); next.at += next.every; next.fn();
  }
  now = to;
  process.send!(sent);
});
process.on('disconnect', () => process.exit(0));
process.send!('up');
void s;
