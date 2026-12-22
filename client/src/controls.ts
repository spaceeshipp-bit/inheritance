// The controls: what each one is called, who has it, the key it starts on and
// its place on a controller; the player's own bindings (kept in the settings);
// and what to call them on screen. The input (input.ts), the key settings
// (hud/keysview.ts) and every prompt (hud/keycaps.ts) all work from here, so
// what the game says and what it listens to cannot drift apart.
//
// A binding is a KeyboardEvent.code (a place on the keyboard, whatever is
// printed there), 'Mouse0'..'Mouse4' (left, middle, right, back, forward) or
// 'WheelUp' / 'WheelDown'; '' is not set. What is printed on a key depends on
// the player's layout, so the names come from the browser's layout map where
// there is one, and otherwise are picked up as the player types.
import { CONTROL_IDS, type ControlId, type TokenId } from '../../shared/controls.js';
import type { Role } from '../../shared/types.js';

/** A place on a standard-mapping gamepad (Gamepad API button indices). */
export const PAD = { south: 0, east: 1, west: 2, north: 3, lb: 4, rb: 5, lt: 6, rt: 7, menuL: 8, menuR: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 } as const;
export type PadId = keyof typeof PAD;
/** Sticks are drawn like buttons but are not in the button table. */
export type PadGlyph = PadId | 'ls' | 'rs' | 'leftright' | 'bumpers';

export interface ControlDef {
  id: ControlId;
  /** What it does, in a list of controls. */
  name: string;
  /** Who has it: everyone, one role, or whoever is reading the pages a match ends on (hud/evening.ts). */
  scope: 'both' | Role | 'pages';
  /** The key it starts on. */
  key: string;
  /** Keys that work too, as long as nothing is bound to them. */
  also?: readonly string[];
  pad?: PadId | Partial<Record<Role, PadId>>;
  /** Done with one press, so the scroll wheel can do it (nothing is held). */
  tap?: boolean;
}

export const CONTROLS: Record<ControlId, ControlDef> = Object.fromEntries((([
  { id: 'forward', name: 'Walk forward', scope: 'both', key: 'KeyW', also: ['ArrowUp'] },
  { id: 'back', name: 'Walk back', scope: 'both', key: 'KeyS', also: ['ArrowDown'] },
  { id: 'left', name: 'Step left', scope: 'both', key: 'KeyA', also: ['ArrowLeft'] },
  { id: 'right', name: 'Step right', scope: 'both', key: 'KeyD', also: ['ArrowRight'] },
  { id: 'gesture', name: 'Gestures (hold)', scope: 'both', key: 'KeyZ', pad: { cousin: 'left', grandma: 'l3' } },
  { id: 'dance', name: 'Dances (hold)', scope: 'both', key: 'KeyX', pad: { cousin: 'right', grandma: 'down' } },
  { id: 'whisper', name: 'Whisper (hold)', scope: 'both', key: 'AltLeft', pad: { cousin: 'lt' } },
  { id: 'talk', name: 'Push-to-talk (hold)', scope: 'both', key: 'KeyB' },
  { id: 'chat', name: 'Type a line', scope: 'both', key: 'Enter', also: ['NumpadEnter'], tap: true },
  { id: 'help', name: 'Show the controls', scope: 'both', key: 'KeyH', pad: 'menuR', tap: true },
  { id: 'run', name: 'Run', scope: 'cousin', key: 'ShiftLeft', also: ['ShiftRight'], pad: 'l3' },
  // Ctrl works but is never offered: Ctrl + W, sneaking forward, closes the tab.
  { id: 'sneak', name: 'Sneak', scope: 'cousin', key: 'KeyC', also: ['ControlLeft', 'ControlRight'], pad: 'east' },
  { id: 'jump', name: 'Jump', scope: 'cousin', key: 'Space', pad: 'south', tap: true },
  { id: 'grab', name: 'Grab (hold)', scope: 'cousin', key: 'Mouse0', pad: 'rt' },
  { id: 'throw', name: 'Throw (hold)', scope: 'cousin', key: 'Mouse2', pad: 'rb' },
  { id: 'shove', name: 'Shove', scope: 'cousin', key: 'KeyF', pad: 'west', tap: true },
  { id: 'interact', name: 'Pinch, give, use', scope: 'cousin', key: 'KeyE', pad: 'north', tap: true },
  { id: 'plant', name: 'Plant evidence (hold)', scope: 'cousin', key: 'KeyG', pad: 'down' },
  { id: 'compliment', name: 'Quick chat (hold)', scope: 'cousin', key: 'KeyQ', pad: 'lb' },
  { id: 'tattle', name: 'Tattle (hold)', scope: 'cousin', key: 'KeyT', pad: 'up' },
  { id: 'takeover', name: 'Take over as Grandma', scope: 'cousin', key: 'KeyJ', pad: 'menuL', tap: true },
  { id: 'bless', name: 'Bless', scope: 'grandma', key: 'KeyE', pad: 'rb', tap: true },
  { id: 'tut', name: 'Tut', scope: 'grandma', key: 'KeyQ', pad: 'lb', tap: true },
  { id: 'parchment', name: 'The full will', scope: 'grandma', key: 'Tab', pad: 'menuL', tap: true },
  { id: 'cane', name: 'Swing the cane', scope: 'grandma', key: 'Mouse0', pad: 'rt', tap: true },
  { id: 'aid', name: 'Hearing aid', scope: 'grandma', key: 'Mouse2', pad: 'lt', tap: true },
  { id: 'specs', name: 'Spectacles', scope: 'grandma', key: 'KeyF', pad: 'north', tap: true },
  { id: 'summon', name: 'Summon the family', scope: 'grandma', key: 'KeyR', pad: 'east', tap: true },
  { id: 'playDead', name: 'Play dead', scope: 'grandma', key: 'KeyG', pad: 'up', tap: true },
  { id: 'pin', name: 'Pin evidence', scope: 'grandma', key: 'KeyC', pad: 'west', tap: true },
  { id: 'quick', name: 'Quick chat (hold)', scope: 'grandma', key: 'KeyV', pad: 'r3' },
  { id: 'lockNext', name: 'Lock the next name', scope: 'grandma', key: 'WheelDown', pad: 'right', tap: true },
  { id: 'lockPrev', name: 'Lock the last name', scope: 'grandma', key: 'WheelUp', pad: 'left', tap: true },
  { id: 'pagePrev', name: 'Turn back a page', scope: 'pages', key: 'ArrowLeft', pad: 'lb', tap: true },
  { id: 'pageNext', name: 'Turn the page', scope: 'pages', key: 'ArrowRight', pad: 'rb', tap: true },
  { id: 'savePaper', name: 'Save the front page', scope: 'pages', key: 'KeyS', pad: 'west', tap: true },
  { id: 'enough', name: 'Seen enough', scope: 'pages', key: 'KeyE', pad: 'south', tap: true },
] as ControlDef[]).map((c) => [c.id, c]))) as Record<ControlId, ControlDef>;

