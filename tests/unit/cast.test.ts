// The new cast (?look=cast): off unless asked for, its models whole, its
// skeleton the one body.ts expects, and a sound pose for everything Nana does.
import fs from 'node:fs';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cast } from '../../client/src/render/cast/look.js';
import { Mix, Moves, Swing } from '../../client/src/render/cast/moves.js';
import { DANCES, FACES, nanaPose, type HandPose } from '../../client/src/render/cast/poses.js';
import { emotesFor } from '../../shared/emotes.js';
import type { CharSnap } from '../../shared/types.js';

const DIR = new URL('../../client/src/render/cast/', import.meta.url);
function glb(name: string) {
  const b = fs.readFileSync(new URL(name, DIR));
  expect(b.toString('latin1', 0, 4)).toBe('glTF');
  expect(b.readUInt32LE(8)).toBe(b.length);
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { nodes: { name?: string }[]; accessors: { count: number }[]; meshes: { primitives: { indices: number }[] }[]; skins?: { joints: number[] }[] };
}

describe('the new cast', () => {
  it('is off unless the address asks for it', () => { expect(cast()).toBe(false); });

  it('has light models, and a Nana with every bone the game moves', () => {
    for (const [f, most] of [['nana.glb', 30_000], ['cane.glb', 1500], ['specs.glb', 2000]] as const) {
      const g = glb(f);
      expect(g.accessors[g.meshes[0].primitives[0].indices].count / 3, f).toBeLessThanOrEqual(most);
    }
    const g = glb('nana.glb'), names = new Set(g.skins![0].joints.map((j) => g.nodes[j].name));
    const sides = ['Left', 'Right'].flatMap((s) => [...['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot'], ...['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap((f) => [1, 2, 3].map((i) => `Hand${f}${i}`))].map((b) => s + b));
    for (const b of ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...sides]) expect(names.has(b), b).toBe(true);
  });

  it('has a recorded movement for standing, walking and each dance, that goes round without a jump', () => {
    const b = fs.readFileSync(new URL('nana-moves.bin', DIR)), moves = new Moves(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer);
    const names = new Set(glb('nana.glb').nodes.map((n) => n.name));
    for (const n of moves.bones) expect(names.has(n), n).toBe(true);
    for (const d of emotesFor('grandma', 'dance')) expect(moves.has(DANCES[d.id]!.move), d.id).toBe(true);
    const at = (name: string, t: number): Mix => { const m = new Mix(moves.bones.length); m.clear(); moves.add(name, t, 1, m); m.done(); return m; };
    for (const name of ['stand', 'walk', 'back', ...Object.values(DANCES).map((d) => d.move)]) {
      const end = moves.secs(name), a = at(name, end - 0.001), z = at(name, end + 0.001);
      a.turns.forEach((q, i) => expect(q.angleTo(z.turns[i]), `${name} ${moves.bones[i]}`).toBeLessThan(0.12));
      expect(a.hips.distanceTo(z.hips)).toBeLessThan(0.02);
    }
    // Half of one and half of another is still a proper turn for every bone.
    const m = new Mix(moves.bones.length); m.clear(); moves.add('stand', 1, 0.5, m); moves.add('walk', 0.3, 0.5, m); m.done();
    for (const q of m.turns) expect(q.length()).toBeCloseTo(1, 5);
  });

  it('swings a hand to where it is wanted and lets it settle, whatever the frame rate', () => {
    for (const dt of [1 / 144, 1 / 60, 1 / 20]) {
      const s = new Swing(new Vector3());
      for (let t = 0; t < 1.5; t += dt) { s.to(1, 0, 0, dt); expect(s.at.x).toBeLessThan(1.1); }
      expect(s.at.x).toBeCloseTo(1, 2);
    }
  });

  it('gives Nana hands within reach and a face on the sheet, all through every gesture and dance, and idling', () => {
    const c = { running: false } as CharSnap;
    const all = [...emotesFor('grandma', 'gesture'), ...emotesFor('grandma', 'dance')];
    const moments = [...all.flatMap((d) => Array.from({ length: 40 }, (_, i) => nanaPose(d.id, (d.secs * i) / 40, 1, c, true))), ...Array.from({ length: 200 }, (_, i) => nanaPose(null, 0, i * 0.2, c, true))];
    for (const p of moments) {
      for (const h of [p.L, p.R]) if (h) sound(h);
      for (const f of [p.eyes, p.mouth]) if (f && f !== 'plain') expect(FACES).toContain(f);
    }
    expect(FACES.length).toBeLessThanOrEqual(8);
  });
});

function sound(h: HandPose): void {
  for (const v of [...h.p, ...h.f, ...h.n, ...h.curl]) expect(Number.isFinite(v)).toBe(true);
  expect(Math.hypot(...h.p)).toBeLessThan(1);
  expect(Math.hypot(...h.f)).toBeGreaterThan(0.2);
}
