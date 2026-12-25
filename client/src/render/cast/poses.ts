// What the new cast does with its hands and face: every gesture and dance as
// wrists to reach for, a way for the fingers to point and the palm to face, a
// hand shape, and one of the swappable faces. The body underneath (lean, bob,
// spin, legs) stays where render/emotes.ts puts it.
//
// Body frame: the origin is between the hips, +y up, the character faces -Z,
// their left is -X. Metres before the character's own scale.
import type { EmoteId } from '../../../../shared/emotes.js';
import type { CharSnap } from '../../../../shared/types.js';

export type V3 = readonly [number, number, number];
/** Thumb, index, middle, ring, little: 0 straight .. 1 closed. */
export type Curl = readonly [number, number, number, number, number];
export const HAND = {
  rest: [0.25, 0.22, 0.3, 0.36, 0.42], flat: [0.05, 0, 0, 0, 0], soft: [0.15, 0.1, 0.14, 0.18, 0.22], grip: [0.75, 0.86, 0.88, 0.9, 0.92], fist: [0.9, 1, 1, 1, 1],
  point: [0.8, 0, 0.95, 1, 1], two: [0.85, 0, 0, 1, 1], thumb: [-0.35, 1, 1, 1, 1], pinch: [0.55, 0.55, 0.3, 0.2, 0.1], claw: [0.3, 0.5, 0.5, 0.5, 0.5],
} satisfies Record<string, Curl>;

export interface HandPose { p: V3; f: V3; n: V3; curl: Curl }
/** The swappable faces, in the order they sit on the sheet; 'plain' is the one the model came with. */
export const FACES = ['blink', 'shock', 'cross', 'grin', 'talk', 'kiss', 'sly'] as const;
export type FaceName = (typeof FACES)[number] | 'plain';
export interface CastPose {
  L?: HandPose; R?: HandPose;
  /** The cane hangs over her right forearm, both hands free. */
  hook?: boolean;
  /** Which way the cane points, from the grip to its foot (down, if not said). */
  cane?: V3;
  /** Head turned to the left (+) or right (-), chest twisted, stooped forward (radians). */
  turn?: number; twist?: number; stoop?: number;
  eyes?: FaceName; mouth?: FaceName;
}

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const step = (a: number, b: number, t: number): number => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const mix3 = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const blend = (a: HandPose, b: HandPose, k: number): HandPose => ({ p: mix3(a.p, b.p, k), f: mix3(a.f, b.f, k), n: mix3(a.n, b.n, k), curl: a.curl.map((v, i) => mix(v, b.curl[i], k)) as unknown as Curl });
const w = (f: number, t: number, ph = 0): number => Math.sin(2 * Math.PI * f * t + ph);

/** Leaning on the cane, which stands a little out to her right. */
const ON_CANE: HandPose = { p: [0.42, 0.13, -0.24], f: [0.05, -0.45, -1], n: [-0.15, -1, 0.35], curl: HAND.grip };
/** The free hand, resting on her front. */
const ON_FRONT: HandPose = { p: [-0.36, 0.12, -0.2], f: [0.55, -0.55, -0.5], n: [0.7, 0, 0.6], curl: HAND.rest };

