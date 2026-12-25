// Synthesised sound effects (WebAudio only, no files). Each voice schedules
// its own nodes into `out` starting at `t` and returns its duration.

import type { EmoteSound } from '../../../shared/emotes.js';
import { emoteSynth, isEmoteSound } from './emotesynth.js';

export type SfxKind =
  | 'crash' | 'step' | 'quill' | 'whistle' | 'cane' | 'oof' | 'ding' | 'thunder' | 'clink' | 'tut' | 'bless' | 'pop' | 'summon'
  /** Heirlooms' last words, after the crash: the clock's dying chime, the teapot's whistle, the portrait tearing, Grandpa's poof, the bust's crack. */
  | 'chime' | 'kettle' | 'rip' | 'poof' | 'crack'
  /** Mittens, airborne. */
  | 'yowl'
  /** Knuckles on a coffin lid, from the inside; the lid slamming. */
  | 'knock' | 'slam'
  /** The dumbwaiter: its doors clapping shut, the rope and its pulley, the bell on its spring, and what lands at the bottom. */
  | 'hatch' | 'hoist' | 'jingle' | 'splat'
  /** The tannoy's two-note chime before an announcement. */
  | 'dingdong'
  | 'whoosh' | EmoteSound;

export interface SynthCtx { ctx: AudioContext; noise: AudioBuffer; out: AudioNode; t: number; rand: () => number }

export function env(ctx: AudioContext, t: number, attack: number, peak: number, decay: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  return g;
}

export function noiseSrc(s: SynthCtx, t: number, dur: number): AudioBufferSourceNode {
  const n = s.ctx.createBufferSource();
  n.buffer = s.noise;
  n.loop = true;
  n.start(t, s.rand() * 1.5, dur + 0.05);
  return n;
}

export function tone(s: SynthCtx, type: OscillatorType, f0: number, f1: number, t: number, dur: number): OscillatorNode {
  const o = s.ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  o.start(t);
  o.stop(t + dur + 0.05);
  return o;
}

export function filter(ctx: AudioContext, type: BiquadFilterType, f: number, q = 1): BiquadFilterNode {
  const b = ctx.createBiquadFilter();
  b.type = type;
  b.frequency.value = f;
  b.Q.value = q;
  return b;
}

