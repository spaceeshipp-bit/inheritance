// What each cousin did and what Nana knew of it, gathered from the match's
// secret log for the two pages that end it (Nana's diary, the newspaper).
// Pure: the same log always gives the same facts.
import type { MapId } from '../maps/types.js';
import { clip, cleanText } from '../text.js';
import type { LogEvent, Moment, NanaReason } from '../types.js';
import { count, list, times } from './words.js';

export interface StoryInput {
  /** The match's own seed for these pages: everyone in the room gets the same ones. */
  seed: number;
  map: MapId;
  events: readonly LogEvent[];
  moments: readonly Moment[];
  cousins: readonly string[];
  grandma: string;
  /** Names of players, signature items and heirlooms by id, as the log says them. */
  name: (id: string) => string;
  shares: Record<string, number>;
  sabotage: Record<string, number>;
  votes: Record<string, number>;
  votedWorst: string | null;
  grandmaScore: number;
  /** What the reading's margin already told everyone: not to be told again. */
  told?: readonly NanaReason[];
}

type Of<K extends LogEvent['kind']> = Extract<LogEvent, { kind: K }>;

export interface Crime {
  t: number;
  kind: 'shove' | 'break' | 'steal' | 'plant' | 'knock-specs';
  /** Who it was done to (shove, steal, plant), if anyone. */
  victim: string | null;
  /** The thing: an heirloom, or a signature item. */
  thing: string;
  seen: boolean;
  favourite: boolean;
}

/** One cousin's day. */
export interface Dossier {
  id: string;
  name: string;
  crimes: Crime[];
  /** Shoves they took. */
  shoved: Of<'shove'>[];
  flattery: Of<'compliment'>[];
  errands: Of<'wish'>[];
  rude: Of<'rude'>[];
  tattlesMade: Of<'tattle'>[];
  tattlesOn: Of<'tattle'>[];
  /** Their planted item, found by Nana: who had put it there. */
  framed: { t: number; item: string; by: string }[];
  misheard: Of<'heard'>[];
  accused: Of<'accuse'>[];
  /** Bless and Tut, and what was moved in all. */
  will: Of<'will'>[];
  net: number;
  caned: Of<'cane'>[];
  leftTable: Of<'left-table'>[];
  tannoy: Of<'tannoy'>[];
  ash: Of<'ash'>[];
  buried: Of<'buried'>[];
  /** Rides in the dumbwaiter that ended in the scullery, in gravy (not one the visit cut short). */
  served: Of<'dumbwaiter'>[];
  overboard: Of<'overboard'>[];
  cats: Of<'catapult'>[];
  promised: Of<'promise'>[];
  naps: Of<'doze'>[];
  share: number;
}

export interface Facts {
  input: StoryInput;
  /** Players' names as they may be printed (no " (bot)", never longer than a name may be). */
  nm: (id: string) => string;
  /** A thing's name in lower case ("teapot", "leather jacket"). */
  thing: (id: string) => string;
  /** "Nana Dot". */
  nana: string;
  cousins: Dossier[];
  by: Map<string, Dossier>;
  /** The cousin who became Nana part-way (the last, if it happened twice). */
  usurper: string | null;
  /** When she lay on the floor playing dead: from, to. */
  dead: { from: number; to: number }[];
}

export const MAX_PRINT_NAME = 16;

export function printName(raw: string): string {
  return cleanText(raw.replace(/\s*\(bot\)\s*$/i, ''), MAX_PRINT_NAME) || 'Cousin';
}

/** What Nana is called in print: "Nana Dot", also when a player called Dot plays her. */
export function nanaName(raw: string): string {
  const n = printName(raw);
  return /^(nana|nan|gran|granny|grandma|grandmother)\b/i.test(n) ? n : `Nana ${n}`;
}

