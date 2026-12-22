// Finding the way (server/nav.ts), for bots and for the scripted players of the
// browser suites: from anywhere a body can stand on the ground floor, leaning on
// the furniture included, there is a path no leg of which goes through anything.
import { describe, expect, it } from 'vitest';
import { findPath, freePoint, hasLOS, waypoints } from '../../server/nav.js';
import { MAPS, MAP_IDS, roomAt } from '../../shared/map.js';
import { CHAR_SHAPE, blockersAt, circleRectPush, createBody, resolveHorizontal, stepMovement, yawToward } from '../../shared/movement.js';
import type { Vec3 } from '../../shared/types.js';

const flat = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z);
const WALLS = blockersAt(0, CHAR_SHAPE, false);
const fits = (p: Vec3): boolean => WALLS.every((b) => !circleRectPush(p.x, p.z, CHAR_SHAPE.radius - 1e-3, b));
/** Standing here, is anything (within the margin paths keep) touching the body? */
const clear = (p: Vec3, level: 'ground' | 'gallery'): boolean => hasLOS(p, { ...p, x: p.x + 1e-4 }, level);

/** The cruise ship's pool: its rim is a railing: someone shoved in just steps back out over it, on no planned path. */
const inPool = (p: Vec3): boolean => p.x > 292.6 && p.x < 298.2 && p.z > -1.8 && p.z < 1.8;

for (const id of MAP_IDS) {
  const def = MAPS[id];
  describe(`the way round ${def.name}`, () => {
    it('no waypoint is inside the furniture, or cut off from the others', () => {
      for (const level of ['ground', 'gallery'] as const) {
        const pts = waypoints(id, level);
        for (const p of pts) {
          expect(clear(p, level), `${level} waypoint ${p.x}, ${p.z}`).toBe(true);
          expect(pts.some((q) => flat(p, q) > 0.01 && hasLOS(p, q, level)), `${level} waypoint ${p.x}, ${p.z} sees another`).toBe(true);
        }
      }
    });

    it('every heirloom and pill bottle downstairs has a spot beside it that a body fits in, on its side of the walls', () => {
      for (const p of [...def.heirloomSpots, ...def.spawns.pills].filter((s) => s.y < 2)) {
        const q = freePoint(p, 'ground');
        expect(fits(q), `beside ${p.x}, ${p.z}`).toBe(true);
        expect(flat(p, q), `beside ${p.x}, ${p.z}`).toBeLessThan(1.6);
        expect(roomAt(q)).toBe(roomAt(p));
      }
    });

    it('from every spot a body can reach, a path to Grandma\'s chair that goes through nothing', () => {
      const stranded: string[] = [];
      let n = 0;
      for (const r of def.rooms.filter((q) => q.min.y < 1)) {
        for (let x = r.min.x + 0.1; x < r.max.x; x += 0.5) {
          for (let z = r.min.z + 0.1; z < r.max.z; z += 0.5) {
            const p = { x, y: 0, z };
            if (!fits(p) || inPool(p)) continue;
            n++;
            let from = freePoint(p, 'ground');
            for (const q of findPath(p, def.spawns.grandma)) {
              if (flat(from, q) > 1e-6 && !hasLOS(from, q, 'ground')) { stranded.push(`${r.name} ${x.toFixed(1)}, ${z.toFixed(1)}`); break; }
              from = q;
            }
          }
        }
      }
      expect(n).toBeGreaterThan(500);
      expect(stranded).toEqual([]);
    });
  });
}

describe('walking the path', () => {
  /** Walk from `at` with real movement steps, replanning ten times a second. */
  const walk = (at: Vec3, goal: Vec3, secs: number): number => {
    const b = createBody(at);
    let path: Vec3[] = [];
    for (let i = 0; i < secs * 30 && flat(b.pos, goal) > 0.95; i++) {
      if (i % 3 === 0) path = findPath(b.pos, goal);
      while (path.length > 1 && flat(path[0], b.pos) < 0.3) path.shift();
      const to = path[0];
      stepMovement(b, { move: { x: 0, z: 1 }, yaw: yawToward(to.x - b.pos.x, to.z - b.pos.z), run: false, sneak: false, jump: false }, 1 / 30, { role: 'cousin', ragdoll: false });
    }
    return flat(b.pos, goal);
  };
  const SW = MAPS.manor.heirloomSpots.find((p) => p.x === -7 && p.z > 4 && p.y < 2)!;

  it.each([
    ['the kitchen', { x: 12.7, y: 0, z: 1.35 }],
    ['the drawing room fireside', { x: -11.08, y: 0, z: -5.2 }],
    ['the library stacks', { x: -11.19, y: 0, z: -20.25 }],
  ])('leaning on the furniture in %s, a cousin still gets to the pedestal behind Nana\'s chair', (_, at) => {
    const body = { ...at };
    resolveHorizontal(body, { x: 0, y: 0, z: 0 }, CHAR_SHAPE, false);
    expect(walk(body, SW, 25)).toBeLessThanOrEqual(0.95);
  });
});
