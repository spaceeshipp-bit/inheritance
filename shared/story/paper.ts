// The front page of the local paper, the evening the will was read. Every
// story on it happened in this match; how it is told comes off a seed, so the
// whole room reads the same page and no two matches read alike. The house
// decides the paper: the Harrowgate Mourning Post, the Sunny Pines Recliner,
// the Daily Remains or The Listing Times.
//
// Players' names and typed lines go in as plain text, cleaned and capped; the
// client draws them on a canvas and never as markup.
import { DUMBWAITER } from '../constants.js';
import { EMOTES } from '../emotes.js';
import type { FrontPage, LogEvent, Moment, PaperStory, Woodcut } from '../types.js';
import { adsFor } from './ads.js';
import { COPY, EDITIONS, FOOTERS, HOUSES, EARS, JUDGED, QUOTES, QUOTES_HEARD, QUOTES_MONEY, QUOTES_QUIET, QUOTES_VICTIM, type House, type StoryKind } from './copy.js';
import { gather, guiltyBetween, quoted, rapSheet, type Dossier, type Facts, type StoryInput } from './facts.js';
import { Pen, agree, cap, count, dayOf, list, printed, said, saidFull, times, type Slots } from './words.js';

type Ev<K extends LogEvent['kind']> = Extract<LogEvent, { kind: K }>;

interface Lead {
  kind: StoryKind;
  /** How much it is worth to the paper. */
  w: number;
  /** When it happened (Infinity: at the reading). */
  t: number;
  a: string | null;
  v: string | null;
  /** Nana could tell who it was (null: look it up in their crimes). */
  seen: boolean | null;
  picture: Woodcut;
  slots: Slots;
}

const PICTURED = new Set<string>(['vase', 'bust', 'clock', 'urn', 'portrait', 'teapot']);
const heirloomCut = (x: string): Woodcut => (PICTURED.has(x) ? (x as Woodcut) : 'vase');
/** Stories about who got what: one of them is always on the page. */
const OUTCOMES = new Set<StoryKind>(['crook', 'saint', 'landslide', 'narrow', 'heir', 'tie', 'level']);
/** ...unless it is only that somebody did: the table says so anyway. */
const PLAIN: StoryKind = 'heir';

/** Stories where the paper asks about the money, not about the bruises. */
const MONEY = new Set<StoryKind>([...OUTCOMES, 'nothing-left', 'bigcut', 'promise', 'wrongvote', 'fooled', 'sharp', 'usurper', 'nap', 'mourner']);

