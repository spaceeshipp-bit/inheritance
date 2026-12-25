// The claymation sample (?look=clay): off unless asked for, and its packed
// sculptures (scripts/bake-clay.ts) open into sound shapes.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { clay } from '../../client/src/render/clay/look.js';
import { unpack } from '../../client/src/render/clay/pack.js';
import { PORTRAIT_KEYS, PORTRAIT_H, PORTRAIT_SHEET, PORTRAIT_W, portraitCell } from '../../client/src/render/clay/portraits.js';

const DIR = new URL('../../client/src/render/clay/', import.meta.url);

describe('the claymation look', () => {
  it('is off unless the address asks for it', () => { expect(clay()).toBe(false); });

  it('has a cast pack whose every shape is whole', () => {
    const raw = zlib.gunzipSync(fs.readFileSync(new URL('cast.bin', DIR)));
    const parts = new Map(unpack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length) as ArrayBuffer));
    for (const k of ['nana-head-skin', 'nana-hair', 'nana-shawl', 'schemer-head-skin', 'schemer-jacket', 'schemer-hair']) expect(parts.has(k), k).toBe(true);
    for (const [k, g] of parts) {
      const p = g.attributes.position, i = g.index!;
      expect(i.count % 3, k).toBe(0);
      expect(Math.max(...Array.from(i.array).slice(0, 3000)), k).toBeLessThan(p.count);
      // Nothing is bigger than a person or flung off somewhere.
      expect(g.boundingSphere!.radius, k).toBeLessThan(1);
      expect(g.boundingSphere!.radius, k).toBeGreaterThan(0.001);
    }
  });

  it('gives every painted ancestor a place on the sheet', () => {
    const at = PORTRAIT_KEYS.map((k) => portraitCell(k));
    expect(new Set(at.map(String)).size).toBe(PORTRAIT_KEYS.length);
    for (const [x, y] of at) { expect(x + PORTRAIT_W).toBeLessThanOrEqual(PORTRAIT_SHEET[0]); expect(y + PORTRAIT_H).toBeLessThanOrEqual(PORTRAIT_SHEET[1]); }
  });
});
