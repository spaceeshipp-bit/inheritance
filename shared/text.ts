// Cleaning text that came from a player (names, typed chat), used by the server
// on the way in and by the end-of-match pages before they print any of it.
import { TOKEN_BRACKETS } from './controls.js';

// C0/C1 control characters and line/paragraph separators become spaces.
const CONTROL_CHARS = /[\u{0}-\u{1f}\u{7f}-\u{9f}\u{2028}\u{2029}]/gu;
// Invisible characters are removed outright: every Unicode format character
// (Cf: soft hyphen U+00AD, zero-widths U+200B-U+200F, bidi controls
// U+202A-U+202E and U+2066-U+2069, word joiner U+2060, BOM U+FEFF, tag
// characters...), private-use and lone surrogate code points, and the
// blank-looking characters that are not Cf: Hangul fillers (U+115F, U+1160,
// U+3164, U+FFA0), Braille blank U+2800, combining grapheme joiner U+034F,
// Khmer inherent vowels U+17B4-U+17B5, Mongolian variation selectors and the
// variation selectors U+FE00-U+FE0F / U+E0100-U+E01EF.
const INVISIBLE = /[\p{Cf}\p{Co}\p{Cs}\u{34f}\u{115f}\u{1160}\u{17b4}\u{17b5}\u{180b}-\u{180d}\u{180f}\u{2800}\u{3164}\u{fe00}-\u{fe0f}\u{ffa0}\u{e0100}-\u{e01ef}]/gu;
/** More than three combining marks in a row is "Zalgo" text that spills over its neighbours. */
const MARK_RUN = /(\p{M}{3})\p{M}+/gu;
/** A high surrogate with nothing after it (a length cap can cut an emoji in half). */
const HALF_PAIR_AT_END = /\p{Cs}$/u;
/** Remove control and invisible characters, tame stacked accents, collapse whitespace, cap the length. */
export function cleanText(s: string, max: number): string {
  // (The brackets mark a control's name in the game's own sentences: a name or a line may not fake one.)
  return s.replace(CONTROL_CHARS, ' ').replace(INVISIBLE, '').replace(TOKEN_BRACKETS, '').replace(MARK_RUN, '$1')
    .replace(/\s+/g, ' ').trim().slice(0, max)
    .replace(HALF_PAIR_AT_END, '') // never end on half a surrogate pair
    .trim();
}

/** At most `max` characters of a line a player wrote, cut at a word with an ellipsis. */
export function clip(s: string, max: number): string {
  const t = cleanText(s, 400);
  if (t.length <= max) return t;
  const cut = cleanText(t, max - 1);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:.!?]+$/, '')}…`;
}