/** What a moment is worth as news, if the log still has what it needs. */
function fromMoment(f: Facts, m: Moment): Omit<Lead, 't' | 'a' | 'v'> | null {
  const evs = f.input.events;
  const at = <K extends LogEvent['kind']>(kind: K, ok: (e: Ev<K>) => boolean = () => true): Ev<K> | undefined =>
    evs.find((e): e is Ev<K> => e.kind === kind && e.t === m.t && ok(e as Ev<K>));
  const story = (kind: StoryKind, w: number, picture: Woodcut, slots: Slots = {}, seen: boolean | null = null) => ({ kind, w, picture, slots, seen });
  switch (m.kind) {
    case 'overboard': return m.victim ? story('overboard', 11.6, 'lifebelt') : story('swim', 8, 'lifebelt');
    case 'buried': {
      const e = at('buried', (x) => x.victim === (m.victim ?? m.actor));
      return e ? story(m.victim ? 'buried' : 'fellin', m.victim ? 10 : 8.6, 'coffin', { coffin: e.coffin, coffinCap: cap(e.coffin) }) : null;
    }
    case 'tumble': return story(at('tumble', (x) => x.victim === m.victim)?.stairs === false ? 'banister' : 'stairs', 10.6, 'stairs');
    case 'framed': {
      const p = [...evs].reverse().find((e): e is Ev<'plant'> => e.kind === 'plant' && e.by === m.actor && e.owner === m.victim && e.t <= m.t);
      if (!p) return null;
      const x = f.thing(p.item);
      return story('framed', 8.4, 'exhibit', { x, ...agree(x), vwas: 'was' });
    }
    case 'love-you-nana': return story('loveyou', 8.6, 'push', {}, false);
    case 'graveside': case 'behind-her-back': case 'cheek': {
      const r = at('rude', (x) => x.by === m.actor);
      const c = f.by.get(m.actor)?.crimes.find((x) => x.t === m.t);
      const act = r ? EMOTES[r.emote].did : c ? rapSheet(f, [c]) : '';
      if (!act) return null;
      return m.kind === 'graveside' ? story('grave', 8.6, 'nana', { act }, true) : m.kind === 'cheek' ? story('cheek', 6.6, 'eye', { act }, true) : story('behind', 7.7, 'nana', { act }, false);
    }
    case 'mourner': return story('mourner', 7.8, 'tears');
    case 'catapult': {
      const e = at('catapult', (x) => x.by === m.actor);
      return e ? story('catapult', 10.2, 'cat', { x: f.thing(e.heirloom) }) : null;
    }
    case 'favourite-broken': {
      const e = at('break', (x) => x.favourite);
      return e?.by ? story('favourite', 7.6, heirloomCut(f.thing(e.heirloom)), { x: f.thing(e.heirloom) }, e.seen) : null;
    }
    case 'grandpa': return m.victim ? story('ash-pushed', 10, 'footprints') : story('ash', 7.4, 'footprints');
    case 'thunder': {
      const e = at('break', (x) => x.by === m.actor);
      return e ? story('thunder', 8.2, heirloomCut(f.thing(e.heirloom)), { x: f.thing(e.heirloom) }, false) : null;
    }
    case 'tannoy': {
      const e = at('tannoy', (x) => x.by === m.actor);
      return e ? story('tannoy', 8.8, 'tannoy', { text: saidFull(quoted(e.text, 110)), short: quoted(e.text, 200).length <= 60 ? quoted(e.text, 60) : '' }) : null;
    }
    case 'big-cut': {
      const k = /by (\d+) points/.exec(m.text)?.[1];
      return k ? story('bigcut', 7.2, 'scissors', { k }) : null;
    }
    case 'caught-red-handed': {
      const c = f.by.get(m.actor)?.crimes.find((x) => x.t === m.t);
      return c ? story('caught', 6.8, 'eye', { act: rapSheet(f, [c]) }, true) : null;
    }
    case 'promise': return null; // told once, below, with everybody she promised it to
    case 'dumbwaiter': {
      // Cut short by the end of the visit, nobody came out and there was no gravy: no story.
      const e = at('dumbwaiter', (x) => x.victim === (m.victim ?? m.actor));
      if (e?.out === undefined) return null;
      return story(!m.victim ? 'served-self' : m.actor === f.input.grandma ? 'sent-back' : 'served', m.victim ? 9.4 : 8.6, 'dumbwaiter', { hatch: e.hatch });
    }
  }
}

