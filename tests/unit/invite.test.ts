// Invite links (client/src/invite.ts): what a link means when the page opens,
// what the address bar holds afterwards, and the seat a reload gets back
// (client/src/net.ts savedSeat).
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addressFor, arrivalLine, arrivals, badRoomNote, hostReach, inviteUrl, needsDesk, reachNote, readLink, refusalAdvice, startPlan,
} from '../../client/src/invite.js';
import { Net, savedSeat, type LinkHandlers } from '../../client/src/net.js';
import { ROOM_ALPHABET, normRoomCode } from '../../server/validate.js';
import { MAX_PLAYERS, PROTOCOL_VERSION } from '../../shared/constants.js';

const none = (): null => null;

describe('reading a link', () => {
  it('takes a valid room, upper-cased, and a trimmed name', () => {
    expect(readLink('?room=abcde')).toEqual({ room: 'ABCDE', badRoom: '', name: '' });
    expect(readLink('?name=%20Ann%20&room=ABCDE&gfx=low')).toEqual({ room: 'ABCDE', badRoom: '', name: 'Ann' });
    expect(readLink('')).toEqual({ room: '', badRoom: '', name: '' });
  });
  it('reports a code that is not a real one (wrong length, or I, O, 0, 1) and never treats it as a room', () => {
    for (const bad of ['ABC', 'ABCDEF', 'ABCD0', 'ABCDI', 'AB CD', '<b>']) {
      const l = readLink(`?room=${encodeURIComponent(bad)}`);
      expect(l.room).toBe('');
      expect(l.badRoom).toBe(bad.toUpperCase());
    }
    expect(readLink(`?room=${'Z'.repeat(400)}`).badRoom.length).toBeLessThanOrEqual(12);
  });
  it('accepts every character the server makes codes from', () => {
    for (const c of ROOM_ALPHABET) expect(readLink(`?room=AAAA${c}`).room).toBe(`AAAA${c}`);
    // ...and agrees with the server on what is not a code.
    for (const bad of ['ABC', 'ABCD0', 'ABCDI', 'ABCDEF']) expect(normRoomCode(bad)).toBeNull();
  });
});

describe('what to do when the page opens', () => {
  it('a friend\'s link with nothing saved is an invitation', () => {
    expect(startPlan(readLink('?room=ABCDE'), none)).toEqual({ do: 'invited', room: 'ABCDE' });
  });
  it('an explicit name and room joins at once', () => {
    expect(startPlan(readLink('?name=Ann&room=ABCDE'), none)).toEqual({ do: 'join', name: 'Ann', room: 'ABCDE' });
  });
  it('a reload with this tab\'s seat saved goes straight back under the saved name', () => {
    const saved = (room: string): string | null => (room === 'ABCDE' ? 'Bob' : null);
    expect(startPlan(readLink('?room=ABCDE'), saved)).toEqual({ do: 'join', name: 'Bob', room: 'ABCDE' });
    expect(startPlan(readLink('?room=QRSTU'), saved)).toEqual({ do: 'invited', room: 'QRSTU' });
  });
  it('an explicit name wins over the saved one', () => {
    expect(startPlan(readLink('?name=Ann&room=ABCDE'), () => 'Bob')).toEqual({ do: 'join', name: 'Ann', room: 'ABCDE' });
  });
  it('a bad code is the title screen with the code to complain about, even with a name', () => {
    expect(startPlan(readLink('?name=Ann&room=NOPE'), () => 'Bob')).toEqual({ do: 'title', badRoom: 'NOPE' });
    expect(badRoomNote('NOPE')).toContain('NOPE');
  });
  it('no room is the plain title screen', () => {
    expect(startPlan(readLink('?name=Ann'), none)).toEqual({ do: 'title', badRoom: '' });
  });
});

describe('the address bar', () => {
  it('holds the room and never a name, and keeps every other parameter', () => {
    expect(addressFor('/', '?name=Ann&room=OLDER&gfx=low&netsim=150,20,2', 'ABCDE')).toBe('/?gfx=low&netsim=150%2C20%2C2&room=ABCDE');
    expect(addressFor('/play/', '', 'ABCDE')).toBe('/play/?room=ABCDE');
    expect(addressFor('/', '?name=Ann', 'ABCDE')).not.toContain('Ann');
  });
  it('after leaving has neither room nor name', () => {
    expect(addressFor('/', '?room=ABCDE&name=Ann', null)).toBe('/');
    expect(addressFor('/', '?mock=cousin&room=MOCK1', null)).toBe('/?mock=cousin');
  });
  it('the invite link is the page and the room, nothing else', () => {
    expect(inviteUrl('https://example.test', '/', 'ABCDE')).toBe('https://example.test/?room=ABCDE');
    expect(readLink(new URL(inviteUrl('https://example.test', '/g/', 'ABCDE')).search)).toEqual({ room: 'ABCDE', badRoom: '', name: '' });
  });
});

describe('who a link can reach', () => {
  it('this computer only', () => {
    for (const h of ['localhost', '127.0.0.1', '127.1.2.3', '[::1]', '::1', 'game.localhost', '0.0.0.0']) expect(hostReach(h), h).toBe('local');
  });
  it('the same network only', () => {
    for (const h of ['192.168.1.20', '10.0.0.5', '172.16.0.1', '172.31.255.1', '169.254.3.4', '100.64.0.1', 'nanas-pc.local', 'nanas-pc', '[fd12:3456::1]', 'fe80::1']) expect(hostReach(h), h).toBe('private');
  });
  it('anyone', () => {
    for (const h of ['inheritance.example.com', '172.32.0.1', '8.8.8.8', '11.0.0.1', '192.169.0.1', '[2001:db8::1]', 'local.example.com']) expect(hostReach(h), h).toBe('public');
  });
  it('says so only when the link will not travel', () => {
    expect(reachNote('public')).toBe('');
    expect(reachNote('local')).toMatch(/own computer/);
    expect(reachNote('private')).toMatch(/same network/);
  });
});

