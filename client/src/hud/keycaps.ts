// Sentences with keys in them. `say(e, text)` writes a sentence whose controls
// are named with key('...') (shared/controls.ts) and draws each as a key cap or
// a controller button; when the player rebinds a key, picks up a controller or
// puts it down, every such sentence on the page is rewritten.
//
// The controller's buttons are drawn by where they are (which of the four face
// buttons, which arm of the D-pad), so they are right on any maker's pad.
import { key, splitKeys, type TokenId } from '../../../shared/controls.js';
import { controlsFor, labels, type Cap, type PadGlyph } from '../controls.js';
import type { Role } from '../../../shared/types.js';
import { el } from '../util.js';

/** What a glyph is, in words (screen readers, tooltips). */
export const PAD_NAMES: Record<PadGlyph, string> = {
  south: 'bottom face button', east: 'right face button', west: 'left face button', north: 'top face button',
  lb: 'left bumper', rb: 'right bumper', lt: 'left trigger', rt: 'right trigger',
  menuL: 'left menu button', menuR: 'right menu button', l3: 'left stick, pressed', r3: 'right stick, pressed',
  up: 'D-pad up', down: 'D-pad down', left: 'D-pad left', right: 'D-pad right', leftright: 'D-pad left or right', bumpers: 'left or right bumper',
  ls: 'left stick', rs: 'right stick',
};

const svg = (body: string, w = 24): string =>
  `<svg viewBox="0 0 ${w} 24" width="${w}" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
const letters = (s: string, x: number, y: number, size = 10): string =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none">${s}</text>`;

const FACES = [['north', 12, 5], ['east', 19, 12], ['south', 12, 19], ['west', 5, 12]] as const;
const face = (which: string): string => svg(FACES.map(([n, x, y]) =>
  (n === which ? `<circle cx="${x}" cy="${y}" r="4" fill="currentColor"/>` : `<circle cx="${x}" cy="${y}" r="2.6" stroke-width="1.4"/>`)).join(''));

const ARMS = { up: 'M9 9V3h6v6l-3 3z', right: 'M15 9h6v6h-6l-3-3z', down: 'M15 15v6H9v-6l3-3z', left: 'M9 15H3V9h6l3 3z' } as const;
const dpad = (...on: (keyof typeof ARMS)[]): string => svg((Object.keys(ARMS) as (keyof typeof ARMS)[])
  .map((a) => `<path d="${ARMS[a]}" stroke-width="1.4"${on.includes(a) ? ' fill="currentColor"' : ''}/>`).join(''));

const bumper = (s: string): string => svg(`<path d="${s === 'L' ? 'M4 19V12Q4 5 12 5H28V19Z' : 'M28 19V12Q28 5 20 5H4V19Z'}"/>${letters(`${s}B`, 16, 16)}`, 32);
const trigger = (s: string): string => svg(`<path d="${s === 'L' ? 'M8 22Q4 12 9 5Q12 2 22 2V22Z' : 'M20 22Q24 12 19 5Q16 2 6 2V22Z'}"/>${letters(`${s}T`, 14, 16)}`, 28);
const stick = (s: string, pressed: boolean): string => svg(pressed
  ? `<circle cx="12" cy="13" r="8.5"/><path d="M12 1v5M9.8 4L12 6.4 14.2 4"/>${letters(s, 12, 17)}`
  : `<circle cx="12" cy="12" r="5.8"/><path d="M12 1.5v1M12 21.5v1M1.5 12h1M21.5 12h1" stroke-width="2.6"/>${letters(s, 12, 15.4, 9)}`);
const menu = (right: boolean): string => svg(`<path d="M2 9Q2 5 6 5H26Q30 5 30 9V15Q30 19 26 19H6Q2 19 2 15Z" stroke-width="1.4"/>`
  + `<rect x="7" y="10" width="7" height="4" rx="2" stroke-width="1.4"${right ? '' : ' fill="currentColor"'}/><rect x="18" y="10" width="7" height="4" rx="2" stroke-width="1.4"${right ? ' fill="currentColor"' : ''}/>`, 32);

