// The evening after: what a match ends on once the votes are in. Three pages,
// turned for you unless you turn them yourself: Nana's Diary (what she
// believed of each of you, with the truth pencilled in beside it), the front
// page of the local paper (this match, as reported, to keep), and the figures
// (scores, votes and the playtest questions).
//
// Names and typed lines arrive cleaned by the server and are only ever set as
// text: textContent here, fillText on the newspaper's canvas.
import type { DiaryPage, FinalResult, FrontPage } from '../../../shared/types.js';
import type { SurveyAnswer, SurveyQuestion } from '../../../shared/protocol.js';
import type { GameState } from '../state.js';
import { el, setText, show } from '../util.js';
import { swatch } from './ident.js';
import { PAGE } from './paper/layout.js';
import { pageText, paintPage } from './paper/paint.js';
import { ResultsScreen } from './reading.js';

export type EveningPage = 'diary' | 'paper' | 'figures';

/** How the time is shared out when nobody turns a page: the diary, the paper, then the figures for what is left. */
const SHARE: Record<EveningPage, number> = { diary: 0.38, paper: 0.44, figures: 0.18 };

/** Which page is up `t` seconds into `total`, left alone (`has`: the pages there are). */
export function pageAt(t: number, total: number, has: readonly EveningPage[]): EveningPage {
  const sum = has.reduce((n, p) => n + SHARE[p], 0);
  let end = 0;
  for (const p of has) {
    end += (SHARE[p] / sum) * total;
    if (t < end) return p;
  }
  return has[has.length - 1];
}

/**
 * When each entry is written and when the pencil gets to it (s), over the
 * first two-thirds of `total`: never faster than can be read, never slower
 * than a breath.
 */
export function diaryTimes(n: number, total: number): { ink: number; pencil: number }[] {
  const step = Math.min(2.4, (total * 0.68) / Math.max(1, n));
  return Array.from({ length: n }, (_, i) => ({ ink: 0.5 + i * step, pencil: 0.5 + i * step + Math.min(1.1, step * 0.55) }));
}

const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');

/** Mittens, by Nana, in biro. Fixed markup of our own: nothing from a player goes in it. */
const MITTENS = `<svg viewBox="0 0 150 92" width="150" height="92" fill="none" stroke="#3a4a80" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
<path d="M52 84c-14-2-19-17-13-31 4-10 11-13 11-20l-2-16 11 8c5-2 11-2 16 0l10-9-1 17c0 8 9 12 13 23 5 14 1 26-10 28-11 2-24 2-35 0z"/>
<path d="M99 80c14 3 27-4 25-15-1-7-9-8-10-2M56 36l5 1M75 36l5-1M65 43l3 3 3-3M68 46v3M58 48l-13-2M58 51l-13 3M78 48l13-3M78 51l13 2M59 84c0-8 1-12 3-15M77 84c0-8-1-12-3-15"/>
<path d="M9 88c30-2 90 2 128-1" stroke-width="1"/></svg><span>Mittens. Has never asked me for a penny.</span>`;

class DiaryView {
  readonly root = el('section', 'diary');
  private pages: [HTMLElement, HTMLElement] = [el('div', 'diary-page left'), el('div', 'diary-page right')];
  private inked: HTMLElement[] = [];
  private pencilled: HTMLElement[] = [];
  private last: HTMLElement[] = [];
  private date: HTMLElement;
  /** Something she drew in the space at the foot of the page (Mittens, mostly). Goes if the space does. */
  private doodle = el('div', 'diary-doodle');
  private fitted = '';

  constructor(s: GameState, d: DiaryPage) {
    this.doodle.innerHTML = MITTENS;
    this.doodle.setAttribute('aria-hidden', 'true');
    this.root.setAttribute('aria-label', "Nana's Diary");
    const [left, right] = this.pages;
    this.date = el('div', 'diary-date', d.heading);
    left.append(el('div', 'diary-title', 'My Diary. Private.'), this.date, el('p', 'diary-line', d.opening));
    const half = Math.ceil(d.entries.length / 2);
    d.entries.forEach((e, i) => {
      const box = el('div', `diary-entry${e.wrong ? ' wrong' : ''}${e.id === s.selfId ? ' self' : ''}`);
      const c = s.cousin(e.id);
      const head = el('div', 'diary-who');
      head.append(swatch(c?.color ?? '#888', c?.item), el('span', 'diary-name', e.name), el('span', `diary-net ${e.net > 0 ? 'up' : e.net < 0 ? 'down' : ''}`, `${signed(e.net)}%`));
      const ink = el('p', 'diary-belief', e.belief), pencil = el('p', 'diary-truth', e.truth);
      box.append(head, ink, pencil);
      (i < half ? left : right).appendChild(box);
      this.inked.push(box);
      this.pencilled.push(pencil);
    });
    left.appendChild(this.doodle);
    const end = el('p', 'diary-line', d.closing), note = el('p', 'diary-note', d.footnote);
    right.append(end, note);
    this.last = [end, note];
    this.root.append(left, right);
  }

