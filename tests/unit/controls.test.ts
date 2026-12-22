// The controls (client/src/controls.ts): binding and clashes, what is kept from
// storage, what each key is called on this keyboard or controller, and that what
// the game says to press is what it listens to, whoever wrote the sentence.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CONTROL_IDS, key, splitKeys, type ControlId } from '../../shared/controls.js';
import { PRACTICE } from '../../shared/practice.js';
import type { Role } from '../../shared/types.js';
import { CONTROLS, DEFAULT_KEYS, Labels, PAD, PAGE_CONTROLS, PAGE_PAD, controlsFor, keyMap, labels, padMap, rebind, refuseKey, sanitizeKeys, type Bindings } from '../../client/src/controls.js';
import { PAD_NAMES, plain } from '../../client/src/hud/keycaps.js';
import { Input, type Action } from '../../client/src/input.js';
import { DEFAULT_SETTINGS, sanitize } from '../../client/src/settings.js';
import { cleanName, cleanText } from '../../server/validate.js';
import { makeMatch, toVisit } from './helpers.js';
import { place } from './scenario.js';

const ROLES: Role[] = ['cousin', 'grandma'];
/** No player has one key doing two things. */
function clashFree(k: Bindings): boolean {
  // (The pages at the end have their own, with what works on every screen.)
  const pages = [...PAGE_CONTROLS, CONTROLS.talk, CONTROLS.help, CONTROLS.takeover];
  return [...ROLES.map(controlsFor), pages].every((l) => { const used = l.map((c) => k[c.id]).filter(Boolean); return new Set(used).size === used.length; });
}

describe('binding keys', () => {
  it('starts with no clashes, every key allowed, and every control on something', () => {
    expect(clashFree(DEFAULT_KEYS)).toBe(true);
    for (const id of CONTROL_IDS) {
      expect(DEFAULT_KEYS[id], id).not.toBe('');
      expect(refuseKey(id, DEFAULT_KEYS[id]), id).toBeNull();
    }
    for (const r of ROLES) {
      const pads = controlsFor(r).filter((c) => c.pad !== undefined && (typeof c.pad === 'string' || c.pad[r]));
      expect(padMap(r).size, `${r}'s pad buttons are each one thing`).toBe(pads.length);
    }
  });

  it('a taken key swaps', () => {
    const r = rebind(DEFAULT_KEYS, 'shove', 'KeyG');
    expect(r.keys.shove).toBe('KeyG');
    expect(r.keys.plant).toBe('KeyF');
    expect(r.swapped).toEqual(['plant']);
    expect(r.keys.playDead).toBe('KeyG'); // Grandma's G is hers: nobody is both
    expect(clashFree(r.keys)).toBe(true);
  });

  it('a shared control takes a key from both roles, and both get its old one', () => {
    const r = rebind(DEFAULT_KEYS, 'gesture', 'KeyE');
    expect(r.swapped.sort()).toEqual(['bless', 'interact']);
    expect(r.keys).toMatchObject({ gesture: 'KeyE', bless: 'KeyZ', interact: 'KeyZ' });
    expect(clashFree(r.keys)).toBe(true);
  });

  it('when a swap would only move the clash, the loser is left without a key, and says so', () => {
    // Shove gives up F, but F is Grandma's spectacles, and dancing belongs to both.
    const r = rebind(DEFAULT_KEYS, 'shove', 'KeyX');
    expect(r.unset).toEqual(['dance']);
    expect(r.keys.dance).toBe('');
    // The wheel cannot be held, so a hold cannot take it in a swap either.
    const w = rebind(DEFAULT_KEYS, 'lockNext', 'KeyV');
    expect(w.unset).toEqual(['quick']);
    expect(clashFree(r.keys) && clashFree(w.keys)).toBe(true);
  });

  it('the pages at the end may share a key with play, but not with what works on every screen', () => {
    expect(DEFAULT_KEYS.savePaper).toBe(DEFAULT_KEYS.back);
    expect(rebind(DEFAULT_KEYS, 'shove', 'KeyS').keys.savePaper).toBe('KeyS');
    const t = rebind(DEFAULT_KEYS, 'talk', 'KeyS');
    expect(t.keys).toMatchObject({ talk: 'KeyS', back: 'KeyB', savePaper: 'KeyB' });
    expect(rebind(DEFAULT_KEYS, 'enough', 'KeyH').keys).toMatchObject({ enough: 'KeyH', help: '' }); // E is pinching and blessing
    expect(refuseKey('enough', 'Mouse0')).not.toBeNull(); // every click there would be one
    expect(refuseKey('pageNext', 'WheelDown')).not.toBeNull(); // the figures scroll
    // Keys saved before there were any pages.
    const { pagePrev: _a, pageNext: _b, savePaper: _c, enough: _d, ...old } = rebind(DEFAULT_KEYS, 'talk', 'ArrowRight').keys;
    expect(sanitizeKeys(old)).toMatchObject({ talk: 'ArrowRight', pageNext: '', pagePrev: 'ArrowLeft' });
  });

  it('clears a key, and refuses the ones a browser or the menus need', () => {
    expect(rebind(DEFAULT_KEYS, 'tattle', '').keys.tattle).toBe('');
    for (const code of ['Escape', 'MetaLeft', 'F5', 'F11', 'F12', 'ControlLeft', 'ContextMenu', 'Backspace', 'Unidentified', '', '<b>', 'x'.repeat(40)]) {
      expect(refuseKey('shove', code), code).not.toBeNull();
    }
    expect(rebind(DEFAULT_KEYS, 'shove', 'F5').keys).toEqual(DEFAULT_KEYS);
    expect(refuseKey('talk', 'Mouse0')).not.toBeNull(); // every click in the menus would talk
    expect(refuseKey('talk', 'Mouse3')).toBeNull();
    expect(refuseKey('throw', 'WheelUp')).not.toBeNull();
    expect(refuseKey('shove', 'WheelUp')).toBeNull();
  });

  it('never clashes, whatever is bound in whatever order', () => {
    const codes = ['KeyE', 'KeyQ', 'KeyF', 'KeyX', 'Mouse0', 'Mouse2', 'Mouse3', 'WheelUp', 'Space', 'Tab', 'KeyP', ''];
    let k = DEFAULT_KEYS, n = 7;
    for (let i = 0; i < 2000; i++) {
      n = (n * 48271) % 2147483647;
      k = rebind(k, CONTROL_IDS[n % CONTROL_IDS.length], codes[(n >> 8) % codes.length]).keys;
      expect(clashFree(k)).toBe(true);
    }
  });
});