export function synth(kind: SfxKind, s: SynthCtx): number {
  const { ctx, out, t, rand } = s;
  if (isEmoteSound(kind)) return emoteSynth(kind, s);
  switch (kind) {
    case 'crash': {
      // Porcelain: a bright noise burst, ringing partials, and a dull thud.
      const n = noiseSrc(s, t, 0.9);
      const hp = filter(ctx, 'highpass', 1800, 0.7);
      const e = env(ctx, t, 0.003, 1.0, 0.6);
      n.connect(hp).connect(e).connect(out);
      for (let i = 0; i < 6; i++) {
        const f = 2200 + rand() * 4200;
        const o = tone(s, 'sine', f, f * 0.98, t + rand() * 0.08, 0.9);
        const g = env(ctx, t, 0.002, 0.12, 0.4 + rand() * 0.6);
        o.connect(g).connect(out);
      }
      const thud = tone(s, 'sine', 140, 60, t, 0.25);
      const tg = env(ctx, t, 0.005, 0.7, 0.22);
      thud.connect(tg).connect(out);
      return 1.2;
    }
    case 'step': {
      const n = noiseSrc(s, t, 0.1);
      const lp = filter(ctx, 'lowpass', 500 + rand() * 300, 1.5);
      const e = env(ctx, t, 0.004, 0.5, 0.07);
      n.connect(lp).connect(e).connect(out);
      return 0.12;
    }
    case 'quill': {
      for (let i = 0; i < 4; i++) {
        const t0 = t + i * 0.14 + rand() * 0.05;
        const n = noiseSrc(s, t0, 0.12);
        const bp = filter(ctx, 'bandpass', 3500 + rand() * 2500, 4);
        const e = env(ctx, t0, 0.01, 0.35, 0.09);
        n.connect(bp).connect(e).connect(out);
      }
      return 0.7;
    }
    case 'whistle': {
      // Hearing-aid feedback squeal.
      const o = tone(s, 'sine', 2600, 3400, t, 0.9);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 7;
      const lg = ctx.createGain();
      lg.gain.value = 60;
      lfo.connect(lg).connect(o.frequency);
      lfo.start(t);
      lfo.stop(t + 1);
      const e = env(ctx, t, 0.08, 0.25, 0.8);
      o.connect(e).connect(out);
      return 1;
    }
    case 'cane': {
      const o = tone(s, 'triangle', 220, 120, t, 0.12);
      const e = env(ctx, t, 0.002, 0.9, 0.12);
      o.connect(e).connect(out);
      const n = noiseSrc(s, t, 0.04);
      const bp = filter(ctx, 'bandpass', 2200, 2);
      const e2 = env(ctx, t, 0.001, 0.6, 0.03);
      n.connect(bp).connect(e2).connect(out);
      return 0.2;
    }
    case 'oof': {
      const f0 = 170 + rand() * 60;
      const o = tone(s, 'sawtooth', f0, f0 * 0.55, t, 0.32);
      const f1 = filter(ctx, 'bandpass', 650, 3);
      const f2 = filter(ctx, 'bandpass', 1100, 4);
      const e = env(ctx, t, 0.02, 0.9, 0.3);
      o.connect(f1).connect(e);
      o.connect(f2).connect(e);
      e.connect(out);
      return 0.4;
    }
    case 'ding': {
      [1318.5, 1760].forEach((f, i) => {
        const t0 = t + i * 0.13;
        const o = tone(s, 'sine', f, f, t0, 1.2);
        const o2 = tone(s, 'sine', f * 2, f * 2, t0, 0.6);
        const e = env(ctx, t0, 0.005, 0.4, 1.1);
        const e2 = env(ctx, t0, 0.005, 0.1, 0.5);
        o.connect(e).connect(out);
        o2.connect(e2).connect(out);
      });
      return 1.5;
    }
    case 'chime': {
      // A spring lets go (sproing), then the clock strikes three times, slower and flatter each time.
      const sp = tone(s, 'sine', 900, 300, t, 0.5);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 22;
      const lg = ctx.createGain();
      lg.gain.value = 120;
      lfo.connect(lg).connect(sp.frequency);
      lfo.start(t);
      lfo.stop(t + 0.5);
      sp.connect(env(ctx, t, 0.005, 0.35, 0.45)).connect(out);
      [[0.35, 523, 0.9], [0.95, 494, 1.1], [1.8, 440, 1.6]].forEach(([dt, f, dec]) => {
        for (const [k, a] of [[1, 0.5], [2.76, 0.18], [5.4, 0.08]]) {
          const o = tone(s, 'sine', f * k, f * k * 0.995, t + dt, dec + 0.2);
          o.connect(env(ctx, t + dt, 0.004, a, dec)).connect(out);
        }
      });
      return 3.6;
    }
    case 'kettle': {
      // The teapot's last whistle, going flat as it dies.
      const o = tone(s, 'sine', 2300, 1500, t + 0.15, 1.0);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 9;
      const lg = ctx.createGain();
      lg.gain.value = 40;
      lfo.connect(lg).connect(o.frequency);
      lfo.start(t + 0.15);
      lfo.stop(t + 1.2);
      o.connect(env(ctx, t + 0.15, 0.08, 0.22, 0.9)).connect(out);
      const n = noiseSrc(s, t + 0.15, 0.9);
      n.connect(filter(ctx, 'bandpass', 3000, 3)).connect(env(ctx, t + 0.15, 0.05, 0.12, 0.8)).connect(out);
      return 1.2;
    }
    case 'rip': {
      // Canvas tearing: crackling noise, a few quick bursts.
      for (let i = 0; i < 7; i++) {
        const t0 = t + 0.1 + i * 0.06 + rand() * 0.03;
        const n = noiseSrc(s, t0, 0.08);
        n.connect(filter(ctx, 'bandpass', 1400 + rand() * 1600, 1.2)).connect(env(ctx, t0, 0.002, 0.9, 0.06)).connect(out);
      }
      return 0.7;
    }
    case 'poof': {
      // Grandpa, airborne: a soft low whoosh of ash.
      const n = noiseSrc(s, t + 0.08, 1.0);
      const lp = filter(ctx, 'lowpass', 700, 0.7);
      lp.frequency.setValueAtTime(1400, t + 0.08);
      lp.frequency.exponentialRampToValueAtTime(250, t + 0.9);
      n.connect(lp).connect(env(ctx, t + 0.08, 0.05, 0.8, 0.85)).connect(out);
      return 1.1;
    }
    case 'crack': {
      // Plaster: a hard crack and a heavy thud.
      const n = noiseSrc(s, t, 0.06);
      n.connect(filter(ctx, 'highpass', 2500, 0.8)).connect(env(ctx, t, 0.001, 0.9, 0.05)).connect(out);
      const o = tone(s, 'sine', 95, 45, t + 0.03, 0.35);
      o.connect(env(ctx, t + 0.03, 0.004, 0.9, 0.3)).connect(out);
      return 0.45;
    }
    case 'dingdong': {
      // Ding (E5), dong (C5): bell-ish sines with a soft overtone.
      [[0, 659], [0.45, 523]].forEach(([dt, f]) => {
        for (const [k, a] of [[1, 0.45], [2, 0.12], [3, 0.05]]) {
          const o = tone(s, 'sine', f * k, f * k, t + dt, 1.4);
          o.connect(env(ctx, t + dt, 0.01, a, 1.2)).connect(out);
        }
      });
      return 1.9;
    }
    case 'knock': {
      // Three muffled raps on wood.
      for (let i = 0; i < 3; i++) {
        const t0 = t + i * 0.16 + rand() * 0.02;
        const o = tone(s, 'sine', 210 + rand() * 30, 140, t0, 0.12);
        o.connect(env(ctx, t0, 0.002, 0.8, 0.1)).connect(out);
        const n = noiseSrc(s, t0, 0.04);
        n.connect(filter(ctx, 'bandpass', 900, 1.5)).connect(env(ctx, t0, 0.001, 0.35, 0.03)).connect(out);
      }
      return 0.6;
    }
    case 'slam': {
      // A heavy lid coming down: a deep boom and a woody clack.
      const o = tone(s, 'sine', 110, 40, t, 0.6);
      o.connect(env(ctx, t, 0.003, 1.0, 0.5)).connect(out);
      const n = noiseSrc(s, t, 0.12);
      n.connect(filter(ctx, 'bandpass', 700, 1.2)).connect(env(ctx, t, 0.001, 0.8, 0.1)).connect(out);
      return 0.7;
    }
    case 'hatch': {
      // Two wooden doors meeting, their brass rattling after.
      for (const [dt, f, a] of [[0, 150, 1], [0.045, 190, 0.7]] as const) {
        tone(s, 'triangle', f, f * 0.45, t + dt, 0.2).connect(env(ctx, t + dt, 0.002, a, 0.16)).connect(out);
        noiseSrc(s, t + dt, 0.08).connect(filter(ctx, 'bandpass', 1300, 1)).connect(env(ctx, t + dt, 0.001, a, 0.06)).connect(out);
      }
      for (let i = 0; i < 6; i++) {
        const t0 = t + 0.09 + i * 0.05 + rand() * 0.015, f = 2300 + rand() * 1500;
        tone(s, 'square', f, f * 0.97, t0, 0.05).connect(filter(ctx, 'bandpass', f, 6)).connect(env(ctx, t0, 0.001, 0.2 * 0.75 ** i, 0.04)).connect(out);
      }
      return 0.6;
    }
    case 'hoist': {
      // Down it goes: the rope grumbling round, and a pulley nobody has oiled since the war, a squeak a turn.
      const D = 4.6;
      const rope = ctx.createGain();
      rope.gain.setValueAtTime(0.0001, t);
      rope.gain.linearRampToValueAtTime(0.45, t + 0.4);
      rope.gain.setValueAtTime(0.45, t + D - 0.4);
      rope.gain.linearRampToValueAtTime(0.0001, t + D);
      noiseSrc(s, t, D).connect(filter(ctx, 'bandpass', 240, 1.4)).connect(rope).connect(out);
      for (let t0 = t + 0.35, i = 0; t0 < t + D - 0.35; t0 += 0.52 + rand() * 0.05, i++) {
        // Eee-orr: up on the pull, down on the let-go.
        const up = 760 + rand() * 70 + (i % 3) * 25;
        const eee = tone(s, 'sawtooth', up, up * 1.55, t0, 0.17);
        eee.connect(filter(ctx, 'bandpass', 1900, 5)).connect(env(ctx, t0, 0.04, 0.75, 0.14)).connect(out);
        const orr = tone(s, 'sawtooth', up * 1.1, up * 0.72, t0 + 0.24, 0.13);
        orr.connect(filter(ctx, 'bandpass', 1300, 5)).connect(env(ctx, t0 + 0.24, 0.03, 0.45, 0.11)).connect(out);
      }
      return D;
    }
    case 'jingle': {
      // A servants' bell yanked on its spring: the clapper goes back and forth, slower and softer.
      let t0 = t;
      for (let i = 0; i < 9; i++) {
        const a = 0.34 * 0.76 ** i, f = i % 2 ? 2190 : 2093;
        for (const [m, g] of [[1, 1], [2.76, 0.45], [5.4, 0.18]] as const) tone(s, 'sine', f * m, f * m, t0, 0.35).connect(env(ctx, t0, 0.001, a * g, 0.3)).connect(out);
        t0 += 0.07 + i * 0.006;
      }
      return 1.3;
    }
    case 'splat': {
      // The doors fly open, a beat, then a cousin and two quarts of gravy reach the flagstones; and a last drip.
      noiseSrc(s, t, 0.05).connect(filter(ctx, 'bandpass', 1000, 1)).connect(env(ctx, t, 0.001, 0.5, 0.05)).connect(out);
      const t0 = t + 0.32;
      tone(s, 'sine', 120, 45, t0, 0.3).connect(env(ctx, t0, 0.003, 0.6, 0.26)).connect(out);
      const wet = filter(ctx, 'lowpass', 2600, 4);
      wet.frequency.setValueAtTime(2600, t0);
      wet.frequency.exponentialRampToValueAtTime(260, t0 + 0.38);
      noiseSrc(s, t0, 0.5).connect(wet).connect(env(ctx, t0, 0.004, 0.68, 0.4)).connect(out);
      for (let i = 0; i < 6; i++) {
        const t1 = t0 + 0.16 + i * 0.085 + rand() * 0.04 + (i === 5 ? 0.45 : 0), f = 260 + rand() * 260;
        tone(s, 'sine', f, f * 2.1, t1, 0.06).connect(env(ctx, t1, 0.004, 0.32, 0.055)).connect(out);
      }
      return 1.7;
    }
    case 'yowl': {
      // A cat's indignant wail: a sawtooth through a vowel-ish band, rising then sliding down, with a wobble.
      const o = tone(s, 'sawtooth', 520, 380, t, 0.95);
      o.frequency.setValueAtTime(520, t);
      o.frequency.linearRampToValueAtTime(880, t + 0.3);
      o.frequency.exponentialRampToValueAtTime(360, t + 0.9);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 11;
      const lg = ctx.createGain();
      lg.gain.value = 25;
      lfo.connect(lg).connect(o.frequency);
      lfo.start(t);
      lfo.stop(t + 0.95);
      const f1 = filter(ctx, 'bandpass', 1100, 4);
      f1.frequency.setValueAtTime(800, t);
      f1.frequency.linearRampToValueAtTime(1500, t + 0.3);
      f1.frequency.linearRampToValueAtTime(900, t + 0.9);
      o.connect(f1).connect(env(ctx, t, 0.06, 0.7, 0.85)).connect(out);
      return 1;
    }
    case 'thunder': {
      const n = noiseSrc(s, t, 3.2);
      const lp = filter(ctx, 'lowpass', 220, 0.8);
      const e = env(ctx, t + 0.1, 0.25, 1.2, 2.8);
      n.connect(lp).connect(e).connect(out);
      return 3.4;
    }
    case 'clink': {
      [3800, 5200].forEach((f, i) => {
        const o = tone(s, 'sine', f, f, t + i * 0.09, 0.3);
        const e = env(ctx, t + i * 0.09, 0.002, 0.25, 0.25);
        o.connect(e).connect(out);
      });
      return 0.5;
    }
    case 'tut': {
      for (let i = 0; i < 2; i++) {
        const t0 = t + i * 0.17;
        const n = noiseSrc(s, t0, 0.03);
        const bp = filter(ctx, 'bandpass', 2600, 6);
        const e = env(ctx, t0, 0.001, 0.9, 0.025);
        n.connect(bp).connect(e).connect(out);
      }
      return 0.4;
    }
    case 'bless': {
      [880, 1108.7, 1318.5].forEach((f, i) => {
        const t0 = t + i * 0.08;
        const o = tone(s, 'sine', f, f, t0, 0.7);
        const e = env(ctx, t0, 0.01, 0.22, 0.6);
        o.connect(e).connect(out);
      });
      return 0.9;
    }
    case 'summon': {
      // A little brass hand bell.
      [1046.5, 1568].forEach((f) => {
        for (let k = 0; k < 3; k++) {
          const t0 = t + k * 0.22;
          const o = tone(s, 'triangle', f, f, t0, 0.5);
          const e = env(ctx, t0, 0.003, 0.18, 0.45);
          o.connect(e).connect(out);
        }
      });
      return 1;
    }
    case 'whoosh': {
      // A shove's swing through the air: band-passed noise sweeping up, then away.
      const n = noiseSrc(s, t, 0.3);
      const bp = filter(ctx, 'bandpass', 380, 1.4);
      bp.frequency.setValueAtTime(380, t);
      bp.frequency.exponentialRampToValueAtTime(1900, t + 0.13);
      bp.frequency.exponentialRampToValueAtTime(700, t + 0.27);
      const e = env(ctx, t, 0.04, 0.7, 0.22);
      n.connect(bp).connect(e).connect(out);
      return 0.32;
    }
    case 'pop':
    default: {
      const o = tone(s, 'sine', 660, 990, t, 0.06);
      const e = env(ctx, t, 0.003, 0.2, 0.06);
      o.connect(e).connect(out);
      return 0.1;
    }
  }
}
