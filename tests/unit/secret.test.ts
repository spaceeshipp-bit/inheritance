// Our Little Secret: Nana, finger to her lips, tells a cousin it is all going
// to them, and then tells another. Only the one she is whispering to gets the
// words; the rest see the whisper and draw their own conclusions; the number
// of sole heirs she made comes out at the reading, and in the paper.
import { describe, expect, it } from 'vitest';
import { BOTS, SECRET } from '../../shared/constants.js';
import { EMOTES } from '../../shared/emotes.js';
import { writeDiary } from '../../shared/story/diary.js';
import { writeFrontPage } from '../../shared/story/paper.js';
import type { StoryInput } from '../../shared/story/facts.js';
import type { LogEvent } from '../../shared/types.js';
import { EventLog } from '../../server/log.js';
import type { Match } from '../../server/match.js';
import { makeMatch, stepUntil, toVisit } from './helpers.js';
import { humanMatch, place, tick, yawTo } from './scenario.js';

type Box = ReturnType<typeof humanMatch>['box'];
/** Nana whispers to `id`, stood `d` m in front of her; the others keep their distance. */
function whisper(m: Match, id: string, d = 1.5): void {
  for (const o of ['a', 'b', 'c', 'd']) if (o !== id && m.chars.has(o)) place(m, o, 1 + 'abcd'.indexOf(o), 4.5, 0);
  place(m, 'g', -5, 1.6, yawTo(-5, 1.6, -5 + d, 1.6));
  place(m, id, -5 + d, 1.6, yawTo(-5 + d, 1.6, -5, 1.6));
  m.chars.get('g')!.emote = null;
  m.chars.get('g')!.emoteCd = 0;
  m.handleEmote('g', 'our-secret');
  tick(m, 25);
}
const promises = (box: Box, id: string) => box.events(id, 'promise') as unknown as { again: boolean }[];
const toasts = (box: Box, id: string) => (box.events(id, 'toast') as unknown as { text: string }[]).map((t) => t.text);

describe('Our Little Secret', () => {
  it('only the cousin she whispers to gets the words; the rest see a finger to her lips', () => {
    const { m, box } = humanMatch();
    box.clear();
    whisper(m, 'a');
    expect(promises(box, 'a')).toEqual([expect.objectContaining({ again: false })]);
    for (const id of ['b', 'c', 'd']) {
      expect(promises(box, id)).toEqual([]);
      const got = box.of(id).filter((x) => x.t !== 'snap');
      expect(JSON.stringify(got)).not.toMatch(/promise|secret|heir/i);
      const snap = box.of(id).filter((x) => x.t === 'snap').some((x) => x.t === 'snap' && x.chars.some((c) => c.id === 'g' && c.emote === 'our-secret'));
      expect(snap).toBe(true);
    }
    expect(m.log.events.filter((e) => e.kind === 'promise')).toEqual([expect.objectContaining({ to: 'a' })]);
    // The will is not touched: her word is worth what she makes it worth.
    expect(m.log.count('will')).toBe(0);
  });

  it('from too far away nobody is promised anything, and she is told so', () => {
    const { m, box } = humanMatch();
    whisper(m, 'a', SECRET.range + 1);
    expect(promises(box, 'a')).toEqual([]);
    expect(m.log.count('promise')).toBe(0);
    expect(toasts(box, 'g').some((t) => /Closer, dear/.test(t))).toBe(true);
  });

  it('somebody she cannot make out is promised nothing, and she is not told who it was', () => {
    const { m, box } = humanMatch();
    m.chars.get('g')!.specsOff = true;
    m.dark = true; // by candlelight: a shape at 2.3 m
    box.clear();
    whisper(m, 'a', 2.3);
    expect(m.perceive(m.chars.get('a')!.body.pos).identifiable).toBe(false);
    expect(promises(box, 'a')).toEqual([]);
    expect(toasts(box, 'g')).toContain('Who is that? You cannot leave everything to a smudge.');
    for (const id of ['a', 'g']) expect(m.log.count('promise'), id).toBe(0);
    // Nor when they are merely too far off to hear.
    whisper(m, 'b', 4);
    expect(toasts(box, 'g').some((t) => /\b[AB]\b/.test(t))).toBe(false);
  });

  it('a second sole heir is a moment, told to her and to nobody else before the reading', () => {
    const { m, box } = humanMatch();
    whisper(m, 'a'); whisper(m, 'a'); whisper(m, 'b'); whisper(m, 'c');
    expect(promises(box, 'a').map((p) => p.again)).toEqual([false, true]);
    expect(m.log.count('promise')).toBe(3); // the same cousin twice is still one promise
    const mine = m.log.moments.filter((x) => x.kind === 'promise');
    expect(mine.map((x) => x.text)).toEqual(['Nana promised B the lot. She had already promised it to A.', 'Nana promised C the lot. She had already promised it to 2 of the others.']);
    expect(mine.every((x) => x.actor === 'g')).toBe(true);
    const moments = (id: string) => (box.events(id, 'moment') as unknown as { moment: { kind: string } }[]).filter((x) => x.moment.kind === 'promise');
    expect(moments('g')).toHaveLength(2);
    for (const id of ['a', 'b', 'c', 'd']) expect(moments(id)).toEqual([]);
    stepUntil(m, () => m.phase === 'reading', 90);
    expect(m.reading?.moments.filter((x) => x.kind === 'promise')).toHaveLength(2);
  });

  it('is hers alone to make', () => {
    const { m } = humanMatch();
    m.handleEmote('a', 'our-secret');
    expect(m.chars.get('a')!.emote).toBeNull();
    expect(EMOTES['our-secret'].who).toBe('grandma');
  });

  it('comes out in the end: in her diary, and across the front page', () => {
    const log = new EventLog((id) => ({ a: 'Agatha', b: 'Barnaby', c: 'Clementine' })[id] ?? id);
    log.nana = 'g';
    for (const e of [{ t: 5, kind: 'promise', to: 'a' }, { t: 50, kind: 'promise', to: 'c' }] as LogEvent[]) log.add(e);
    const i: StoryInput = {
      seed: 1, map: 'manor', events: log.events, moments: log.moments, cousins: ['a', 'b', 'c'], grandma: 'g', name: (id) => ({ a: 'Agatha', b: 'Barnaby', c: 'Clementine', g: 'Nana Dot' })[id] ?? id,
      shares: { a: 20, b: 50, c: 30 }, sabotage: {}, votes: {}, votedWorst: null, grandmaScore: 50,
    };
    for (let seed = 0; seed < 25; seed++) {
      const d = writeDiary({ ...i, seed }), p = writeFrontPage({ ...i, seed });
      expect(d.entries.some((e) => /all going to them|my favourite/.test(e.belief) && /Agatha|Clementine/.test(e.truth))).toBe(true);
      const all = [p.lead, ...p.stories].map((s) => `${s.headline} ${s.paras.join(' ')}`).join(' ');
      expect(all).toMatch(/Agatha and Clementine/);
    }
  });
});