describe('refusals in words that say what to do', () => {
  // The server's own sentences (server/room.ts hello).
  const full = `Room ABCDE is full (${MAX_PLAYERS} players).`;
  const version = `Version mismatch (server ${PROTOCOL_VERSION}, client ${PROTOCOL_VERSION - 1}). Please reload the page.`;
  const serverFull = 'The server is full right now (too many rooms open). Please try again in a few minutes.';
  it('a full room', () => {
    expect(refusalAdvice(full, true)).toMatch(/seat.*taken.*host/i);
    expect(refusalAdvice(full, false)).toMatch(/seat.*taken/i);
  });
  it('an old page', () => expect(refusalAdvice(version, true)).toMatch(/Reload the page/));
  it('a full server', () => {
    expect(refusalAdvice(serverFull, true)).toMatch(/fresh link|few minutes/);
    expect(refusalAdvice(serverFull, false)).toMatch(/few minutes/);
  });
  it('anything else passes through untouched', () => {
    expect(refusalAdvice('Too many connections from your network. Close some tabs and try again.', true)).toBe('Too many connections from your network. Close some tabs and try again.');
    expect(refusalAdvice('', true)).toBe('');
  });
});

describe('phones', () => {
  it('a touch screen with no mouse and no controller cannot play', () => {
    expect(needsDesk({ finePointer: false, coarsePointer: true, gamepad: false })).toBe(true);
  });
  it('a laptop (with or without a touch screen), or a tablet with a controller, can', () => {
    expect(needsDesk({ finePointer: true, coarsePointer: false, gamepad: false })).toBe(false);
    expect(needsDesk({ finePointer: true, coarsePointer: true, gamepad: false })).toBe(false);
    expect(needsDesk({ finePointer: false, coarsePointer: true, gamepad: true })).toBe(false);
    expect(needsDesk({ finePointer: false, coarsePointer: false, gamepad: false })).toBe(false);
  });
});

describe('friends arriving', () => {
  const p = (id: string, name: string, isBot = false) => ({ id, name, isBot });
  it('nobody on our own arrival, or when nothing changed', () => {
    expect(arrivals(null, [p('a', 'Ann'), p('b', 'Bob')], 'b')).toEqual([]);
    expect(arrivals([p('a', 'Ann')], [p('a', 'Ann')], 'a')).toEqual([]);
  });
  it('the new humans, not bots, not us', () => {
    expect(arrivals([p('a', 'Ann')], [p('a', 'Ann'), p('b', 'Bob'), p('x', 'Agatha (bot)', true)], 'a')).toEqual(['Bob']);
    expect(arrivals([], [p('a', 'Ann')], 'a')).toEqual([]);
  });
  it('one line however many came', () => {
    expect(arrivalLine([])).toBe('');
    expect(arrivalLine(['Bob'])).toBe('Bob has arrived.');
    expect(arrivalLine(['Bob', 'Cy'])).toBe('Bob and Cy have arrived.');
    expect(arrivalLine(['Bob', 'Cy', 'Di'])).toBe('Bob, Cy and Di have arrived.');
  });
});

describe('the seat a reload gets back', () => {
  afterEach(() => vi.unstubAllGlobals());
  const memory = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } };
  };
  /** Join a room through a fake link and have the server welcome us. */
  const joinAs = (name: string, room: string): void => {
    let h: LinkHandlers | null = null;
    const net = new Net((handlers) => { h = handlers; return { send: () => {}, close: () => {} }; });
    net.connect(name, room);
    h!.open();
    h!.message(JSON.stringify({ t: 'welcome', you: 'p1', room, token: 'tok-1', protocol: PROTOCOL_VERSION }));
    net.leave();
  };
  it('is saved on welcome, for that room only', () => {
    vi.stubGlobal('sessionStorage', memory());
    expect(savedSeat('ABCDE')).toBeNull();
    joinAs('Bob', 'ABCDE');
    expect(savedSeat('ABCDE')).toEqual({ name: 'Bob' });
    expect(savedSeat('abcde ')).toEqual({ name: 'Bob' });
    expect(savedSeat('QRSTU')).toBeNull();
    expect(startPlan(readLink('?room=ABCDE'), (r) => savedSeat(r)?.name ?? null)).toEqual({ do: 'join', name: 'Bob', room: 'ABCDE' });
  });
  it('with storage blocked there is no seat: the reload shows the invitation', () => {
    const blocked = (): never => { throw new Error('SecurityError'); };
    vi.stubGlobal('sessionStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });
    joinAs('Bob', 'ABCDE');
    expect(savedSeat('ABCDE')).toBeNull();
    expect(startPlan(readLink('?room=ABCDE'), (r) => savedSeat(r)?.name ?? null)).toEqual({ do: 'invited', room: 'ABCDE' });
  });
  it('rubbish in storage is no seat', () => {
    const s = memory();
    vi.stubGlobal('sessionStorage', s);
    s.setItem('inheritance.rejoin', '{"room":"ABCDE"}');
    expect(savedSeat('ABCDE')).toBeNull();
    s.setItem('inheritance.rejoin', 'not json');
    expect(savedSeat('ABCDE')).toBeNull();
  });
});
