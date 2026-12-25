// Recorded movement for the new cast (made by scripts/bake-moves.ts from
// Hyper3D's library): how far each bone is turned from the way it was
// modelled, thirty times a second, mixed by weight.
import * as THREE from 'three';

interface Clip { name: string; frames: number; /** How far one round of it travels (model units; behind is negative). */ drift: number; at: number }
const FPS = 30;

export class Moves {
  readonly bones: string[];
  private clips = new Map<string, Clip>();
  private data: Int16Array;
  private stride: number;

  constructor(buf: ArrayBuffer) {
    const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as { bones: string[]; clips: Clip[] };
    this.bones = head.bones;
    this.stride = 3 + head.bones.length * 4;
    this.data = new Int16Array(buf, 4 + n);
    let at = 0;
    for (const c of head.clips) { this.clips.set(c.name, { ...c, at }); at += c.frames * this.stride; }
    if (at !== this.data.length) throw new Error('moves: wrong length');
  }
  has(name: string): boolean { return this.clips.has(name); }
  clip(name: string): Clip { const c = this.clips.get(name); if (!c) throw new Error(`no movement ${name}`); return c; }
  secs(name: string): number { return (this.clip(name).frames - 1) / FPS; }

  /** Add a movement at `t` seconds (it goes round and round) to a mix. The first and last frames are the same. */
  add(name: string, t: number, weight: number, out: Mix): void {
    if (weight <= 0.001) return;
    const c = this.clip(name), n = c.frames - 1, x = (((t * FPS) % n) + n) % n, i = Math.floor(x), k = x - i;
    const a = c.at + i * this.stride, b = a + this.stride, d = this.data;
    out.weight += weight;
    for (let j = 0; j < 3; j++) out.hips.setComponent(j, out.hips.getComponent(j) + weight * (d[a + j] * (1 - k) + d[b + j] * k) * 1e-4);
    for (let m = 0; m < this.bones.length; m++) {
      const p = 3 + m * 4, q = out.turns[m];
      let ab = 0, aq = 0;
      for (let j = 0; j < 4; j++) ab += d[a + p + j] * d[b + p + j];
      const kb = ab < 0 ? -k : k;
      for (let j = 0; j < 4; j++) { T[j] = (d[a + p + j] * (1 - k) + d[b + p + j] * kb) / 32767; }
      aq = T[0] * q.x + T[1] * q.y + T[2] * q.z + T[3] * q.w;
      const s = aq < 0 ? -weight : weight;
      q.set(q.x + T[0] * s, q.y + T[1] * s, q.z + T[2] * s, q.w + T[3] * s);
    }
  }
}
const T = [0, 0, 0, 0];

/** A sum of movements; `done` evens it out. */
export class Mix {
  readonly hips = new THREE.Vector3();
  readonly turns: THREE.Quaternion[];
  weight = 0;
  constructor(bones: number) { this.turns = Array.from({ length: bones }, () => new THREE.Quaternion()); }
  clear(): void { this.weight = 0; this.hips.set(0, 0, 0); for (const q of this.turns) q.set(0, 0, 0, 0); }
  done(): void { if (this.weight > 0) this.hips.divideScalar(this.weight); for (const q of this.turns) q.normalize(); }
}

/** Something that swings to where it is wanted, a touch past it, and settles: how a hand moves. */
export class Swing {
  readonly v = new THREE.Vector3();
  constructor(readonly at: THREE.Vector3, private stiff = 15, private damp = 0.78) {}
  to(x: number, y: number, z: number, dt: number): void {
    const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n, k = this.stiff * this.stiff, c = 2 * this.damp * this.stiff;
    for (let i = 0; i < n; i++) {
      this.v.x += (k * (x - this.at.x) - c * this.v.x) * h; this.v.y += (k * (y - this.at.y) - c * this.v.y) * h; this.v.z += (k * (z - this.at.z) - c * this.v.z) * h;
      this.at.addScaledVector(this.v, h);
    }
  }
  still(): void { this.v.set(0, 0, 0); }
}
