// The voice relay (server/turn.ts, review S21): set up from the environment or
// refused outright, credentials any coturn would take, handed out and renewed by
// the room, and relay-only kept on the signalling's way through the server.
// tests/e2e/turn.e2e.ts plays through a real coturn where one is installed.
import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION } from '../../shared/constants.js';
import type { IceMsg, RtcSignal, ServerMsg } from '../../shared/protocol.js';
import { RoomManager, type Conn } from '../../server/room.js';
import { iceFor, relayedOnly, turnCredential, turnFromEnv, type TurnConfig } from '../../server/turn.js';

const GOOD = { TURN_URLS: 'turn:relay.example.com:3478?transport=udp, turns:relay.example.com:5349', TURN_SECRET: 'nana-knows' };
const TURN: TurnConfig = { urls: ['turn:relay.example.com:3478'], secret: 'nana-knows', ttl: 600, relayOnly: true };

describe('setting up the relay', () => {
  it('nothing set: no relay, as before', () => {
    expect(turnFromEnv({})).toBeNull();
    expect(turnFromEnv({ TURN_URLS: ' ', TURN_SECRET: '', VOICE_RELAY_ONLY: '0' })).toBeNull();
  });
  it('addresses, a secret, and the defaults', () => {
    expect(turnFromEnv(GOOD)).toEqual({ urls: ['turn:relay.example.com:3478?transport=udp', 'turns:relay.example.com:5349'], secret: 'nana-knows', ttl: 3600, relayOnly: false });
    expect(turnFromEnv({ ...GOOD, TURN_TTL: '900', VOICE_RELAY_ONLY: '1' })).toMatchObject({ ttl: 900, relayOnly: true });
    expect(turnFromEnv({ TURN_URLS: 'turn:[2001:db8::1]:3478', TURN_SECRET: 'x' })?.urls).toEqual(['turn:[2001:db8::1]:3478']);
  });
  it('the secret can come from a file', () => {
    expect(turnFromEnv({ TURN_URLS: GOOD.TURN_URLS, TURN_SECRET_FILE: '/run/secrets/turn' }, (f) => (f === '/run/secrets/turn' ? 'from-a-file\n' : ''))?.secret).toBe('from-a-file');
  });
  it('a half-finished setup is refused, without saying the secret', () => {
    const bad: Record<string, string>[] = [
      { VOICE_RELAY_ONLY: '1' }, { TURN_URLS: GOOD.TURN_URLS }, { TURN_SECRET: 'nana-knows' },
      { ...GOOD, TURN_URLS: 'relay.example.com' }, { ...GOOD, TURN_URLS: 'stun:relay.example.com' }, { ...GOOD, TURN_URLS: 'turn:nana:secret@relay.example.com' },
      { ...GOOD, TURN_TTL: '5' }, { ...GOOD, TURN_TTL: 'an hour' }, { ...GOOD, TURN_TTL: '9999999' }, { ...GOOD, VOICE_RELAY_ONLY: 'yes' },
      { ...GOOD, TURN_SECRET_FILE: '/x' },
    ];
    for (const env of bad) {
      let said = '';
      try { turnFromEnv(env); } catch (err) { said = (err as Error).message; }
      expect(said, JSON.stringify(env)).not.toBe('');
      expect(said).not.toContain('nana-knows');
    }
    expect(() => turnFromEnv({ TURN_URLS: GOOD.TURN_URLS, TURN_SECRET_FILE: '/nowhere/at/all' })).toThrow(/cannot read/);
    expect(() => turnFromEnv({ TURN_URLS: GOOD.TURN_URLS, TURN_SECRET_FILE: '/x' }, () => ' \n')).toThrow(/empty/);
  });
});

describe('credentials', () => {
  it('are the name signed with the secret, as openssl signs it', () => {
    // printf '%s' '1767225600:abcDEF_12-34' | openssl dgst -sha1 -hmac 'nana-knows' -binary | base64
    expect(turnCredential('nana-knows', 1767225600.9, 'abcDEF_12-34')).toEqual({ username: '1767225600:abcDEF_12-34', credential: 'xeLATGBuo+U4yeC+Ifwccw1coaQ=' });
  });
  it('run out when they say, name nobody, and never carry the secret', () => {
    const a = iceFor(TURN, 1000), b = iceFor(TURN, 1000);
    expect(a.servers[0].username).toMatch(/^1600:[\w-]{12}$/);
    expect(a.servers[0].username).not.toBe(b.servers[0].username);
    expect(a).toMatchObject({ t: 'ice', relayOnly: true, expiresIn: 600 });
    expect(JSON.stringify(a)).not.toContain(TURN.secret);
  });
});

const CAND = (typ: string, addr: string, extra = '') => `candidate:1 1 udp 2113937151 ${addr} 50000 typ ${typ}${extra} generation 0`;