/** Every control's key ('' = not set). */
export type Bindings = Record<ControlId, string>;

export const DEFAULT_KEYS: Bindings = Object.fromEntries(CONTROL_IDS.map((id) => [id, CONTROLS[id].key])) as Bindings;

/** These work whatever is on the screen, the pages at the end included. */
const EVERYWHERE: ReadonlySet<ControlId> = new Set<ControlId>(['talk', 'help', 'takeover']);

/** Can one player have both controls at once (so they cannot share a key)? */
function together(a: ControlId, b: ControlId): boolean {
  const x = CONTROLS[a].scope, y = CONTROLS[b].scope;
  if (x === 'pages' || y === 'pages') return x === y || EVERYWHERE.has(x === 'pages' ? b : a);
  return x === 'both' || y === 'both' || x === y;
}

const MOUSE = /^Mouse[0-4]$/;
const WHEEL = /^Wheel(Up|Down)$/;

/** Why `code` cannot be the key for `id`, to tell the player; null when it can. */
export function refuseKey(id: ControlId, code: string): string | null {
  if (CONTROLS[id].scope === 'pages' && (MOUSE.test(code) || WHEEL.test(code))) return 'The mouse clicks the buttons on those pages: choose a key.';
  if (MOUSE.test(code)) {
    // These two work on every screen, where a click has to stay a click.
    if ((id === 'talk' || id === 'help') && (code === 'Mouse0' || code === 'Mouse2')) return 'That button is needed for the menus.';
    return null;
  }
  if (WHEEL.test(code)) return CONTROLS[id].tap ? null : 'The scroll wheel cannot be held down.';
  if (!/^[A-Z][A-Za-z0-9]{1,23}$/.test(code) || code === 'Unidentified') return 'The browser does not say which key that is.';
  if (code === 'Escape') return 'Esc is for this panel, and for freeing the mouse.';
  if (code === 'Backspace') return 'Backspace clears a key here.';
  if (/^Control/.test(code)) return 'Not Ctrl: Ctrl + W would close the game.';
  if (/^(Meta|OS)/.test(code) || code === 'ContextMenu' || code === 'PrintScreen' || code === 'Power' || code === 'Sleep') return 'Your computer keeps that key for itself.';
  if (/^F(5|11|12)$/.test(code)) return 'The browser keeps that key for itself.';
  return null;
}

