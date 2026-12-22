// What a house offers a cousin with a plan: somewhere to shove a relative (an
// open coffin, the gap in the ship's rail, Grandpa's ashes), a cat to throw at
// an heirloom, and a tannoy to say something on. Geometry and lines only; when
// a bot does any of it is CousinBot's business (server/bots.ts), and it does it
// through the same inputs as anybody else.
//
// Everything here is something any cousin in the house can see: where people
// stand, where the coffins are, where the ashes fell, where Mittens is.
import { ASH, COUSIN, GRAVITY } from '../shared/constants.js';
import { flatDist } from '../shared/senses.js';
import { lineOfSight } from '../shared/sight.js';
import type { Rect } from '../shared/map.js';
import type { Vec3 } from '../shared/types.js';
import type { Char, Match, Prop } from './match.js';
import { freePoint } from './nav.js';

export interface Hazard {
  kind: 'coffin' | 'rail' | 'ash';
  /** Where a body has to end up, on the floor plan. */
  at: Rect;
  /** The height of the floor it is on. */
  y: number;
}

/** From how far a shoved body can be counted on to get there (it slides about 5 m on open floor; the rail only has to be reached, not hit square). */
const SLIDE: Record<Hazard['kind'], number> = { coffin: 3.4, ash: 3.4, rail: 4.7 };
/** Where to stand to shove somebody: this far behind them. */
const BEHIND = 1.05;

/** This match's ways to dispose of a relative, as things stand. */
export function hazardsOf(m: Match): Hazard[] {
  const out: Hazard[] = [];
  for (const cf of m.mapDef.coffins ?? []) {
    const b = m.mapDef.boxes.find((x) => x.label === cf.label);
    if (b) out.push({ kind: 'coffin', at: { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z }, y: 0 });
  }
  for (const g of m.mapDef.railGaps ?? []) out.push({ kind: 'rail', at: g, y: 0 });
  for (const a of m.ashPiles) {
    const r = ASH.pileRadius * 0.5;
    out.push({ kind: 'ash', at: { minX: a.x - r, maxX: a.x + r, minZ: a.z - r, maxZ: a.z + r }, y: a.y });
  }
  return out;
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const mid = (a: number, b: number): number => (a + b) / 2;

/**
 * Could a shove put someone standing at `p` into this hazard, and from where?
 * The line runs from `stand` through `p` to `aim`; null when they are too far,
 * already in it, or something solid is in the way.
 */
export function lineUp(h: Hazard, p: Vec3): { aim: Vec3; stand: Vec3 } | null {
  if (Math.abs(p.y - h.y) > 0.6) return null;
  const r = h.at;
  // Aim well inside it: a body grazing the corner of a coffin is only bruised.
  const inX = Math.min(0.35, (r.maxX - r.minX) / 2), inZ = Math.min(0.35, (r.maxZ - r.minZ) / 2);
  const aim = { x: clamp(p.x, r.minX + inX, r.maxX - inX), y: p.y, z: clamp(p.z, r.minZ + inZ, r.maxZ - inZ) };
  const d = flatDist(p, aim);
  if (d < 0.5 || d > SLIDE[h.kind]) return null;
  const ux = (aim.x - p.x) / d, uz = (aim.z - p.z) / d;
  // Through a gap in a rail, not along it.
  if (h.kind === 'rail' && Math.abs(ux) > 0.65) return null;
  const want = { x: p.x - ux * BEHIND, y: p.y, z: p.z - uz * BEHIND };
  const stand = freePoint(want);
  if (flatDist(stand, want) > 0.25) return null;
  // Knee-high things stop a sliding body, so look along the floor, short of the thing itself.
  const short = Math.max(0, d - (h.kind === 'coffin' ? 0.9 : h.kind === 'rail' ? 0.8 : 0.3));
  if (!lineOfSight({ x: p.x, y: p.y + 0.35, z: p.z }, { x: p.x + ux * short, y: p.y + 0.35, z: p.z + uz * short })) return null;
  return { aim, stand };
}

/** How far a point is from a hazard's edge on the floor plan. */
export function distanceTo(h: Hazard, p: Vec3): number {
  return Math.hypot(Math.max(h.at.minX - p.x, 0, p.x - h.at.maxX), Math.max(h.at.minZ - p.z, 0, p.z - h.at.maxZ));
}

/** Mittens within reach of an heirloom still on its pedestal: which one, and where to throw her from. */
export function catShot(m: Match, c: Char, near: number): { heirloom: Prop; from: Vec3 } | null {
  const cat = m.props.get('cat');
  if (!cat || cat.hidden || cat.heldBy || !cat.resting || m.wish?.propId === 'cat') return null;
  if (Math.abs(cat.pos.y - c.body.pos.y) > 1 || flatDist(cat.pos, c.body.pos) > near) return null;
  let best: { heirloom: Prop; from: Vec3; d: number } | null = null;
  for (const p of m.props.values()) {
    if (p.kind !== 'heirloom' || p.broken || p.heldBy || !p.spot || !p.resting) continue;
    if (p.pos.y - c.body.pos.y > 2 || p.pos.y < c.body.pos.y || flatDist(p.pos, cat.pos) > near) continue;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const want = { x: p.pos.x + Math.cos(a) * CAT_RANGE, y: c.body.pos.y, z: p.pos.z + Math.sin(a) * CAT_RANGE };
      const from = freePoint(want);
      if (flatDist(from, want) > 0.3 || !lineOfSight({ ...from, y: from.y + 1.3 }, { x: p.pos.x, y: p.pos.y + 0.3, z: p.pos.z })) continue;
      const d = flatDist(from, cat.pos);
      if (!best || d < best.d) best = { heirloom: p, from, d };
    }
  }
  return best;
}

