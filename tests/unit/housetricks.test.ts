// Bots who use the house they are in (server/housetricks.ts, CousinBot in
// server/bots.ts): a relative shoved into an open coffin, overboard or through
// Grandpa; Mittens thrown at an heirloom; the tannoy. They go through the same
// inputs as a player, count as sabotage like any other, and are kept a treat.
import { beforeAll, describe, expect, it } from 'vitest';
import { BOTS, TANNOY } from '../../shared/constants.js';
import { MAPS, type MapId } from '../../shared/map.js';
import { flatDist } from '../../shared/senses.js';
import type { LogEvent } from '../../shared/types.js';
import { ANNOUNCEMENTS, announcement, catPitch, catShot, goesIn, hatchFronts, hazardsOf, lineUp, mentions } from '../../server/housetricks.js';
import { Match } from '../../server/match.js';
import { MAX_CHAT, MAX_NAME } from '../../server/validate.js';
import { breathe, makeMatch, stepUntil, toVisit } from './helpers.js';
import { place, press, tick, yawTo } from './scenario.js';

const HUMANS = ['g', 'a', 'b', 'c', 'd'];
function on(map: MapId): Match {
  const { m } = makeMatch({ humans: HUMANS, grandmaId: 'g', options: { map }, fast: false });
  toVisit(m);
  return m;
}
const park = (m: Match, ids: string[], x: number, z: number): void => ids.forEach((id, i) => place(m, id, x + i * 0.9, z, 0));

describe('lining somebody up', () => {
  it('a shove along the line puts them where it was aimed: into a coffin, over the side, through Grandpa', () => {
    // The coffin.
    const p = on('parlour');
    const coffin = hazardsOf(p).find((h) => h.kind === 'coffin' && Math.abs(h.at.minZ + 0.6) < 0.01)!;
    const at = { x: coffin.at.maxX + 0.6, y: 0, z: (coffin.at.minZ + coffin.at.maxZ) / 2 };
    const line = lineUp(coffin, at)!;
    expect(line).not.toBeNull();
    place(p, 'b', at.x, at.z, 0);
    place(p, 'a', line.stand.x, line.stand.z, yawTo(line.stand.x, line.stand.z, at.x, at.z));
    tick(p); press(p, 'a', { shove: true });
    expect(stepUntil(p, () => !!p.chars.get('b')!.buriedIn, 2)).toBe(true);
    // The gap in the rail.
    const c = on('cruise');
    const rail = hazardsOf(c).find((h) => h.kind === 'rail')!;
    const over = { x: (rail.at.minX + rail.at.maxX) / 2, y: 0, z: rail.at.maxZ + 3 };
    const l2 = lineUp(rail, over)!;
    park(c, ['g', 'c', 'd'], 296, 5);
    place(c, 'b', over.x, over.z, 0);
    place(c, 'a', l2.stand.x, l2.stand.z, yawTo(l2.stand.x, l2.stand.z, over.x, over.z));
    tick(c); press(c, 'a', { shove: true });
    expect(stepUntil(c, () => c.log.events.some((e) => e.kind === 'overboard'), 5)).toBe(true);
    expect(c.log.events.find((e) => e.kind === 'overboard')).toMatchObject({ by: 'a', victim: 'b' });
    // Grandpa.
    const m = on('manor');
    m.ashPiles.push({ x: 0, y: 0, z: 2 });
    const ash = hazardsOf(m).find((h) => h.kind === 'ash')!;
    const l3 = lineUp(ash, { x: 2, y: 0, z: 2 })!;
    park(m, ['g', 'c', 'd'], -5, 5);
    place(m, 'b', 2, 2, 0);
    place(m, 'a', l3.stand.x, l3.stand.z, yawTo(l3.stand.x, l3.stand.z, 2, 2));
    tick(m); press(m, 'a', { shove: true });
    expect(stepUntil(m, () => m.log.events.some((e) => e.kind === 'ash' && e.pushedBy === 'a' && e.by === 'b'), 2)).toBe(true);
  });

  it('a shove along the line sends them down in the dumbwaiter, from either side of the wall', () => {
    for (const [label, off] of [['Dumbwaiter hatch hall', 1], ['Dumbwaiter hatch dining', -1]] as const) {
      const b = MAPS.manor.boxes.find((x) => x.label === label)!;
      let tried = 0;
      for (const [dx, dz] of [[0, 0.9], [0, 2], [-1.2, 1.4], [-0.5, 1.6]]) {
        const m = on('manor');
        const h = hazardsOf(m).filter((x) => x.kind === 'hatch').find((x) => Math.abs(x.at.minZ - b.min.z) < 0.01)!;
        const at = { x: (b.min.x + b.max.x) / 2 + dx, y: 0, z: off > 0 ? b.max.z + dz : b.min.z - dz };
        const line = lineUp(h, at);
        if (!line) continue;
        tried++;
        expect(goesIn(h, line.stand, at)).toBe(true);
        expect(goesIn(h, { x: 2 * at.x - line.stand.x, y: 0, z: 2 * at.z - line.stand.z }, at)).toBe(false); // from the far side, away from it
        park(m, ['g', 'c', 'd'], -5, 4);
        place(m, 'b', at.x, at.z, 0);
        place(m, 'a', line.stand.x, line.stand.z, yawTo(line.stand.x, line.stand.z, at.x, at.z));
        tick(m); press(m, 'a', { shove: true });
        expect(stepUntil(m, () => m.chars.get('b')!.riding === label, 2), `${label} ${dx},${dz}`).toBe(true);
        // One at a time: with somebody in it, it is not somewhere to put anybody.
        expect(hazardsOf(m).some((x) => x.kind === 'hatch')).toBe(false);
      }
      expect(tried, label).toBeGreaterThanOrEqual(3);
    }
  });

  it('there is somewhere to stand and look into each hatch, on its own side of the wall', () => {
    const m = on('manor');
    const f = hatchFronts(m);
    expect(f).toHaveLength(2);
    expect(f.map((x) => Math.sign(x.stand.z - x.look.z)).sort()).toEqual([-1, 1]);
    expect(hatchFronts(on('cruise'))).toEqual([]);
  });

  it('too far, already in it, on another floor, or with a wall between: no line', () => {
    const m = on('cruise');
    const rail = hazardsOf(m).find((h) => h.kind === 'rail')!;
    const x = (rail.at.minX + rail.at.maxX) / 2;
    expect(lineUp(rail, { x, y: 0, z: rail.at.maxZ + 9 })).toBeNull();
    expect(lineUp(rail, { x: x + 5, y: 0, z: rail.at.maxZ + 0.5 })).toBeNull(); // along the rail, not through it
    expect(lineUp(rail, { x, y: 3, z: rail.at.maxZ + 2 })).toBeNull();
    const p = on('parlour');
    for (const h of hazardsOf(p)) expect(lineUp(h, { x: (h.at.minX + h.at.maxX) / 2, y: 0, z: (h.at.minZ + h.at.maxZ) / 2 })).toBeNull();
  });

  it('only houses that have them: coffins at the undertaker\'s, a gap in the rail at sea, a dumbwaiter at the manor', () => {
    expect((['manor', 'carehome', 'parlour', 'cruise'] as MapId[]).map((id) => [MAPS[id].coffins?.length ?? 0, MAPS[id].railGaps?.length ?? 0, MAPS[id].dumbwaiter?.hatches.length ?? 0])).toEqual([[0, 0, 2], [0, 0, 0], [2, 0, 0], [0, 1, 0]]);
  });
});

