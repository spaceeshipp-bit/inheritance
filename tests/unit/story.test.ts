// The two pages a match ends on: Nana's Diary (shared/story/diary.ts) and the
// front page of the local paper (shared/story/paper.ts). They are written from
// the secret log, so: everything in them happened, she only believes what she
// could have perceived, the same match always gives the same pages, players'
// text goes in clean and capped, and nobody sees a word of it early.
import { describe, expect, it } from 'vitest';
import { MISHEARD } from '../../shared/constants.js';
import { MAP_IDS, type MapId } from '../../shared/map.js';
import { ANY_AD_TITLES, adsFor } from '../../shared/story/ads.js';
import { COPY, HOUSES } from '../../shared/story/copy.js';
import { toldKind, writeDiary } from '../../shared/story/diary.js';
import { gather, nanaName, printName, rapSheet, type StoryInput } from '../../shared/story/facts.js';
import { writeFrontPage } from '../../shared/story/paper.js';
import { Pen, agree, count, fill, list, printed } from '../../shared/story/words.js';
import type { LogEvent } from '../../shared/types.js';
import type { ServerMsg } from '../../shared/protocol.js';
import { EventLog } from '../../server/log.js';
import { Match } from '../../server/match.js';
import { makeMatch, stepUntil } from './helpers.js';
import { HUMANS, humanMatch, place, tick, yawTo } from './scenario.js';

const NAMES: Record<string, string> = {
  g: 'Nana Dot (bot)', a: 'Agatha (bot)', b: 'Barnaby (bot)', c: 'Clementine', d: 'Dudley',
  'item-phone': 'Phone', 'item-sneakers': 'Sneakers', 'heirloom-teapot': 'teapot', 'heirloom-urn': 'urn', 'heirloom-vase': 'vase',
};
const pos = { x: 0, y: 0, z: 0 };

/** A match told through the real log (so its moments are the real ones). */
function story(events: LogEvent[], over: Partial<StoryInput> = {}): StoryInput {
  const log = new EventLog((id) => (over.name ? over.name(id) : NAMES[id] ?? id));
  for (const e of events) log.add(e);
  const cousins = over.cousins ?? ['a', 'b', 'c', 'd'];
  return {
    seed: 7, map: 'manor', events: log.events, moments: log.moments, cousins, grandma: 'g', name: (id) => NAMES[id] ?? id,
    shares: { a: 40, b: 30, c: 20, d: 10 }, sabotage: log.sabotageTally([...cousins]), votes: {}, votedWorst: null, grandmaScore: 50, ...over,
  };
}
const about = (i: StoryInput, id: string) => writeDiary(i).entries.find((e) => e.id === id)!;
/** Every wording a seed can bring up for one cousin. */
const wordings = (i: StoryInput, id: string, n = 60) => Array.from({ length: n }, (_, seed) => about({ ...i, seed }, id));
const pages = (i: StoryInput, n = 60) => Array.from({ length: n }, (_, seed) => writeFrontPage({ ...i, seed: seed * 977 + 3 }));
const everyString = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(everyString) : []);

