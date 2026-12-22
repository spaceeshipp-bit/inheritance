// Changing the keys (part of the settings panel): a button for each control
// that shows its key and, once pressed, takes the next key, mouse button or
// turn of the wheel for it. What had that key swaps with it, or is left
// without one, and the note underneath says so (controls.ts decides).
import { CONTROL_IDS, type ControlId } from '../../../shared/controls.js';
import { CONTROLS, labels, rebind, refuseKey, type Bindings } from '../controls.js';
import { el, setText } from '../util.js';

/** Where the three lists of the key settings start. */
const GROUPS = [['both', 'Everyone'], ['cousin', 'As a cousin'], ['grandma', 'As Grandma'], ['pages', 'The pages at the end']] as const;

const names = (ids: ControlId[]): string => ids.map((id) => CONTROLS[id].name.replace(' (hold)', '')).join(' and ');

export class KeyPicker {
  private buttons: { id: ControlId; e: HTMLButtonElement }[] = [];
  private notes: HTMLElement[] = [];
  private taking: { id: ControlId; e: HTMLButtonElement } | null = null;
  private message = '';
  private warn = false;
  /** The left click that picked the left button is not also a press of the key's button. */
  private eatClick = false;

  constructor(private keys: () => Bindings, private change: (k: Bindings) => void, private isOpen: () => boolean) {
    // Capture phase, so nothing the player tries out here reaches the game or the page.
    window.addEventListener('mousedown', (e) => this.onMouse(e), true);
    window.addEventListener('wheel', (e) => { if (this.live && e.deltaY !== 0 && this.take(e.deltaY > 0 ? 'WheelDown' : 'WheelUp')) stop(e); }, { capture: true, passive: false });
    // A right click taken as a key must not open the menu, nor a side button leave the page.
    window.addEventListener('contextmenu', (e) => { if (this.isOpen() && (e.target as Element | null)?.closest?.('.key-btn')) e.preventDefault(); }, true);
    window.addEventListener('mouseup', (e) => { if (this.isOpen() && e.button > 2) stop(e); }, true);
    labels.onChange(() => this.refresh());
  }

  /** Waiting for a key. */
  get live(): boolean { return this.taking !== null && this.isOpen(); }

  /** The button that shows and changes one control's key. */
  button(id: ControlId): HTMLButtonElement {
    const e = el('button', 'btn small key-btn');
    e.type = 'button';
    e.dataset.control = id;
    e.addEventListener('click', () => {
      if (this.eatClick) { this.eatClick = false; return; }
      this.taking = this.taking?.e === e ? null : { id, e };
      this.message = '';
      this.refresh();
    });
    this.buttons.push({ id, e });
    return e;
  }

  /** A line that says what is happening (one for each place the buttons are). */
  note(): HTMLElement {
    const n = el('div', 'set-note key-note');
    n.setAttribute('role', 'status');
    this.notes.push(n);
    return n;
  }

  /** The three lists of every control. */
  lists(): HTMLElement {
    const cols = el('div', 'keys-cols');
    let col: HTMLElement = el('div', 'keys-col');
    for (const [scope, title] of GROUPS) {
      // (The short last list goes under the first.)
      col = scope === 'pages' ? cols.firstElementChild as HTMLElement : el('div', 'keys-col');
      col.appendChild(el('div', 'set-section', title));
      for (const id of CONTROL_IDS) {
        const c = CONTROLS[id];
        if (c.scope !== scope) continue;
        const row = el('div', 'set-row key-row');
        row.append(el('span', 'set-label', c.name), this.button(id));
        col.appendChild(row);
      }
      if (!col.parentElement) cols.appendChild(col);
    }
    return cols;
  }

  /** Stop waiting (the panel closed, or the player chose not to). */
  cancel(): void {
    this.taking = null;
    this.message = '';
    this.eatClick = false;
    this.refresh();
  }

  /** While waiting, every key is ours: true when it was. */
  onKey(e: KeyboardEvent): boolean {
    this.eatClick = false;
    if (!this.live) return false;
    stop(e);
    if (e.repeat) return true;
    labels.learn(e);
    if (e.code === 'Escape') this.cancel();
    else if (e.code === 'Backspace') this.assign('');
    else this.take(e.code);
    return true;
  }

  private onMouse(e: MouseEvent): void {
    this.eatClick = false;
    const t = this.taking;
    if (!t || !this.isOpen()) return;
    if (e.button !== 0) { this.take(`Mouse${e.button}`); stop(e); return; }
    // The left button on the button itself picks it; anywhere else it is just a click.
    if (t.e.contains(e.target as Node)) { this.eatClick = true; this.take('Mouse0'); e.preventDefault(); } else this.cancel();
  }

  /** Try a key for the control waiting for one; it goes on waiting if the key will not do. */
  private take(code: string): boolean {
    if (!this.taking) return false;
    const why = refuseKey(this.taking.id, code);
    if (why === null) { this.assign(code); return true; }
    this.message = `${why} Press another, or Esc.`;
    this.warn = true;
    this.refresh();
    return true;
  }

  private assign(code: string): void {
    if (!this.taking) return;
    const { id } = this.taking;
    const before = this.keys();
    const r = rebind(before, id, code);
    this.taking = null;
    this.warn = r.unset.length > 0 || code === '';
    this.message = [
      code === '' ? `${names([id])} has no key now.` : `${names([id])} is on ${labels.keyName(code)}.`,
      r.swapped.length ? `${names(r.swapped)} moved to ${labels.keyName(before[id])}.` : '',
      r.unset.length ? `${names(r.unset)} had it, and has no key now.` : '',
    ].filter(Boolean).join(' ');
    this.change(r.keys);
    this.refresh();
  }

  refresh(): void {
    const k = this.keys();
    for (const { id, e } of this.buttons) {
      const on = this.taking?.e === e;
      const name = labels.keyName(k[id]);
      setText(e, on ? 'Press a key…' : name);
      e.classList.toggle('capturing', on);
      e.classList.toggle('unset', !on && !k[id]);
      e.setAttribute('aria-label', on ? `${CONTROLS[id].name}: press a key` : `${CONTROLS[id].name}: ${name}. Change`);
    }
    const t = this.taking && !this.message
      ? `${CONTROLS[this.taking.id].name}: press a key${CONTROLS[this.taking.id].scope === 'pages' ? '.' : ` or mouse button${CONTROLS[this.taking.id].tap ? ', or turn the wheel' : ''}. Click its button again for the left mouse button;`} Esc cancels, Backspace clears.`
      : this.message;
    for (const n of this.notes) {
      setText(n, t);
      n.classList.toggle('warn', !!this.message && this.warn);
    }
  }
}

function stop(e: Event): void {
  e.preventDefault();
  e.stopImmediatePropagation();
}