describe('Mittens, aimed', () => {
  it('an heirloom that survives her is not her fault when it breaks later', () => {
    const m = on('manor');
    const h = [...m.props.values()].find((p) => p.kind === 'heirloom')!;
    h.catBy = 'a'; h.lastBy = 'a'; h.spot = null; h.resting = false;
    h.pos = { x: 0, y: 0.2, z: 3 }; h.vel = { x: 0, y: 0, z: 0 };
    expect(stepUntil(m, () => h.resting && !h.broken, 2)).toBe(true);
    h.pos.y = 1.5; h.vel = { x: 0, y: -6, z: 0 }; h.resting = false;
    expect(stepUntil(m, () => h.broken, 2)).toBe(true);
    expect(m.log.count('catapult')).toBe(0);
  });

  it('thrown from where the shot says, at the pitch it says, she takes the heirloom with her', () => {
    for (const map of ['manor', 'carehome', 'parlour', 'cruise'] as MapId[]) {
      const m = on(map);
      const cat = m.props.get('cat')!;
      const near = [...m.props.values()].filter((p) => p.kind === 'heirloom' && p.spot && p.pos.y < 2);
      let tried = 0, hit = 0;
      for (const h of near) {
        const a = m.chars.get('a')!;
        cat.heldBy = null; cat.resting = true; cat.pos = { ...h.pos, y: 0 }; a.holding = null;
        place(m, 'a', h.pos.x + 1.5, h.pos.z, 0);
        const shot = catShot(m, a, 9);
        if (!shot) continue;
        tried++;
        const target = shot.heirloom;
        place(m, 'a', shot.from.x, shot.from.z, yawTo(shot.from.x, shot.from.z, target.pos.x, target.pos.z));
        a.pitch = catPitch(a, target);
        a.holding = 'cat'; a.sticky = false; cat.heldBy = 'a'; cat.resting = false; a.charge = 0.7;
        (m as unknown as { doThrow(c: typeof a): void }).doThrow(a);
        if (stepUntil(m, () => !target.spot, 1)) hit++;
        stepUntil(m, () => cat.resting, 3);
      }
      expect(tried, map).toBeGreaterThan(1);
      expect(hit / tried, map).toBeGreaterThanOrEqual(0.75);
    }
  });
});