/** Whether `code` is free for `id`, given the keys of everything it shares a player with. */
function free(keys: Partial<Bindings>, id: ControlId, code: string): boolean {
  return CONTROL_IDS.every((o) => o === id || keys[o] !== code || !together(o, id));
}

/** What happened to the other controls when a key was given away. */
export interface Rebound { keys: Bindings; swapped: ControlId[]; unset: ControlId[] }

/**
 * Give `id` the key `code` ('' clears it). Whatever had that key takes the one
 * `id` gives up, if nothing else of the same player's uses it; otherwise it is
 * left without one.
 */
export function rebind(keys: Bindings, id: ControlId, code: string): Rebound {
  const next = { ...keys };
  const out: Rebound = { keys: next, swapped: [], unset: [] };
  if (code === keys[id] || (code !== '' && refuseKey(id, code) !== null)) return out;
  const old = keys[id];
  next[id] = code;
  if (code === '') return out;
  for (const o of CONTROL_IDS) {
    if (o === id || next[o] !== code || !together(o, id)) continue;
    next[o] = '';
    if (old && refuseKey(o, old) === null && free(next, o, old)) { next[o] = old; out.swapped.push(o); }
    else out.unset.push(o);
  }
  return out;
}

/**
 * Bindings from storage: anything that is not a usable key, or that repeats one
 * already taken, goes back to the control's own key, or to none if that is
 * taken as well. `talk` is the push-to-talk key as it was saved before the
 * other keys could be changed: it is given to push-to-talk as the player would now.
 */
export function sanitizeKeys(raw: unknown, dflt: Bindings = DEFAULT_KEYS, talk?: unknown): Bindings {
  if (!raw || typeof raw !== 'object') return typeof talk === 'string' && talk ? rebind(dflt, 'talk', talk).keys : dflt;
  const r = raw as Record<string, unknown>;
  const out: Partial<Bindings> = {};
  const left: ControlId[] = [];
  for (const id of CONTROL_IDS) {
    const v = Object.hasOwn(r, id) ? r[id] : undefined;
    if (v === '') out[id] = '';
    else if (typeof v === 'string' && refuseKey(id, v) === null && free(out, id, v)) out[id] = v;
    else left.push(id);
  }
  for (const id of left) out[id] = free(out, id, dflt[id]) ? dflt[id] : '';
  return out as Bindings;
}

/** The control names `role` has. */
export function controlsFor(role: Role): ControlDef[] {
  return CONTROL_IDS.map((id) => CONTROLS[id]).filter((c) => c.scope === 'both' || c.scope === role);
}

/** The controls of the pages a match ends on. */
export const PAGE_CONTROLS: readonly ControlDef[] = CONTROL_IDS.map((id) => CONTROLS[id]).filter((c) => c.scope === 'pages');

/** Which control each key works on those pages. */
export function pageKeyMap(keys: Bindings): Map<string, ControlId> {
  return new Map(PAGE_CONTROLS.filter((c) => keys[c.id]).map((c) => [keys[c.id], c.id]));
}
/** ...and each controller button. */
export const PAGE_PAD: ReadonlyMap<number, ControlId> = new Map(PAGE_CONTROLS.map((c) => [PAD[c.pad as PadId], c.id]));

/** Which controls each key works for a role: the bound ones, and the standing alternatives nobody has taken. */
export function keyMap(keys: Bindings, role: Role): Map<string, ControlId> {
  const map = new Map<string, ControlId>();
  const mine = controlsFor(role);
  for (const c of mine) if (keys[c.id]) map.set(keys[c.id], c.id);
  for (const c of mine) for (const k of c.also ?? []) if (!map.has(k)) map.set(k, c.id);
  return map;
}

export function padFor(id: ControlId, role: Role): PadId | null {
  const p = CONTROLS[id].pad;
  return p === undefined ? null : typeof p === 'string' ? p : p[role] ?? null;
}

/** Which control each controller button works for a role. */
export function padMap(role: Role): Map<number, ControlId> {
  const map = new Map<number, ControlId>();
  for (const c of controlsFor(role)) {
    const p = padFor(c.id, role);
    if (p) map.set(PAD[p], c.id);
  }
  return map;
}

// ───────────────────────── what a key is called ─────────────────────────

const NAMED: Record<string, string> = {
  Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', WheelUp: 'Scroll up', WheelDown: 'Scroll down',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', Enter: 'Enter', Tab: 'Tab', CapsLock: 'Caps',
  PageUp: 'PgUp', PageDown: 'PgDn', Insert: 'Ins', Delete: 'Del', NumpadEnter: 'Num Enter', NumpadAdd: 'Num +', NumpadSubtract: 'Num -',
  NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .',
};
/** What a US keyboard prints on the keys other layouts change, until we know better. */
const US: Record<string, string> = {
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', IntlBackslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
};