describe('what bots make of it', () => {
  it('one who is promised it all behaves, for a while; one who sees the whisper go elsewhere bears a grudge', () => {
    const { m } = makeMatch({ humans: ['g', 'a'], bots: ['x', 'y', 'z'], grandmaId: 'g', options: { map: 'manor' }, fast: false, seed: 9 });
    toVisit(m);
    type Inside = { nextSabotageAt: number; grudges: string[]; nextLookAt: number; task: unknown };
    const bot = (id: string): Inside => m.bots.get(id) as unknown as Inside;
    for (const id of ['x', 'y', 'z']) bot(id).nextSabotageAt = 0;
    const set = (): void => {
      place(m, 'g', -5, 1.6, yawTo(-5, 1.6, -3.5, 1.6)); place(m, 'x', -3.5, 1.6, Math.PI / 2); place(m, 'y', -3, 4.5, 0); place(m, 'z', 12, -8, 0); place(m, 'a', 5, 4.5, 0);
    };
    set();
    m.handleEmote('g', 'our-secret');
    for (let i = 0; i < 25; i++) { set(); tick(m); }
    expect(bot('x').nextSabotageAt).toBeGreaterThanOrEqual(m.time + BOTS.secret.loyal - 2);
    expect(bot('x').grudges).not.toContain('x');
    expect(bot('y').grudges).toContain('x'); // it saw
    expect(bot('z').grudges).not.toContain('x'); // it was nowhere near
    expect(bot('y').nextSabotageAt).toBeLessThan(m.time + BOTS.secret.loyal - 5); // nobody has promised it anything
  });

  it('the bot Nana makes a promise or two in most visits, and tells more than one of them in some', () => {
    let told = 0, several = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const { m } = makeMatch({ bots: ['n', 'p', 'q', 'r', 's', 't'], grandmaId: 'n', fast: false, seed });
      m.start();
      stepUntil(m, () => m.phase === 'reading', 300);
      const n = m.log.count('promise');
      expect(n).toBeLessThanOrEqual(5);
      told += Number(n > 0); several += Number(n > 1);
    }
    expect(told).toBeGreaterThanOrEqual(4);
    expect(several).toBeGreaterThanOrEqual(1);
  }, 60_000);
});
