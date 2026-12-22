// Printing the front page: marks (layout.ts) on a canvas, in ink, on paper
// that has been read before. The same painter fills the screen and the saved
// picture, at whatever scale either wants. Everything goes on as drawn text:
// nothing a player typed is ever markup.
import type { FrontPage } from '../../../../shared/types.js';
import { rng, hashStr } from '../../util.js';
import { PAGE, setPage, type Face, type Mark, type Measure } from './layout.js';
import { drawWoodcut } from './woodcuts.js';

export const INK = '#231a12';
const SOFT = '#5d4b36';
const PAPER = '#f2e8cf';
const SERIF = "Georgia, 'Times New Roman', 'DejaVu Serif', serif";
const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, 'DejaVu Sans', sans-serif";

const fontOf = (f: Face): string => `${f.italic ? 'italic ' : ''}${f.bold ? '700 ' : '400 '}${f.size}px ${f.label ? SANS : SERIF}`;

/** Letterspacing where the browser has it (measured the same way it is drawn). */
function setFace(ctx: CanvasRenderingContext2D, f: Face): void {
  ctx.font = fontOf(f);
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${f.track ?? 0}px`;
}

function measurer(ctx: CanvasRenderingContext2D): Measure {
  const seen = new Map<string, number>();
  return (text, face) => {
    const key = `${face.size}|${face.bold ? 1 : 0}${face.italic ? 1 : 0}${face.label ? 1 : 0}|${face.track ?? 0}|${text}`;
    let w = seen.get(key);
    if (w === undefined) { setFace(ctx, face); w = ctx.measureText(text).width; seen.set(key, w); }
    return w;
  };
}

/** Old newsprint: a warm sheet, darker at the edges, flecked, folded once down the middle. */
function paper(ctx: CanvasRenderingContext2D, seed: number): void {
  const { w, h } = PAGE;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  const edge = ctx.createRadialGradient(w / 2, h / 2, h * 0.45, w / 2, h / 2, w * 0.62);
  edge.addColorStop(0, 'rgba(170,130,70,0)');
  edge.addColorStop(1, 'rgba(150,108,52,0.26)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = r() < 0.7 ? 'rgba(90,65,35,0.10)' : 'rgba(255,250,235,0.35)';
    ctx.fillRect(r() * w, r() * h, 0.6 + r() * 1.8, 0.5 + r() * 0.8);
  }
  const fold = ctx.createLinearGradient(w / 2 - 14, 0, w / 2 + 14, 0);
  fold.addColorStop(0, 'rgba(110,80,40,0)');
  fold.addColorStop(0.49, 'rgba(110,80,40,0.13)');
  fold.addColorStop(0.51, 'rgba(255,250,235,0.28)');
  fold.addColorStop(1, 'rgba(255,250,235,0)');
  ctx.fillStyle = fold;
  ctx.fillRect(w / 2 - 14, 0, 28, h);
}

export interface Colours { of(id: string): string }

/** Paint the page into a canvas of `scale` pixels to the unit. */
export function paintPage(canvas: HTMLCanvasElement, p: FrontPage, scale: number, colours: Colours): void {
  canvas.width = Math.round(PAGE.w * scale);
  canvas.height = Math.round(PAGE.h * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  paper(ctx, hashStr(p.dateline.join()));
  ctx.textBaseline = 'alphabetic';
  ctx.save();
  let reversed = false; // white type on the last black bar
  for (const m of setPage(p, measurer(ctx))) {
    if (m.k !== 'text') reversed = m.k === 'box' && m.fill === 'ink' && m.w > 10;
    mark(ctx, m, reversed, colours);
    if (m.k === 'text') reversed = false;
  }
  ctx.restore();
}

function mark(ctx: CanvasRenderingContext2D, m: Mark, reversed: boolean, colours: Colours): void {
  switch (m.k) {
    case 'text':
      setFace(ctx, m.face);
      ctx.fillStyle = reversed ? PAPER : m.tone === 'soft' ? SOFT : INK;
      ctx.fillText(m.text, m.x, m.y);
      break;
    case 'rule':
      ctx.strokeStyle = INK;
      ctx.lineWidth = m.w;
      ctx.beginPath(); ctx.moveTo(m.x0, m.y0); ctx.lineTo(m.x1, m.y1); ctx.stroke();
      break;
    case 'box':
      if (m.fill) { ctx.fillStyle = INK; ctx.fillRect(m.x, m.y, m.w, m.h); break; }
      ctx.strokeStyle = INK;
      ctx.lineWidth = m.line;
      ctx.strokeRect(m.x, m.y, m.w, m.h);
      break;
    case 'tilt':
      ctx.restore();
      ctx.save();
      if (m.deg) { ctx.translate(PAGE.w / 2, m.y); ctx.rotate((m.deg * Math.PI) / 180); ctx.translate(-PAGE.w / 2, -m.y); }
      break;
    case 'flourish': {
      const h = m.w / 2;
      ctx.fillStyle = INK;
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(m.x + side * 11, m.y - 1.6); ctx.lineTo(m.x + side * h, m.y); ctx.lineTo(m.x + side * 11, m.y + 1.6); ctx.fill();
        ctx.beginPath(); ctx.arc(m.x + side * 11, m.y, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.beginPath(); ctx.moveTo(m.x, m.y - 6); ctx.lineTo(m.x + 5, m.y); ctx.lineTo(m.x, m.y + 6); ctx.lineTo(m.x - 5, m.y); ctx.fill();
      break;
    }
    case 'swatch':
      ctx.fillStyle = colours.of(m.id);
      ctx.fillRect(m.x, m.y, 8, 8);
      ctx.strokeStyle = INK; ctx.lineWidth = 0.8;
      ctx.strokeRect(m.x, m.y, 8, 8);
      break;
    case 'cut':
      drawWoodcut(ctx, m.cut, m.x, m.y, m.w, m.h, INK, PAPER);
      break;
  }
}

/** The page as plain text, for a screen reader (and for anyone who wants to quote it). */
export function pageText(p: FrontPage): string {
  const story = (s: { headline: string; paras: string[] }): string => `${s.headline}. ${s.paras.join(' ')}`;
  return [
    `${p.title}. ${p.motto}. ${p.dateline.join(', ')}.`, `${p.lead.headline}. ${p.lead.deck}. ${p.lead.paras.join(' ')} Picture: ${p.lead.caption}`, ...p.stories.map(story),
    `Who gets what. ${p.standings.map((r) => `${r.name}, ${r.share}%, ${r.crimes} crimes, ${r.votes} votes: ${r.gets}`).join('. ')}. ${p.judgement}`,
    `Obituary. ${p.obituary.name}. ${p.obituary.text}`, `In brief. ${p.brief.join(' ')}`, ...p.ads.map((a) => `${a.title}. ${a.text}`), p.footer,
  ].join('\n');
}