/** Every story this match gave the paper. */
function stories(f: Facts, pen: Pen): Lead[] {
  const inp = f.input, evs = inp.events, out: Lead[] = [];
  const add = (kind: StoryKind, w: number, picture: Woodcut, o: Partial<Lead> = {}): void => { out.push({ kind, w, t: Infinity, a: null, v: null, seen: null, picture, slots: {}, ...o }); };
  const told = new Set<string>();
  for (const m of inp.moments) {
    const s = fromMoment(f, m);
    if (!s) continue;
    // One break can be three moments (the cat, the thunder, her favourite): one story, the best of them.
    if (['catapult', 'thunder', 'favourite'].includes(s.kind)) {
      const best = out.findIndex((o) => o.t === m.t && ['catapult', 'thunder', 'favourite'].includes(o.kind));
      if (best >= 0) { if (s.w > out[best].w) out[best] = { ...s, t: m.t, a: m.actor, v: m.victim ?? null }; continue; }
    }
    // The same two people doing the same thing again is not news.
    const key = `${s.kind}:${m.actor}:${m.victim ?? ''}`;
    if (told.has(key)) continue;
    told.add(key);
    out.push({ ...s, t: m.t, a: m.actor, v: m.victim ?? null });
  }
  const promised = f.cousins.filter((c) => c.promised.length);
  if (promised.length > 1) add('promise', 9.7, 'secret', { slots: { kc: count(promised.length), also: list(promised.map((c) => c.name)) } });
  const heard = evs.filter((e): e is Ev<'heard'> => e.kind === 'heard');
  if (heard.length) {
    const h = pen.one(heard);
    add('misheard', 7, 'nana', { a: h.by, slots: { said: saidFull(h.said), heard: saidFull(h.heard), heardS: said(h.heard) } });
  }
  if (f.usurper) add('usurper', 9.3, 'nana', { slots: { b: f.nm(f.usurper) } });
  const napper = f.cousins.find((c) => c.naps.length);
  if (napper) add('nap', napper.naps[napper.naps.length - 1].up ? 6.2 : 7.6, 'sleeper', { a: napper.id });
  const lie = evs.find((e): e is Ev<'tattle'> => e.kind === 'tattle' && f.by.has(e.accused) && !guiltyBetween(f.by.get(e.accused), e.t - 30, e.t));
  if (lie) add('lie', 6.4, 'exhibit', { t: lie.t, a: lie.by, v: lie.accused });
  const broken = [...new Set(evs.filter((e): e is Ev<'break'> => e.kind === 'break').map((e) => f.thing(e.heirloom)))];
  if (broken.length >= 3 && broken.length < 6) add('spree', 6.6 + broken.length * 0.3, heirloomCut(broken[0]), { slots: { k: count(broken.length), kcap: cap(count(broken.length)), left: count(6 - broken.length), things: list(broken.map((b) => `the ${b}`)) } });
  // Who got what, and whether they should have.
  const max = Math.max(0, ...f.cousins.map((c) => c.share));
  const top = f.cousins.filter((c) => c.share === max);
  const crimes = (c: Dossier): number => inp.sabotage[c.id] ?? 0;
  const worst = Math.max(0, ...f.cousins.map(crimes));
  if (top.length === 1) {
    const h = top[0], slots = { s: h.share, did: rapSheet(f, h.crimes) };
    if (worst > 0 && crimes(h) === worst && slots.did) add('crook', 7.4, 'crown', { a: h.id, slots });
    else if (crimes(h) === 0 && worst > 0) add('saint', 6.8, 'crown', { a: h.id, slots });
    else {
      const next = f.cousins.filter((c) => c !== h).sort((x, y) => y.share - x.share)[0];
      const gap = next ? h.share - next.share : h.share;
      if (h.share >= 50) add('landslide', 7.4, 'crown', { a: h.id, slots });
      else if (next && gap <= 3) add('narrow', 6.4, 'crown', { a: h.id, slots: { ...slots, gap, second: next.name } });
      else add('heir', 6.6, 'crown', { a: h.id, slots });
    }
  } else if (top.length > 1) {
    add(top.length === f.cousins.length ? 'level' : 'tie', 6.2, 'saw', { slots: { s: max, heirs: list(top.map((c) => c.name)) } });
  }
  const broke = f.cousins.find((c) => c.share === 0);
  if (broke) add('nothing-left', 6.7, 'scissors', { v: broke.id });
  const real = f.cousins.filter((c) => worst > 0 && crimes(c) === worst);
  if (inp.votedWorst && f.by.has(inp.votedWorst) && real.length === 1 && real[0].id !== inp.votedWorst) add('wrongvote', 6.9, 'exhibit', { a: real[0].id, v: inp.votedWorst, slots: { did: rapSheet(f, real[0].crimes) } });
  if (worst > 0 && inp.grandmaScore <= 30) add('fooled', 7.1, 'nana', { slots: { score: inp.grandmaScore } });
  if (worst > 0 && inp.grandmaScore >= 78) add('sharp', 7.2, 'eye', { slots: { score: inp.grandmaScore } });
  if (worst === 0) add('quiet', out.some((s) => Number.isFinite(s.t)) ? 3 : 8, 'tea');
  return out;
}

