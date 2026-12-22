// Setting the front page: where every line of type goes. Pure (the caller
// says how wide a run of text is), so it can be checked without a screen: a
// page is a list of marks, and paint.ts puts them on a canvas.
//
// One page, landscape, everything above the fold: masthead between its ears;
// the lead across two columns with its picture; two more stories in the third;
// who gets what and the obituary in the fourth; the briefs and small ads along
// the foot. Copy is set to fill its space: type is sized down a little for a
// long page and leaded out for a short one, and nothing is ever cut off.
import type { FrontPage, PaperStory, Woodcut } from '../../../../shared/types.js';

export const PAGE = { w: 1260, h: 706 } as const;

export interface Face { size: number; bold?: boolean; italic?: boolean; /** Small sans capitals, for labels. */ label?: boolean; /** Letterspacing (px). */ track?: number }
export type Measure = (text: string, face: Face) => number;

export type Mark =
  | { k: 'text'; x: number; y: number; text: string; face: Face; tone?: 'soft' }
  | { k: 'rule'; x0: number; y0: number; x1: number; y1: number; w: number }
  | { k: 'box'; x: number; y: number; w: number; h: number; line: number; fill?: 'ink' }
  | { k: 'cut'; cut: Woodcut; x: number; y: number; w: number; h: number }
  /** A printer's flourish, to fill a space with a clear conscience. */
  | { k: 'flourish'; x: number; y: number; w: number }
  /** Everything until the next one is set at this slant (degrees about the page's middle at `y`). */
  | { k: 'tilt'; deg: number; y: number }
  | { k: 'swatch'; x: number; y: number; id: string };

const M = 26;
const GUT = 24;
const INNER = PAGE.w - 2 * M;
const COL = (INNER - 3 * GUT) / 4;
const colX = (i: number): number => M + i * (COL + GUT);

