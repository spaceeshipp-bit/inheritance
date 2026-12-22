// The end of a match on screen: the front page as set in type
// (client/src/hud/paper/layout.ts) and how the pages turn (hud/evening.ts).
import { describe, expect, it } from 'vitest';
import { MAP_IDS } from '../../shared/map.js';
import { writeFrontPage } from '../../shared/story/paper.js';
import type { FrontPage, LogEvent } from '../../shared/types.js';
import { diaryTimes, pageAt } from '../../client/src/hud/evening.js';
import { PAGE, fitLine, setPage, wrap, type Face, type Mark, type Measure } from '../../client/src/hud/paper/layout.js';
import { parseClientMsg } from '../../server/validate.js';

/** Type as wide as a generous serif: capitals and digits wider than the rest. `fat` for a system whose Georgia is not Georgia. */
const typeOf = (fat: number): Measure => (text, f) =>
  [...text].reduce((w, ch) => w + (/[WM@]|\p{Extended_Pictographic}/u.test(ch) ? 1 : /[A-Z0-9]/.test(ch) ? 0.68 : /[ilj.,'’:;!| ]/.test(ch) ? 0.29 : 0.51) * f.size * (f.bold ? 1.06 : 1) * fat + (f.track ?? 0), 0);

const pos = { x: 0, y: 0, z: 0 };
const EVENTS: LogEvent[] = [
  { t: 10, kind: 'shove', by: 'a', victim: 'b', pos, seen: false }, { t: 30, kind: 'break', by: 'c', heirloom: 'teapot', favourite: true, pos, seen: false },
  { t: 50, kind: 'tannoy', by: 'b', text: 'Would the owner of a large inheritance please come to reception, where we will take it off your hands. Thank you so very much.', seen: false },
  { t: 60, kind: 'tattle', by: 'a', accused: 'd' }, { t: 70, kind: 'heard', by: 'd', line: 2, said: "I'll fetch your pills!", heard: 'Aisle, fetch the hills!', seen: true },
];
function page(seed: number, cousins: number, names: (i: number) => string, map = MAP_IDS[seed % 4], quiet = false): FrontPage {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'h'].slice(0, cousins);
  const name = (id: string): string => (id === 'g' ? names(9) : ids.includes(id) ? names(ids.indexOf(id)) : id);
  const events = quiet ? [] : EVENTS;
  return writeFrontPage({
    seed, map, events, moments: quiet ? [] : [{ kind: 'tannoy', t: 50, actor: 'b', text: '' }, { kind: 'favourite-broken', t: 30, actor: 'c', text: '' }], cousins: ids, grandma: 'g', name,
    shares: Object.fromEntries(ids.map((id, i) => [id, i ? Math.floor(60 / (cousins - 1)) : 40])), sabotage: quiet ? {} : { a: 1, c: 2 }, votes: { a: 3 }, votedWorst: 'a', grandmaScore: (seed * 13) % 101,
  });
}
type Box = { x0: number; x1: number; y0: number; y1: number; text: string };
/** Where each run of type really puts ink (its x-height and capitals, not its leading). */
function boxes(marks: Mark[], m: Measure): Box[] {
  return marks.flatMap((k) => (k.k === 'text' ? [{ x0: k.x, x1: k.x + m(k.text, k.face), y0: k.y - k.face.size * 0.66, y1: k.y + k.face.size * 0.02, text: k.text }] : []));
}

describe('setting the front page', () => {
  const casts: [string, (i: number) => string][] = [['ordinary names', (i) => ['Agatha', 'Bo', 'Clementine', 'Dudley', 'Euphemia', 'Ferdinand', 'Gertrude'][i] ?? 'Dot'], ['the widest names there can be', () => 'W'.repeat(16)], ['emoji', () => '😀'.repeat(8)]];
  for (const [what, names] of casts) {
    for (const fat of [0.9, 1.1]) {
      it(`${what}, type at ${fat}: everything on the page, nothing on top of anything else`, () => {
        const m = typeOf(fat);
        for (let seed = 1; seed <= 24; seed++) {
          const p = page(seed, 1 + (seed % 7), names, undefined, seed % 6 === 0);
          const marks = setPage(p, m), all = boxes(marks, m);
          for (const b of all) {
            expect(b.x0, b.text).toBeGreaterThanOrEqual(8); expect(b.x1, b.text).toBeLessThanOrEqual(PAGE.w - 8);
            expect(b.y0, b.text).toBeGreaterThanOrEqual(6); expect(b.y1, b.text).toBeLessThanOrEqual(PAGE.h - 6);
          }
          for (let i = 0; i < all.length; i++) {
            for (let j = i + 1; j < all.length; j++) {
              const a = all[i], b = all[j];
              const over = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1.5 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1;
              if (over) throw new Error(`seed ${seed} (${p.map}, ${p.standings.length} cousins): "${a.text}" is printed over "${b.text}"`);
            }
          }
          const cut = marks.find((k) => k.k === 'cut');
          expect(cut && cut.k === 'cut' ? cut.h : 0).toBeGreaterThan(90);
        }
      });
    }
  }

  it('every word of the copy is set: nothing is cut off', () => {
    const m = typeOf(1);
    for (let seed = 1; seed <= 20; seed++) {
      const p = page(seed, 5, casts[0][1]);
      const set = setPage(p, m).flatMap((k) => (k.k === 'text' ? [k.text] : [])).join(' ').replace(/\s+/g, '');
      for (const s of [p.lead.headline, p.lead.deck, p.lead.caption, ...p.stories.flatMap((x) => [x.headline, ...x.paras]), ...p.lead.paras.slice(1), p.obituary.text, p.judgement, ...p.brief, ...p.ads.map((a) => a.text), p.footer]) {
        expect(set, s).toContain(s.replace(/\s+/g, ''));
      }
      expect(set).toContain([...p.lead.paras[0]].slice(1).join('').replace(/\s+/g, ''));
    }
  });

  it('breaks lines at words, and a word that will not fit at letters', () => {
    const f: Face = { size: 10 }, m: Measure = (t) => t.length * 10;
    expect(wrap('one two three', f, 70, m)).toEqual(['one two', 'three']);
    expect(wrap('aaaaaaaaaaaa b', f, 50, m)).toEqual(['aaaaa', 'aaaaa', 'aa b']);
    expect(wrap('one two', f, 70, m, 10)).toEqual(['one', 'two']);
    expect(fitLine('Clementine', f, 60, m)).toBe('Cleme…');
  });
});

describe('turning the pages', () => {
  it('left alone: the diary, then the paper, then the figures (whatever pages there are)', () => {
    const all = ['diary', 'paper', 'figures'] as const;
    expect([0, 15, 25, 44, 47, 200].map((t) => pageAt(t, 55, all))).toEqual(['diary', 'diary', 'paper', 'paper', 'figures', 'figures']);
    expect([0, 3].map((t) => pageAt(t, 4, all))).toEqual(['diary', 'paper']); // the end-to-end tests' 4 s
    expect(pageAt(0, 55, ['figures'])).toBe('figures');
  });

  it('each entry is written before the pencil gets to it, and all of it before the page turns', () => {
    for (const n of [1, 4, 7]) {
      for (const total of [1.5, 21, 60]) {
        const at = diaryTimes(n, total);
        expect(at).toHaveLength(n);
        at.forEach((x, i) => { expect(x.pencil).toBeGreaterThan(x.ink); if (i) expect(x.ink).toBeGreaterThan(at[i - 1].pencil); });
        if (total > 5) expect(at[n - 1].pencil).toBeLessThan(total * 0.85);
      }
    }
  });

  it('"I have seen enough" is a message the server knows', () => {
    expect(parseClientMsg(JSON.stringify({ t: 'read' }))).toEqual({ t: 'read' });
  });
});