/** What came of it: whether she saw, and what she did to the two of them in the next minute. All of it from the log. */
function aftermath(f: Facts, s: Lead, pen: Pen): string {
  if (!Number.isFinite(s.t)) return '';
  const moved = (id: string | null): number => (f.by.get(id ?? '')?.will ?? []).filter((w) => w.t > s.t && w.t - s.t < 60 && w.via !== 'takeover').reduce((n, w) => n + w.moved, 0);
  const a = s.a && f.by.has(s.a) ? s.a : null, v = s.v && f.by.has(s.v) ? s.v : null;
  const ma = moved(a), mv = moved(v);
  const seen = s.seen ?? !!f.by.get(a ?? '')?.crimes.some((c) => c.seen && s.t - c.t >= 0 && s.t - c.t < 4);
  const slots: Slots = { nana: f.nana, a: a ? f.nm(a) : '', v: v ? f.nm(v) : '', k: Math.abs(ma), j: Math.abs(mv) };
  // Gravy: what she made of whoever came back in it, if she met them.
  const eater = s.kind === 'served-self' ? a : s.kind === 'served' || s.kind === 'sent-back' ? v : null;
  if (eater) {
    const met = f.by.get(eater)?.served.find((e) => e.t === s.t)?.sawGravy;
    const v = f.nm(eater);
    if (met !== undefined) {
      const cut = -(f.by.get(eater)?.will ?? []).filter((w) => w.t >= met && w.t - met < DUMBWAITER.gravy && w.via === 'tut').reduce((n, w) => n + w.moved, 0);
      return cut > 0
        ? pen.line(['{nana} met {v} coming back in gravy, asked nothing, and took {j}%.', 'It cost {v} {j}% as well. {nana} says nobody innocent has ever looked like that.', '{nana} looked at {v}, and at the carpet, and took {j}% for the carpet.'], { ...slots, v, j: cut })
        : pen.line(['{nana} watched {v} come back brown, and asked if there was any left.', '{nana} saw {v} drip past, and has sent for a cloth and a solicitor.', '{nana} passed {v} afterwards, said it was a lovely colour on them, and went the long way round.', '{nana} saw {v} come in brown and dripping, and has asked for the good chairs to be moved.'], { ...slots, v });
    }
    // Her own cane did it: there is nothing to be said about whether she noticed.
    if (s.kind !== 'served') return '';
  }
  if (s.kind === 'mourner' || s.kind === 'tannoy' || s.kind === 'swim' || s.kind === 'fellin' || s.kind === 'ash' || s.kind === 'lie') {
    if (a && ma > 0) return pen.line(['{a} was up {k}% within the minute.', 'It was worth {k}% to {a}.'], slots);
    if (s.kind === 'lie' && mv < 0) return pen.line(['It cost {v} {j}%.', '{v} was {j}% poorer within the minute.'], slots);
    return '';
  }
  if (s.kind === 'framed') return pen.line(mv < 0 ? ['It cost {v} {j}%. {a} has offered to look after it.', '{nana} took {j}% off {v} there and then. {a} said it was a shame.'] : ['{v} denies everything, which {nana} says is exactly what she would expect.', '{nana} is very pleased with it, and may take up another.'], slots);
  if (v && !seen && mv < 0) return pen.line(['{nana}, who saw none of it, then took {j}% off {v}.', 'Within the minute {nana} had docked {v} {j}%, on principle.'], slots);
  if (a && !seen && ma > 0) return pen.line(['{nana}, who saw none of it, then gave {a} another {k}%.', 'Within the minute {nana} had put {a} up {k}%, for being good.'], slots);
  if (a && seen && ma < 0) return pen.line(['{nana} was looking straight at it for once, and docked {a} {k}%.', 'It cost {a} {k}%, on the spot.'], slots);
  if (a && !seen && ma < 0) return pen.line(['{nana} did not see it, but took {k}% off {a} anyway, on general grounds.', 'It cost {a} {k}%, though {nana} could not have told you what for.'], slots);
  if (a && seen) return pen.line(['{nana} saw it, and has not mentioned it, which is worse.', '{nana} saw it happen. She is waiting for {a} to bring it up.'], slots);
  if (a && v) return pen.line(['{nana} was facing the other way.', '{nana} noticed nothing, and said how nice it was to see them playing.', 'No charges will be brought. {v} has been offered a biscuit.', '{nana} thought she heard something, and asked if it was lunch.'], slots);
  return '';
}

