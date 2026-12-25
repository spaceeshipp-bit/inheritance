// Invite links: what `?room=CODE` in the address means when the page opens,
// what the address bar holds afterwards, and the words around an invitation.
// Pure functions (no DOM), so the rules are unit-tested (tests/unit/invite.test.ts).
//
// The address bar never keeps a name: a host who copies the address instead of
// pressing "Copy link" must not send friends a link that joins as the host.
// A reload gets the seat back from the rejoin token saved in the tab (net.ts).

/** A room code: 5 of the server's alphabet (no I, O, 0 or 1). Mirrors the server's ROOM_ALPHABET (server/validate.ts). */
export const ROOM_RE = /^[A-HJ-NP-Z2-9]{5}$/;

export interface LinkParams {
  /** A valid room code from the link, upper case; '' when there is none or it is bad. */
  room: string;
  /** The link's room code as written when it is not a valid one (to say so); else ''. */
  badRoom: string;
  /** `?name=`, trimmed: only explicit links carry one. */
  name: string;
}

/** Read the room and name out of a query string. */
export function readLink(search: string): LinkParams {
  const q = new URLSearchParams(search);
  const raw = (q.get('room') ?? '').trim().toUpperCase();
  const ok = ROOM_RE.test(raw);
  return { room: ok ? raw : '', badRoom: ok ? '' : raw.slice(0, 12), name: (q.get('name') ?? '').trim() };
}

export type StartPlan =
  /** Join at once: an explicit `?name=X&room=Y` link, or a reload with the seat saved in this tab. */
  | { do: 'join'; name: string; room: string }
  /** A friend's link and nobody to join as yet: the invitation, asking for a name. */
  | { do: 'invited'; room: string }
  /** The ordinary title screen; `badRoom` when the link's code was not a real one. */
  | { do: 'title'; badRoom: string };

/**
 * What to do when the page opens. `savedName` is the name this tab last joined
 * `room` under (net.ts `savedSeat`), or null: nothing saved, or storage is blocked.
 */
export function startPlan(link: LinkParams, savedName: (room: string) => string | null): StartPlan {
  if (!link.room) return { do: 'title', badRoom: link.badRoom };
  if (link.name) return { do: 'join', name: link.name, room: link.room };
  const saved = savedName(link.room);
  if (saved) return { do: 'join', name: saved, room: link.room };
  return { do: 'invited', room: link.room };
}

/**
 * The address to show once joined (or, with `room` null, after leaving): the
 * room only, never a name; every other parameter (gfx, netsim, mock...) stays.
 */
export function addressFor(pathname: string, search: string, room: string | null): string {
  const q = new URLSearchParams(search);
  q.delete('name');
  q.delete('room');
  if (room) q.set('room', room);
  const s = q.toString();
  return s ? `${pathname}?${s}` : pathname;
}

/** The link to send a friend: this page with the room and nothing else. */
export function inviteUrl(origin: string, pathname: string, room: string): string {
  return `${origin}${pathname}?room=${encodeURIComponent(room)}`;
}

/** Who can open a link to this host: anyone, only this computer, or only the same network. */
export type Reach = 'public' | 'local' | 'private';

export function hostReach(hostname: string): Reach {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h === '::1' || h === '0.0.0.0' || /^127\./.test(h)) return 'local';
  const v4 = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(h);
  if (v4) {
    const a = Number(v4[1]), b = Number(v4[2]);
    if (a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127)) return 'private';
    return 'public';
  }
  // IPv6 unique-local and link-local, home-network names.
  if (h.includes(':') && /^(f[cd][0-9a-f]{2}|fe[89ab][0-9a-f]):/.test(h)) return 'private';
  if (h.endsWith('.local') || h.endsWith('.lan') || h.endsWith('.home') || h.endsWith('.internal') || !h.includes('.') && !h.includes(':')) return 'private';
  return 'public';
}

/** The line under the invite link when it will not work for friends elsewhere; '' when it will. */
export function reachNote(reach: Reach): string {
  if (reach === 'local') return 'This link points at your own computer, so it only opens here. Friends elsewhere need the game\'s public address.';
  if (reach === 'private') return 'This is a home-network address: the link works for people on the same network, not for friends elsewhere.';
  return '';
}

/**
 * A refusal from the server (server/room.ts `hello`, server/index.ts) in words
 * that say what to do next. Anything else passes through as it came.
 */
export function refusalAdvice(message: string, invited: boolean): string {
  if (/^Room \S+ is full/i.test(message)) {
    return invited
      ? 'Every seat in this room is taken. Ask your host to say when one frees up, then press the button again. Or start a room of your own, below.'
      : 'Every seat in that room is taken. Try again when someone leaves, or create a room of your own.';
  }
  if (/^Version mismatch/i.test(message)) {
    return 'The game has been updated since this page loaded. Reload the page, then join again.';
  }
  if (/server is full/i.test(message)) {
    return invited
      ? 'That room is no longer open, and the server has no space to open another right now. Ask your host for a fresh link, or try again in a few minutes.'
      : 'The server has no space for another room right now. Try again in a few minutes.';
  }
  if (/Too many new rooms/i.test(message) && invited) {
    return 'That room is no longer open, and your network has opened too many new ones just now. Ask your host for a fresh link, or wait a minute and try again.';
  }
  return message;
}

/** The message for a link whose room code is not a real one. */
export function badRoomNote(badRoom: string): string {
  return `That link's room code ("${badRoom}") is not a real one: codes are 5 letters and digits. Ask for the link again, or type the code here.`;
}

/**
 * True when nothing here can play: a touch screen and no mouse, and no
 * controller seen. The game is played with keyboard and mouse or a controller
 * (client/src/input.ts); there are no touch controls.
 */
export function needsDesk(d: { finePointer: boolean; coarsePointer: boolean; gamepad: boolean }): boolean {
  return d.coarsePointer && !d.finePointer && !d.gamepad;
}

/** Humans in `now` who were not in `before` and are not us: the friends who just arrived. */
export function arrivals<P extends { id: string; name: string; isBot: boolean }>(before: readonly P[] | null, now: readonly P[], selfId: string): string[] {
  if (!before) return [];
  const had = new Set(before.map((p) => p.id));
  return now.filter((p) => !p.isBot && p.id !== selfId && !had.has(p.id)).map((p) => p.name);
}

/** "Bertie has arrived." / "Bertie and Maud have arrived." */
export function arrivalLine(names: readonly string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return `${names[0]} has arrived.`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} have arrived.`;
}
