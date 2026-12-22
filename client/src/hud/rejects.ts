// What Grandma is told when the server turns down a change to the will
// (`will-rejected`). One line per reason code the server sends (server/match.ts
// and shared/will.ts), in the game's voice; never the bare code.

import { key } from '../../../shared/controls.js';

/** Every reason code the server sends with `will-rejected`. */
export const REJECT_REASONS = [
  'budget', 'rolling', 'zero-needs-parchment', 'no-room', 'unknown-target', 'no-op',
  'not-now', 'needs-parchment', 'frozen', 'rejected',
] as const;

const TEXT: Record<string, string> = {
  budget: "You've changed the will enough for one visit, dear.",
  rolling: 'Steady on. The quill needs a rest.',
  'zero-needs-parchment': `Cutting someone off entirely takes the full parchment (${key('parchment')}).`,
  'no-room': "That share can't go any further.",
  'unknown-target': "Who? You don't recall a grandchild by that name.",
  'no-op': 'Nothing to change.',
  'not-now': 'Not now, dear. The will can wait for the next visit.',
  'needs-parchment': `Open the full parchment first (${key('parchment')}).`,
  frozen: "You've had a fall. The will stands as it is.",
  rejected: "The quill won't have it.",
};

/** The line for a rejection reason (keycaps.ts draws its keys). Unknown codes get the generic line, never the code. */
export function rejectText(reason: string): string {
  return Object.hasOwn(TEXT, reason) ? TEXT[reason] : TEXT.rejected;
}
