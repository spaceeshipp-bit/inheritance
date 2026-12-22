// Keyboard + mouse (pointer lock) + Gamepad API -> InputMsg at TICK_HZ, plus
// discrete actions (wheels, chat, Grandma's Bless/Tut/parchment...).
//
// Which key or button does what is in controls.ts: the player's own bindings
// (settings) and the controller's layout. This file turns presses, from
// whichever device, into controls going down and up.
//
// Push-to-talk works on every screen (the lobby's mic check, the role card, the
// reading, the vote), never while typing in a text field, and lets go when the
// key is released (whatever the phase), the window loses focus or the tab is
// hidden, or the chat box opens. Left Alt whisper lets go the same way.
import type { InputMsg } from '../../shared/protocol.js';
import type { Role } from '../../shared/types.js';
import type { ControlId } from '../../shared/controls.js';
import { DEFAULT_KEYS, PAD, PAGE_PAD, keyMap, labels, padMap, pageKeyMap, type Bindings } from './controls.js';
import type { SettingsData } from './settings.js';
import { clamp } from './util.js';

/** Input types that take no typing: the talk key still talks while one of these has focus. */
const NON_TEXT_INPUTS = new Set(['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'color', 'file', 'image']);

/**
 * Is this event target somewhere the player types (a text box, a select, an
 * editable element)? Keys pressed there are typing, never push-to-talk.
 */
export function isTextEntry(t: EventTarget | null): boolean {
  const e = t as { tagName?: unknown; type?: unknown; isContentEditable?: unknown } | null;
  if (!e || typeof e.tagName !== 'string') return false;
  if (e.isContentEditable === true) return true;
  const tag = e.tagName.toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag !== 'INPUT') return false;
  return !NON_TEXT_INPUTS.has(typeof e.type === 'string' ? e.type.toLowerCase() : 'text');
}

export type Action =
  | 'quickWheel' | 'tattleWheel' | 'gestureWheel' | 'danceWheel' | 'chat' | 'bless' | 'tut' | 'parchment' | 'summon' | 'pin' | 'playDead'
  | 'lockNext' | 'lockPrev' | 'whisper' | 'talk' | 'help' | 'back' | 'takeover'
  | 'pagePrev' | 'pageNext' | 'savePaper' | 'enough'
  | 'navUp' | 'navDown' | 'navLeft' | 'navRight' | 'select'
  /** What was held is gone without being let go (focus lost, controller unplugged): shut any open wheel, choosing nothing. */
  | 'dropped' | 'padLost';

/** Controls that are an action when pressed (the rest are read as held, every tick). */
const ACTIONS: Partial<Record<ControlId, Action>> = {
  compliment: 'quickWheel', quick: 'quickWheel', tattle: 'tattleWheel', gesture: 'gestureWheel', dance: 'danceWheel',
  chat: 'chat', help: 'help', takeover: 'takeover', bless: 'bless', tut: 'tut', parchment: 'parchment', summon: 'summon',
  pin: 'pin', playDead: 'playDead', lockNext: 'lockNext', lockPrev: 'lockPrev',
  pagePrev: 'pagePrev', pageNext: 'pageNext', savePaper: 'savePaper', enough: 'enough',
};
/** These work whenever a match is on, the role card and the reading included. */
const ANY_PHASE: ReadonlySet<ControlId> = new Set<ControlId>(['help', 'takeover']);
/** Buttons that steer Grandma's open parchment instead of doing their usual job. */
const PARCHMENT_NAV = new Map<number, Action>([[PAD.up, 'navUp'], [PAD.down, 'navDown'], [PAD.left, 'navLeft'], [PAD.right, 'navRight'], [PAD.east, 'parchment'], [PAD.menuL, 'parchment']]);

/** Keys the page would act on itself (scroll, move focus, open a menu) if the game let it, bound or not. */
const PAGE_KEYS = new Set(['Tab', 'Space', 'AltLeft', 'AltRight', 'ControlLeft', 'ControlRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Quote', 'Slash', 'Backspace']);

export class Input {
  /**
   * A modal panel (settings) is open over the game: new presses, mouse look and
   * the scroll wheel are ignored, and InputMsg carries no movement or buttons.
   * Releases still register, so nothing stays held behind the panel.
   */
  static blocked = false;
  role: Role = 'cousin';
  /** True while in a match phase where game input matters. */
  active = false;
  /** Chat box focused: the game ignores the keyboard. */
  typing = false;
  /** A wheel is open: mouse/right stick moves `cursor` instead of the camera. */
  lookFrozen = false;
  /** Grandma's full parchment is open: D-pad navigates it. */
  parchmentOpen = false;
  /** The pages a match ends on are up: their own controls work. */
  pagesOpen = false;
  yaw = 0;
  pitch = 0;
  /** Virtual cursor for radial wheels, pixels from the screen centre. */
  cursor = { x: 0, y: 0 };
  sensitivity = 0.0024;
  padSensitivity = 2.8;
  invertY = false;
  onAction: (a: Action, down: boolean) => void = () => {};

  private bindings: Bindings = DEFAULT_KEYS;
  private maps: Record<Role, Map<string, ControlId>> = { cousin: keyMap(DEFAULT_KEYS, 'cousin'), grandma: keyMap(DEFAULT_KEYS, 'grandma') };
  private pageKeys = pageKeyMap(DEFAULT_KEYS);
  private pads: Record<Role, Map<number, ControlId>> = { cousin: padMap('cousin'), grandma: padMap('grandma') };
  /** Keys and mouse buttons down now ('KeyW', 'Mouse0'). */
  private keys = new Set<string>();
  /** Presses since the last InputMsg, so a tap shorter than one tick still counts. */
  private latchKeys = new Set<string>();
  private latchPad = new Set<number>();
  /** The digit pressed since the wheel opened (not the one that opened it, if a wheel is bound to one). */
  private picked = 0;
  private seq = 0;
  private padButtons: boolean[] = [];
  private padAxes: number[] = [0, 0, 0, 0];
  /** What each controller button down now was told to do, so letting go undoes exactly that. */
  private padDid = new Map<number, Action | 'whisper'>();
  /** L3 toggles running until the stick is released. */
  private padRun = false;
  /** The push-to-talk key is down (we told the voice to transmit). */
  private talkDown = false;
  /** Whisper is on (we told the voice to whisper). */
  private whisperDown = false;

  constructor(private canvas: HTMLElement) {
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    // Focus gone (Alt+Tab, a notification) or the tab hidden: the key-ups will
    // never arrive here, so let go of everything now, the open mic included.
    window.addEventListener('blur', () => this.drop());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.drop(); });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.active || Input.blocked) return;
      // The middle button would start scrolling, the side buttons leave the page.
      if (e.button !== 0) e.preventDefault();
      if (!this.locked) {
        if (!this.lookFrozen && !this.parchmentOpen) this.requestLock();
        return;
      }
      const code = `Mouse${e.button}`;
      if (code !== this.bindings.talk) this.press(code);
    });
    // Push-to-talk on a mouse button works on every screen, like its key.
    window.addEventListener('mousedown', (e) => { if (`Mouse${e.button}` === this.bindings.talk) this.talkEvent(e, true); });
    window.addEventListener('mouseup', (e) => {
      const code = `Mouse${e.button}`;
      if (e.button > 2 && this.active) e.preventDefault();
      if (code === this.bindings.talk) this.talkEvent(e, false);
      else this.release(code);
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      if (!this.active || !this.locked || Input.blocked) return;
      if (this.lookFrozen) {
        this.cursor.x = clamp(this.cursor.x + e.movementX, -160, 160);
        this.cursor.y = clamp(this.cursor.y + e.movementY, -160, 160);
        return;
      }
      if (this.parchmentOpen) return;
      this.yaw -= e.movementX * this.sensitivity;
      this.pitch = clamp(this.pitch - (this.invertY ? -1 : 1) * e.movementY * this.sensitivity, -1.25, 1.25);
    });
    window.addEventListener('wheel', (e) => {
      if (!this.active || this.typing || this.parchmentOpen || Input.blocked) return;
      if (e.deltaY === 0) return;
      const code = e.deltaY > 0 ? 'WheelDown' : 'WheelUp';
      this.press(code);
      this.release(code);
    }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      if (!this.locked) for (const k of [...this.keys]) if (k.startsWith('Mouse')) this.release(k);
    });
  }

  /** Apply player settings (look sensitivity, invert Y, the keys). */
  applySettings(s: SettingsData): void {
    this.sensitivity = 0.0024 * s.mouseSensitivity;
    this.padSensitivity = 2.8 * s.padSensitivity;
    this.invertY = s.invertY;
    if (s.keys === this.bindings) return;
    // Whatever is held was held under the old keys: let go of it all.
    if (s.keys.talk !== this.bindings.talk) this.releaseTalk();
    this.clear();
    this.bindings = s.keys;
    this.maps = { cousin: keyMap(s.keys, 'cousin'), grandma: keyMap(s.keys, 'grandma') };
    this.pageKeys = pageKeyMap(s.keys);
  }

  get locked(): boolean { return document.pointerLockElement === this.canvas; }

  requestLock(): void {
    if (this.locked) return;
    try {
      const r = this.canvas.requestPointerLock() as unknown;
      if (r instanceof Promise) r.catch(() => { /* needs a user gesture */ });
    } catch { /* unsupported */ }
  }
  releaseLock(): void {
    if (this.locked) document.exitPointerLock();
  }

  /**
   * Forget held keys/buttons (focus loss, chat opened, phase change). Whisper
   * goes with them; push-to-talk does not (see releaseTalk): a phase change
   * must not cut someone off mid-sentence, and its key-up is always heard.
   */
  clear(): void {
    this.keys.clear();
    this.latchKeys.clear();
    this.latchPad.clear();
    this.padRun = false;
    this.setWhisper(false);
  }

  /** Focus gone (Alt+Tab, a notification) or the tab hidden: the key-ups will never arrive here, so let go of everything now, the open mic included. */
  private drop(): void {
    this.clear();
    this.releaseTalk();
    this.onAction('dropped', true);
  }

  /** Stop transmitting if push-to-talk is held (focus lost, chat box opened, key changed). */
  releaseTalk(): void {
    if (!this.talkDown) return;
    this.talkDown = false;
    this.onAction('talk', false);
  }

  held(code: string): boolean { return this.keys.has(code); }

  private setWhisper(on: boolean): void {
    if (this.whisperDown === on) return;
    this.whisperDown = on;
    this.onAction('whisper', on);
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    const code = e.code;
    if (down && typeof e.key === 'string') labels.learn(e);
    // The push-to-talk key is only ever push-to-talk, and it works on every screen.
    if (code && code === this.bindings.talk) { this.talkEvent(e, down); return; }
    // A release always counts, whatever the phase, so nothing stays held.
    if (!down) { this.release(code); return; }
    if (this.typing) return;
    const id = this.maps[this.role].get(code);
    if (!this.active) {
      // Role card, reading, vote, results: the controls card still opens, and a cousin can still step in for Nana.
      const act = this.offstage(id, this.pageKeys.get(code));
      if (act && !Input.blocked && !isTextEntry(e.target)) {
        // (Ctrl + S and Alt + Left stay the browser's own.)
        if (this.pagesOpen && (e.ctrlKey || e.metaKey || e.altKey)) return;
        e.preventDefault();
        labels.set({ device: 'kbm' });
        if (!e.repeat) this.onAction(act, true);
      }
      return;
    }
    if (Input.blocked) return;
    if (id || PAGE_KEYS.has(code) || (e.ctrlKey && /^Key[A-Z]$/.test(code) && code !== 'KeyW')) e.preventDefault();
    if (e.repeat) return;
    this.press(code);
  }

  /** What a press does outside play: turn the pages at the end if they are up, else the few things that work in any phase. */
  private offstage(id: ControlId | undefined, page: ControlId | undefined): Action | undefined {
    if (this.pagesOpen && page) return ACTIONS[page];
    return id && ANY_PHASE.has(id) ? ACTIONS[id] : undefined;
  }

  /** A key or mouse button went down in play. */
  private press(code: string): void {
    labels.set({ device: 'kbm' });
    this.keys.add(code);
    this.latchKeys.add(code);
    // With a wheel open the digits pick from it, whatever else they are bound to.
    if (/^Digit[1-8]$/.test(code) && this.lookFrozen) {
      this.picked = Number(code.slice(5));
      this.onAction('select', true);
      this.picked = 0;
      return;
    }
    if (code === 'Escape') { this.onAction('back', true); return; }
    const id = this.maps[this.role].get(code);
    if (id === 'whisper') this.setWhisper(true);
    else if (id && ACTIONS[id]) this.onAction(ACTIONS[id], true);
  }

  private release(code: string): void {
    if (!this.keys.delete(code)) return;
    const id = this.maps[this.role].get(code);
    if (id === 'whisper') this.setWhisper(this.isDown('whisper'));
    else if (id && ACTIONS[id] && !this.typing) this.onAction(ACTIONS[id], false);
  }

  /** Is anything that works this control down (or, with `latched`, was it since the last tick)? */
  private isDown(id: ControlId, latched = false): boolean {
    const map = this.maps[this.role], pad = this.pads[this.role];
    for (const k of this.keys) if (map.get(k) === id) return true;
    for (const [i, c] of pad) if (c === id && (this.padButtons[i] || (latched && this.latchPad.has(i)))) return true;
    if (latched) for (const k of this.latchKeys) if (map.get(k) === id) return true;
    return false;
  }

  /** Push-to-talk: down talks unless typing in a text field; up always stops. */
  private talkEvent(e: KeyboardEvent | MouseEvent, down: boolean): void {
    // The side buttons go back and forward a page, on any screen.
    if ('button' in e && e.button > 0) e.preventDefault();
    if (!down) {
      if (this.active) e.preventDefault();
      this.releaseTalk();
      return;
    }
    if (this.typing || isTextEntry(e.target)) return;
    // In a match the key is the game's alone (no page scroll, no button press).
    if (this.active) e.preventDefault();
    if ((e as KeyboardEvent).repeat || this.talkDown) return;
    this.talkDown = true;
    if (this.active) labels.set({ device: 'kbm' });
    this.onAction('talk', true);
  }

  /** The wheel entry a digit key has picked, 1..8, or 0. */
  digit(): number { return this.picked; }

  /** Per-frame: poll the gamepad, apply right-stick look. */
  frame(dt: number): void {
    const found = (typeof navigator.getGamepads === 'function' ? [...navigator.getGamepads()] : []).filter((p): p is Gamepad => !!p?.connected);
    // Prefer one whose buttons the browser knows the places of.
    const gp = found.find((p) => p.mapping === 'standard') ?? found[0];
    if (!gp) {
      if (this.padButtons.length) this.padGone();
      return;
    }
    const buttons = gp.buttons.map((b) => b.pressed || b.value > 0.5);
    const axes = [0, 1, 2, 3].map((i) => deadzone(gp.axes[i] ?? 0));
    if (buttons.some(Boolean) || axes.some((a) => a !== 0)) labels.set({ device: 'pad' });
    const prev = this.padButtons;
    this.padButtons = buttons;
    this.padAxes = axes;
    if (Math.hypot(axes[0], axes[1]) < 0.2) this.padRun = false;
    for (let i = 0; i < buttons.length; i++) {
      if (buttons[i] === (prev[i] ?? false)) continue;
      if (buttons[i]) this.padPress(i); else this.padRelease(i);
    }
    if (!this.active || this.typing || Input.blocked) return;
    if (this.lookFrozen) {
      if (Math.hypot(axes[2], axes[3]) > 0.5) { this.cursor.x = axes[2] * 120; this.cursor.y = axes[3] * 120; }
    } else if (!this.parchmentOpen) {
      this.yaw -= axes[2] * this.padSensitivity * dt;
      this.pitch = clamp(this.pitch - (this.invertY ? -1 : 1) * axes[3] * this.padSensitivity * 0.7 * dt, -1.25, 1.25);
    }
  }

  /** The controller was unplugged, or its batteries died: nothing it held is held any more, and the prompts go back to keys. */
  private padGone(): void {
    this.padButtons = [];
    this.padAxes = [0, 0, 0, 0];
    this.latchPad.clear();
    this.padDid.clear();
    this.padRun = false;
    this.setWhisper(this.isDown('whisper'));
    const inUse = labels.device === 'pad';
    labels.set({ device: 'kbm' });
    if (inUse) this.onAction('padLost', true);
  }

  private padPress(i: number): void {
    const id = this.pads[this.role].get(i);
    if (this.typing || Input.blocked) return;
    if (!this.active) {
      const act = this.offstage(id, PAGE_PAD.get(i));
      if (act) { this.padDid.set(i, act); this.onAction(act, true); }
      return;
    }
    if (this.parchmentOpen) {
      const nav = PARCHMENT_NAV.get(i);
      if (nav) this.onAction(nav, true);
      return;
    }
    this.latchPad.add(i);
    if (id === 'run') this.padRun = !this.padRun;
    else if (id === 'whisper') { this.padDid.set(i, 'whisper'); this.setWhisper(true); }
    else if (id && ACTIONS[id]) { this.padDid.set(i, ACTIONS[id]); this.onAction(ACTIONS[id], true); }
  }

  private padRelease(i: number): void {
    const did = this.padDid.get(i);
    this.padDid.delete(i);
    if (did === 'whisper') this.setWhisper(this.isDown('whisper'));
    else if (did) this.onAction(did, false);
  }

  /** Current analog move (camera space). */
  move(): { x: number; z: number } {
    if (this.typing || !this.active || Input.blocked) return { x: 0, z: 0 };
    const k = (id: ControlId) => (this.isDown(id) ? 1 : 0);
    let x = k('right') - k('left') + this.padAxes[0];
    let z = k('forward') - k('back') - this.padAxes[1];
    x = clamp(x, -1, 1);
    z = clamp(z, -1, 1);
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }
    return { x, z };
  }

  /** Whisper held. */
  whispering(): boolean {
    return !this.typing && this.isDown('whisper');
  }

  /** Build the InputMsg for this tick. Buttons are "held" booleans. */
  build(): InputMsg {
    const k = (id: ControlId) => !this.typing && this.isDown(id, true);
    const mv = this.move();
    const g = this.role === 'grandma';
    const wheel = this.lookFrozen;
    const msg: InputMsg = {
      t: 'input',
      seq: ++this.seq,
      move: mv,
      yaw: this.yaw,
      pitch: this.pitch,
      // On a controller running is a toggle, not held.
      run: !g && !this.typing && (this.padRun || [...this.keys].some((c) => this.maps.cousin.get(c) === 'run')),
      sneak: !g && k('sneak'),
      jump: !g && k('jump'),
      whisper: this.whispering(),
      primary: !wheel && k(g ? 'cane' : 'grab'),
      secondary: !wheel && k(g ? 'aid' : 'throw'),
      shove: k(g ? 'specs' : 'shove'),
      interact: !g && k('interact'),
      plant: !g && k('plant'),
    };
    this.latchKeys.clear();
    this.latchPad.clear();
    if (!this.active || Input.blocked) {
      msg.move = { x: 0, z: 0 };
      msg.run = msg.sneak = msg.jump = msg.primary = msg.secondary = msg.shove = msg.interact = msg.plant = false;
    }
    return msg;
  }
}

function deadzone(v: number, dz = 0.18): number {
  const a = Math.abs(v);
  if (a < dz) return 0;
  return Math.sign(v) * Math.min(1, (a - dz) / (1 - dz));
}