describe('relay-only signalling', () => {
  it('passes the relay\'s addresses on, and no other', () => {
    const ice = (c: string): RtcSignal => ({ type: 'ice', candidate: { candidate: c, sdpMid: '0', sdpMLineIndex: 0 } });
    expect(relayedOnly(ice(CAND('host', '192.168.1.20')))).toBeNull();
    expect(relayedOnly(ice(CAND('srflx', '203.0.113.9', ' raddr 192.168.1.20 rport 50000')))).toBeNull();
    expect(relayedOnly(ice(CAND('prflx', '203.0.113.9')))).toBeNull();
    expect(relayedOnly(ice('candidate:nonsense 203.0.113.9'))).toBeNull();
    const r = relayedOnly(ice(CAND('relay', '198.51.100.7', ' raddr 203.0.113.9 rport 61000')));
    expect(r).toMatchObject({ type: 'ice', candidate: { sdpMid: '0', candidate: CAND('relay', '198.51.100.7', ' raddr 0.0.0.0 rport 0') } });
    expect(relayedOnly({ type: 'ice', candidate: null })).toEqual({ type: 'ice', candidate: null });
  });
  it('takes addresses out of offers and answers, and leaves the rest alone', () => {
    const sdp = ['v=0', 'o=- 42 2 IN IP4 127.0.0.1', 's=-', 'm=audio 50000 UDP/TLS/RTP/SAVPF 111', 'c=IN IP4 203.0.113.9', 'a=rtcp:50001 IN IP4 203.0.113.9',
      `a=${CAND('host', '192.168.1.20')}`, `a=${CAND('srflx', '203.0.113.9', ' raddr 192.168.1.20 rport 50000')}`,
      `a=${CAND('relay', '198.51.100.7', ' raddr 203.0.113.9 rport 61000')}`, 'a=ice-ufrag:abcd', 'a=rtpmap:111 opus/48000/2', ''].join('\r\n');
    const out = relayedOnly({ type: 'offer', sdp }) as { type: string; sdp: string };
    expect(out.type).toBe('offer');
    expect(out.sdp).not.toMatch(/203\.0\.113|192\.168/);
    expect(out.sdp).toContain('198.51.100.7');
    for (const keep of ['o=- 42 2 IN IP4 127.0.0.1', 'a=ice-ufrag:abcd', 'a=rtpmap:111 opus/48000/2']) expect(out.sdp).toContain(`${keep}\r\n`);
  });
});

describe('the room', () => {
  function world(turn: TurnConfig | null) {
    let now = 1000;
    const mgr = new RoomManager({ now: () => now, seed: 7, turn });
    const join = (name: string, room: string, token?: string) => {
      const msgs: ServerMsg[] = [];
      const conn: Conn = { send: (d: string) => { msgs.push(JSON.parse(d) as ServerMsg); }, close: () => {} };
      const s = mgr.connect(conn, '');
      mgr.onRaw(s, JSON.stringify({ t: 'hello', name, room, protocol: PROTOCOL_VERSION, ...(token ? { token } : {}) }));
      const w = msgs.find((m) => m.t === 'welcome') as Extract<ServerMsg, { t: 'welcome' }>;
      return { msgs, s, w, ice: () => msgs.filter((m): m is IceMsg => m.t === 'ice'), send: (m: object) => mgr.onRaw(s, JSON.stringify(m)) };
    };
    return { mgr, join, pass: (secs: number) => { for (let i = 0; i < secs; i++) { now += 1; mgr.tick(1 / 30); } } };
  }

  it('hands each player their own credentials before anyone to use them with', () => {
    const w = world(TURN);
    const a = w.join('Ann', ''), b = w.join('Bea', a.w.room);
    for (const p of [a, b]) {
      expect(p.ice()).toHaveLength(1);
      expect(p.msgs.findIndex((m) => m.t === 'ice')).toBeLessThan(p.msgs.findIndex((m) => m.t === 'peers'));
    }
    expect(a.ice()[0].servers[0].username).not.toBe(b.ice()[0].servers[0].username);
  });

  it('renews them at half their life, again and again, and on a rejoin; not to someone who is gone', () => {
    const w = world(TURN);
    const a = w.join('Ann', ''), b = w.join('Bea', a.w.room);
    w.pass(299);
    expect(a.ice()).toHaveLength(1);
    w.pass(2);
    expect(a.ice()).toHaveLength(2);
    w.mgr.onClose(b.s);
    w.pass(300);
    expect(a.ice()).toHaveLength(3);
    expect(b.ice()).toHaveLength(2);
    const again = w.join('Ann', a.w.room, a.w.token);
    expect(again.w.you).toBe(a.w.you);
    expect(again.ice()).toHaveLength(1);
  });

  it('with no relay: nobody is told of one, and signals pass untouched', () => {
    const w = world(null);
    const a = w.join('Ann', ''), b = w.join('Bea', a.w.room);
    const candidate = { candidate: CAND('host', '192.168.1.20'), sdpMid: '0', sdpMLineIndex: 0 };
    a.send({ t: 'rtc', to: b.w.you, data: { type: 'ice', candidate } });
    w.pass(5000);
    expect(a.ice()).toHaveLength(0);
    expect(b.msgs.filter((m) => m.t === 'rtc')).toEqual([{ t: 'rtc', from: a.w.you, data: { type: 'ice', candidate } }]);
  });

  it('relay-only holds even for a client that offers its own address; a relay without it lets both through', () => {
    for (const relayOnly of [true, false]) {
      const w = world({ ...TURN, relayOnly });
      const a = w.join('Ann', ''), b = w.join('Bea', a.w.room);
      for (const c of [CAND('host', '192.168.1.20'), CAND('relay', '198.51.100.7')]) a.send({ t: 'rtc', to: b.w.you, data: { type: 'ice', candidate: { candidate: c, sdpMid: '0', sdpMLineIndex: 0 } } });
      expect(b.msgs.filter((m) => m.t === 'rtc')).toHaveLength(relayOnly ? 1 : 2);
      expect(JSON.stringify(b.msgs).includes('192.168.1.20')).toBe(!relayOnly);
    }
  });
});