const LIVES: Record<string, readonly string[]> = {
  teapot: ['Poured for four generations and never once dripped on purpose.', 'It is survived by its lid, and by a ring on the sideboard.', 'Short, and stout, and spoken of ever after in the past tense.', 'It saw us through two wars and a christening. It did not see that coming.'],
  vase: ['Held the flowers at weddings, and its tongue at Christmas.', 'Said by the family to be Ming, and by the valuer to be a vase.', 'It was empty inside, but so attractive. It fitted in here.', 'It had a crack in it since 1911, and was not told.'],
  clock: ['Right twice a day, and never boasted.', 'Kept the family\'s time, and was the only one who did.', 'It struck twelve at noon, and the hearthrug at ten past three.', 'It had been a little fast all its life. So was the end.'],
  urn: ['It had one job, which was Grandpa. Grandpa is out.', 'It is survived by its contents, who are everywhere.', 'It held Grandpa for eleven years, which is longer than Grandma could.', 'A quiet home, with one occupant. He is looking for somewhere else.'],
  bust: ['Nobody knew whose head it was. It never let on.', 'It looked down on three generations, with reason.', 'A Roman, or an uncle. It kept its nose until today.', 'It never said a word against anybody. It had its lips pressed together a great deal.'],
  portrait: ['Its eyes followed you round the room. They no longer agree on which way.', 'A good likeness of somebody. It hung well, and fell better.', 'It hid the damp for sixty years. The damp is said to be moved.', 'Great-Aunt Hester, in oils. She has now been let down by everybody.'],
};

/** An obituary: never of a person. */
function obituary(f: Facts, pen: Pen, taken: ReadonlySet<string>): FrontPage['obituary'] {
  const breaks = f.input.events.filter((e): e is Ev<'break'> => e.kind === 'break');
  const fresh = breaks.filter((e) => !taken.has(f.thing(e.heirloom)));
  const b = fresh.find((e) => e.favourite) ?? fresh[0] ?? breaks[0];
  const poor = f.cousins.find((c) => c.share === 0) ?? f.by.get(f.input.votedWorst ?? '');
  if (b && (!poor || pen.roll() < 0.7)) {
    const x = f.thing(b.heirloom), by = b.by ? f.nm(b.by) : '';
    const cat = f.input.events.some((e) => e.kind === 'catapult' && e.heirloom === b.heirloom);
    const how = cat ? 'by cat' : b.thunder ? 'during thunder' : pen.one(['at home', 'in mid-air', 'on the floor', 'surrounded by family', 'after a short flight', 'and then in all directions']);
    const end = pen.line([...(by ? ['No flowers. {by} has done enough.', 'No flowers, and no {by}.', '{by} was with it at the end, and just before.'] : []), 'Donations of glue, please.', 'Private service, with dustpan.', 'Family only. It was family that did it.', 'The service will be held in several places.'], { by });
    return { name: `The ${cap(x)}`, text: `Suddenly, ${how}. ${pen.line(LIVES[x] ?? ['Much admired, chiefly by valuers.'])} ${b.favourite ? 'It was her favourite. ' : ''}${end}` };
  }
  if (poor) {
    const v = { n: poor.name, nana: f.nana };
    return poor.share === 0
      ? { name: `The Prospects of ${poor.name}`, text: pen.line(['Peacefully, on parchment, after a short afternoon. They were great, and then they were not. No flowers: {n} cannot afford the vase.', 'Cut short by {nana}. They leave {n}. {n} leaves by the side door.'], v) }
      : { name: `The Good Name of ${poor.name}`, text: pen.line(['Put to the vote, and lost. It had been in the family for years and was hardly ever used. {n} is bearing up, and looking for another.', 'Taken from us by a show of hands. It is survived by {n}, who will have to manage without.'], v) };
  }
  return { name: f.nana, text: pen.line(['Not dead. We apologise for the space, which was booked in good faith. The family has asked for its deposit back.', 'Still with us. The notice was sent in early, by several hands. She has corrected the spelling and kept the cutting.']) };
}