/** Break text into lines no wider than `width` (a word that is too wide on its own is broken inside). */
export function wrap(text: string, face: Face, width: number, m: Measure, indent = 0): string[] {
  const lines: string[] = [];
  let line = '';
  const room = (): number => width - (lines.length === 0 ? indent : 0);
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (m(next, face) <= room()) { line = next; continue; }
    if (line) { lines.push(line); line = ''; }
    if (m(word, face) <= room()) { line = word; continue; }
    for (const ch of word) {
      if (line && m(line + ch, face) > room()) { lines.push(line); line = ''; }
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** The largest size at which `text` sets in at most `maxLines` lines of `width` (never below `min`). */
function headline(text: string, width: number, max: number, min: number, maxLines: number, m: Measure): { face: Face; lines: string[] } {
  for (let size = max; ; size -= 1) {
    const face: Face = { size, bold: true };
    const lines = wrap(text, face, width, m);
    // A last line of one short word looks like a mistake: one size down usually mends it.
    const widow = lines.length > 1 && m(lines[lines.length - 1], face) < width * 0.22;
    if ((lines.length <= maxLines && !widow) || size <= min) return { face, lines: size <= min && lines.length > maxLines ? wrap(text, face, width, m) : lines };
  }
}

/** Shorten to one line with an ellipsis (names in the table). */
export function fitLine(text: string, face: Face, width: number, m: Measure): string {
  if (m(text, face) <= width) return text;
  const chars = [...text];
  while (chars.length > 1 && m(`${chars.join('').trimEnd()}…`, face) > width) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

class Sheet {
  readonly marks: Mark[] = [];
  constructor(readonly m: Measure) {}
  text(x: number, y: number, text: string, face: Face, align: 'left' | 'center' | 'right' = 'left', tone?: 'soft'): void {
    const w = align === 'left' ? 0 : this.m(text, face);
    this.marks.push({ k: 'text', x: align === 'left' ? x : align === 'right' ? x - w : x - w / 2, y, text, face, ...(tone ? { tone } : {}) });
  }
  hr(x0: number, x1: number, y: number, w = 1): void { this.marks.push({ k: 'rule', x0, y0: y, x1, y1: y, w }); }
  vr(x: number, y0: number, y1: number, w = 0.6): void { this.marks.push({ k: 'rule', x0: x, y0, x1: x, y1, w }); }
  box(x: number, y: number, w: number, h: number, line: number, fill?: 'ink'): void { this.marks.push({ k: 'box', x, y, w, h, line, ...(fill ? { fill } : {}) }); }

  /** One line of a justified column, word by word (the last line of a paragraph, or a loose one, is left ragged). */
  justified(x: number, y: number, line: string, face: Face, width: number, last: boolean): void {
    const words = line.split(' ');
    const natural = this.m(line, face);
    const gap = (width - words.reduce((n, w) => n + this.m(w, face), 0)) / (words.length - 1);
    // Rivers of white are worse than a ragged edge.
    if (last || words.length < 3 || natural > width || gap > face.size * 0.72) { this.text(x, y, line, face); return; }
    let at = x;
    for (const w of words) { this.text(at, y, w, face); at += this.m(w, face) + gap; }
  }
}

interface SetLine { text: string; last: boolean; indent: number }
/** Paragraphs as lines, first lines indented (but not the first paragraph's). */
function setParas(paras: readonly string[], face: Face, width: number, m: Measure, dropCap = 0): SetLine[] {
  const out: SetLine[] = [];
  paras.forEach((p, i) => {
    const indent = i ? 14 : 0;
    if (i === 0 && dropCap) {
      // The first two lines run round the initial.
      const body = p.slice([...p][0].length).trimStart();
      const narrow = wrap(body, face, width - dropCap, m);
      const rest = narrow.slice(2).join(' ');
      const tail = rest ? wrap(rest, face, width, m) : [];
      const all = [...narrow.slice(0, 2).map((t) => ({ text: t, indent: dropCap })), ...tail.map((t) => ({ text: t, indent: 0 }))];
      all.forEach((l, j) => out.push({ ...l, last: j === all.length - 1 }));
      return;
    }
    const lines = wrap(p, face, width, m, indent);
    lines.forEach((t, j) => out.push({ text: t, last: j === lines.length - 1, indent: j ? 0 : indent }));
  });
  return out;
}

/** The first size, largest first, at which `need(size)` fits in `room`. */
function sized(max: number, min: number, room: number, need: (size: number) => number): number {
  for (let s = max; s > min; s -= 0.25) if (need(s) <= room) return s;
  return min;
}

const LEAD = 1.27;

function masthead(s: Sheet, p: FrontPage): number {
  const ear = 176;
  let face: Face = { size: 57, bold: true };
  while (s.m(p.title, face) > INNER - 2 * ear - 44) face = { ...face, size: face.size - 1 };
  // The ship's paper has never quite been level. The undertaker's comes in black edges.
  if (p.map === 'cruise') s.marks.push({ k: 'tilt', deg: -1.5, y: 40 });
  s.text(PAGE.w / 2, 55, p.title, face, 'center');
  if (p.map === 'cruise') s.marks.push({ k: 'tilt', deg: 0, y: 0 });
  if (p.map === 'parlour') s.box(3, 3, PAGE.w - 6, PAGE.h - 6, 6);
  s.text(PAGE.w / 2, 84, p.motto, { size: 13.5, italic: true }, 'center');
  p.ears.forEach((e, i) => {
    const x = i ? PAGE.w - M - ear : M;
    const [title, ...rest] = e.split('\n');
    s.box(x, 18, ear, 66, 1);
    s.text(x + ear / 2, 34, title, { size: 10.5, label: true, bold: true, track: 1.5 }, 'center');
    const text = rest.join(' ');
    const size = sized(13.5, 10, 46, (z) => wrap(text, { size: z, italic: true }, ear - 16, s.m).length * z * 1.2);
    const lines = wrap(text, { size, italic: true }, ear - 16, s.m);
    const top = 40 + (42 - lines.length * size * 1.2) / 2 + size * 0.92;
    lines.forEach((l, j) => s.text(x + ear / 2, top + j * size * 1.2, l, { size, italic: true }, 'center'));
  });
  s.hr(M, PAGE.w - M, 91, 2.4);
  const d: Face = { size: 12 };
  const n = p.dateline.length;
  p.dateline.forEach((t, i) => (i === 0 ? s.text(M + 2, 107, t, d) : i === n - 1 ? s.text(PAGE.w - M - 2, 107, t, d, 'right') : s.text(M + (INNER * i) / (n - 1), 107, t, d, 'center')));
  s.hr(M, PAGE.w - M, 114, 0.8);
  return 122;
}

function leadStory(s: Sheet, p: FrontPage, top: number, bottom: number): void {
  const wide = 2 * COL + GUT;
  // One line right across if it will go in large type, else two.
  const banner = headline(p.lead.headline, wide, 68, 52, 1, s.m);
  const h = banner.lines.length === 1 ? banner : headline(p.lead.headline, wide, 52, 28, 2, s.m);
  let y = top;
  for (const l of h.lines) { y += h.face.size * 1.02; s.text(M + wide / 2, y - h.face.size * 0.16, l, h.face, 'center'); }
  const deck: Face = { size: sized(18, 13, wide * 1.0, (z) => s.m(p.lead.deck, { size: z, italic: true })), italic: true };
  y += 5;
  for (const l of wrap(p.lead.deck, deck, wide, s.m)) { y += deck.size * 1.12; s.text(M + wide / 2, y, l, deck, 'center'); }
  y += 9;
  s.hr(M + wide * 0.42, M + wide * 0.58, y, 0.9);
  y += 8;
  // Left column first, then under the picture in the right.
  const cap: Face = { size: 12.5, italic: true };
  const capLines = wrap(p.lead.caption, cap, COL, s.m);
  const capH = capLines.length * 15 + 8;
  const room = bottom - y;
  const minCut = 128;
  const cols = (z: number): { lines: SetLine[]; left: number; right: number; lh: number } => {
    const lh = z * LEAD;
    const lines = setParas(p.lead.paras, { size: z }, COL, s.m, dropWidth(z));
    const left = Math.min(lines.length, Math.floor(room / lh));
    return { lines, left, right: lines.length - left, lh };
  };
  const dropWidth = (z: number): number => s.m([...p.lead.paras[0]][0] ?? '', { size: z * 2.75, bold: true }) + 5;
  const size = sized(18.5, 12, room, (z) => { const c = cols(z); return minCut + capH + c.right * c.lh; });
  const c = cols(size);
  // Spare lines go to the picture; what it cannot use, to the leading of the left column.
  const cutH = Math.min(COL, room - capH - c.right * c.lh - 2);
  const lh = c.right > 0 ? c.lh : Math.min(c.lh * 1.12, room / Math.max(1, c.left));
  const face: Face = { size };
  const first = [...p.lead.paras[0]][0] ?? '';
  s.text(M, y + lh + size * 0.78, first, { size: size * 2.75, bold: true });
  c.lines.slice(0, c.left).forEach((l, i) => s.justified(M + l.indent, y + lh * i + size * 0.88, l.text, face, COL - l.indent, l.last));
  const spare = c.right > 0 ? 0 : room - c.left * lh;
  if (spare > 40) s.marks.push({ k: 'flourish', x: M + COL / 2, y: bottom - spare / 2 + 2, w: COL * 0.5 });
  const x = colX(1);
  s.marks.push({ k: 'cut', cut: p.lead.picture, x, y: y + 2, w: COL, h: cutH });
  c.lines.slice(c.left).forEach((l, i) => s.justified(x + l.indent, y + cutH + capH + 2 + c.lh * i + size * 0.88, l.text, face, COL - l.indent, l.last));
  let cy = y + 2 + cutH + 13;
  for (const l of capLines) { s.text(x + COL / 2, cy, l, cap, 'center'); cy += 15; }
}

/** The stories down the third column, sharing out whatever room is left between them. */
function sideStories(s: Sheet, stories: readonly PaperStory[], x: number, top: number, bottom: number): void {
  if (!stories.length) return;
  const room = bottom - top, n = stories.length;
  const heads = stories.map((st) => headline(st.headline, COL, 25, 17, n > 1 ? 3 : 4, s.m));
  const need = (z: number): number => stories.reduce((sum, st, i) => sum + heads[i].lines.length * heads[i].face.size * 1.08 + 8 + setParas(st.paras, { size: z }, COL, s.m).length * z * LEAD, 0) + (n - 1) * 20;
  const size = sized(17, 11.5, room, need);
  const extra = Math.max(0, room - need(size));
  const lines = stories.map((st) => setParas(st.paras, { size }, COL, s.m));
  const total = lines.reduce((a, l) => a + l.length, 0);
  const lh = size * LEAD + Math.min(4, extra / Math.max(1, total));
  const between = 20 + Math.min(18, Math.max(0, extra - (lh - size * LEAD) * total) / n);
  let y = top;
  stories.forEach((_, i) => {
    if (i) { s.hr(x, x + COL, y + between / 2 - 4, 0.8); y += between; }
    for (const l of heads[i].lines) { y += heads[i].face.size * 1.08; s.text(x, y - heads[i].face.size * 0.22, l, heads[i].face); }
    y += 6;
    for (const l of lines[i]) { s.justified(x + l.indent, y + size * 0.9, l.text, { size }, COL - l.indent, l.last); y += lh; }
  });
}

function label(s: Sheet, x: number, w: number, y: number, text: string): number {
  s.box(x, y, w, 19, 0, 'ink');
  s.text(x + w / 2, y + 13.6, text, { size: 11.5, label: true, bold: true, track: 2 }, 'center');
  return y + 19;
}

function lastColumn(s: Sheet, p: FrontPage, x: number, top: number, bottom: number): void {
  let y = label(s, x, COL, top, 'WHO GETS WHAT');
  // The obituary sits at the foot in its black edges; the table has the rest.
  const obW = COL - 24;
  const name: Face = { size: 17, bold: true };
  const nameLines = wrap(p.obituary.name, name, obW, s.m);
  const obRoom = 142;
  const obNeed = (z: number): number => 40 + nameLines.length * 19 + wrap(p.obituary.text, { size: z }, obW, s.m).length * z * 1.25;
  const obSize = sized(15, 11, obRoom, obNeed);
  const obH = Math.max(100, obNeed(obSize));
  const obY = bottom - obH;
  // Table: two lines a cousin (name and share; what it comes to), or tighter when there are many.
  const jFace: Face = { size: 13, italic: true };
  const jLines = wrap(p.judgement, jFace, COL, s.m);
  const jH = jLines.length * 16 + 12;
  const rows = p.standings.length;
  const head = 15;
  const rowH = Math.min(44, (obY - 10 - y - head - jH) / Math.max(1, rows));
  const big = Math.min(16, rowH * 0.46), small = Math.min(12.5, Math.max(10, rowH * 0.36));
  const cShare = x + COL - 92, cCrimes = x + COL - 42, cVotes = x + COL;
  const h: Face = { size: 9, label: true, track: 0.6 };
  s.text(cShare, y + 11.5, 'SHARE', h, 'right', 'soft');
  s.text(cCrimes, y + 11.5, 'CRIMES', h, 'right', 'soft');
  s.text(cVotes, y + 11.5, 'VOTES', h, 'right', 'soft');
  y += head;
  p.standings.forEach((r, i) => {
    if (i) s.hr(x, x + COL, y, 0.4);
    const base = y + rowH * 0.46;
    s.marks.push({ k: 'swatch', x, y: base - big * 0.62, id: r.id });
    s.text(x + 14, base, fitLine(r.name, { size: big, bold: true }, COL - 14 - 136, s.m), { size: big, bold: true });
    s.text(cShare, base, `${r.share}%`, { size: big, bold: true }, 'right');
    s.text(cCrimes, base, String(r.crimes), { size: big }, 'right');
    s.text(cVotes, base, String(r.votes), { size: big }, 'right');
    s.text(x + 14, y + rowH * 0.85, fitLine(r.gets, { size: small, italic: true }, COL - 14, s.m), { size: small, italic: true }, 'left', 'soft');
    y += rowH;
  });
  s.hr(x, x + COL, y, 0.8);
  jLines.forEach((l, i) => s.text(x + COL / 2, y + 16 + i * 16, l, jFace, 'center'));
  const gap = obY - (y + 16 + jLines.length * 16);
  if (gap > 36) s.marks.push({ k: 'flourish', x: x + COL / 2, y: obY - gap / 2, w: COL * 0.6 });
  // Obituary.
  s.box(x + 1.5, obY + 1.5, COL - 3, obH - 3, 3);
  s.text(x + COL / 2, obY + 20, 'OBITUARY', { size: 10.5, label: true, bold: true, track: 3 }, 'center');
  let oy = obY + 22;
  for (const l of nameLines) { oy += 19; s.text(x + COL / 2, oy - 2, l, name, 'center'); }
  oy += 4;
  for (const l of wrap(p.obituary.text, { size: obSize }, obW, s.m)) { oy += obSize * 1.25; s.text(x + COL / 2, oy - 1, l, { size: obSize }, 'center'); }
}

function foot(s: Sheet, p: FrontPage, top: number): void {
  const bottom = PAGE.h - 32;
  s.hr(M, PAGE.w - M, top, 2.4);
  const y = top + 8, H = bottom - y;
  // The briefs, a column and a bit wide.
  const bw = COL + 34;
  s.text(M, y + 11, 'IN BRIEF', { size: 11.5, label: true, bold: true, track: 2 });
  // (Three briefs of three sixteen-letter names each will not go: the last one waits for tomorrow.)
  const need = (z: number, items: readonly string[]): number => items.reduce((n, b) => n + wrap(b, { size: z }, bw - 12, s.m).length * z * 1.2 + 3, 0);
  let items: readonly string[] = p.brief;
  while (items.length > 1 && need(10.5, items) > H - 16) items = items.slice(0, -1);
  const bSize = sized(14, 10.5, H - 16, (z) => need(z, items));
  let by = y + 15;
  for (const b of items) {
    const lines = wrap(b, { size: bSize }, bw - 12, s.m);
    s.box(M, by + bSize * 0.42, 4.5, 4.5, 0, 'ink');
    for (const l of lines) { by += bSize * 1.2; s.text(M + 12, by, l, { size: bSize }); }
    by += 3;
  }
  // The ads, boxed, in what is left.
  const x0 = M + bw + 16, gap = 10;
  const n = p.ads.length;
  const aw = (PAGE.w - M - x0 - gap * (n - 1)) / Math.max(1, n);
  p.ads.forEach((ad, i) => {
    const x = x0 + i * (aw + gap);
    s.box(x, y, aw, H, 0.9);
    let tf: Face = { size: 11.5, label: true, bold: true, track: 1.5 };
    while (s.m(ad.title, tf) > aw - 12 && tf.size > 8) tf = { ...tf, size: tf.size - 0.5, track: 0.6 };
    s.text(x + aw / 2, y + 16, ad.title, tf, 'center');
    s.hr(x + aw * 0.32, x + aw * 0.68, y + 21.5, 0.5);
    const size = sized(13.5, 10, H - 28, (z) => wrap(ad.text, { size: z }, aw - 16, s.m).length * z * 1.2);
    const lines = wrap(ad.text, { size }, aw - 16, s.m);
    const ty = y + 23 + (H - 27 - lines.length * size * 1.2) / 2;
    lines.forEach((l, j) => s.text(x + aw / 2, ty + size * 0.92 + j * size * 1.2, l, { size }, 'center'));
  });
  s.hr(M, PAGE.w - M, PAGE.h - 26, 0.8);
  let ff: Face = { size: 12, italic: true };
  while (s.m(p.footer, ff) > INNER && ff.size > 8) ff = { ...ff, size: ff.size - 0.5 };
  s.text(PAGE.w / 2, PAGE.h - 12, p.footer, ff, 'center');
}

/** Set the whole page. */
export function setPage(p: FrontPage, m: Measure): Mark[] {
  const s = new Sheet(m);
  const top = masthead(s, p);
  const strip = PAGE.h - 32 - 99;
  const bottom = strip - 9;
  leadStory(s, p, top, bottom);
  s.vr(colX(2) - GUT / 2, top, bottom);
  sideStories(s, p.stories, colX(2), top, bottom);
  s.vr(colX(3) - GUT / 2, top, bottom);
  lastColumn(s, p, colX(3), top + 2, bottom);
  foot(s, p, strip);
  return s.marks;
}