const GLYPHS: Record<PadGlyph, string> = {
  south: face('south'), east: face('east'), west: face('west'), north: face('north'),
  up: dpad('up'), down: dpad('down'), left: dpad('left'), right: dpad('right'), leftright: dpad('left', 'right'),
  lb: bumper('L'), rb: bumper('R'), bumpers: bumper('L') + bumper('R'), lt: trigger('L'), rt: trigger('R'),
  l3: stick('L', true), r3: stick('R', true), ls: stick('L', false), rs: stick('R', false),
  menuL: menu(false), menuR: menu(true),
};

/** One key cap or controller button. */
export function capEl(c: Cap): HTMLElement {
  if ('key' in c) {
    const k = el('kbd', c.key.length > 4 ? 'long' : '', c.key);
    if (c.key === 'not set') k.classList.add('unset');
    return k;
  }
  const k = el('kbd', 'pad');
  k.innerHTML = GLYPHS[c.pad];
  k.appendChild(el('span', 'sr-only', PAD_NAMES[c.pad]));
  k.title = PAD_NAMES[c.pad];
  return k;
}

/** What each element was last told to say. */
const said = new WeakMap<HTMLElement, string>();
/** Bumped whenever a label changes, so an element that was off the page then is caught up when next told. */
let edition = 0;
const writtenIn = new WeakMap<HTMLElement, number>();

function write(e: HTMLElement, text: string): void {
  writtenIn.set(e, edition);
  const parts: (string | Node)[] = splitKeys(text).flatMap((p): (string | Node)[] => (typeof p === 'string' ? [p] : labels.caps(p.id).map((c, i) => { const k = capEl(c); if (i > 0) k.classList.add('next'); return k; })));
  e.replaceChildren(...parts);
}

/** Write a sentence with its keys drawn in; cheap to call every frame. */
export function say(e: HTMLElement, text: string): void {
  if (said.get(e) === text && writtenIn.get(e) === edition) return;
  said.set(e, text);
  e.dataset.say = '';
  write(e, text);
}

/** A new element that says `text`. */
export function saying<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text: string): HTMLElementTagNameMap[K] {
  const e = el(tag, cls);
  say(e, text);
  return e;
}

/** Listed as one row rather than their parts. */
const PARTS: ReadonlySet<string> = new Set(['forward', 'back', 'left', 'right', 'lockNext', 'lockPrev']);

/** Every control `role` has, by name with its key, for the controls card and (without the pages at the end) the role card. */
export function controlsList(role: Role, pages = false): HTMLElement {
  const list = el('div', 'keys-list');
  const row = (id: TokenId, name: string): void => {
    const r = el('div', 'keys-row');
    r.append(saying('span', 'keys-key', key(id)), el('span', '', name));
    list.appendChild(r);
  };
  row('move', 'Walk');
  row('look', 'Look round');
  if (role === 'grandma') row('lock', 'Lock a name');
  for (const c of controlsFor(role)) if (!PARTS.has(c.id)) row(c.id, c.name);
  if (pages) {
    row('turn', 'Turn the page (at the end)');
    row('savePaper', 'Save the front page');
    row('enough', 'Seen enough');
  }
  return list;
}

/** The same sentence as plain words (tooltips). */
export function plain(text: string): string {
  return splitKeys(text).map((p) => (typeof p === 'string' ? p : labels.caps(p.id).map((c) => ('key' in c ? c.key : PAD_NAMES[c.pad])).join('/'))).join('');
}

labels.onChange(() => {
  edition++;
  if (typeof document === 'undefined') return;
  for (const e of document.querySelectorAll<HTMLElement>('[data-say]')) {
    const t = said.get(e);
    if (t !== undefined) write(e, t);
  }
});