/** One line each for what did not fit above, and then the figures. Three lines. */
function brief(f: Facts, pen: Pen, used: readonly Lead[], all: readonly Lead[]): string[] {
  const out: string[] = [];
  const add = (l: string): void => { if (l && out.length < 3 && !out.includes(cap(l))) out.push(cap(l)); };
  const kinds = new Set<StoryKind>();
  for (const s of all) {
    if (used.some((u) => u === s || (u.kind === s.kind && u.v === s.v)) || kinds.has(s.kind) || kinds.size >= 2) continue;
    const l = pen.line(COPY[s.kind].brief ?? [], { a: s.a ? f.nm(s.a) : '', v: s.v ? f.nm(s.v) : '', nana: f.nana, ...s.slots });
    if (l) { add(l); kinds.add(s.kind); }
  }
  const evs = f.input.events;
  const n = (k: LogEvent['kind']): number => evs.reduce((x, e) => x + (e.kind === k ? 1 : 0), 0);
  const shoves = n('shove'), sweet = n('compliment'), thefts = n('steal');
  const seen = evs.filter((e) => e.kind === 'shove' && e.seen).length;
  const stats: string[] = [];
  if (shoves > 1) stats.push(pen.line(['Shoves: {k}. Seen by {nana}: {j}. Described as hugs: {k}.', '{K} shoves were recorded. {nana} saw {j}. The rest were “the floor”.', 'Falls blamed on carpet: {k}. Carpet cleared of: {k}.', 'There were {k} shoves in all, of which {j} took place where {nana} could see. Practice is telling.'], { nana: f.nana, k: count(shoves), K: cap(count(shoves)), j: seen ? count(seen) : 'none' }));
  if (sweet > 1) stats.push(pen.line(['{nana} was told she was loved {k}, a record for a day with a solicitor in it.', 'Kind words said to {nana}: {j}. Kind words said to anybody else: none.', '{nana} was paid {j} compliments. She has asked what they want for them.'], { nana: f.nana, k: times(sweet), j: count(sweet) }));
  if (thefts > 1) stats.push(pen.line(['{K} belongings changed hands without a word. Their owners have several.'], { K: cap(count(thefts)) }));
  const nobody = f.cousins.find((c) => !c.crimes.length && !c.shoved.length && !c.naps.length && !c.served.length);
  if (nobody) stats.push(pen.line(['Nothing happened to {n}, and {n} did nothing. {n} is available for interview.'], { n: nobody.name }));
  // One figure, whichever comes up, then the fillers in order.
  if (stats.length) add(stats[pen.int(0, stats.length - 1)]);
  for (const l of [...stats, pen.line(['Mittens is well, and is not named in the will. She has asked to see it.', 'Mittens remains at large.']), pen.line(['Tea was served throughout.', 'The sherry is finished.']), pen.line(['No refunds.', 'Coats may be collected from the hall.'])]) add(l);
  return out;
}

function gets(H: House, sorted: readonly Dossier[]): Map<string, string> {
  const used = new Set<string>(), out = new Map<string, string>();
  for (const d of sorted) {
    const at = Math.max(0, H.gets.findIndex(([least]) => d.share >= least));
    // Two cousins in the same bracket get different things; with a bracket used up, the next one down.
    let g = '';
    for (let i = at; i < H.gets.length && !g; i++) if (d.share > 0 ? H.gets[i][0] > 0 : true) g = H.gets[i][1].find((o) => !used.has(o)) ?? '';
    g ||= H.gets[at][1][0];
    used.add(g);
    out.set(d.id, g);
  }
  return out;
}

/** The best three stories: no two of a kind, no one person twice while there is anybody else, and one that says who inherited, if there is anything to be said about it. */
function choose(ranked: readonly Lead[]): Lead[] {
  const top: Lead[] = [];
  const inIt = (s: Lead): string[] => [s.a, s.v].filter((x): x is string => !!x);
  // First nobody in two stories, then nobody behind two, then whatever there is.
  const rules: ((s: Lead) => boolean)[] = [
    (s) => !top.some((x) => inIt(x).some((id) => inIt(s).includes(id))), (s) => !s.a || !top.some((x) => x.a === s.a), () => true,
  ];
  for (const ok of rules) {
    for (const s of ranked) {
      if (top.length >= 3) break;
      if (top.some((x) => x.kind === s.kind) || (OUTCOMES.has(s.kind) && top.some((x) => OUTCOMES.has(x.kind)))) continue;
      if (ok(s)) top.push(s);
    }
  }
  // Best first, whichever rule let it in.
  top.sort((x, y) => ranked.indexOf(x) - ranked.indexOf(y));
  const end = ranked.find((s) => OUTCOMES.has(s.kind) && s.kind !== PLAIN);
  if (end && !top.some((s) => OUTCOMES.has(s.kind))) {
    if (top.length >= 3) top.pop();
    top.push(end);
  }
  return top;
}

