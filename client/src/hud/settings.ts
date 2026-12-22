// The settings panel: a gear fixed at the top right on every screen (title,
// lobby and in a match); in a match Escape opens it too when no wheel or
// parchment is open. It edits client/src/settings.ts, which applies each change
// at once (main.ts and the HUD listen) and keeps it in this browser.
import { Input } from '../input.js';
import { DEFAULT_SETTINGS, type Quality, type Settings, type SettingsData } from '../settings.js';
import { el, setText } from '../util.js';
import { DEFAULT_KEYS } from '../controls.js';
import { ICONS } from './icons.js';
import { KeyPicker } from './keysview.js';

interface Slider { input: HTMLInputElement; out: HTMLElement; fmt: (v: number) => string }

export class SettingsPanel {
  readonly gear = el('button', 'gear-btn');
  readonly root = el('div', 'settings-modal');
  isOpen = false;
  /**
   * May Escape open the panel right now (in a match, no wheel/parchment/chat
   * open)? Set by the HUD. While the mouse is captured the browser keeps the
   * first Escape to free the mouse; the next one opens the panel.
   */
  canOpenWithEscape: () => boolean = () => false;
  /**
   * May closing the panel take the mouse back for the game (it had it when the
   * panel opened)? Set by the HUD: not once the visit has ended (the vote and
   * the lobby need the pointer).
   */
  canRelock: () => boolean = () => true;
  private card = el('div', 'settings-card');
  private quality = el('select', 'set-select');
  private micSel = el('select', 'set-select') as HTMLSelectElement;
  private outSel = el('select', 'set-select') as HTMLSelectElement;
  private devNote = el('div', 'set-note', '');
  private sliders: Partial<Record<keyof SettingsData, Slider>> = {};
  private checks: Partial<Record<keyof SettingsData, HTMLInputElement>> = {};
  private keys = new KeyPicker(() => this.getSettings()?.get().keys ?? DEFAULT_KEYS, (keys) => this.set({ keys }), () => this.isOpen);
  private title = el('div', 'settings-title', 'Settings');
  /** The panel's two pages: everything else, and the keys. */
  private pages = { main: el('div'), keys: el('div') };
  private changeKeys = el('button', 'btn small', 'Change the keys…');
  private relock = false;

  constructor(private getSettings: () => Settings | null) {
    this.gear.type = 'button';
    this.gear.title = 'Settings (Esc)';
    this.gear.setAttribute('aria-label', 'Settings');
    this.gear.innerHTML = ICONS.gear;
    // Do not keep keyboard focus on the gear: Space (jump) would press it again.
    this.gear.addEventListener('click', () => { this.gear.blur(); this.toggle(); });
    this.build();
    this.root.appendChild(this.card);
    this.root.style.display = 'none';
    this.root.addEventListener('mousedown', (e) => { if (e.target === this.root) this.close(); });
    document.body.append(this.gear, this.root);
    // Capture phase: runs before the game's own key handling (input.ts), so the
    // Escape that opens or closes the panel never also reaches the game.
    window.addEventListener('keydown', (e) => this.onKey(e), true);
  }

