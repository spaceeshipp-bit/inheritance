// What the player can do, by name. A sentence that mentions a control, on the
// server or in the client, names it with `key('plant')`, never with a letter:
// the player's own client puts in whatever they press for it (their bound key,
// or their controller's button; client/src/controls.ts). So the server needs to
// know nothing about anyone's keys, and a prompt can never name the wrong one.

/** Everything a key can be bound to. */
export const CONTROL_IDS = [
  'forward', 'back', 'left', 'right', 'gesture', 'dance', 'whisper', 'chat', 'help', 'talk',
  'run', 'sneak', 'jump', 'grab', 'throw', 'shove', 'interact', 'plant', 'compliment', 'tattle', 'takeover',
  'bless', 'tut', 'parchment', 'cane', 'aid', 'specs', 'summon', 'playDead', 'pin', 'quick', 'lockNext', 'lockPrev',
  'pagePrev', 'pageNext', 'savePaper', 'enough',
] as const;
export type ControlId = (typeof CONTROL_IDS)[number];

/** Names a sentence can use besides: the four movement keys, looking round, both ways to lock a name, and both ways to turn a page. */
export const CONTROL_GROUPS = ['move', 'look', 'lock', 'turn'] as const;
export type TokenId = ControlId | (typeof CONTROL_GROUPS)[number];

const KNOWN: ReadonlySet<string> = new Set<string>([...CONTROL_IDS, ...CONTROL_GROUPS]);

/** The brackets of a control's name in a sentence. Taken out of everything players type (server/validate.ts). */
export const TOKEN_BRACKETS = /[\u27e6\u27e7]/g;

/** A control's name in a sentence: `Hold ${key('plant')} to plant it`. */
export const key = (id: TokenId): string => `\u27e6${id}\u27e7`;

/** A sentence cut into its words and the controls it names. */
export function splitKeys(text: string): (string | { id: TokenId })[] {
  const out: (string | { id: TokenId })[] = [];
  let last = 0;
  for (const m of text.matchAll(/\u27e6([A-Za-z]+)\u27e7/g)) {
    if (!KNOWN.has(m[1])) continue;
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push({ id: m[1] as TokenId });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