  /** `t` seconds since the page was opened, of `total`; `calm`: no writing in, it is all there. */
  frame(t: number, total: number, calm: boolean): void {
    const at = diaryTimes(this.inked.length, total);
    this.inked.forEach((e, i) => { e.classList.toggle('in', calm || t >= at[i].ink); this.pencilled[i].classList.toggle('in', calm || t >= at[i].pencil); });
    const done = at.length ? at[at.length - 1].pencil : 0;
    this.last.forEach((e, i) => e.classList.toggle('in', calm || t >= done + 0.9 + i * 0.9));
    this.fit();
  }

  /** Smaller handwriting until both pages hold it (seven cousins, small screens). */
  private fit(): void {
    const key = `${this.root.clientWidth}x${this.root.clientHeight}`;
    if (key === this.fitted || !this.root.clientHeight) return;
    this.fitted = key;
    show(this.doodle, false);
    const holds = (): boolean => this.pages.every((p) => p.scrollHeight <= p.clientHeight + 1) && this.date.scrollWidth <= this.date.clientWidth;
    // Large, with a line left blank between cousins, if that goes; then without; then smaller.
    const set = (size: number, gap: number): boolean => {
      this.root.style.setProperty('--hand', `${size}px`);
      this.root.style.setProperty('--gap', String(gap));
      return holds();
    };
    const big = Math.max(18, Math.min(32, Math.round(this.root.clientHeight / 31)));
    let ok = false;
    for (let size = big; size >= big * 0.78 && !ok; size -= 0.5) ok = set(size, 1);
    for (let size = big * 0.86; size >= 10 && !ok; size -= 0.5) ok = set(size, 0);
    show(this.doodle, true);
    show(this.doodle, holds());
  }
}

class PaperView {
  readonly root = el('section', 'paper');
  private canvas = el('canvas', 'paper-sheet');
  private drawn = '';

  constructor(private s: GameState, private p: FrontPage) {
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', `The front page of ${p.title}: ${p.lead.headline}`);
    this.root.append(this.canvas, el('div', 'sr-only', pageText(p)));
  }

  private colours = { of: (id: string): string => this.s.cousin(id)?.color ?? '#888888' };

  frame(): void {
    const w = this.root.clientWidth, h = this.root.clientHeight;
    if (!w || !h) return;
    const fit = Math.min(w / PAGE.w, h / PAGE.h), dpr = Math.min(3, window.devicePixelRatio || 1);
    const key = `${fit}@${dpr}`;
    if (key === this.drawn) return;
    this.drawn = key;
    this.canvas.style.width = `${Math.floor(PAGE.w * fit)}px`;
    this.canvas.style.height = `${Math.floor(PAGE.h * fit)}px`;
    paintPage(this.canvas, this.p, fit * dpr, this.colours);
  }

  /** The page as a picture, twice as fine as the screen. */
  private picture(): Promise<Blob | null> {
    const c = document.createElement('canvas');
    paintPage(c, this.p, 2, this.colours);
    return new Promise((done) => c.toBlob(done, 'image/png'));
  }

