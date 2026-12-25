// Room Service (the manor's dumbwaiter): a cousin knocked flying into a hatch
// goes down in it for DUMBWAITER.ride seconds, able only to ring, and is tipped
// out in the scullery covered in gravy, which drips. Nana knows what she hears
// and what she sees, and never who is inside.
import { describe, expect, it } from 'vitest';
import { ASH, DUMBWAITER, STORM } from '../../shared/constants.js';
import { MAPS } from '../../shared/map.js';
import type { AshPrint } from '../../shared/protocol.js';
import { flatDist } from '../../shared/senses.js';
import type { LogEvent } from '../../shared/types.js';
import type { Match } from '../../server/match.js';
import { makeMatch, stepUntil, toVisit } from './helpers.js';
import { humanMatch, lastSnap, place, press, tick, yawTo } from './scenario.js';

const NORTH = 0, SOUTH = Math.PI, EAST = -Math.PI / 2;
const DW = MAPS.manor.dumbwaiter!;
const box = (label: string) => MAPS.manor.boxes.find((b) => b.label === label)!;
const hall = box('Dumbwaiter hatch hall'), dining = box('Dumbwaiter hatch dining');
const X = (hall.min.x + hall.max.x) / 2;
type Box = ReturnType<typeof humanMatch>['box'];
type Ride = Extract<LogEvent, { kind: 'dumbwaiter' }>;
const rides = (m: Match): Ride[] => m.log.events.filter((e): e is Ride => e.kind === 'dumbwaiter');
const toasts = (b: Box, id: string): string[] => (b.events(id, 'toast') as unknown as { text: string }[]).map((e) => e.text);

/** `id` goes flying at the hall hatch (or the dining room's), knocked by `by`, and the doors shut. */
function shutIn(m: Match, id: string, by: string | null = 'b', side: 'hall' | 'dining' = 'hall') {
  const c = place(m, id, X, side === 'hall' ? hall.max.z + 0.36 : dining.min.z - 0.36, NORTH);
  c.state = 'ragdoll'; c.ragdollT = 1; c.knockedBy = by; c.knockedAt = m.time;
  tick(m);
  expect(c.riding).toBe(side === 'hall' ? hall.label : dining.label);
  return c;
}
/** ...and is tipped out below. */
function deliver(m: Match, id: string, by: string | null = 'b') {
  const c = shutIn(m, id, by);
  expect(stepUntil(m, () => !c.riding, DUMBWAITER.ride + 0.2)).toBe(true);
  return c;
}
/** Nana out of everybody's way, facing a wall. */
const banish = (m: Match) => place(m, 'g', -27, -13, NORTH);

