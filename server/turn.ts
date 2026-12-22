// The voice relay (TURN). Players' voices go straight from browser to browser,
// which some firewalls stop and which shows every player the others' IP
// addresses. With a TURN relay configured, each client is handed credentials for
// it: short-lived ones that this server makes up itself from a secret it shares
// with the relay (coturn's `use-auth-secret`, the "TURN REST API" scheme), so the
// secret never leaves the two servers and a copied credential soon goes stale.
//
//   TURN_URLS         turn: and turns: addresses, separated by commas
//   TURN_SECRET       the relay's static-auth-secret (or TURN_SECRET_FILE, a file holding it)
//   TURN_TTL          how long a credential lasts, in seconds (default an hour)
//   VOICE_RELAY_ONLY  1: voice goes through the relay or not at all, so nobody learns anyone's address
//
// With none of them set, nothing changes: clients use the public STUN server and
// connect directly.
import { createHmac, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IceMsg, RtcSignal } from '../shared/protocol.js';

export interface TurnConfig {
  urls: string[];
  secret: string;
  /** Seconds a credential lasts. */
  ttl: number;
  relayOnly: boolean;
}

/** A credential lasts at least this long: long enough to be used, renewed at half its life, and survive a slow clock. */
const MIN_TTL = 120;
const MAX_TTL = 24 * 3600;
const DEFAULT_TTL = 3600;

/** turn:host[:port][?transport=udp|tcp] (RFC 7065); IPv6 in brackets. */
const TURN_URL = /^turns?:(\[[0-9a-fA-F:.]+\]|[A-Za-z0-9.-]+)(:\d{1,5})?(\?transport=(udp|tcp))?$/;

/**
 * The relay from the environment; null when none is set up. Throws, saying what
 * is wrong, on a half-finished one: carrying on without it would quietly show
 * players each other's addresses, which is what it was meant to stop.
 */
export function turnFromEnv(env: Record<string, string | undefined>, read: (file: string) => string = (f) => readFileSync(f, 'utf8')): TurnConfig | null {
  const urls = (env.TURN_URLS ?? '').split(',').map((u) => u.trim()).filter(Boolean);
  const file = env.TURN_SECRET_FILE?.trim();
  let secret = env.TURN_SECRET?.trim() ?? '';
  if (file) {
    if (secret) throw new Error('set TURN_SECRET or TURN_SECRET_FILE, not both');
    try { secret = read(file).trim(); } catch (err) { throw new Error(`cannot read TURN_SECRET_FILE (${file}): ${err instanceof Error ? err.message : String(err)}`); }
    if (!secret) throw new Error(`TURN_SECRET_FILE (${file}) is empty`);
  }
  const only = (env.VOICE_RELAY_ONLY ?? '').trim();
  if (!['', '0', '1'].includes(only)) throw new Error(`VOICE_RELAY_ONLY should be 1 or 0, not "${only}"`);
  const relayOnly = only === '1';
  if (!urls.length && !secret) {
    if (relayOnly) throw new Error('VOICE_RELAY_ONLY=1 needs a relay: set TURN_URLS and TURN_SECRET');
    return null;
  }
  if (!urls.length) throw new Error('TURN_SECRET is set but TURN_URLS is not');
  if (!secret) throw new Error('TURN_URLS is set but TURN_SECRET is not');
  const bad = urls.find((u) => !TURN_URL.test(u));
  if (bad) throw new Error(`TURN_URLS: "${bad}" is not a turn: or turns: address (such as turn:relay.example.com:3478?transport=udp)`);
  const t = env.TURN_TTL?.trim();
  const ttl = t ? Number(t) : DEFAULT_TTL;
  if (!Number.isInteger(ttl) || ttl < MIN_TTL || ttl > MAX_TTL) throw new Error(`TURN_TTL should be a whole number of seconds from ${MIN_TTL} to ${MAX_TTL}, not "${t}"`);
  return { urls, secret, ttl, relayOnly };
}

/**
 * A credential good until `expiry` (Unix seconds): the name says when it runs
 * out and who asked, and the password signs the name with the shared secret, so
 * the relay can check both without being told about either.
 */
export function turnCredential(secret: string, expiry: number, who: string): { username: string; credential: string } {
  const username = `${Math.floor(expiry)}:${who}`;
  return { username, credential: createHmac('sha1', secret).update(username).digest('base64') };
}

/**
 * What to tell a client about reaching the others. The relay sees a random name
 * for each credential, never a player's.
 */
export function iceFor(t: TurnConfig, unixNow = Date.now() / 1000): IceMsg {
  return {
    t: 'ice', relayOnly: t.relayOnly, expiresIn: t.ttl,
    servers: [{ urls: t.urls, ...turnCredential(t.secret, unixNow + t.ttl, randomBytes(9).toString('base64url')) }],
  };
}

const CANDIDATE_TYPE = / typ (host|srflx|prflx|relay)\b/;
/** The address a relayed candidate was made from is the player's own: blank it, as browsers should already. */
const blankOrigin = (c: string): string => c.replace(/ raddr \S+/, ' raddr 0.0.0.0').replace(/ rport \d+/, ' rport 0');

/**
 * Relay-only, enforced on the way through: a voice signal with every address
 * that is not the relay's taken out, or null when nothing is left to pass on.
 * Clients are told to gather no others; this holds for one that does anyway (an
 * old page, a browser that ignores it).
 */
export function relayedOnly(data: RtcSignal): RtcSignal | null {
  if (data.type === 'ice') {
    const c = data.candidate;
    if (!c?.candidate) return data; // the end of the candidates
    if (CANDIDATE_TYPE.exec(c.candidate)?.[1] !== 'relay') return null;
    return { type: 'ice', candidate: { ...c, candidate: blankOrigin(c.candidate) } };
  }
  const lines = data.sdp.split(/\r?\n/).flatMap((l) => {
    if (l.startsWith('a=candidate:')) return CANDIDATE_TYPE.exec(l)?.[1] === 'relay' ? [blankOrigin(l)] : [];
    // The media's default address repeats one of the candidates, any of them; ICE does not use it.
    if (l.startsWith('c=IN IP')) return ['c=IN IP4 0.0.0.0'];
    if (l.startsWith('a=rtcp:')) return ['a=rtcp:9 IN IP4 0.0.0.0'];
    return [l];
  });
  return { type: data.type, sdp: lines.join('\r\n') };
}