/** Nana. `t`: seconds into the emote; `clock`: seconds, for idling. */
export function nanaPose(e: EmoteId | null, t: number, clock: number, c: CharSnap, still: boolean): CastPose {
  switch (e) {
    case 'watching-you': {
      // Two fingers to her own eyes, then the same two at you, twice.
      const own: HandPose = { p: [-0.25, 0.56, -0.43], f: [0.38, 0.85, 0.05], n: [0.15, -0.1, 1], curl: HAND.two };
      const you: HandPose = { p: [-0.2, 0.55, -0.42], f: [0.12, 0.05, -1], n: [0, -1, 0], curl: HAND.two };
      return { L: blend(own, you, step(0.75, 1.0, t) - step(1.6, 1.8, t) + step(2.2, 2.4, t)), R: ON_CANE, stoop: 0.2, turn: -0.05, eyes: 'cross', mouth: 'sly' };
    }
    case 'blow-kiss': {
      const lips: HandPose = { p: [-0.13, 0.5, -0.42], f: [0.5, 0.75, 0.15], n: [0.15, -0.1, 1], curl: HAND.soft };
      const away: HandPose = { p: [-0.32, 0.5, -0.36], f: [-0.1, 0.25, -1], n: [0.1, 1, 0.1], curl: HAND.flat };
      return { L: blend(lips, away, step(0.7, 1.15, t)), R: ON_CANE, turn: 0.1, eyes: 'kiss', mouth: t < 1.4 ? 'kiss' : 'grin' };
    }
    case 'our-secret': return {
      L: { p: [-0.12, 0.42, -0.42], f: [0.3, 1, 0.08], n: [1, -0.25, 0.25], curl: HAND.point }, R: ON_CANE,
      turn: t < 0.8 ? 0.5 * w(1.2, t) : 0, stoop: t < 0.8 ? 0 : 0.18, eyes: t < 0.8 ? 'sly' : 'kiss', mouth: t < 0.8 ? 'sly' : 'kiss',
    };
    case 'charleston': {
      // Hands swinging across, palms out, fingers spread.
      const s = w(1.1, t);
      return {
        L: { p: [-0.36 + 0.14 * s, 0.26 + 0.1 * Math.abs(s), -0.3], f: [0.5 * s - 0.2, 0.6, -0.6], n: [0, 0.2, -1], curl: HAND.flat }, R: { p: [0.36 + 0.14 * s, 0.26 + 0.1 * Math.abs(s), -0.3], f: [0.5 * s + 0.2, 0.6, -0.6], n: [0, 0.2, -1], curl: HAND.grip },
        cane: [0.8 * s, -0.3, -0.5], twist: 0.22 * s, turn: -0.15 * s, eyes: 'grin', mouth: 'grin',
      };
    }
    case 'the-twist': {
      const s = w(1.6, t);
      return {
        L: { p: [-0.38 + 0.08 * s, 0.2 + 0.07 * s, -0.3 + 0.08 * s], f: [0.2, 0.1, -1], n: [1, 0, 0], curl: HAND.fist }, R: { p: [0.38 + 0.08 * s, 0.2 - 0.07 * s, -0.3 - 0.08 * s], f: [-0.2, 0.1, -1], n: [-1, 0, 0], curl: HAND.fist },
        cane: [0.35, -0.75, 0.5], twist: -0.35 * s, turn: 0.2 * s, eyes: w(0.4, t) > 0 ? 'grin' : 'blink', mouth: w(0.8, t) > 0 ? 'grin' : 'kiss',
      };
    }
    case 'slow-clap': {
      // Together on each second; an unimpressed look in between.
      const k = Math.abs(Math.sin(Math.PI * t)) ** 0.7, x = 0.02 + 0.17 * k;
      return {
        L: { p: [-x - 0.03, 0.27, -0.39], f: [0.35, 0.55, -0.7], n: [1, 0.1, 0.35], curl: HAND.soft }, R: { p: [x + 0.03, 0.27 + 0.02 * k, -0.39], f: [-0.35, 0.4, -0.8], n: [-1, 0.1, -0.2], curl: HAND.flat }, hook: true,
        turn: 0.12, stoop: -0.05, eyes: 'sly', mouth: 'sly',
      };
    }
    case 'two-fingers': return {
      // The back of the hand, and up it goes. Twice, for the ones at the back.
      L: { p: [-0.26, 0.36 + 0.12 * step(0.1, 0.35, t) + 0.05 * Math.max(0, w(1.25, t)), -0.4], f: [0.08, 1, -0.1], n: [-0.1, 0.05, 1], curl: HAND.two }, R: ON_CANE,
      stoop: 0.1, turn: 0.08, eyes: 'cross', mouth: w(1.25, t) > 0 ? 'cross' : 'sly',
    };
    case 'still-alive': return {
      // Both fists up: the crowd goes wild.
      L: { p: [-0.52, 0.58 + 0.05 * w(3, t), -0.16], f: [0.05, 1, 0], n: [0.3, 0, -1], curl: HAND.fist }, R: { p: [0.52, 0.6 - 0.05 * w(3, t), -0.16], f: [0, 0.6, -0.7], n: [-1, 0, 0], curl: HAND.fist },
      cane: [0.45 * w(1.5, t), 1, -0.15], turn: 0.25 * w(0.75, t), stoop: -0.12, eyes: 'grin', mouth: 'grin',
    };
    case null: break;
    default: return { R: ON_CANE, L: ON_FRONT };
  }
  if (c.parchmentOpen) return {
    L: { p: [-0.23, 0.2, -0.37], f: [0.35, 0.25, -1], n: [0.8, 0.5, 0.2], curl: HAND.pinch }, R: { p: [0.23, 0.2, -0.37], f: [-0.35, 0.25, -1], n: [-0.8, 0.5, 0.2], curl: HAND.pinch }, cane: [0.5, -1, 0.35], stoop: 0.1,
  };
  if (!still) return { R: ON_CANE };
  // Standing about: every so often, a small thing to do with the free hand.
  const cycle = 9, k = Math.floor(clock / cycle), u = clock % cycle;
  if (u < 5.4) return { L: ON_FRONT, R: { ...ON_CANE, curl: tapping(clock) }, turn: 0.1 * w(0.09, clock), stoop: 0.05 };
  const v = u - 5.4, hold = step(0, 0.6, v) - step(2.9, 3.6, v);
  const act: CastPose[] = [
    { L: { p: [-0.2, 0.34, -0.36], f: [0.6, 0.45, 0.3], n: [0.4, -0.2, 1], curl: HAND.pinch }, turn: -0.12 }, // straightens her pearls
    { L: { p: [-0.42, 0.68, -0.1], f: [0.35, 0.85, 0.25], n: [1, 0, 0.1], curl: HAND.soft }, turn: 0.15, eyes: 'sly' }, // pats her hair
    { L: { p: [-0.18, 0.5, -0.41], f: [0.4, 0.8, 0.2], n: [0.2, -0.3, 1], curl: HAND.fist }, stoop: 0.14, eyes: 'blink', mouth: v > 1 && v < 2.6 && w(1.4, v) > 0 ? 'shock' : 'plain' }, // a cough, into her fist
    { L: { p: [-0.34, 0.25, -0.34], f: [0.4, 0.5, -0.7], n: [0.6, 0.3, 0.8], curl: HAND.flat }, stoop: 0.12, turn: 0.1 }, // looks at her nails
  ];
  const a = act[k % act.length];
  return { ...a, L: blend(ON_FRONT, a.L!, hold), R: ON_CANE, turn: (a.turn ?? 0) * hold, stoop: mix(0.05, a.stoop ?? 0.05, hold), eyes: hold > 0.7 ? a.eyes : undefined, mouth: hold > 0.7 ? a.mouth : undefined };
}

/** Fingers drumming on the cane, now and then. */
function tapping(clock: number): Curl {
  if (clock % 9 < 2.6) return HAND.grip;
  const tap = (ph: number): number => 0.86 - 0.4 * Math.max(0, w(1.6, clock, ph));
  return [0.75, tap(0), tap(-0.7), tap(-1.4), tap(-2.1)];
}