/** Write the page. */
export function writeFrontPage(input: StoryInput): FrontPage {
  const f = gather(input);
  const pen = new Pen(input.seed ^ 0x9e42b1);
  const H = HOUSES[input.map] ?? HOUSES.manor;
  const day = dayOf(input.seed);
  // The dice reorder stories of about the same worth.
  const ranked = stories(f, pen).map((s) => ({ s, w: s.w + pen.roll() * 3 })).sort((x, y) => y.w - x.w).map((x) => x.s);
  const top = choose(ranked);
  const level = f.cousins.length > 1 && f.cousins.every((c) => c.share === f.cousins[0].share);
  const slotsOf = (s: Lead): Slots => ({ day, nana: f.nana, a: s.a ? f.nm(s.a) : '', v: s.v ? f.nm(s.v) : '', ...s.slots });
  // Who the paper asks depends on what it is asking about: a crime, or the money.
  const quote = (s: Lead): string => {
    if (s.kind === 'quiet') return pen.line(QUOTES_QUIET, slotsOf(s));
    if (s.kind === 'misheard') return pen.line(QUOTES_HEARD, slotsOf(s));
    if (MONEY.has(s.kind)) {
      // Nobody has won or lost anything when they all got the same.
      const lines = (pen.roll() < 0.4 ? H.money : QUOTES_MONEY).filter((l) => !level || !/winner|loser|much of it/.test(l));
      return pen.line(lines, slotsOf(s));
    }
    return pen.line(pen.roll() < 0.4 ? H.quotes : s.v && s.a ? [...QUOTES, ...QUOTES_VICTIM, ...QUOTES_VICTIM] : QUOTES, slotsOf(s));
  };
  const write = (s: Lead, full: boolean): PaperStory => {
    const v = slotsOf(s), c = COPY[s.kind];
    const headline = cap(pen.line(c.headlines, v));
    const after = cap(aftermath(f, s, pen));
    const open = cap(pen.line(c.opens, v));
    // A short story gets somebody's opinion of it as well.
    const paras = [open, after, full || !after || open.length + after.length < 190 ? cap(quote(s)) : ''];
    if (full && !after) paras.push(cap(quote(s)));
    return { headline, paras: paras.filter(Boolean) };
  };
  const lead = top[0];
  const v = slotsOf(lead);
  const leadStory = write(lead, true);
  const sorted = f.cousins.map((c, i) => ({ c, i })).sort((x, y) => y.c.share - x.c.share || x.i - y.i).map((x) => x.c);
  const max = sorted.length ? sorted[0].share : 0;
  const heir = sorted.filter((c) => c.share === max);
  const h = heir.length === 1 ? heir[0].name : '';
  const things = new Set(top.map((s) => String(s.slots.x ?? '')).filter(Boolean));
  const got = gets(H, sorted);
  const score = input.grandmaScore;
  return printed({
    map: input.map,
    title: H.title,
    motto: pen.line(H.mottoes),
    dateline: [`No. ${(1000 + (input.seed % 8999)).toLocaleString('en-GB')}`, `${day}, after the reading`, pen.one(EDITIONS), `Price: ${pen.one(H.price)}`],
    ears: [
      `WEATHER\n${input.events.some((x) => x.kind === 'break' && x.thunder) ? pen.line(['Thunder. Conveniently timed.', 'Thunder, and what sounded like china.', 'Storm. One clap in three was glass.', ...H.weather]) : pen.line(H.weather)}`,
      pen.line(EARS, { h, nana: f.nana }),
    ],
    lead: { ...leadStory, deck: cap(pen.line(COPY[lead.kind].decks, v)), picture: lead.picture, caption: cap(pen.line(COPY[lead.kind].captions, v)) },
    stories: top.slice(1).map((s) => write(s, false)),
    obituary: obituary(f, pen, things),
    standings: sorted.map((d) => ({ id: d.id, name: d.name, share: d.share, crimes: input.sabotage[d.id] ?? 0, votes: input.votes[d.id] ?? 0, gets: got.get(d.id) ?? '' })),
    judgement: Object.values(input.sabotage).every((n) => !n) ? pen.line(['{nana} had nobody to judge, and has taken it badly.', 'Nobody did anything wrong. {nana} is keeping an open mind.'], { nana: f.nana }) : `${f.nana} scored ${score} out of 100: ${pen.line(score >= 75 ? JUDGED.well : score >= 55 ? JUDGED.fairly : score >= 45 ? JUDGED.hardly : JUDGED.badly)}`,
    brief: brief(f, pen, top, ranked),
    ads: adsFor(f, pen, 4),
    footer: pen.line(FOOTERS, { heir: h }),
  });
}