describe('what the bots say on the tannoy', () => {
  it('fits, whoever it is about, and leaves no blanks', () => {
    const all = [...ANNOUNCEMENTS.ABOUT, ...ANNOUNCEMENTS.BROKEN, ...ANNOUNCEMENTS.NOBODY];
    expect(new Set(all).size).toBe(all.length);
    for (const l of all) expect(l.replaceAll('{n}', 'W'.repeat(MAX_NAME)).replaceAll('{x}', 'portrait').length, l).toBeLessThanOrEqual(MAX_CHAT);
    let i = 0;
    const roll = (): number => ((i++ * 0.37) % 1);
    for (let k = 0; k < 200; k++) expect(announcement(roll, k % 3 ? 'Gus' : null, k % 2 ? 'clock' : null)).not.toMatch(/[{}]|undefined/);
  });

  it('is never the same joke twice in a match, even about somebody else', () => {
    let i = 0;
    const roll = (): number => ((i++ * 0.37) % 1);
    const said: string[] = [], names = ['Gus', 'Zoë', 'An'];
    for (let k = 0; k < 20; k++) said.push(announcement(roll, names[k % 3], k > 9 ? 'clock' : null, said));
    const jokes = said.map((s) => names.reduce((t, n) => t.replace(new RegExp(`(?<![\\p{L}])${n}(?![\\p{L}])`, 'gu'), '#'), s));
    expect(new Set(jokes).size).toBe(said.length);
  });

  it('a name counts only as a name', () => {
    expect(mentions('An aunt and Andy.', 'An')).toBe(true);
    expect(mentions('and Andy', 'An')).toBe(false);
    expect(mentions('Dudley, your van is here.', 'Dudley')).toBe(true);
    expect(mentions('Congratulations, Zoë!', 'Zo')).toBe(false);
  });
});

type Kind = 'buried' | 'overboard' | 'tannoy' | 'catapult' | 'dumbwaiter';
/** `stuck`: whoever was still by the dumbwaiter's way out 30 s after it let them out. */
interface Played { m: Match; log: LogEvent[]; stuck: string[] }
function play(map: MapId, seed: number, full = false): Played {
  const m = new Match({
    players: ['nana', 'c0', 'c1', 'c2', 'c3', 'c4'].map((id) => ({ id, name: id, isBot: true })), grandmaId: 'nana',
    options: { fullMatch: full, fillBots: true, pushGrandma: false, map }, seed, send: () => {},
  });
  m.start();
  const out = m.mapDef.dumbwaiter?.out, left = new Set<string>(), stuck: string[] = [];
  while (m.phase !== 'reading' && m.time < 2000) {
    m.step(1 / 30);
    if (!out) continue;
    for (const e of m.log.events) {
      if (e.kind !== 'dumbwaiter' || e.out === undefined) continue;
      const key = `${seed}:${e.victim}@${e.t}`;
      if (m.phase === 'visit' && flatDist(m.chars.get(e.victim)!.body.pos, out) > 4) left.add(key);
      if (m.phase === 'visit' && m.time - e.out > 30 && !left.has(key)) { stuck.push(key); left.add(key); }
    }
  }
  return { m, log: m.log.events, stuck };
}