describe('into the dumbwaiter', () => {
  it('a real shove, from either side, at any angle that carries them there', () => {
    for (const [vx, vz, sx, sz, label] of [
      [X, hall.max.z + 1.2, X, hall.max.z + 2.2, hall.label], [X, dining.min.z - 1.2, X, dining.min.z - 2.2, dining.label],
      [X + 1.2, hall.max.z + 1.5, X + 1.8, hall.max.z + 2.3, hall.label], [X - 0.4, hall.max.z + 0.5, X - 0.5, hall.max.z + 1.5, hall.label],
      [X, hall.max.z + 2.6, X, hall.max.z + 3.6, hall.label],
    ] as const) {
      const { m, box: b } = humanMatch();
      banish(m);
      place(m, 'a', vx, vz, 0);
      place(m, 'b', sx, sz, yawTo(sx, sz, vx, vz));
      tick(m); press(m, 'b', { yaw: yawTo(sx, sz, vx, vz), shove: true });
      expect(stepUntil(m, () => !!m.chars.get('a')!.riding, 1.5), `${vx},${vz}`).toBe(true);
      expect(m.chars.get('a')!.riding).toBe(label);
      expect(rides(m)).toEqual([expect.objectContaining({ by: 'b', victim: 'a', hatch: DW.hatches.find((h) => h.label === label)!.name })]);
      expect(b.events('c', 'dumbwaiter')).toHaveLength(1);
      expect(b.events('c', 'dumbwaiter')[0]).toMatchObject({ id: 'a' });
    }
  });

  it('walking into the hatch, or standing on it, is only curiosity', () => {
    const { m } = humanMatch();
    const a = place(m, 'a', X, hall.max.z + 0.36, NORTH);
    for (let i = 0; i < 10; i++) { press(m, 'a', { move: { x: 0, z: 1 }, yaw: NORTH, run: true }); tick(m); }
    expect(a.riding).toBeNull();
    place(m, 'a', X, (hall.min.z + hall.max.z) / 2 + 0.1, NORTH, hall.max.y);
    tick(m, 5);
    expect(a.riding).toBeNull();
  });

  it('is a moment for whoever did it, and credit runs out as it does with the coffins', () => {
    const { m, box: b } = humanMatch();
    shutIn(m, 'a');
    expect(m.log.moments).toEqual([expect.objectContaining({ kind: 'dumbwaiter', actor: 'b', victim: 'a', text: 'B sent A down in the dumbwaiter, with the gravy.' })]);
    expect(b.events('b', 'moment')).toHaveLength(1);
    for (const id of ['a', 'c', 'g']) expect(b.events(id, 'moment'), id).toHaveLength(0);
    const n = humanMatch().m;
    const c = place(n, 'a', X, hall.max.z + 0.36, NORTH);
    c.state = 'ragdoll'; c.ragdollT = 1; c.knockedBy = 'b'; c.knockedAt = n.time - 5;
    tick(n);
    expect(rides(n)[0].by).toBeNull();
    expect(n.log.moments[0]).toMatchObject({ kind: 'dumbwaiter', actor: 'a', text: 'A fell into the dumbwaiter and went down with the gravy.' });
  });

  it('takes one at a time: a second body bounces off the doors, on either side', () => {
    const { m } = humanMatch();
    shutIn(m, 'a');
    for (const [id, z] of [['c', hall.max.z + 0.36], ['d', dining.min.z - 0.36]] as const) {
      const c = place(m, id, X, z, NORTH);
      c.state = 'ragdoll'; c.ragdollT = 1; c.knockedBy = 'b'; c.knockedAt = m.time;
      tick(m, 3);
      expect(c.riding).toBeNull();
      expect(c.state).toBe('ragdoll');
    }
    expect(rides(m)).toHaveLength(1);
  });

  it('never takes Nana, even shoved, nor anybody asleep', () => {
    const { m } = humanMatch(5, { pushGrandma: true });
    const g = place(m, 'g', X, hall.max.z + 0.36, NORTH);
    g.state = 'ragdoll'; g.ragdollT = 1; g.knockedBy = 'b'; g.knockedAt = m.time;
    tick(m, 5);
    expect(g.riding).toBeNull();
    banish(m);
    const a = place(m, 'a', X, hall.max.z + 0.36, NORTH);
    m.setConnected('a', false);
    tick(m, 5);
    expect(a.riding).toBeNull();
  });

  it('what they were carrying stays behind', () => {
    const { m } = humanMatch();
    const a = m.chars.get('a')!, cup = m.props.get('teacup')!;
    cup.heldBy = 'a'; cup.resting = false; a.holding = 'teacup';
    shutIn(m, 'a');
    expect(a.holding).toBeNull();
    expect(cup.heldBy).toBeNull();
  });

  it('is only in houses that have one, each hatch and the way out where the map says', () => {
    for (const [id, def] of Object.entries(MAPS)) expect(!!def.dumbwaiter, id).toBe(id === 'manor');
    for (const label of [...DW.hatches.map((h) => h.label), DW.outLabel]) expect(MAPS.manor.boxes.some((b) => b.label === label), label).toBe(true);
  });
});