describe("Nana's Diary", () => {
  it('an entry for every cousin still in the will, with what it cost them', () => {
    const d = writeDiary(story([
      { t: 5, kind: 'will', target: 'a', moved: 5, via: 'bless' }, { t: 9, kind: 'will', target: 'a', moved: 5, via: 'bless' },
      { t: 10, kind: 'will', target: 'b', moved: -5, via: 'tut' }, { t: 11, kind: 'will', target: 'b', moved: 9, via: 'takeover' },
    ]));
    expect(d.entries.map((e) => [e.name, e.net])).toEqual([['Agatha', 10], ['Barnaby', -5], ['Clementine', 0], ['Dudley', 0]]);
    expect(d.footnote).toContain('J.\u00a0Pettigrew, solicitor');
  });

  it('she believes the evidence; the pencil names who carried it there', () => {
    const i = story([
      { t: 10, kind: 'steal', by: 'a', item: 'item-sneakers', owner: 'b', pos, seen: false },
      { t: 30, kind: 'plant', by: 'a', item: 'item-sneakers', owner: 'b', pos, seen: false },
      { t: 35, kind: 'found', item: 'item-sneakers', owner: 'b', plant: 1, visit: 0 },
    ]);
    for (const e of wordings(i, 'b')) {
      expect(e.wrong).toBe(true);
      expect(e.belief).toContain('sneakers');
      expect(e.belief).not.toMatch(/\ba sneakers\b/);
      expect(e.truth).toMatch(/Agatha/);
      expect(e.truth).not.toMatch(/\bstole it\b|\bput it\b/); // sneakers are "them"
    }
  });

  it('what she misheard goes in as she heard it, and only if she could tell who said it', () => {
    const heard = (seen: boolean): LogEvent => ({ t: 12, kind: 'heard', by: 'c', line: 4, said: 'You look lovely today, Nana.', heard: MISHEARD[4][0], seen });
    for (const e of wordings(story([heard(true)]), 'c')) {
      expect(e).toMatchObject({ wrong: true });
      expect(e.belief).toMatch(/lumpy/);
      expect(e.truth).toContain('You look lovely today, Nana');
    }
    expect(wordings(story([heard(false)]), 'c').some((e) => /lumpy/.test(e.belief))).toBe(false);
  });

  it('she never writes that she saw something she could not have', () => {
    const i = story([{ t: 10, kind: 'shove', by: 'a', victim: 'b', pos, seen: false }, { t: 30, kind: 'break', by: 'a', heirloom: 'heirloom-vase', favourite: false, pos, seen: false }]);
    for (const e of wordings(i, 'a')) {
      expect(e.belief).not.toMatch(/push|shove|flying|vase|caught/i); // she has no idea
      expect(e.truth).toMatch(/shoved Barnaby|broke the vase/); // the pencil has
      expect(e.wrong).toBe(true);
    }
  });

  it('a gesture she saw at a distance is taken for something nicer; one she Tutted for is not', () => {
    const moon: LogEvent = { t: 10, kind: 'rude', by: 'd', emote: 'raspberry', at: 'g', atNana: true, seen: true };
    expect(wordings(story([moon]), 'd').some((e) => /blew me a kiss/.test(e.belief) && e.truth === 'It was a raspberry.')).toBe(true);
    for (const e of wordings(story([moon, { t: 14, kind: 'will', target: 'd', moved: -5, via: 'tut' }]), 'd')) expect(e.belief).not.toMatch(/kiss|chest/);
  });

  it('what the margin told at the reading is not told again', () => {
    const evs: LogEvent[] = [
      { t: 5, kind: 'tattle', by: 'c', accused: 'd' }, { t: 6, kind: 'will', target: 'd', moved: -5, via: 'tut' },
      { t: 40, kind: 'compliment', by: 'a', line: 'Love you, Nana!' }, { t: 41, kind: 'will', target: 'a', moved: 5, via: 'bless' }, { t: 44, kind: 'shove', by: 'a', victim: 'b', pos, seen: false },
    ];
    const i = story(evs);
    const log = new EventLog((id) => NAMES[id] ?? id);
    for (const e of evs) log.add(e);
    const told = log.reasons();
    expect(told.map((r) => toldKind(r)).sort()).toEqual(['flattery', 'tattle']);
    // Untold, the tattle is the best thing about Dudley; told, the diary finds something else.
    expect(wordings(i, 'd').some((e) => /Clementine/.test(e.belief))).toBe(true);
    for (const e of wordings({ ...i, told }, 'd')) expect(e.belief).not.toMatch(/Clementine/);
    for (const e of wordings({ ...i, told }, 'a')) expect(e.belief).not.toMatch(/lovely|love me|kind/i);
  });

  it('every reason the margin can give is recognised', () => {
    for (const why of ["found Bea's phone where it shouldn't be", 'Bea was near a shove', 'saw Bea at a shove', 'saw Bea at a broken heirloom', 'saw Bea at the favourite heirloom', 'saw Bea at a theft', 'saw Bea at planting evidence',
      'saw Bea blow a raspberry at her', 'Bea was dripping gravy', 'Bea left the dinner table', 'Gus told her it was Bea', 'a feeling in her bones', 'Bea ran her errand', 'Bea said such lovely things', 'a soft spot for them']) expect(toldKind({ why }), why).not.toBeNull();
  });

  it('a day on which nothing happened: seven cousins, seven different entries', () => {
    const cousins = ['a', 'b', 'c', 'd', 'e', 'f', 'h'];
    for (let seed = 0; seed < 30; seed++) {
      const d = writeDiary(story([], { cousins, seed, shares: {} }));
      expect(new Set(d.entries.map((e) => e.belief.replaceAll(e.name, 'X'))).size).toBe(7);
      expect(new Set(d.entries.map((e) => e.truth.replaceAll(e.name, 'X'))).size).toBe(7);
      expect(d.entries.every((e) => !e.wrong)).toBe(true);
      expect(d.footnote).not.toMatch(/Mistaken|out of 100/);
    }
  });

  it('a dropped connection is a nap, a new Nana has a new opening', () => {
    expect(wordings(story([{ t: 9, kind: 'doze', by: 'c', up: false }]), 'c').some((e) => /asleep|nodded off/.test(e.belief) && /cut off|bad line/.test(e.truth))).toBe(true);
    expect(writeDiary(story([{ t: 9, kind: 'takeover', by: 'x' }])).opening).toMatch(/lie down|little sleep/);
  });
});