describe('keys from storage', () => {
  it('keeps good ones and cleared ones, mends the rest', () => {
    const k = sanitizeKeys({ shove: 'KeyP', plant: '', jump: 42, run: 'Escape', nonsense: 'KeyA', sneak: 'KeyP' });
    // Two on one key: the first in the list keeps it, the other goes back to its own.
    expect(k).toMatchObject({ sneak: 'KeyP', shove: 'KeyF', plant: '', jump: 'Space', run: 'ShiftLeft' });
    expect(k).not.toHaveProperty('nonsense');
    expect(Object.keys(k).sort()).toEqual([...CONTROL_IDS].sort());
    expect(clashFree(k)).toBe(true);
  });
  it('a control whose own key was given away does not steal it back', () => {
    const k = sanitizeKeys({ gesture: 'KeyF' });
    expect(k.gesture).toBe('KeyF');
    expect(k.shove).toBe('');
    expect(k.specs).toBe('');
  });
  it('rubbish is the defaults, and so are inherited properties', () => {
    for (const raw of [null, undefined, 7, 'KeyW', []]) expect(sanitizeKeys(raw)).toEqual(DEFAULT_KEYS);
    expect(sanitizeKeys(Object.create({ shove: 'KeyP' }) as object)).toEqual(DEFAULT_KEYS);
  });
  it('the push-to-talk key saved before the others could be changed is kept', () => {
    expect(sanitize({ pushToTalkKey: 'CapsLock' }).keys.talk).toBe('CapsLock');
    expect(sanitize({ pushToTalkKey: 'KeyF' }).keys).toMatchObject({ talk: 'KeyF', shove: 'KeyB', specs: 'KeyB' });
    expect(sanitize({ pushToTalkKey: 'Escape' }).keys).toEqual(DEFAULT_KEYS);
    expect(sanitize({ pushToTalkKey: 'KeyP', keys: { talk: 'KeyO' } }).keys.talk).toBe('KeyO');
  });
});