  private build(): void {
    const head = el('div', 'settings-head');
    const close = el('button', 'icon-btn');
    close.type = 'button';
    close.innerHTML = ICONS.close;
    close.setAttribute('aria-label', 'Close settings');
    close.addEventListener('click', () => this.close());
    head.append(this.title, close);
    this.card.tabIndex = -1;
    this.card.setAttribute('role', 'dialog');
    this.card.setAttribute('aria-modal', 'true');
    this.card.setAttribute('aria-label', 'Settings');

    const cols = el('div', 'settings-cols');
    const left = el('div', 'settings-col');
    const right = el('div', 'settings-col');

    // Graphics.
    left.appendChild(el('div', 'set-section', 'Graphics'));
    for (const [v, label] of [['auto', 'Auto (adapts to your computer)'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']] as const) {
      const o = el('option', '', label);
      o.value = v;
      this.quality.appendChild(o);
    }
    this.quality.addEventListener('change', () => this.set({ quality: this.quality.value as Quality }));
    left.append(this.row('Quality', this.quality), el('div', 'set-note', 'Anti-aliasing changes after a reload.'));

    // Controls.
    left.appendChild(el('div', 'set-section', 'Controls'));
    left.appendChild(this.slider('mouseSensitivity', 'Mouse sensitivity', 0.2, 4, 0.05, (v) => `${v.toFixed(2)}×`));
    left.appendChild(this.slider('padSensitivity', 'Controller sensitivity', 0.2, 4, 0.05, (v) => `${v.toFixed(2)}×`));
    left.appendChild(this.check('invertY', 'Invert vertical look'));
    this.changeKeys.type = 'button';
    this.changeKeys.addEventListener('click', () => this.turnTo('keys'));
    left.append(this.row('Keys and mouse buttons', this.changeKeys, 'div'));

    // Sound.
    left.appendChild(el('div', 'set-section', 'Sound'));
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    left.appendChild(this.slider('masterVolume', 'Master volume', 0, 1, 0.01, pct));
    left.appendChild(this.slider('sfxVolume', 'Effects volume', 0, 1, 0.01, pct));
    left.appendChild(this.slider('voiceVolume', 'Voice volume', 0, 1, 0.01, pct));

    // Voice.
    right.appendChild(el('div', 'set-section', 'Voice chat'));
    right.appendChild(this.check('pushToTalk', 'Push-to-talk (otherwise open mic)'));
    right.append(this.row('Push-to-talk key', this.keys.button('talk'), 'div'), this.keys.note());
    this.micSel.addEventListener('change', () => this.set({ micDevice: this.micSel.value }));
    this.outSel.addEventListener('change', () => this.set({ outputDevice: this.outSel.value }));
    right.append(this.row('Microphone', this.micSel));
    if (canPickOutput()) right.append(this.row('Speakers', this.outSel));
    right.append(this.devNote);
    navigator.mediaDevices?.addEventListener?.('devicechange', () => { void this.listDevices(); });

    // Accessibility.
    right.appendChild(el('div', 'set-section', 'Accessibility'));
    right.appendChild(this.check('reducedMotion', 'Reduced motion', 'No camera shake or pulsing; the Storm\'s lightning fades in gently. On by default if your system asks for less motion.'));
    right.appendChild(this.check('captions', 'Captions', 'Quick-chat lines and important sounds, bottom right.'));
    right.appendChild(this.check('bandPatterns', 'Colour-band patterns', 'Each cousin\'s band gets a pattern as well as a colour.'));

    const foot = el('div', 'settings-foot');
    const reset = el('button', 'btn small ghost', 'Reset to defaults');
    reset.type = 'button';
    reset.addEventListener('click', () => { this.keys.cancel(); this.set({ ...(this.getSettings()?.defaults ?? DEFAULT_SETTINGS) }); });
    const done = el('button', 'btn small primary', 'Done');
    done.type = 'button';
    done.addEventListener('click', () => this.close());
    foot.append(el('div', 'set-note', 'Saved in this browser.'), reset, done);

    cols.append(left, right);
    this.pages.main.append(cols, foot);

    // The other page: every key.
    const keysFoot = el('div', 'settings-foot');
    const resetKeys = el('button', 'btn small ghost', 'Reset the keys');
    resetKeys.type = 'button';
    resetKeys.addEventListener('click', () => { this.keys.cancel(); this.set({ keys: DEFAULT_KEYS }); });
    const back = el('button', 'btn small primary', 'Back');
    back.type = 'button';
    back.addEventListener('click', () => this.turnTo('main'));
    keysFoot.append(this.keys.note(), resetKeys, back);
    this.pages.keys.append(
      el('div', 'set-note', 'A key belongs to one thing at a time: giving it to another swaps the two (the pages at the end can share one with play). The arrow keys, right Shift, Ctrl and the number pad\'s Enter also work while nothing else uses them. A controller\'s buttons are fixed; the controls card shows them.'),
      this.keys.lists(), keysFoot,
    );
    this.card.append(head, this.pages.main, this.pages.keys);
    this.turnTo('main', false);
  }

  private turnTo(page: 'main' | 'keys', focus = true): void {
    this.keys.cancel();
    this.title.textContent = page === 'keys' ? 'Keys and mouse buttons' : 'Settings';
    this.card.classList.toggle('wide', page === 'keys');
    this.pages.main.style.display = page === 'main' ? '' : 'none';
    this.pages.keys.style.display = page === 'keys' ? '' : 'none';
    this.card.scrollTop = 0;
    if (focus) (page === 'keys' ? this.pages.keys.querySelector<HTMLElement>('.key-btn') : this.changeKeys)?.focus();
  }

  private row(label: string, control: HTMLElement, tag: 'label' | 'div' = 'label'): HTMLElement {
    const r = el(tag, 'set-row');
    r.append(el('span', 'set-label', label), control);
    return r;
  }

  private slider(key: keyof SettingsData, label: string, min: number, max: number, step: number, fmt: (v: number) => string): HTMLElement {
    const input = el('input', 'set-range');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    const out = el('span', 'set-value');
    input.addEventListener('input', () => {
      const v = Number(input.value);
      setText(out, fmt(v));
      this.set({ [key]: v } as Partial<SettingsData>);
    });
    this.sliders[key] = { input, out, fmt };
    const r = el('label', 'set-row');
    const top = el('span', 'set-label', label);
    r.append(top, input, out);
    return r;
  }

  private check(key: keyof SettingsData, label: string, note = ''): HTMLElement {
    const input = el('input');
    input.type = 'checkbox';
    input.addEventListener('change', () => this.set({ [key]: input.checked } as Partial<SettingsData>));
    this.checks[key] = input;
    const l = el('label', 'check set-check');
    const text = el('span', '', label);
    if (note) text.appendChild(el('span', 'set-sub', note));
    l.append(input, text);
    return l;
  }

  private set(patch: Partial<SettingsData>): void {
    const s = this.getSettings();
    if (!s) return;
    s.set(patch);
    this.refresh();
  }

  /** Fill the microphone and speaker lists (names appear once the mic has been allowed). */
  private async listDevices(): Promise<void> {
    const md = navigator.mediaDevices;
    if (!md?.enumerateDevices) { setText(this.devNote, 'This browser cannot list audio devices.'); return; }
    let devs: MediaDeviceInfo[] = [];
    try { devs = await md.enumerateDevices(); } catch { /* not allowed */ }
    const fill = (sel: HTMLSelectElement, kind: MediaDeviceKind, word: string, current: string) => {
      sel.innerHTML = '';
      const def = el('option', '', 'System default') as HTMLOptionElement;
      def.value = '';
      sel.appendChild(def);
      devs.filter((d) => d.kind === kind && d.deviceId && d.deviceId !== 'default').forEach((d, i) => {
        const o = el('option', '', d.label || `${word} ${i + 1}`) as HTMLOptionElement;
        o.value = d.deviceId;
        sel.appendChild(o);
      });
      sel.value = [...sel.options].some((o) => o.value === current) ? current : '';
    };
    const cur = this.getSettings()?.get();
    fill(this.micSel, 'audioinput', 'Microphone', cur?.micDevice ?? '');
    fill(this.outSel, 'audiooutput', 'Speakers', cur?.outputDevice ?? '');
    const named = devs.some((d) => d.kind === 'audioinput' && d.label);
    setText(this.devNote, named ? '' : 'Device names show once you have allowed the microphone.');
  }

  /** Show the stored values. */
  private refresh(): void {
    const s = this.getSettings();
    if (!s) return;
    const d = s.get();
    if (document.activeElement !== this.micSel) this.micSel.value = [...this.micSel.options].some((o) => o.value === d.micDevice) ? d.micDevice : '';
    if (document.activeElement !== this.outSel) this.outSel.value = [...this.outSel.options].some((o) => o.value === d.outputDevice) ? d.outputDevice : '';
    this.quality.value = d.quality;
    for (const [k, sl] of Object.entries(this.sliders) as [keyof SettingsData, Slider][]) {
      const v = d[k] as number;
      if (document.activeElement !== sl.input) sl.input.value = String(v);
      setText(sl.out, sl.fmt(v));
    }
    for (const [k, c] of Object.entries(this.checks) as [keyof SettingsData, HTMLInputElement][]) c.checked = d[k] as boolean;
    this.keys.refresh();
  }

  open(): void {
    void this.listDevices();
    if (this.isOpen) return;
    this.isOpen = true;
    this.turnTo('main', false);
    this.relock = !!document.pointerLockElement;
    if (document.pointerLockElement) document.exitPointerLock();
    Input.blocked = true;
    this.refresh();
    this.root.style.display = '';
    this.gear.classList.add('on');
    this.card.focus();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.keys.cancel();
    Input.blocked = false;
    // Hand the keyboard back to the game (a focused control would swallow Space or arrow keys).
    if (document.activeElement instanceof HTMLElement && this.root.contains(document.activeElement)) document.activeElement.blur();
    this.root.style.display = 'none';
    this.gear.classList.remove('on');
    // Clicking Done is a user gesture: take the mouse back for the game if it had it
    // and still wants it (not if the visit ended meanwhile: the vote needs the pointer).
    if (this.relock && this.canRelock()) {
      const canvas = document.getElementById('game-canvas');
      try {
        const r = canvas?.requestPointerLock() as unknown;
        if (r instanceof Promise) r.catch(() => { /* needs a click on the game */ });
      } catch { /* unsupported */ }
    }
    this.relock = false;
  }

  toggle(): void { if (this.isOpen) this.close(); else this.open(); }

  /** Tab goes round the panel, not out of it to the screen behind. */
  private keepFocus(e: KeyboardEvent): void {
    const all = [...this.card.querySelectorAll<HTMLElement>('button, input, select')].filter((x) => x.offsetParent !== null);
    const at = document.activeElement as HTMLElement | null;
    const [first, last] = [all[0], all[all.length - 1]];
    const inside = !!at && all.includes(at);
    if (inside && at !== (e.shiftKey ? first : last)) return;
    (e.shiftKey ? last : first)?.focus();
    e.preventDefault();
  }

  private onKey(e: KeyboardEvent): void {
    if (this.keys.onKey(e)) return;
    if (e.code === 'Tab' && this.isOpen) { this.keepFocus(e); return; }
    if (e.code !== 'Escape' || e.repeat) return;
    if (this.isOpen) {
      if (this.pages.keys.style.display !== 'none') this.turnTo('main'); else this.close();
      e.preventDefault();
      e.stopImmediatePropagation();
    } else if (this.canOpenWithEscape()) {
      this.open();
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }
}

/** Can audio be sent to a chosen output device here (AudioContext.setSinkId)? */
function canPickOutput(): boolean {
  return typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype;
}