  /** Save it as a PNG. Resolves true once the browser has been handed the file. */
  async save(): Promise<boolean> {
    const blob = await this.picture();
    if (!blob) return false;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${this.p.title}, ${this.p.dateline[0]}.png`.replace(/[^\w ,.-]/g, '');
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    return true;
  }
}

const NAMES: Record<EveningPage, string> = { diary: "Nana's diary", paper: 'The front page', figures: 'The figures' };
/** Standard gamepad buttons: A, X, the shoulders and the D-pad. */
const PAD = { A: 0, X: 2, LB: 4, RB: 5, LEFT: 14, RIGHT: 15 } as const;

export class EveningScreen {
  readonly root = el('div', 'evening');
  private has: EveningPage[];
  private views: Partial<Record<EveningPage, HTMLElement>> = {};
  private tabs = new Map<EveningPage, HTMLButtonElement>();
  private diary: DiaryView | null = null;
  private paper: PaperView | null = null;
  private timer = el('div', 'evening-timer');
  private saveBtn = el('button', 'btn small evening-save', 'Save the page');
  private doneBtn = el('button', 'btn small', 'I have seen enough');
  private page: EveningPage;
  /** They have turned a page themselves: no more turning it for them. */
  private turned = false;
  private startedAt = 0;
  private total = 0;
  private shownAt = new Map<EveningPage, number>();
  private pad: boolean[] = [];
  private onKey = (e: KeyboardEvent): void => this.key(e);

  constructor(s: GameState, r: FinalResult, onSurvey: (q: SurveyQuestion, a: SurveyAnswer) => void, onRead: () => void, private blocked: () => boolean = () => false) {
    if (r.diary) { this.diary = new DiaryView(s, r.diary); this.views.diary = this.diary.root; }
    if (r.paper) { this.paper = new PaperView(s, r.paper); this.views.paper = this.paper.root; }
    this.views.figures = new ResultsScreen(s, r, onSurvey).root;
    this.has = (['diary', 'paper', 'figures'] as const).filter((p) => this.views[p]);
    this.page = this.has[0];
    const bar = el('div', 'evening-bar');
    const tabs = el('div', 'evening-tabs');
    tabs.setAttribute('role', 'tablist');
    for (const p of this.has) {
      const b = el('button', 'evening-tab', NAMES[p]);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.addEventListener('click', () => this.turnTo(p));
      this.tabs.set(p, b);
      tabs.appendChild(b);
    }
    this.saveBtn.type = this.doneBtn.type = 'button';
    this.saveBtn.addEventListener('click', () => void this.save());
    this.doneBtn.addEventListener('click', () => { onRead(); this.doneBtn.disabled = true; setText(this.doneBtn, 'Waiting for the others'); });
    const right = el('div', 'evening-right');
    right.append(this.saveBtn, this.doneBtn);
    bar.append(this.timer, tabs, right);
    const body = el('div', 'evening-body');
    for (const p of this.has) body.appendChild(this.views[p] as HTMLElement);
    this.root.append(bar, body);
    this.open(this.page);
    window.addEventListener('keydown', this.onKey);
  }

  /** The screen is coming down. */
  dispose(): void { window.removeEventListener('keydown', this.onKey); }

  private async save(): Promise<void> {
    if (!this.paper) return;
    this.saveBtn.disabled = true;
    const ok = await this.paper.save().catch(() => false);
    setText(this.saveBtn, ok ? 'Saved' : 'Could not save it');
    this.saveBtn.disabled = false;
  }

  private open(p: EveningPage): void {
    this.page = p;
    for (const q of this.has) {
      show(this.views[q] as HTMLElement, q === p);
      const tab = this.tabs.get(q);
      tab?.classList.toggle('on', q === p);
      tab?.setAttribute('aria-selected', String(q === p));
    }
    show(this.saveBtn, p === 'paper');
  }

  private turnTo(p: EveningPage): void { this.turned = true; this.open(p); }
  private step(by: number): void { this.turnTo(this.has[(this.has.indexOf(this.page) + by + this.has.length) % this.has.length]); }

  private key(e: KeyboardEvent): void {
    const t = e.target;
    if (this.blocked() || e.ctrlKey || e.metaKey || e.altKey || (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) return;
    if (e.code === 'ArrowRight') this.step(1);
    else if (e.code === 'ArrowLeft') this.step(-1);
    else if (e.code === 'KeyS' && this.page === 'paper' && !e.repeat) void this.save();
    else return;
    e.preventDefault();
  }

  /** Shoulders or D-pad turn the page, X saves the paper, A presses whatever has the focus. */
  private pollPad(): void {
    const gp = typeof navigator.getGamepads === 'function' ? [...navigator.getGamepads()].find((p) => p?.connected) : null;
    const now = gp ? gp.buttons.map((b) => b.pressed) : [];
    const hit = (i: number): boolean => !!now[i] && !this.pad[i];
    if (!this.blocked()) {
      if (hit(PAD.RB) || hit(PAD.RIGHT)) this.step(1);
      else if (hit(PAD.LB) || hit(PAD.LEFT)) this.step(-1);
      else if (hit(PAD.X) && this.page === 'paper') void this.save();
      else if (hit(PAD.A) && document.activeElement instanceof HTMLButtonElement && this.root.contains(document.activeElement)) document.activeElement.click();
    }
    this.pad = now;
  }

  frame(s: GameState, now: number): void {
    const at = performance.now() / 1000;
    if (!this.startedAt) { this.startedAt = at; this.total = Math.max(1, s.phaseEndsAt - now); }
    const t = at - this.startedAt;
    this.pollPad();
    if (!this.turned) { const p = pageAt(t, this.total, this.has); if (p !== this.page) this.open(p); }
    if (!this.shownAt.has(this.page)) this.shownAt.set(this.page, at);
    const calm = document.body.classList.contains('reduced-motion');
    if (this.page === 'diary') this.diary?.frame(at - (this.shownAt.get('diary') ?? at), this.total * SHARE.diary, calm);
    else if (this.page === 'paper') this.paper?.frame();
    setText(this.timer, `Lobby in ${Math.max(0, Math.ceil(s.phaseEndsAt - now))}`);
  }
}