describe('bots using the house: a treat, not a queue', () => {
  const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
  const runs = {} as Record<'manor' | 'parlour' | 'cruise' | 'carehome', Played[]>;
  beforeAll(async () => {
    for (const map of ['manor', 'parlour', 'cruise', 'carehome'] as const) {
      runs[map] = [];
      for (const s of SEEDS) { runs[map].push(play(map, s * 31 + 7)); await breathe(); }
    }
  }, 240_000);
  const per = (rs: Played[], kind: Kind): number[] => rs.map((r) => r.log.filter((e) => e.kind === kind && 'by' in e && e.by !== null).length);
  const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

  it('somebody goes in a coffin most visits, and somebody over the side every few', () => {
    expect(mean(per(runs.parlour, 'buried'))).toBeGreaterThanOrEqual(0.6);
    expect(Math.max(...per(runs.parlour, 'buried'))).toBeLessThanOrEqual(5);
    expect(per(runs.cruise, 'overboard').filter((n) => n > 0).length).toBeGreaterThanOrEqual(2);
    expect(Math.max(...per(runs.cruise, 'overboard'))).toBeLessThanOrEqual(4);
  });

  it('somebody goes down in the dumbwaiter most visits, and comes up again to be useful', () => {
    const n = per(runs.manor, 'dumbwaiter');
    expect(mean(n)).toBeGreaterThanOrEqual(0.7);
    expect(Math.max(...n)).toBeLessThanOrEqual(4);
    // The scullery does not keep them: everybody who came out of it was somewhere else within half a minute.
    expect(runs.manor.flatMap((r) => r.stuck)).toEqual([]);
  });

  it('the tannoy goes a few times a visit, well apart, and not in the opening', () => {
    const n = per(runs.carehome, 'tannoy');
    expect(mean(n)).toBeGreaterThanOrEqual(1.5);
    expect(Math.max(...n)).toBeLessThanOrEqual(4);
    for (const r of runs.carehome) {
      const ts = r.log.filter((e) => e.kind === 'tannoy').map((e) => e.t);
      for (let i = 1; i < ts.length; i++) expect(ts[i] - ts[i - 1]).toBeGreaterThan(TANNOY.cooldown);
      if (ts.length) expect(ts[0]).toBeGreaterThan(12 + BOTS.openingMax);
    }
  });

  it('Mittens is thrown at something now and then', () => {
    expect([...runs.parlour, ...runs.cruise, ...runs.carehome].reduce((n, r) => n + r.log.filter((e) => e.kind === 'catapult').length, 0)).toBeGreaterThanOrEqual(2);
  });

  it('no more sabotage than before: tricks are paced like everything else, and mostly out of her sight', () => {
    for (const rs of Object.values(runs)) {
      for (const { log } of rs) {
        for (const id of ['c0', 'c1', 'c2', 'c3', 'c4']) {
          const acts = log.filter((e) => (e.kind === 'shove' || e.kind === 'break' || e.kind === 'steal' || e.kind === 'plant') && e.by === id).map((e) => e.t);
          const incidents = acts.filter((t, i) => i === 0 || t - acts[i - 1] > 3);
          for (let i = 1; i < incidents.length; i++) expect(incidents[i] - incidents[i - 1]).toBeGreaterThanOrEqual(BOTS.sabotageGapMin - 3);
        }
      }
    }
    const shoves = Object.values(runs).flat().flatMap((r) => r.log.filter((e): e is Extract<LogEvent, { kind: 'shove' }> => e.kind === 'shove'));
    expect(shoves.filter((e) => e.seen).length / shoves.length).toBeLessThan(0.2);
  });

  it('nobody plays tricks at Dinner', () => {
    const { m, log } = play('carehome', 5, true);
    const dinner = { from: m.durations.roles + m.durations.visit('tea') + m.durations.intermission, len: m.durations.visit('dinner') };
    expect(log.filter((e) => (e.kind === 'tannoy' || e.kind === 'catapult') && e.t > dinner.from && e.t < dinner.from + dinner.len)).toEqual([]);
  }, 60_000);
});

describe('acting on what a cousin can see', () => {
  it('a mark round a corner is safe; one in plain view beside the coffin is not', () => {
    const r = makeMatch({ humans: ['g', 'v', 'w', 'x'], bots: ['bot'], grandmaId: 'g', options: { map: 'parlour' }, fast: false, seed: 4 });
    const m = r.m;
    toVisit(m);
    const bot = m.bots.get('bot') as unknown as { disposeTask(c: unknown, keen: boolean): { target: string } | null };
    const coffin = hazardsOf(m).find((h) => h.kind === 'coffin' && Math.abs(h.at.minZ + 0.6) < 0.01)!;
    const spot = { x: coffin.at.maxX + 0.6, z: (coffin.at.minZ + coffin.at.maxZ) / 2 };
    place(m, 'g', 210, 5, 0); park(m, ['w', 'x'], 208, -7);
    // Everybody is new here, so a bot mostly lets them off: ask often enough for that not to matter.
    const goes = (): string[] => Array.from({ length: 200 }, () => bot.disposeTask(m.chars.get('bot'), true)?.target).filter((t): t is string => !!t);
    place(m, 'v', spot.x, spot.z, 0);
    place(m, 'bot', spot.x, spot.z + 4, 0);
    const seen = goes();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.length).toBeLessThan(60);
    expect(new Set(seen)).toEqual(new Set(['v']));
    const wall = MAPS.parlour.boxes.find((b) => b.label === 'Staff-only wall east')!;
    place(m, 'bot', (wall.min.x + wall.max.x) / 2, wall.min.z - 1, 0);
    expect(flatDist(m.chars.get('bot')!.body.pos, m.chars.get('v')!.body.pos)).toBeLessThan(BOTS.tricks.disposeRange);
    expect(goes()).toEqual([]);
  });
});