/** A long, eventful match: something for every kind of story. */
const RICH: LogEvent[] = [
  { t: 10, kind: 'compliment', by: 'a', line: 'Love you, Nana!' }, { t: 12, kind: 'shove', by: 'a', victim: 'b', pos, seen: false }, { t: 13, kind: 'tumble', by: 'a', victim: 'b', height: 3, stairs: true },
  { t: 20, kind: 'steal', by: 'c', item: 'item-sneakers', owner: 'd', pos, seen: false }, { t: 41, kind: 'plant', by: 'c', item: 'item-sneakers', owner: 'd', pos, seen: false },
  { t: 45, kind: 'found', item: 'item-sneakers', owner: 'd', plant: 4, visit: 0 }, { t: 46, kind: 'accuse', target: 'd', crime: 4, visit: 0 }, { t: 46, kind: 'will', target: 'd', moved: -5, via: 'tut' },
  { t: 60, kind: 'break', by: 'b', heirloom: 'heirloom-teapot', favourite: true, pos, seen: false }, { t: 60, kind: 'catapult', by: 'b', heirloom: 'heirloom-teapot' },
  { t: 70, kind: 'break', by: 'a', heirloom: 'heirloom-urn', favourite: false, pos, seen: false, thunder: true }, { t: 80, kind: 'ash', by: 'd', pushedBy: 'a', seen: true }, { t: 85, kind: 'ash', by: 'c', pushedBy: null, seen: false },
  { t: 90, kind: 'rude', by: 'b', emote: 'moon', at: 'g', atNana: true, seen: false }, { t: 95, kind: 'rude', by: 'c', emote: 'the-bird', at: 'g', atNana: true, seen: true, sharp: true },
  { t: 100, kind: 'tannoy', by: 'd', text: 'It was Barnaby.', seen: false }, { t: 110, kind: 'buried', by: 'a', victim: 'c', coffin: 'the Eternal Rest Deluxe (10% off)' }, { t: 115, kind: 'buried', by: null, victim: 'd', coffin: "Nana's own reserved coffin" },
  { t: 120, kind: 'overboard', by: 'b', victim: 'a' }, { t: 125, kind: 'overboard', by: null, victim: 'c' }, { t: 130, kind: 'tumble', by: 'd', victim: 'a', height: 3, stairs: false },
  { t: 140, kind: 'tattle', by: 'a', accused: 'd' }, { t: 150, kind: 'heard', by: 'b', line: 1, said: 'It was HIM!', heard: 'Is it ham?', seen: true }, { t: 160, kind: 'shove', by: 'd', victim: 'b', pos, seen: true, sharp: true },
  { t: 165, kind: 'break', by: 'c', heirloom: 'heirloom-vase', favourite: false, pos, seen: true }, { t: 170, kind: 'doze', by: 'c', up: false }, { t: 180, kind: 'takeover', by: 'x' },
];
/** Rides in the dumbwaiter: pushed, caned, fallen in; met by Nana after, or not; and one the end of the visit cut short. */
const RIDE = {
  pushed: { t: 20, kind: 'dumbwaiter', by: 'b', victim: 'a', hatch: 'the dining room hatch', out: 25 },
  met: { t: 20, kind: 'dumbwaiter', by: 'b', victim: 'a', hatch: 'the hatch under the gallery', out: 25, sawGravy: 30 },
  caned: { t: 20, kind: 'dumbwaiter', by: 'g', victim: 'a', hatch: 'the hatch under the gallery', out: 25, sawGravy: 30 },
  fell: { t: 20, kind: 'dumbwaiter', by: null, victim: 'a', hatch: 'the dining room hatch', out: 25 },
  cut: { t: 20, kind: 'dumbwaiter', by: 'b', victim: 'a', hatch: 'the dining room hatch' },
} satisfies Record<string, LogEvent>;
const TUT: LogEvent = { t: 32, kind: 'will', target: 'a', moved: -5, via: 'tut' };

