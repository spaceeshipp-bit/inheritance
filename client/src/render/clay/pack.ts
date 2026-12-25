// The clay cast, sculpted beforehand (npx tsx scripts/bake-clay.ts) and packed
// small: whole-number positions, normals, colours and texture coordinates,
// gzipped. Making the shapes in the player's browser would take most of a minute.
//
// The file: the length of a JSON list (uint32), the list, then the numbers.
import * as THREE from 'three';
import { loadPortraits } from './portraits.js';
import { useSculpted } from './puppet.js';

export interface PackedPart { k: string; n: number; tris: number; lo: number[]; size: number[]; uvLo: number[]; uvSize: number[] }
/** Bytes one part takes: positions u16×3 (+1 spare), uv u16×2, normals i8×3 (+1), colours u8×3 (+1), then its triangles as u32. */
export const PART_BYTES = (p: PackedPart): number => p.n * (8 + 4 + 4 + 4) + p.tris * 12;

/** Rebuild the shapes from an unzipped pack. */
export function unpack(buf: ArrayBuffer): [string, THREE.BufferGeometry][] {
  const len = new DataView(buf).getUint32(0, true);
  const list = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as PackedPart[];
  let at = 4 + len;
  return list.map((p) => {
    const { n } = p;
    const take = (bytes: number): ArrayBuffer => { const b = buf.slice(at, at + bytes); at += bytes; return b; };
    const q = new Uint16Array(take(n * 8)), t = new Uint16Array(take(n * 4)), nn = new Int8Array(take(n * 4)), cc = new Uint8Array(take(n * 4)), idx = new Uint32Array(take(p.tris * 12));
    const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      for (let a = 0; a < 3; a++) pos[i * 3 + a] = p.lo[a] + (q[i * 4 + a] / 65535) * p.size[a];
      for (let a = 0; a < 2; a++) uv[i * 2 + a] = p.uvLo[a] + (t[i * 2 + a] / 65535) * p.uvSize[a];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(nn, 4), 3, 0, true));
    // Colours are stored as square roots (twice the range, so that a tint can lighten too).
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { const v = cc[i * 4 + a] / 255; col[i * 3 + a] = v * v * COLOUR_TOP; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    return [p.k, g];
  });
}
/** The brightest tint a pack can hold. */
export const COLOUR_TOP = 4;

let loading: Promise<void> | null = null;
/** Fetch the cast (once). If it cannot be had, the puppets are sculpted on the spot, slowly. */
export function loadClayCast(): Promise<void> {
  return (loading ??= (async () => {
    const portraits = loadPortraits();
    try {
      const res = await fetch(new URL('./cast.bin', import.meta.url).href);
      if (!res.ok || !res.body) throw new Error(String(res.status));
      const raw = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      useSculpted(unpack(raw));
    } catch (e) { console.warn('[clay] no cast to load, sculpting it here:', e); }
    await portraits;
  })());
}