export function gather(input: StoryInput): Facts {
  const nm = (id: string): string => printName(input.name(id));
  // A thing that is no longer in the house (a new Nana hands in her signature item) is known only by its id.
  const thing = (id: string): string => cleanText(input.name(id).toLowerCase().replace(/^(item|heirloom)-/, ''), 24);
  const cousins: Dossier[] = input.cousins.map((id) => ({
    id, name: nm(id), crimes: [], shoved: [], flattery: [], errands: [], rude: [], tattlesMade: [], tattlesOn: [], framed: [], misheard: [],
    accused: [], will: [], net: 0, caned: [], leftTable: [], tannoy: [], ash: [], buried: [], served: [], overboard: [], cats: [], promised: [], naps: [],
    share: input.shares[id] ?? 0,
  }));
  const by = new Map(cousins.map((c) => [c.id, c]));
  const dead: Facts['dead'] = [];
  let usurper: string | null = null;
  const ev = input.events;
  for (const e of ev) {
    switch (e.kind) {
      case 'shove':
        by.get(e.by)?.crimes.push({ t: e.t, kind: 'shove', victim: e.victim, thing: '', seen: e.seen, favourite: false });
        by.get(e.victim)?.shoved.push(e);
        break;
      case 'break':
        if (e.by) by.get(e.by)?.crimes.push({ t: e.t, kind: 'break', victim: null, thing: thing(e.heirloom), seen: e.seen, favourite: e.favourite });
        break;
      case 'steal':
      case 'plant':
        by.get(e.by)?.crimes.push({ t: e.t, kind: e.kind, victim: e.owner, thing: thing(e.item), seen: e.seen, favourite: false });
        break;
      case 'knock-specs': by.get(e.by)?.crimes.push({ t: e.t, kind: 'knock-specs', victim: null, thing: '', seen: !!e.seen, favourite: false }); break;
      case 'found': {
        const p = e.plant !== null ? ev[e.plant] : null;
        if (p?.kind === 'plant' && p.by !== e.owner) by.get(e.owner)?.framed.push({ t: e.t, item: thing(e.item), by: p.by });
        break;
      }
      case 'compliment': by.get(e.by)?.flattery.push(e); break;
      case 'tattle': by.get(e.by)?.tattlesMade.push(e); by.get(e.accused)?.tattlesOn.push(e); break;
      case 'accuse': by.get(e.target)?.accused.push(e); break;
      case 'will': {
        const d = by.get(e.target);
        if (d) { d.will.push(e); if (e.via !== 'takeover') d.net += e.moved; }
        break;
      }
      case 'wish': by.get(e.by)?.errands.push(e); break;
      case 'cane': by.get(e.victim)?.caned.push(e); break;
      case 'left-table': by.get(e.by)?.leftTable.push(e); break;
      case 'rude': by.get(e.by)?.rude.push(e); break;
      case 'overboard': by.get(e.victim)?.overboard.push(e); break;
      case 'buried': by.get(e.victim)?.buried.push(e); break;
      case 'dumbwaiter': if (e.out !== undefined) by.get(e.victim)?.served.push(e); break;
      case 'tannoy': by.get(e.by)?.tannoy.push(e); break;
      case 'ash': by.get(e.by)?.ash.push(e); break;
      case 'catapult': by.get(e.by)?.cats.push(e); break;
      case 'heard': by.get(e.by)?.misheard.push(e); break;
      case 'promise': by.get(e.to)?.promised.push(e); break;
      case 'doze': by.get(e.by)?.naps.push(e); break;
      case 'takeover': usurper = e.by; break;
      case 'dead':
        if (e.up) { if (dead.length) dead[dead.length - 1].to = e.t; }
        else dead.push({ from: e.t, to: Infinity });
        break;
      default: break;
    }
  }
  return { input, nm, thing, nana: nanaName(input.name(input.grandma)), cousins, by, usurper, dead };
}

/** Did `d` do anything to be told on for, in [from, to]? */
export const guiltyBetween = (d: Dossier | undefined, from: number, to: number): boolean => !!d?.crimes.some((c) => c.t >= from && c.t <= to);

/** What a cousin did, as a list in the past tense: "broke the clock, shoved Dot twice and stole Gus's scarf". */
export function rapSheet(f: Facts, crimes: readonly Crime[], max = 3): string {
  const out: { w: number; text: string }[] = [];
  const broke = [...new Set(crimes.filter((c) => c.kind === 'break').map((c) => c.thing))];
  if (broke.length) out.push({ w: 3, text: broke.length > 2 ? `broke ${broke.length === 6 ? 'every heirloom there was' : `${count(broke.length)} heirlooms`}` : `broke ${list(broke.map((b) => `the ${b}`))}` });
  const planted = crimes.filter((c) => c.kind === 'plant' && c.victim);
  for (const p of planted.slice(0, 1)) out.push({ w: 4, text: `framed ${f.nm(p.victim as string)}` });
  const stolen = crimes.filter((c) => c.kind === 'steal' && c.victim && !planted.some((p) => p.victim === c.victim && p.thing === c.thing));
  for (const s of stolen.slice(0, 1)) out.push({ w: 1, text: `stole ${f.nm(s.victim as string)}'s ${s.thing}` });
  const pushed = new Map<string, number>();
  for (const c of crimes) if (c.kind === 'shove' && c.victim) pushed.set(c.victim, (pushed.get(c.victim) ?? 0) + 1);
  const who = [...pushed].sort((a, b) => b[1] - a[1]);
  if (who.length === 1) out.push({ w: 2, text: `shoved ${who[0][0] === f.input.grandma ? f.nana : f.nm(who[0][0])}${who[0][1] > 1 ? ` ${times(who[0][1])}` : ''}` });
  else if (who.length === 2) out.push({ w: 2, text: `shoved ${list(who.map(([id]) => (id === f.input.grandma ? f.nana : f.nm(id))))}` });
  else if (who.length) out.push({ w: 2.5, text: `shoved ${who.length === f.input.cousins.length - 1 ? 'everybody' : `${count(who.length)} different relatives`}` });
  if (crimes.some((c) => c.kind === 'knock-specs')) out.push({ w: 2, text: `knocked ${f.nana}'s spectacles off` });
  return list(out.sort((a, b) => b.w - a.w).slice(0, max).map((x) => x.text));
}

/** A line a player typed, safe to print and never longer than `max`. */
export const quoted = (s: string, max: number): string => clip(s, max).replace(/[“"](?=\S)/g, '‘').replace(/[”"]/g, '’');

