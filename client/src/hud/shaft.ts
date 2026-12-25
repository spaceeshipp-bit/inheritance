// The passenger's view of the dumbwaiter: a brick shaft going up past them in
// the dark, a sliver of light at each floor, the lift attendant's remarks, and
// the one thing they can do about it (ring the bell). Then, tipped out, a few
// seconds of looking at the scullery through gravy.
import { key } from '../../../shared/controls.js';
import { DUMBWAITER } from '../../../shared/constants.js';
import { el, setText } from '../util.js';
import { say } from './keycaps.js';

/** What is called out on the way down. */
const FLOORS = ['Going down. Mind your knees.', 'Mezzanine: mice, dust, a previous cousin.', 'Below stairs: scullery, drains, gravy.'] as const;
/** The call `t` s into the ride. */
export function floorCall(t: number): string {
  return FLOORS[Math.min(FLOORS.length - 1, Math.max(0, Math.floor((t / DUMBWAITER.ride) * FLOORS.length)))];
}

/** How long the gravy takes to run off your eyes (s; the CSS animation's length). */
const LENS_SECS = 3.4;

/** Gravy running down from the top edge (viewBox 0 0 100 50, stretched to the screen). */
const RUNS = 'M0,0 H100 V7 C98,8 97,16 95,16 C93,16 93,9 90,8 C87,7 87,24 84,24 C81,24 82,9 78,8 C74,7 74,13 71,13 C68,13 69,6 64,6 C60,6 61,17 58,17 C55,17 56,6 51,5 C46,4 47,11 43,11 C39,11 40,6 36,6 C32,6 33,29 29,29 C26,29 27,8 23,8 C19,8 20,15 17,15 C14,15 15,8 11,8 C8,8 9,21 6,21 C3,21 3,10 0,9 Z';

export class ShaftView {
  readonly root = el('div', 'shaft-dark');
  readonly lens = el('div', 'gravy-lens');
  private call = el('div', 'shaft-call');
  private how = el('div', 'shaft-how');
  private since: number | null = null;
  private lensOff = 0;

  constructor() {
    const words = el('div', 'shaft-words');
    words.append(this.call, this.how);
    this.root.append(el('div', 'shaft-bricks'), el('div', 'shaft-light'), words);
    this.lens.innerHTML = `<svg viewBox="0 0 100 50" preserveAspectRatio="none"><path class="back" d="${RUNS}"/><path d="${RUNS}"/></svg>`;
  }

  /** Every frame: are they in it (`t`: seconds, any clock). */
  frame(riding: boolean, t: number): void {
    if (riding) {
      this.since ??= t;
      setText(this.call, floorCall(t - this.since));
      say(this.how, `${key('interact')} rings the bell. Somebody may even mind.`);
    } else if (this.since !== null) {
      this.since = null;
      this.lensOff = t + LENS_SECS;
    }
    this.root.classList.toggle('on', riding);
    this.lens.classList.toggle('on', t < this.lensOff);
  }
}