describe('what a key is called', () => {
  it('the layout decides: on a French keyboard the key right of Tab is A', () => {
    const l = new Labels();
    const press = (code: string, k: string, o = {}) => l.learn({ code, key: k, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, ...o });
    expect(l.keyName('KeyQ')).toBe('Q');
    let changes = 0;
    l.onChange(() => changes++);
    press('KeyQ', 'a'); press('KeyW', 'z'); press('KeyA', 'q'); press('Digit1', '&'); press('KeyQ', 'a');
    expect(changes).toBe(4);
    expect(l.caps('compliment')).toEqual([{ key: 'A' }]);
    expect(l.caps('move')).toEqual([{ key: 'ZQSD' }]);
    expect(l.keyName('Digit1')).toBe('1'); // the wheel numbers its lines
    press('KeyE', '€', { ctrlKey: true, altKey: true }); press('Semicolon', 'ñ'); press('KeyT', 'Dead'); press('', 'x');
    expect(l.keyName('KeyE')).toBe('E');
    expect(l.keyName('Semicolon')).toBe('Ñ');
    expect(l.keyName('KeyT')).toBe('T');
    expect(l.keyName('')).toBe('not set');
  });
  it('mouse buttons, the wheel, sides and the number pad have names of their own', () => {
    const l = new Labels();
    expect(['Mouse0', 'Mouse1', 'Mouse2', 'Mouse3', 'WheelUp', 'ShiftRight', 'AltLeft', 'Numpad4', 'ArrowUp', 'Slash', 'F2'].map((c) => l.keyName(c)))
      .toEqual(['LMB', 'MMB', 'RMB', 'Mouse 4', 'Scroll up', 'R Shift', 'L Alt', 'Num 4', '↑', '/', 'F2']);
    l.set({ keys: { ...DEFAULT_KEYS, forward: 'ArrowUp', back: 'Space', lockNext: 'KeyN', lockPrev: '' } });
    expect(l.caps('move').map((c) => 'key' in c && c.key)).toEqual(['↑', 'A', 'Space', 'D']);
    expect(l.caps('lock')).toEqual([{ key: 'N' }]);
    l.set({ keys: { ...l.keys, lockNext: '' } });
    expect(l.caps('lock')).toEqual([{ key: 'not set' }]);
  });
  it('a controller shows its button, by role; what it has no button for still names the key', () => {
    const l = new Labels();
    l.set({ device: 'pad' });
    expect(l.caps('dance')).toEqual([{ pad: 'right' }]);
    expect(l.caps('whisper')).toEqual([{ pad: 'lt' }]);
    l.set({ role: 'grandma' });
    expect(l.caps('dance')).toEqual([{ pad: 'down' }]);
    expect(l.caps('whisper')).toEqual([{ key: 'L Alt' }]);
    expect(l.caps('chat')).toEqual([{ key: 'Enter' }]);
    // No maker's button names anywhere: places only.
    for (const n of Object.values(PAD_NAMES)) expect(n).not.toMatch(/\b[ABXY]\b|cross|circle|square|triangle|xbox|playstation|nintendo/i);
  });
});

describe('sentences that name controls', () => {
  beforeEach(() => labels.set({ device: 'kbm', role: 'cousin', keys: DEFAULT_KEYS }));

  it('follow the binding, the device and the role, whoever wrote them', () => {
    const line = `Hold ${key('plant')} to plant it, dear`;
    expect(plain(line)).toBe('Hold G to plant it, dear');
    labels.set({ keys: rebind(DEFAULT_KEYS, 'plant', 'Mouse3').keys });
    expect(plain(line)).toBe('Hold Mouse 4 to plant it, dear');
    labels.set({ device: 'pad' });
    expect(plain(line)).toBe('Hold D-pad down to plant it, dear');
  });

  it('the server names controls, never keys', () => {
    const { m, box } = makeMatch({ humans: ['g', 'a'], bots: ['b', 'c'], grandmaId: 'g' });
    toVisit(m);
    const b = m.chars.get('b')!.body.pos;
    place(m, 'a', b.x + 0.8, b.z, 0);
    m.setConnected('g', false);
    const texts = (box.events('a', 'toast') as unknown as { text: string }[]).map((e) => e.text);
    const down = texts.find((t) => t.includes('lie-down'));
    expect(down).toContain(key('takeover'));
    expect(plain(down!)).toContain('(press J)');
    for (const r of ROLES) for (const s of PRACTICE[r].steps) {
      const named = splitKeys(s.hint).filter((p): p is { id: ControlId } => typeof p !== 'string');
      expect(named.length, s.hint).toBeGreaterThan(0);
      for (const n of named) expect(['both', r]).toContain(CONTROLS[n.id].scope);
      expect(s.hint).not.toMatch(/\b(hold|press) [A-Z]\b|mouse button|\(F\)/i);
    }
  });

  it('a player cannot fake one in a name or a line', () => {
    expect(cleanName(`Al${key('shove')}ice`)).toBe('Alshoveice');
    expect(splitKeys(cleanText(`press ${key('bless')}`, 100))).toEqual(['press bless']);
    expect(splitKeys('\u27e6nothing\u27e7 \u27e6constructor\u27e7')).toEqual(['\u27e6nothing\u27e7 \u27e6constructor\u27e7']);
  });
});

