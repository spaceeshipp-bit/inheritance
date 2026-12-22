// Practice rounds (GDD, "First launch"): a short visit against bots with a
// checklist the server ticks off as you do each thing. As a cousin: flatter
// Nana, steal from a cousin and plant it, break an heirloom, pull a face
// behind her back. As Grandma: spectacles, hearing aid, Bless, Tut, the will.
// Only the server can see what you really did, so it tells you each tick.
import { key } from './controls.js';
import type { Role } from './types.js';

export type PracticeRole = Role;

export interface PracticeStep {
  id: string;
  /** The checklist line. */
  text: string;
  /** How to do it (shown for the next step not yet done; names controls with key()). */
  hint: string;
}

export const PRACTICE: Record<PracticeRole, { minutes: number; steps: PracticeStep[] }> = {
  cousin: {
    minutes: 4,
    steps: [
      { id: 'compliment', text: 'Pay Nana a compliment', hint: `Walk up close to her, hold ${key('compliment')} and pick "Love you, Nana!".` },
      { id: 'steal', text: "Pinch a cousin's item", hint: `Creep up behind a cousin (hold ${key('sneak')} to sneak) and press ${key('interact')}.` },
      { id: 'plant', text: 'Plant it as evidence', hint: `With the stolen item, hold ${key('plant')} somewhere Nana will find it.` },
      { id: 'break', text: 'Break an heirloom', hint: `Grab a vase (hold ${key('grab')}) and throw it (hold ${key('throw')}, then let go), or shove a cousin into a pedestal (${key('shove')}).` },
      { id: 'cheek', text: 'Pull a face behind her back', hint: `Get behind Nana, face her, hold ${key('gesture')} and pick the raspberry.` },
    ],
  },
  grandma: {
    minutes: 3,
    steps: [
      { id: 'specs', text: 'Put your spectacles on', hint: `Press ${key('specs')}: you see sharply for a few seconds.` },
      { id: 'aid', text: 'Turn up your hearing aid', hint: `Press ${key('aid')} and listen.` },
      { id: 'bless', text: 'Bless a flatterer', hint: `Look at a cousin being sweet to you and press ${key('bless')}.` },
      { id: 'tut', text: 'Tut a wrong-doer', hint: `Catch a cousin misbehaving, look at them and press ${key('tut')}.` },
      { id: 'parchment', text: 'Rewrite the will', hint: `Press ${key('parchment')}, drag a share, and press ${key('parchment')} again.` },
    ],
  },
};

export function isPracticeRole(x: unknown): x is PracticeRole {
  return x === 'cousin' || x === 'grandma';
}