describe('inside', () => {
  it('hidden, still, and good for nothing but ringing', () => {
    const { m, box: b } = humanMatch();
    banish(m);
    const a = shutIn(m, 'a');
    place(m, 'b', X + 1, hall.max.z + 1, 0);
    const at = { ...a.body.pos };
    tick(m, 3);
    expect(lastSnap(b, 'c').chars.find((c) => c.id === 'a')).toMatchObject({ riding: hall.label, state: 'normal' });
    b.clear();
    // A held button is one ring; ringing over and over is held to a rhythm.
    tick(m, 30);
    for (let i = 0; i < 60; i++) { press(m, 'a', { interact: i % 2 === 0, move: { x: 0, z: 1 }, run: true, shove: i % 2 === 0, primary: true, jump: true }); tick(m); }
    const rings = b.events('a', 'ring').length;
    expect(rings).toBeGreaterThanOrEqual(3);
    expect(rings).toBeLessThanOrEqual(Math.ceil(2 / DUMBWAITER.ringGap) + 1);
    expect(b.events('b', 'ring')).toHaveLength(rings); // beside the hatch
    expect(b.events('c', 'ring')).toHaveLength(0); // by the front door, out of earshot
    expect(a.body.pos).toEqual(at);
    expect(m.log.count('shove')).toBe(0);
    m.handleEmote('a', 'moon');
    expect(a.emote).toBeNull();
    m.handleTattle('a', 'b');
    expect(m.log.count('tattle')).toBe(0);
    // Every input was used up all the same, so their own screen does not drift.
    expect(lastSnap(b, 'a').chars.find((c) => c.id === 'a')!.ack).toBeGreaterThan(50);
  });

  it('nobody outside can shove, rob, aim at, cane or be bumped by them', () => {
    const { m } = humanMatch();
    const a = shutIn(m, 'a');
    // On the ledge with them, nose to nose.
    const c = place(m, 'c', X, hall.max.z + 0.4, NORTH);
    tick(m, 2);
    const there = { ...c.body.pos };
    expect(m.aimedAt(c)).toBeNull();
    press(m, 'c', { shove: true, yaw: NORTH }); tick(m, 2);
    press(m, 'c', { interact: true, yaw: NORTH }); tick(m, 2);
    expect(m.log.count('shove') + m.log.count('steal')).toBe(0);
    expect(flatDist(c.body.pos, there)).toBeLessThan(0.05);
    place(m, 'c', 3, 4.5, 0);
    place(m, 'g', X, hall.max.z + 0.8, NORTH);
    tick(m); press(m, 'g', { primary: true, yaw: NORTH }); tick(m, 2);
    expect(m.log.count('cane')).toBe(0);
    expect(a.riding).not.toBeNull();
    // Something thrown at the hatch hits the hatch.
    const cup = m.props.get('teacup')!;
    cup.pos = { x: X, y: 1.6, z: hall.max.z + 1.5 }; cup.vel = { x: 0, y: 1, z: -9 }; cup.resting = false; cup.thrownBy = 'c'; cup.thrownAt = m.time - 1;
    tick(m, 15);
    expect(a.body.vel).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('is an alibi: nobody inside can be placed at a crime', () => {
    const { m } = humanMatch();
    shutIn(m, 'a');
    place(m, 'c', X, hall.max.z + 1, 0); place(m, 'd', X, hall.max.z + 1.9, NORTH);
    tick(m); press(m, 'd', { shove: true, yaw: NORTH }); tick(m, 2);
    expect(m.crimes[m.crimes.length - 1].near.sort()).toEqual(['c', 'd']);
  });

  it('Nana summoning everybody does not hold it against them', () => {
    const { m, box: b } = humanMatch();
    m.handleGrandma('g', { a: 'summon' });
    const until = (m as unknown as { summon: { endsAt: number } }).summon.endsAt;
    m.step(1 / 30);
    while (m.time < until - 1) tick(m);
    shutIn(m, 'a');
    tick(m, 40);
    const ev = b.events('g', 'summon-ignored') as unknown as { ids: string[] }[];
    expect(ev).toHaveLength(1);
    expect(ev[0].ids).not.toContain('a');
    expect(ev[0].ids).toContain('b');
  });

  it('a lie-down for Nana stops the clock on the ride, the bell and the gravy', () => {
    const { m } = humanMatch();
    const a = shutIn(m, 'a');
    const left = a.ridingUntil - m.time;
    m.setConnected('g', false);
    tick(m, 30 * 8);
    expect(a.riding).not.toBeNull();
    expect(a.ridingUntil - m.time).toBeCloseTo(left, 3);
    m.setConnected('g', true);
    expect(stepUntil(m, () => !a.riding, DUMBWAITER.ride + 0.2)).toBe(true);
    const wet = a.gravyUntil - m.time;
    m.setConnected('g', false);
    tick(m, 30 * 8);
    expect(a.gravyUntil - m.time).toBeCloseTo(wet, 3);
  });
});

describe('out again', () => {
  it('tipped out in the scullery on time, flat on their face, in gravy for a while', () => {
    const { m, box: b } = humanMatch();
    banish(m);
    const a = shutIn(m, 'a'), t = m.time;
    stepUntil(m, () => !a.riding, 10);
    expect(m.time - t).toBeCloseTo(DUMBWAITER.ride, 1);
    expect(flatDist(a.body.pos, DW.out)).toBeLessThan(0.1);
    expect(a.state).toBe('ragdoll');
    expect(b.events('c', 'delivered')).toEqual([expect.objectContaining({ id: 'a' })]);
    expect(rides(m)[0].out).toBeCloseTo(m.time, 5);
    tick(m, 3);
    expect(lastSnap(b, 'c').chars.find((c) => c.id === 'a')).toMatchObject({ gravy: true });
    expect(lastSnap(b, 'c').chars.find((c) => c.id === 'a')!.riding).toBeUndefined();
    // They slide the way it faces (north), not back into it, and get up.
    expect(stepUntil(m, () => a.state === 'normal', 3)).toBe(true);
    expect(a.body.pos.z).toBeLessThan(DW.out.z - 0.3);
    // One tumble's worth of news: no second moment for the landing.
    expect(m.log.moments).toHaveLength(1);
    expect(stepUntil(m, () => m.time > t + DUMBWAITER.ride + DUMBWAITER.gravy + 0.2, 30)).toBe(true);
    expect(lastSnap(b, 'c').chars.find((c) => c.id === 'a')!.gravy).toBeUndefined();
  });

  it('knocked off the gallery and into the hatch is one story, not a tumble as well', () => {
    const { m } = humanMatch();
    const a = place(m, 'a', X, hall.max.z + 0.5, NORTH, 2.4);
    a.body.onGround = false;
    a.state = 'ragdoll'; a.ragdollT = 1.5; a.knockedBy = 'b'; a.knockedAt = m.time; a.body.peakY = 3;
    expect(stepUntil(m, () => !!a.riding, 1)).toBe(true);
    stepUntil(m, () => !a.riding, 6); tick(m, 90);
    expect(m.log.events.filter((e) => e.kind === 'tumble')).toHaveLength(0);
    expect(m.log.moments.map((x) => x.kind)).toEqual(['dumbwaiter']);
  });

  it('with somebody (or everybody) standing there: beside them, never in them or in the copper', () => {
    const { m } = humanMatch();
    const a = shutIn(m, 'a');
    const crowd: [string, number, number][] = [['g', DW.out.x, DW.out.z], ['b', DW.out.x, DW.out.z - 0.75], ['c', DW.out.x - 0.7, DW.out.z]];
    while (a.riding) { for (const [id, x, z] of crowd) place(m, id, x, z, 0); tick(m); }
    for (const [id] of crowd) expect(flatDist(a.body.pos, m.chars.get(id)!.body.pos), id).toBeGreaterThan(0.6);
    const p = a.body.pos;
    for (const bx of MAPS.manor.boxes) {
      if (!bx.solid || bx.max.y < 0.3 || bx.min.y > 1.5) continue;
      expect(p.x > bx.min.x - 0.3 && p.x < bx.max.x + 0.3 && p.z > bx.min.z - 0.3 && p.z < bx.max.z + 0.3, bx.label).toBe(false);
    }
  });

  it('gone when the lift arrives, or back before it does: they come out the same', () => {
    const { m } = humanMatch();
    const a = shutIn(m, 'a');
    m.setConnected('a', false);
    expect(a.riding).not.toBeNull();
    stepUntil(m, () => !a.riding, 6);
    expect(a.state).toBe('sleeping');
    tick(m, 60);
    expect(flatDist(a.body.pos, DW.out)).toBeLessThan(3);
    const n = humanMatch().m;
    const c = shutIn(n, 'a');
    n.setConnected('a', false); tick(n, 10); n.setConnected('a', true); tick(n, 10);
    expect(c.riding).not.toBeNull();
    stepUntil(n, () => !c.riding, 6);
    expect(c.state).toBe('ragdoll');
  });

  it('taking over as Nana from inside: up and out at once, and spotless', () => {
    const { m, box: b } = humanMatch();
    const a = shutIn(m, 'a');
    m.setConnected('g', false);
    tick(m, 30 * 4);
    expect(m.takeOverGrandma('a')).toBe(true);
    expect(a.riding).toBeNull();
    expect(flatDist(a.body.pos, DW.out)).toBeLessThan(0.1);
    tick(m, 30 * 6);
    expect(a.role).toBe('grandma');
    expect(a.state).toBe('normal');
    expect(b.events('b', 'delivered')).toHaveLength(0);
    expect(lastSnap(b, 'b').chars.find((c) => c.id === 'a')!.gravy).toBeUndefined();
    // Nor does old gravy come with them.
    const n = humanMatch();
    const c = deliver(n.m, 'a');
    n.m.setConnected('g', false); tick(n.m, 30 * 4);
    expect(n.m.takeOverGrandma('a')).toBe(true);
    expect(c.gravyUntil).toBeLessThan(n.m.time);
  });

  it('the visit ending lets them out quietly, and the next one starts clean', () => {
    const { m, box: b } = humanMatch(5, { fullMatch: true });
    const a = shutIn(m, 'a');
    m.phaseEndsAt = m.time;
    tick(m, 2);
    expect(m.phase).toBe('intermission');
    expect(a.riding).toBeNull();
    expect(b.events('b', 'delivered')).toHaveLength(0);
    expect(rides(m)[0].out).toBeUndefined();
    const { m: n } = humanMatch(5, { fullMatch: true });
    const c = deliver(n, 'a');
    n.phaseEndsAt = n.time;
    expect(stepUntil(n, () => n.phase === 'visit' && n.visitIndex === 1, 60)).toBe(true);
    expect(c.gravyUntil).toBeLessThan(n.time);
    expect(n.prints).toHaveLength(0);
  });

  it('at Family Dinner, the ride is not leaving the table; walking back from it is on the clock', () => {
    const { m, box: b } = humanMatch(5, { fullMatch: true });
    m.phaseEndsAt = m.time;
    expect(stepUntil(m, () => m.phase === 'visit' && m.visits[m.visitIndex] === 'dinner', 60)).toBe(true);
    const a = shutIn(m, 'a');
    const away = m as unknown as { dinnerAway: Map<string, number> };
    const before = away.dinnerAway.get('a') ?? 0;
    tick(m, 60);
    expect(away.dinnerAway.get('a') ?? 0).toBe(before);
    stepUntil(m, () => !a.riding, 6);
    tick(m, 5);
    expect(away.dinnerAway.get('a')).toBeLessThan(0.5);
    expect(toasts(b, 'g').some((t) => /A has left the table/.test(t))).toBe(false);
  });

  it('happens in a practice round too, and does not count as a step of it', () => {
    const { m } = makeMatch({ humans: ['a'], bots: ['g', 'b', 'c'], grandmaId: 'g', options: { practice: 'cousin' } });
    toVisit(m);
    const a = shutIn(m, 'a');
    stepUntil(m, () => !a.riding, 6);
    tick(m, 60);
    expect(a.gravyUntil).toBeGreaterThan(m.time);
    expect(m.practice!.done.size).toBe(0);
  });
});

describe('gravy', () => {
  const printsTo = (b: Box, id: string): AshPrint[] => (b.events(id, 'prints') as unknown as { prints: AshPrint[] }[]).flatMap((e) => e.prints);
  /** Walk `id` up and down the hall for `secs`. */
  const pace = (m: Match, id: string, secs: number, z = 2): void => {
    let x = -3, d = 0.12;
    for (let i = 0; i < secs * 30; i++) { place(m, id, x, z, d > 0 ? EAST : -EAST); tick(m); x += d; if (Math.abs(x) > 3) d = -d; }
  };

  it('leaves brown footprints, further apart as it dries, and then stops', () => {
    const { m, box: b } = humanMatch();
    banish(m);
    deliver(m, 'a');
    b.clear();
    pace(m, 'a', DUMBWAITER.gravy + 3);
    const mine = m.prints.filter((p) => p.by === 'a');
    expect(mine.length).toBeGreaterThan(40);
    expect(mine.length).toBeLessThan(ASH.maxPrints);
    expect(mine.every((p) => p.gravy)).toBe(true);
    const gaps = mine.slice(1).map((p, i) => p.t - mine[i].t);
    expect(gaps[gaps.length - 2]).toBeGreaterThan(gaps[3] * 1.8);
    expect(m.time - mine[mine.length - 1].t).toBeGreaterThan(2);
    // The cousins see every one (whose they are is for them to work out); Nana, away in the conservatory, none.
    const got = printsTo(b, 'c');
    expect(got.length).toBeGreaterThan(40);
    expect(got.every((p) => p.gravy === true && !('by' in p))).toBe(true);
    expect(printsTo(b, 'g')).toHaveLength(0);
    // ...until she comes and looks.
    place(m, 'g', -5, 2, EAST);
    tick(m, 15);
    const hers = printsTo(b, 'g');
    expect(hers.length).toBeGreaterThan(5);
    expect(hers.every((p) => p.gravy === true && !('by' in p) && !('nanaSaw' in p))).toBe(true);
  });

  it('over ash: brown while it lasts, and Grandpa is still there underneath', () => {
    const { m } = humanMatch();
    banish(m);
    const a = deliver(m, 'a');
    m.ashPiles.push({ x: 0, y: 0, z: 2 });
    a.gravyUntil = m.time + 4;
    pace(m, 'a', 3.5);
    expect(a.ashy).toBe(ASH.prints);
    expect(m.prints.length).toBeGreaterThan(5);
    expect(m.prints.every((p) => p.gravy)).toBe(true);
    m.ashPiles.length = 0;
    const n = m.prints.length;
    pace(m, 'a', 4);
    const later = m.prints.slice(n).filter((p) => p.t > a.gravyUntil);
    expect(later.length).toBeGreaterThan(3);
    expect(later.every((p) => !p.gravy)).toBe(true);
    expect(a.ashy).toBeLessThan(ASH.prints);
  });
});

describe('what Nana is told', () => {
  it('nothing at all of it from the far end of the house', () => {
    const { m, box: b } = humanMatch();
    banish(m); tick(m); b.clear();
    const a = shutIn(m, 'a');
    tick(m, 30); press(m, 'a', { interact: true }); tick(m, 3);
    stepUntil(m, () => !a.riding, 6); tick(m, 10);
    for (const e of ['dumbwaiter', 'ring', 'delivered', 'prints', 'moment']) expect(b.events('g', e), e).toHaveLength(0);
    expect(b.events('b', 'dumbwaiter')).toHaveLength(1);
  });

  it('in front of her: who it was; then nothing in her snapshot of where they are, or of what they have on them', () => {
    const { m, box: b } = humanMatch();
    place(m, 'g', X, hall.max.z + 2, NORTH);
    tick(m, 3);
    shutIn(m, 'a');
    expect(b.events('g', 'dumbwaiter')).toEqual([expect.objectContaining({ id: 'a' })]);
    tick(m, 3);
    const s = lastSnap(b, 'g');
    expect(s.chars.map((c) => c.id)).not.toContain('a');
    expect(s.props.map((p) => p.id)).not.toContain(m.chars.get('a')!.itemId);
    expect(JSON.stringify(s)).not.toContain('riding');
    // A voice from the hatch is a voice from a hatch.
    m.handleQuick('a', 7);
    const said = b.events('g', 'bubble').pop() as unknown as { from: string };
    expect(said.from).toBe('');
  });

  it('behind her back: the noise, roughly where, and no name', () => {
    const { m, box: b } = humanMatch();
    place(m, 'g', X, hall.max.z + 3, SOUTH);
    tick(m, 3); b.clear();
    const a = shutIn(m, 'a');
    const ev = b.events('g', 'dumbwaiter') as unknown as { id: string; pos: { x: number; z: number } }[];
    expect(ev).toHaveLength(1);
    expect(ev[0].id).toBe('');
    expect(flatDist({ ...ev[0].pos, y: 0 }, a.body.pos)).toBeLessThan(4);
    tick(m, 30); press(m, 'a', { interact: true }); tick(m, 2);
    const ring = b.events('g', 'ring') as unknown as Record<string, unknown>[];
    expect(ring).toHaveLength(1);
    expect(Object.keys(ring[0]).sort()).toEqual(['e', 'pos', 't']);
    // In the kitchen, round the corner from the scullery, she hears it arrive.
    place(m, 'g', 14.5, -1, Math.PI / 2);
    stepUntil(m, () => !a.riding, 6);
    expect(b.events('g', 'delivered')).toEqual([expect.objectContaining({ id: '' })]);
  });

  it('not a sound of it under the thunder, unless she is looking', () => {
    const { m, box: b } = humanMatch();
    place(m, 'g', X, hall.max.z + 3, SOUTH);
    m.dark = true;
    (m as unknown as { nextLightning: number }).nextLightning = Infinity;
    const t = m as unknown as { thunderFrom: number; thunderUntil: number };
    t.thunderFrom = m.time - 0.1; t.thunderUntil = m.time + STORM.thunderDuration + 60;
    expect(m.thunder).toBe(true);
    tick(m); b.clear();
    const a = shutIn(m, 'a');
    tick(m, 30); press(m, 'a', { interact: true }); tick(m, 2);
    expect(b.events('a', 'ring')).toHaveLength(1);
    for (const e of ['dumbwaiter', 'ring']) expect(b.events('g', e), e).toHaveLength(0);
    stepUntil(m, () => !a.riding, 6);
    expect(b.events('g', 'delivered')).toHaveLength(0);
  });

  it('gravy only on somebody she can put a name to; a shape is a shape', () => {
    const { m, box: b } = humanMatch();
    const a = deliver(m, 'a');
    stepUntil(m, () => a.state === 'normal', 3);
    place(m, 'g', -5, 2, EAST);
    const seen: Record<string, boolean> = {};
    for (let x = -3.5; x < 7; x += 0.5) {
      place(m, 'a', x, 2, 0); place(m, 'g', -5, 2, EAST); tick(m, 2);
      const per = m.perceiveChar(a), s = lastSnap(b, 'g').chars.find((c) => c.id === 'a');
      if (!s) continue;
      expect(!!s.gravy, `at ${x}`).toBe(per.identifiable);
      seen[String(per.identifiable)] = true;
    }
    expect(seen).toEqual({ true: true, false: true });
    expect(rides(m)[0].sawGravy).toBeGreaterThan(rides(m)[0].out!);
  });
});

describe('the bot Nana and the gravy', () => {
  /** One dunking walked past a bot Nana: how many Tuts it got them. */
  function walkPast(seed: number, gravy: boolean): number {
    const nana = `g${seed}`; // (a bot's own dice come off its id)
    const { m } = makeMatch({ humans: ['a', 'b', 'c'], bots: [nana], grandmaId: nana, seed, fast: false });
    toVisit(m);
    const a = m.chars.get('a')!;
    place(m, 'b', -27, -13, 0); place(m, 'c', -26, -12, 0);
    m.log.add({ t: m.time, kind: 'dumbwaiter', by: 'b', victim: 'a', hatch: 'the dining room hatch', out: m.time });
    a.rideLog = m.log.events.length - 1;
    const n = (): number => m.log.events.filter((e) => e.kind === 'will' && e.target === 'a' && e.via === 'tut').length;
    if (gravy) a.gravyUntil = m.time + 8;
    for (let i = 0; i < 30 * 8; i++) {
      const g = m.chars.get(nana)!;
      place(m, 'a', g.body.pos.x - Math.sin(g.yaw) * 1.6, g.body.pos.z - Math.cos(g.yaw) * 1.6, 0);
      m.step(1 / 30);
    }
    return n();
  }

  it('now and then marks them down for it: at most once a dunking, and never without the gravy', () => {
    const wet = Array.from({ length: 16 }, (_, s) => walkPast(s + 1, true)), dry = Array.from({ length: 16 }, (_, s) => walkPast(s + 1, false));
    expect(dry.reduce((a, b) => a + b, 0)).toBe(0);
    expect(Math.max(...wet)).toBe(1);
    const n = wet.reduce((a, b) => a + b, 0);
    expect(n).toBeGreaterThanOrEqual(3);
    expect(n).toBeLessThanOrEqual(12);
  });
});

describe('at the reading', () => {
  it('What Nana Saw has it: they fly in, and then they are not there to be seen', () => {
    const { m } = humanMatch();
    tick(m, 60);
    shutIn(m, 'a');
    tick(m, 30 * 7);
    m.phaseEndsAt = m.time;
    tick(m, 2);
    const r = (m.reading?.replays ?? []).find((x) => x.moment.kind === 'dumbwaiter')!;
    expect(r).toBeDefined();
    const t = rides(m)[0].t;
    const has = (f: { chars: { id: string }[] }): boolean => f.chars.some((c) => c.id === 'a');
    expect(r.frames.filter((f) => f.t < t - 0.1).every(has)).toBe(true);
    expect(r.frames.filter((f) => f.t > t + 0.1).some(has)).toBe(false);
  });

  it('her reasons: gravy, and who put them in it', () => {
    const { m } = humanMatch();
    const a = deliver(m, 'a');
    stepUntil(m, () => a.state === 'normal', 3);
    place(m, 'g', -5, 2, EAST); place(m, 'a', -3.5, 2, 0);
    tick(m, 3);
    m.handleGrandma('g', { a: 'tut', target: 'a' });
    tick(m, 2);
    expect(m.log.reasons()).toEqual([expect.objectContaining({ target: 'a', via: 'tut', why: 'A was dripping gravy', truth: 'B had pushed them into the dumbwaiter.' })]);
  });
});