/** How far from the heirloom Mittens leaves the hand, and how long to wind up for it (s). */
export const CAT_RANGE = 2.4;
export const CAT_WINDUP = 0.7;

/** The pitch to look at so that Mittens, thrown from `c` after CAT_WINDUP, arrives a hand above the pedestal. */
export function catPitch(c: Char, p: Prop): number {
  const v = COUSIN.throwSpeedMin + (COUSIN.throwSpeedMax - COUSIN.throwSpeedMin) * (CAT_WINDUP / COUSIN.throwChargeTime);
  const d = Math.max(0.6, flatDist(c.body.pos, p.pos) - 0.45);
  const rise = p.pos.y + 0.2 - (c.body.pos.y + 1.05) + 0.5 * GRAVITY * (d / v) ** 2;
  // A throw leaves the hand 0.25 above where you are looking (Match.doThrow).
  return clamp(Math.atan2(rise, d) - 0.25, -0.85, 0.7);
}

/** Said over the tannoy about {n}, who may have done nothing whatever. */
const ABOUT: readonly string[] = [
  'Would {n} kindly return Nana\'s spoons. All of them. They have been counted.',
  '{n} to reception, please. Your bookmaker is here.',
  '{n}, the coffin you ordered has arrived. They want to check Nana\'s height again.',
  'Would {n} please stop asking the doctor how long.',
  'A reminder that {n} is not a nurse, whatever {n} has been telling people at bedtime.',
  'Lost property: one conscience, unused. {n}, we think it is yours.',
  '{n}, your van is blocking the ambulances. The one with Nana\'s sideboard in it.',
  'The person seen measuring Nana\'s room for a pool table is asked to stop. Thank you, {n}.',
  'Would {n} please put the oxygen back where {n} found it.',
  'Telephone call for {n}. It is the pawnbroker. He says no.',
  'We have found a list headed “After She Goes”. {n}, you can collect it from the desk.',
  'Congratulations to {n}, who has today forgotten Nana\'s birthday for the ninth year.',
];
/** Said about whoever broke something, when something is broken. */
const BROKEN: readonly string[] = [
  'Would whoever broke the {x} please come to reception. Bring a dustpan, {n}.',
  'The {x} did not fall. It had help. Thank you, {n}. That is all.',
  'Nana, about your {x}. Ask {n}. Ask {n} slowly.',
];
/** Said about nobody in particular. */
const NOBODY: readonly string[] = [
  'Visiting hours are now over for anybody whose name is not in the will.',
  'Today\'s lunch is fish. Today\'s will is still open. Thank you.',
  'The bingo is cancelled. Everybody has lost.',
  'This is not a recording. This is a grandchild. That is all.',
  'Whoever is standing behind Nana: we can see you from here.',
  'Would the owner of a large inheritance come to reception, where we will take it off your hands.',
  'Fire drill. Nana, stay exactly where you are. Everybody else, after you.',
  'Nana is reminded that she can change her mind, and that somebody at reception has been ever so good.',
  'A cardigan has been handed in. It has a cheque book in it. It has been handed out again.',
  'Would all the grandchildren who really mean it please raise a hand. Thank you. As we thought.',
];

/** Was this line said, whoever it was about? */
function wasSaid(line: string, said: readonly string[]): boolean {
  const parts = line.split(/\{[nx]\}/);
  return said.some((t) => {
    let at = 0;
    return parts.every((p) => { const i = t.indexOf(p, at); at = i + p.length; return i >= 0; });
  });
}

/**
 * Something for a bot to announce: about a relative more often than not, and nothing the house has heard today
 * (`said`) while there is anything new to say. `roll` is the bot's own dice.
 */
export function announcement(roll: () => number, about: string | null, broken: string | null, said: readonly string[] = []): string {
  const one = (xs: readonly string[]): string => {
    const fresh = xs.filter((x) => !wasSaid(x, said));
    const from = fresh.length ? fresh : xs;
    return from[Math.floor(roll() * from.length)];
  };
  if (about && roll() < 0.6) {
    const line = broken && roll() < 0.4 ? one(BROKEN) : one(ABOUT);
    return line.replace(/\{(n|x)\}/g, (_, k: string) => (k === 'n' ? about : broken ?? ''));
  }
  return one(NOBODY);
}

/** Is this name in what was said, as a name (An is not in "and")? */
export function mentions(text: string, name: string): boolean {
  const letter = /[\p{L}\p{N}]/u;
  for (let i = text.indexOf(name); i >= 0 && name; i = text.indexOf(name, i + 1)) {
    if (!letter.test(text[i - 1] ?? ' ') && !letter.test(text[i + name.length] ?? ' ')) return true;
  }
  return false;
}
export const ANNOUNCEMENTS = { ABOUT, BROKEN, NOBODY };
