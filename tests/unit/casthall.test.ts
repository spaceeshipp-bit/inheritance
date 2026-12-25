import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PICTURES, PROPS, SITTERS, sitter } from '../../client/src/render/cast/hall.js';

const dir = new URL('../../client/src/render/cast/hall/', import.meta.url);
describe('the new look of the front hall', () => {
  it('has every model and picture it asks for, light enough to send', () => {
    let all = 0;
    for (const f of [...PROPS.map((k) => `${k}.glb`), ...PICTURES.map((k) => `${k}.webp`)]) {
      const size = fs.statSync(new URL(f, dir)).size;
      expect(size, f).toBeLessThan(1_000_000);
      all += size;
    }
    expect(all).toBeLessThan(8_000_000);
  });
  it('cuts each ancestor to the frame without squashing them or showing a neighbour', () => {
    for (const [i, k] of SITTERS.entries()) for (const [w, h] of [[0.85, 1.05], [1.4, 1], [1, 0.8], [0.22, 0.27]]) {
      const r = sitter(k, w, h), col = i % 4, row = Math.floor(i / 4);
      expect(r.u0).toBeGreaterThanOrEqual(col / 4); expect(r.u1).toBeLessThanOrEqual((col + 1) / 4);
      expect(r.v0).toBeGreaterThanOrEqual(1 - (row + 1) / 4); expect(r.v1).toBeLessThanOrEqual(1 - row / 4);
      const drawn = row === 3 ? 1.25 : 0.8; // each cell was drawn this shape, then squared
      expect(((r.u1 - r.u0) / (r.v1 - r.v0)) * drawn).toBeCloseTo(w / h, 1);
    }
  });
});