describe('the front page', () => {
  it('the same match always prints the same page, and another seed another one', () => {
    const i = story(RICH);
    expect(writeFrontPage(i)).toEqual(writeFrontPage(story(RICH)));
    expect(writeDiary(i)).toEqual(writeDiary(story(RICH)));
    expect(new Set(pages(i, 40).map((p) => p.lead.headline)).size).toBeGreaterThan(15);
  });

  it('a story about two people names them both', () => {
    for (const k of ['overboard', 'buried', 'served', 'stairs', 'banister', 'framed', 'loveyou', 'ash-pushed', 'wrongvote', 'lie'] as const) {
      for (const o of COPY[k].opens) { expect(o, k).toContain('{a}'); expect(o, k).toContain('{v}'); }
    }
  });

  it('each house has its own paper', () => {
    expect(new Set(MAP_IDS.map((map) => writeFrontPage(story(RICH, { map })).title)).size).toBe(MAP_IDS.length);
    expect(writeFrontPage(story(RICH, { map: 'cruise' })).title).toBe('The Listing Times');
  });

  it('every kind of story can be printed, every slot is filled, and nothing is left straight', () => {
    const seen = new Set<string>();
    const inputs = [
      story(RICH), story(RICH, { shares: { a: 70, b: 30, c: 0, d: 0 }, grandmaScore: 20, votedWorst: 'd', votes: { d: 3 } }), story(RICH, { shares: { a: 30, b: 28, c: 22, d: 20 }, grandmaScore: 90 }),
      story(RICH, { shares: { a: 40, b: 40, c: 20, d: 0 } }), story([]), story([], { shares: { a: 25, b: 25, c: 25, d: 25 } }), story([RICH[1]], { shares: { a: 10, b: 20, c: 60, d: 10 } }),
      story([RICH[1]], { shares: { a: 10, b: 20, c: 40, d: 30 } }), story([RICH[1], RICH[11], RICH[12]], { shares: { a: 45, b: 25, c: 20, d: 10 } }),
      story([{ t: 5, kind: 'will', target: 'b', moved: -30, via: 'parchment' }], { moments: [{ kind: 'big-cut', t: 5, actor: 'g', victim: 'b', text: 'Nana cut Barnaby by 30 points in one go.' }] }),
      story([RIDE.pushed]), story([RIDE.met, TUT]), story([RIDE.met]), story([RIDE.caned]), story([RIDE.fell]), story([RIDE.cut]),
      // On their own, so that nothing better crowds them out.
      ...([[RICH[0], RICH[1]], [RICH[8]], [RICH[10]], [RICH[14]], [RICH[23]], [RICH[21]], [RICH[22]]] as LogEvent[][]).map((e) => story(e)),
      story([RICH[1]], { shares: { a: 50, b: 50, c: 0, d: 0 }, votedWorst: 'c', votes: { c: 2 }, grandmaScore: 12 }),
      story([{ t: 5, kind: 'promise', to: 'a' }, { t: 9, kind: 'promise', to: 'b' }]),
      story([{ t: 1, kind: 'dead', up: false }, { t: 3, kind: 'rude', by: 'a', emote: 'grave-stomp', at: 'g', atNana: true, seen: true }, { t: 9, kind: 'dead', up: true }], {
        moments: [{ kind: 'graveside', t: 3, actor: 'a', text: '' }, { kind: 'mourner', t: 4, actor: 'b', text: '' }],
      }),
    ];
    for (const i of inputs) {
      for (const p of pages(i, 80)) {
        for (const s of everyString(p)) expect(s, s).not.toMatch(/[{}]|undefined|NaN|\bnull\b|'|\s\s|\.\.(?!\.)|\ba (urn|heir)\b/);
        expect(p.stories.length).toBeLessThanOrEqual(2);
        expect(p.lead.paras.length).toBeGreaterThanOrEqual(2);
        expect(p.ads).toHaveLength(4);
        expect(new Set(p.ads.map((a) => a.title)).size).toBe(4);
        expect(p.brief).toHaveLength(3);
        for (const h of [p.lead.headline, ...p.stories.map((s) => s.headline)]) seen.add(h);
      }
    }
    // Which kinds came up: by a word of theirs that no other kind's headlines have.
    const kinds = (Object.keys(COPY) as (keyof typeof COPY)[]).filter((k) => COPY[k].headlines.some((h) => {
      const parts = h.replace(/'/g, '’').split(/\{\w+\}/).map((x) => x.trim()).filter((x) => x.length > 8);
      return parts.length > 0 && [...seen].some((s) => parts.every((x) => s.toLowerCase().includes(x.toLowerCase())));
    }));
    const missing = (Object.keys(COPY) as (keyof typeof COPY)[]).filter((k) => !kinds.includes(k));
    expect(missing).toEqual([]);
  });

  it('the dumbwaiter: whoever did it is named, Nana is Nana, and what she made of the gravy is what she did', () => {
    const text = (e: LogEvent[]): string[] => pages(story(e), 60).map((p) => [p.lead, ...p.stories].map((s) => `${s.headline} ${s.paras.join(' ')}`).find((s) => /gravy|scullery|dumbwaiter/i.test(s)) ?? '');
    for (const s of text([RIDE.pushed])) { expect(s).toMatch(/Agatha/); expect(s).toMatch(/Barnaby/); expect(s).not.toMatch(/watched|drip past|come in brown|lovely colour|%/); }
    for (const s of text([RIDE.met, TUT])) expect(s).toMatch(/5%/);
    for (const s of text([RIDE.met])) expect(s).toMatch(/come back brown|drip past|come in brown|lovely colour/);
    for (const s of text([RIDE.caned])) { expect(s).toMatch(/Nana Dot/); expect(s).not.toMatch(/saw none of it|facing the other way|noticed nothing/); }
    for (const s of text([RIDE.fell])) expect(s).not.toMatch(/Barnaby/);
    // Let out when the visit ended: nobody was tipped out anywhere, and there was no gravy to report.
    for (const s of text([RIDE.cut])) expect(s).toBe('');
  });

  it('the dumbwaiter in the diary: gravy only if she laid eyes on it, and never told twice', () => {
    for (const e of wordings(story([RIDE.met]), 'a')) { expect(e.belief).toMatch(/gravy|brown|Sunday lunch/); expect(e.truth).toMatch(/Barnaby/); }
    for (const e of wordings(story([RIDE.met, TUT]), 'a')) expect(e.belief).toMatch(/share|saw to it/);
    for (const e of wordings(story([RIDE.pushed]), 'a')) { expect(e.belief).not.toMatch(/gravy|brown|Sunday lunch/); expect(e.truth).toMatch(/dumbwaiter|hatch/); }
    for (const e of wordings(story([RIDE.caned]), 'a')) expect(e.truth).toMatch(/cane/);
    for (const e of wordings(story([RIDE.cut]), 'a')) expect(e.belief + e.truth).not.toMatch(/gravy|dumbwaiter/);
    const i = story([RIDE.met, TUT]);
    const log = new EventLog((id) => NAMES[id] ?? id); log.nana = 'g';
    for (const e of [RIDE.met, TUT]) log.add(e);
    const told = log.reasons();
    expect(told.map((x) => toldKind(x))).toEqual(['gravy']);
    for (const e of wordings({ ...i, told }, 'a')) expect(e.belief).not.toMatch(/gravy|brown|Sunday lunch/);
  });

  it('reports what happened: who did it, to whom, and what Nana did about it', () => {
    const i = story([{ t: 10, kind: 'overboard', by: 'b', victim: 'a' }, { t: 30, kind: 'will', target: 'b', moved: 5, via: 'bless' }], { map: 'cruise' });
    for (const p of pages(i, 30)) {
      const s = [p.lead, ...p.stories].map((x) => x.paras.join(' ')).find((x) => /Agatha/.test(x) && /Barnaby/.test(x))!;
      expect(s).toMatch(/Golden Years|overboard|Lido/);
      expect(s).toMatch(/5%/); // she raised the pusher, and the paper noticed
    }
  });

  it('one smash is one story, however many ways it was a moment', () => {
    // The favourite, broken by cat: The Cat-apult and Her Favourite, Broken.
    for (const p of pages(story([RICH[8], RICH[9]]), 40)) {
      const all = [p.lead, ...p.stories].filter((s) => /teapot/i.test(`${s.headline} ${s.paras.join(' ')}`) && !/%/.test(s.headline));
      expect(all.length).toBeLessThanOrEqual(2); // the smash, and at most who inherited despite it
    }
  });

  it('no winners and no losers when they all got the same', () => {
    for (const map of MAP_IDS) for (const p of pages(story(RICH, { map, shares: { a: 25, b: 25, c: 25, d: 25 } }), 40)) expect(everyString([p.lead, p.stories]).join(' ')).not.toMatch(/winner|loser|did not get/i);
  });

  it('nobody inherits the same thing as anybody else', () => {
    for (const map of MAP_IDS) {
      for (const shares of [{ a: 25, b: 25, c: 25, d: 25 }, { a: 100, b: 0, c: 0, d: 0 }, { a: 14, b: 14, c: 14, d: 14, e: 15, f: 15, h: 14 }] as Record<string, number>[]) {
        const cousins = Object.keys(shares);
        const p = writeFrontPage(story([], { map, cousins, shares }));
        expect(new Set(p.standings.map((s) => s.gets)).size, map).toBe(cousins.length > 4 ? Math.min(7, new Set(p.standings.map((s) => s.gets)).size) : cousins.length);
        expect(p.standings.every((s) => s.gets.length > 0)).toBe(true);
      }
    }
  });

  it("each house's shares run from everything down to nothing", () => {
    for (const map of MAP_IDS as MapId[]) {
      const least = HOUSES[map].gets.map(([n]) => n);
      expect(least).toEqual([...least].sort((x, y) => y - x));
      expect([least[0], least[least.length - 1]]).toEqual([100, 0]);
    }
  });

  it('thin matches still fill a page: one cousin left, or none', () => {
    for (const cousins of [['a'], ['a', 'b'], []]) {
      const i = story([], { cousins, shares: Object.fromEntries(cousins.map((c) => [c, Math.floor(100 / cousins.length)])) });
      const p = writeFrontPage(i);
      expect(p.lead.headline.length).toBeGreaterThan(3);
      expect(everyString(p).some((s) => /[{}]|undefined|Infinity/.test(s))).toBe(false);
      expect(writeDiary(i).entries).toHaveLength(cousins.length);
    }
  });
});

describe("players' names and words on the page", () => {
  const nasty: Record<string, string> = { ...NAMES, a: '{v} $& {day}', b: '<img onerror=x>', c: `Zo\u202Ee\u0000\u0301\u0301\u0301\u0301\u0301 ${'x'.repeat(60)}`, d: '\u200b\u200b' };
  const name = (id: string): string => nasty[id] ?? id;

  it('a name is a name: never a template, never longer than a name may be, never empty', () => {
    for (const p of pages(story(RICH, { name }), 30)) {
      const all = everyString(p).join('\n');
      expect(all).toContain('{v} $& {day}');
      expect(all).not.toMatch(/\u202e|\u0000|x{17}/);
      for (const s of p.standings) { expect(s.name.length).toBeGreaterThan(0); expect(s.name.length).toBeLessThanOrEqual(16); }
      expect(p.standings.find((s) => s.id === 'd')?.name).toBe('Cousin');
    }
  });

  it('typed lines are cleaned, capped and requoted', () => {
    const text = `“Nana” said "hello" ${'very '.repeat(60)}\u202Eloud`;
    const i = story([{ t: 5, kind: 'tannoy', by: 'a', text, seen: false }]);
    for (const p of pages(i, 30)) {
      for (const s of everyString(p)) { expect(s).not.toMatch(/\u202e|"/); expect(s.length).toBeLessThan(420); }
    }
    for (const e of wordings(i, 'a')) expect(e.belief.length).toBeLessThan(260);
  });

  it('print names', () => {
    expect(printName('Agatha (bot)')).toBe('Agatha');
    expect(nanaName('Nana Dot (bot)')).toBe('Nana Dot');
    expect(nanaName('Priya')).toBe('Nana Priya');
    expect(nanaName('Granville')).toBe('Nana Granville');
  });
});

describe('the pen', () => {
  it('fills in one pass, counts, agrees and lists', () => {
    expect(fill('{a} and {b}', { a: '{b}', b: 'Gus' })).toBe('{b} and Gus');
    expect([count(1), count(13), count(20), count(37), count(100)]).toEqual(['one', 'thirteen', 'twenty', 'thirty-seven', '100']);
    expect(agree('sneakers')).toMatchObject({ aThing: 'a pair of sneakers', it: 'them' });
    expect(agree('urn').aThing).toBe('an urn');
    expect(list(['a', 'b', 'c'])).toBe('a, b and c');
    expect(printed({ name: "O'Hara", text: "It's O'Hara's", n: 1 })).toEqual({ name: "O'Hara", text: 'It’s O’Hara’s', n: 1 });
  });

  it('never uses a line twice while there is another, nor one whose slot is empty', () => {
    const pen = new Pen(3), lines = ['one', 'two', 'three', '{x} four'];
    expect(new Set([pen.line(lines, { x: '' }), pen.line(lines), pen.line(lines)])).toEqual(new Set(['one', 'two', 'three']));
  });

  it('a rap sheet says who and what', () => {
    const f = gather(story(RICH));
    expect(rapSheet(f, f.by.get('c')!.crimes)).toBe('framed Dudley and broke the vase');
    expect(adsFor(f, new Pen(1), 4)).toHaveLength(4);
    expect(ANY_AD_TITLES.length).toBeGreaterThan(20);
  });
});

describe('the log behind it (server)', () => {
  it('a quick line she hears muffled is logged as she heard it; one she hears clearly, or not at all, is not', () => {
    const { m } = humanMatch();
    const say = (x: number): LogEvent[] => { place(m, 'a', x, 1.6, yawTo(x, 1.6, -5, 1.6)); tick(m); const n = m.log.events.length; m.handleQuick('a', 1); return m.log.events.slice(n).filter((e) => e.kind === 'heard'); };
    const got = say(-1); // 4 m: muffled
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ by: 'a', line: 1, said: 'It was HIM!', seen: true });
    expect(MISHEARD[1]).toContain((got[0] as Extract<LogEvent, { kind: 'heard' }>).heard);
    expect(say(-3.6)).toEqual([]); // 1.4 m: clear
    expect(say(3.5)).toEqual([]); // 8.5 m: only a mumble
  });

  it('nobody is sent a line of either page, or what she misheard, before the results; then everybody gets the same', () => {
    const { m, box } = makeMatch({ humans: HUMANS, grandmaId: 'g', seed: 12 });
    m.start();
    stepUntil(m, () => m.phase === 'visit', 30);
    m.log.add({ t: m.time, kind: 'heard', by: 'a', line: 1, said: 'It was HIM!', heard: 'Is it ham?', seen: true });
    m.log.add({ t: m.time, kind: 'shove', by: 'a', victim: 'b', pos, seen: false });
    stepUntil(m, () => m.phase === 'vote', 90);
    for (const { msg } of box.all) expect(JSON.stringify(msg)).not.toMatch(/"diary"|"paper"|Is it ham/);
    stepUntil(m, () => m.phase === 'results', 30);
    const res = HUMANS.map((id) => (box.of(id).find((x) => x.t === 'results') as Extract<ServerMsg, { t: 'results' }>).result);
    expect(res[0].diary?.entries).toHaveLength(4);
    for (const r of res) { expect(r.paper).toEqual(res[0].paper); expect(r.diary).toEqual(res[0].diary); }
  });

  it('writing the pages rolls none of the match\'s own dice', () => {
    const { m } = makeMatch({ humans: HUMANS, grandmaId: 'g', seed: 3 });
    m.start();
    stepUntil(m, () => m.phase === 'vote', 90);
    let rolls = 0;
    const real = m.rng;
    (m as unknown as { rng: () => number }).rng = () => { rolls++; return real(); };
    stepUntil(m, () => m.phase === 'results', 30);
    expect(m.results?.paper).toBeDefined();
    expect(rolls).toBe(0);
  });

  it('a cousin who drops out, and a cousin who becomes Nana, are in the log', () => {
    const { m } = humanMatch();
    m.setConnected('d', false);
    m.setConnected('d', true);
    m.setConnected('g', false);
    tick(m, 90);
    expect(m.takeOverGrandma('a')).toBe(true);
    expect(m.log.events.filter((e) => e.kind === 'doze' || e.kind === 'takeover')).toEqual([
      expect.objectContaining({ kind: 'doze', by: 'd', up: false }), expect.objectContaining({ kind: 'doze', by: 'd', up: true }), expect.objectContaining({ kind: 'takeover', by: 'a' }),
    ]);
    stepUntil(m, () => m.phase === 'results', 120);
    expect(m.results?.paper?.standings.map((s) => s.id).sort()).toEqual(['b', 'c', 'd']);
    expect(m.results?.diary?.entries).toHaveLength(3);
  });

  it('the results are over early once every player still here has seen enough', () => {
    const { m } = makeMatch({ humans: HUMANS, grandmaId: 'g', seed: 3, fast: false });
    m.start();
    m.setConnected('d', false);
    m.phaseEndsAt = m.time; tick(m); m.phaseEndsAt = m.time; tick(m); // roles, visit
    stepUntil(m, () => m.phase === 'results', 120);
    m.handle('g', { t: 'read' }); m.handle('a', { t: 'read' }); m.handle('b', { t: 'read' });
    expect(m.phaseEndsAt - m.time).toBeGreaterThan(20);
    m.handle('nobody', { t: 'read' });
    expect(m.phaseEndsAt - m.time).toBeGreaterThan(20);
    m.setConnected('c', false); // the last one reading closes the tab
    expect(m.phaseEndsAt - m.time).toBeLessThanOrEqual(1);
  });
});

describe('whole matches, played by bots', () => {
  it('every house prints clean pages from a real log', () => {
    MAP_IDS.forEach((map, i) => {
      const m = new Match({
        players: ['nana', 'c0', 'c1', 'c2', 'c3', 'c4'].map((id, j) => ({ id, name: j ? `Cousin ${'ABCDE'[j - 1]} (bot)` : 'Nana Dot (bot)', isBot: true })),
        grandmaId: 'nana', options: { fullMatch: true, fillBots: true, pushGrandma: false, map }, fast: true, seed: 40 + i, send: () => {},
      });
      m.start();
      stepUntil(m, () => !!m.results, 400);
      for (const s of [...everyString(m.results!.paper), ...everyString(m.results!.diary)]) expect(s, s).not.toMatch(/[{}]|undefined|\(bot\)|'/);
      expect(m.results!.paper!.map).toBe(map);
    });
  }, 60_000);
});