const clip = (s: string): string => { const u = s.toUpperCase(); return u.length === 1 ? u : s; };

/** One thing to press, as it is drawn: a key's name, or a place on a controller. */
export type Cap = { key: string } | { pad: PadGlyph };

/** What is on a player's keys and buttons right now; tells the HUD when that changes. */
export class Labels {
  device: 'kbm' | 'pad' = 'kbm';
  role: Role = 'cousin';
  keys: Bindings = DEFAULT_KEYS;
  /** What this player's layout prints on each key. */
  private printed = new Map<string, string>();
  private listeners: (() => void)[] = [];

  onChange(fn: () => void): void { this.listeners.push(fn); }

  set(patch: { device?: 'kbm' | 'pad'; role?: Role; keys?: Bindings }): void {
    const { device = this.device, role = this.role, keys = this.keys } = patch;
    if (device === this.device && role === this.role && keys === this.keys) return;
    Object.assign(this, { device, role, keys });
    this.changed();
  }

  private changed(): void { for (const fn of this.listeners) fn(); }

  /** Ask the browser what the layout prints (Chromium has a map; the others are learned by listening). */
  async readLayout(): Promise<void> {
    const kb = (navigator as unknown as { keyboard?: { getLayoutMap?(): Promise<Iterable<[string, string]>> } }).keyboard;
    if (!kb?.getLayoutMap) return;
    try {
      for (const [code, k] of await kb.getLayoutMap()) this.printed.set(code, k);
      this.changed();
    } catch { /* not allowed in this frame: learn as they type */ }
  }

  /** A key went down on its own: that is what is printed on it. */
  learn(e: Pick<KeyboardEvent, 'code' | 'key' | 'shiftKey' | 'ctrlKey' | 'altKey' | 'metaKey'>): void {
    if (!e.code || !e.key || [...e.key].length !== 1 || e.key === ' ' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
    if (clip(this.printed.get(e.code) ?? '') === clip(e.key)) return;
    this.printed.set(e.code, e.key);
    this.changed();
  }

  /** "KeyB" -> "B" (or whatever this layout prints there), "ShiftLeft" -> "L Shift". */
  keyName(code: string): string {
    if (!code) return 'not set';
    const digit = /^(Digit|Numpad)([0-9])$/.exec(code);
    if (digit) return digit[1] === 'Digit' ? digit[2] : `Num ${digit[2]}`;
    const side = /^(Shift|Control|Alt|Meta)(Left|Right)$/.exec(code);
    if (side) return `${side[2][0]} ${side[1] === 'Control' ? 'Ctrl' : side[1]}`;
    if (NAMED[code]) return NAMED[code];
    const p = this.printed.get(code);
    if (p && p.trim()) return clip(p);
    return /^Key[A-Z]$/.test(code) ? code.slice(3) : US[code] ?? code;
  }

  /** What to press for a control: the pad's button when that is what the player holds and it has one, else the key. */
  caps(id: TokenId, device = this.device): Cap[] {
    const pad = device === 'pad';
    if (id === 'look') return [pad ? { pad: 'rs' } : { key: 'Mouse' }];
    if (id === 'move') {
      if (pad) return [{ pad: 'ls' }];
      const names = (['forward', 'left', 'back', 'right'] as const).map((k) => this.keyName(this.keys[k]));
      return names.every((n) => n.length === 1) ? [{ key: names.join('') }] : names.map((key) => ({ key }));
    }
    if (id === 'lock') {
      if (pad) return [{ pad: 'leftright' }];
      const { lockNext: a, lockPrev: b } = this.keys;
      if (WHEEL.test(a) && WHEEL.test(b)) return [{ key: 'Scroll' }];
      return [a, b].filter((k) => k || (!a && !b)).map((k) => ({ key: this.keyName(k) })).slice(0, a || b ? 2 : 1);
    }
    if (id === 'turn') {
      if (pad) return [{ pad: 'bumpers' }];
      const { pagePrev: a, pageNext: b } = this.keys;
      return [a, b].filter((k) => k || (!a && !b)).map((k) => ({ key: this.keyName(k) })).slice(0, a || b ? 2 : 1);
    }
    const p = pad ? padFor(id, this.role) : null;
    return [p ? { pad: p } : { key: this.keyName(this.keys[id]) }];
  }
}

/** This page's labels: the input says which device is in use, the settings which keys. */
export const labels = new Labels();