describe('the input works the bound controls', () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const saved = { window: g.window, document: g.document, nav: Object.getOwnPropertyDescriptor(globalThis, 'navigator') };
  let win: EventTarget, canvas: EventTarget, pads: unknown[];
  const doc = Object.assign(new EventTarget(), { hidden: false, pointerLockElement: null as unknown, querySelectorAll: () => [], exitPointerLock: () => {} });
  beforeAll(() => { g.document = doc; Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true }); });
  afterAll(() => { g.window = saved.window; g.document = saved.document; if (saved.nav) Object.defineProperty(globalThis, 'navigator', saved.nav); });
  beforeEach(() => { win = new EventTarget(); canvas = new EventTarget(); pads = []; g.window = win; labels.set({ device: 'kbm', role: 'cousin', keys: DEFAULT_KEYS }); });

  function rig(role: Role, keys: Bindings = DEFAULT_KEYS) {
    const input = new Input(canvas as unknown as HTMLElement);
    doc.pointerLockElement = canvas;
    input.role = role;
    input.active = true;
    input.applySettings({ ...DEFAULT_SETTINGS, keys });
    const log: string[] = [];
    input.onAction = (a: Action, down: boolean) => log.push(down ? a : `-${a}`);
    const fire = (t: EventTarget, type: string, o: object) => t.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), o));
    return {
      input, log,
      key: (code: string, down = true) => fire(win, down ? 'keydown' : 'keyup', { code, key: '', repeat: false }),
      mouse: (button: number, down = true) => { fire(down ? canvas : win, down ? 'mousedown' : 'mouseup', { button }); },
      wheel: (deltaY: number) => fire(win, 'wheel', { deltaY }),
    };
  }
  const pad = () => ({ connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) });

  it('a rebound key does the new thing and the old key nothing', () => {
    const r = rig('cousin', rebind(rebind(DEFAULT_KEYS, 'shove', 'Mouse3').keys, 'grab', 'KeyP').keys);
    r.mouse(3);
    expect(r.input.build()).toMatchObject({ shove: true, primary: false });
    r.mouse(3, false);
    r.key('KeyF');
    r.mouse(0);
    expect(r.input.build()).toMatchObject({ shove: false, primary: false });
    r.key('KeyP');
    expect(r.input.build().primary).toBe(true);
  });

  it('the arrows walk until something is bound to one', () => {
    const r = rig('cousin');
    r.key('ArrowUp');
    expect(r.input.build().move).toEqual({ x: 0, z: 1 });
    r.input.applySettings({ ...DEFAULT_SETTINGS, keys: rebind(DEFAULT_KEYS, 'shove', 'ArrowUp').keys });
    expect(r.input.build().move.z).toBe(0); // let go of with the old keys
    r.key('ArrowUp');
    expect(r.input.build()).toMatchObject({ move: { x: 0, z: 0 }, shove: true });
    expect(keyMap(DEFAULT_KEYS, 'cousin').get('ControlLeft')).toBe('sneak');
  });

  it('the pages at the end have their own keys and buttons, and only while they are up', () => {
    const r = rig('cousin', rebind(DEFAULT_KEYS, 'pageNext', 'KeyF').keys);
    const p = pad();
    pads = [p];
    r.input.active = false;
    const pressAll = (): void => {
      for (const c of ['ArrowLeft', 'ArrowRight', 'KeyF', 'KeyS', 'KeyE']) r.key(c);
      for (const i of PAGE_PAD.keys()) { p.buttons[i] = { pressed: true, value: 1 }; r.input.frame(0.016); p.buttons[i] = { pressed: false, value: 0 }; r.input.frame(0.016); }
    };
    pressAll();
    expect(r.log, 'the vote').toEqual([]);
    r.input.pagesOpen = true;
    pressAll();
    expect(r.log.filter((a) => !a.startsWith('-'))).toEqual(['pagePrev', 'pageNext', 'savePaper', 'enough', 'pagePrev', 'pageNext', 'savePaper', 'enough']);
    r.log.length = 0;
    // Behind the settings, or as the browser's own shortcut, they do nothing.
    Input.blocked = true; r.key('KeyS'); Input.blocked = false;
    win.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code: 'KeyS', key: 's', ctrlKey: true }));
    expect(r.log).toEqual([]);
    r.key('KeyH');
    expect(r.log).toEqual(['help']);
    const l = new Labels();
    expect(l.caps('turn')).toEqual([{ key: '\u2190' }, { key: '\u2192' }]);
    l.set({ device: 'pad' });
    expect(l.caps('turn')).toEqual([{ pad: 'bumpers' }]);
    expect(l.caps('enough')).toEqual([{ pad: 'south' }]);
  });

  it('the wheel is a press of whatever it is bound to', () => {
    const r = rig('grandma', rebind(DEFAULT_KEYS, 'bless', 'WheelUp').keys);
    r.wheel(120); r.wheel(-120);
    expect(r.log).toEqual(['lockNext', '-lockNext', 'bless', '-bless']);
  });

  it('digits pick from an open wheel even when bound to something', () => {
    const r = rig('cousin', rebind(DEFAULT_KEYS, 'tattle', 'Digit2').keys);
    r.key('Digit2'); r.key('Digit2', false);
    expect(r.log).toEqual(['tattleWheel', '-tattleWheel']);
    r.log.length = 0;
    r.input.lookFrozen = true;
    let picked = 0;
    const log = r.input.onAction;
    r.input.onAction = (a, d) => { if (a === 'select') picked = r.input.digit(); log(a, d); };
    r.key('Digit3');
    expect(r.log).toEqual(['select']);
    expect(picked).toBe(3);
  });

  it('a wheel opened by a digit has not picked anything yet', () => {
    const r = rig('cousin', rebind(DEFAULT_KEYS, 'tattle', 'Digit2').keys);
    r.key('Digit2');
    r.input.lookFrozen = true; // what Game does as the wheel opens
    expect(r.input.digit()).toBe(0);
  });

  it('every pad button works the control the screen says it does', () => {
    for (const role of ROLES) {
      labels.set({ role });
      const r = rig(role);
      const p = pad();
      pads = [p];
      r.input.frame(0.016);
      for (const c of controlsFor(role)) {
        const cap = new Labels(); cap.set({ device: 'pad', role });
        const shown = cap.caps(c.id)[0];
        if (!('pad' in shown)) continue;
        const i = PAD[shown.pad as keyof typeof PAD];
        r.log.length = 0;
        const before = JSON.stringify({ ...r.input.build(), seq: 0 });
        p.buttons[i] = { pressed: true, value: 1 }; r.input.frame(0.016);
        const after = JSON.stringify({ ...r.input.build(), seq: 0 });
        expect(r.log.length > 0 || after !== before, `${role} ${c.id}`).toBe(true);
        p.buttons[i] = { pressed: false, value: 0 }; r.input.frame(0.016);
        r.input.clear();
      }
      expect(labels.device).toBe('pad');
      labels.set({ device: 'kbm' });
    }
  });

  it('a controller unplugged mid-match holds nothing on: wheel, whisper, running, walking', () => {
    const r = rig('cousin');
    const p = pad();
    pads = [p];
    p.axes = [0, -1, 0, 0];
    for (const b of [PAD.lt, PAD.lb, PAD.l3, PAD.rt]) p.buttons[b] = { pressed: true, value: 1 };
    r.input.frame(0.016);
    expect(r.input.build()).toMatchObject({ move: { x: 0, z: 1 }, run: true, primary: true, whisper: true });
    pads = [null];
    r.log.length = 0;
    r.input.frame(0.016);
    expect(r.log).toEqual(['-whisper', 'padLost']);
    expect(r.input.build()).toMatchObject({ move: { x: 0, z: 0 }, run: false, primary: false, whisper: false });
    expect(labels.device).toBe('kbm');
    r.input.frame(0.016);
    expect(r.log).toHaveLength(2); // said once
  });

  it('losing focus shuts an open wheel, choosing nothing', () => {
    const r = rig('cousin');
    r.key('KeyQ');
    win.dispatchEvent(new Event('blur'));
    expect(r.log).toEqual(['quickWheel', 'dropped']);
  });

  it('push-to-talk on a side button talks on every screen', () => {
    const r = rig('cousin', rebind(DEFAULT_KEYS, 'talk', 'Mouse4').keys);
    r.input.active = false;
    for (const type of ['mousedown', 'mouseup']) {
      const e = Object.assign(new Event(type, { cancelable: true }), { button: 4 });
      win.dispatchEvent(e);
      expect(e.defaultPrevented, `${type} does not leave the page`).toBe(true);
    }
    expect(r.log).toEqual(['talk', '-talk']);
  });
});
