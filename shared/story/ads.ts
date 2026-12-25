// The small ads at the foot of the front page. Some of them only run when the
// match gave them a reason to; the rest are always looking for a buyer.
import type { Facts } from './facts.js';
import { agree, cap, count, type Pen, type Slots } from './words.js';

interface Ad { title: string; text: string }

const ANYTIME: readonly Ad[] = [
  { title: 'TUITION', text: 'Crying to order. Funerals, readings, parole. Group rates for families.' },
  { title: 'FOR SALE', text: 'Matching luggage. One corner used on a cousin.' },
  { title: 'WANTED', text: 'Witness. No experience needed. Must be flexible about what was seen.' },
  { title: 'LOST', text: 'Moral compass, brass. Sentimental value only.' },
  { title: 'PERSONAL', text: 'You: rich, coughing. Me: concerned. We are related.' },
  { title: 'SERVICES', text: 'J. Pettigrew, solicitor. Wills read aloud, slowly, for effect.' },
  { title: 'FOR SALE', text: 'Ear trumpet. Hears what it likes. One lady owner.' },
  { title: 'TO LET', text: 'Attic. Would suit relative. Bolts on the outside.' },
  { title: 'PUBLIC NOTICE', text: 'The family would like to deny it. Details of what to follow.' },
  { title: 'FOR HIRE', text: 'Professional mourner. Weeps, faints, brings own sandwiches.' },
  { title: 'EVENING CLASSES', text: 'Signatures for beginners. Bring somebody else\'s.' },
  { title: 'WANTED', text: 'Spare key to a grandmother\'s. No questions. Have own tea.' },
  { title: 'FREE TO GOOD HOME', text: 'Mittens. Has been to four. They brought her back.' },
  { title: 'FOR SALE', text: 'Black suit, worn twice, both times too early.' },
  { title: 'REMEDIES', text: 'Dr Amble\'s Tonic adds ten years. Hide label from next of kin.' },
  { title: 'VACANCY', text: 'Food taster, large family. Position becomes free regularly.' },
  { title: 'MEETINGS', text: 'Disinherited Anonymous, Thursdays. Bring a chair. Yours has been sold.' },
  { title: 'FOR SALE', text: 'Sympathy cards, box of 50. Bought in a moment of optimism.' },
  { title: 'CARPETS CLEANED', text: 'Tea, sherry, ash, uncles. Discretion assured.' },
  { title: 'FLOWERS', text: 'Say it with lilies. Say it early. Say it was not you.' },
  { title: 'PHOTOGRAPHY', text: 'Family portraits. Relatives removed afterwards at no extra charge.' },
  { title: 'DRIVING LESSONS', text: 'Hearse, automatic. Must not be in a hurry, or look it.' },
  { title: 'DANCING', text: 'Tuesdays. Waltz, foxtrot, graves by arrangement.' },
  { title: 'FOR SALE', text: 'Crocodile tears, one gallon. Reason for sale: she got better.' },
  { title: 'LADDERS', text: 'Social, family and actual. The last held steady, for a fee.' },
  { title: 'LOST', text: 'Will, sealed. FOUND: will, not sealed. Finder says he has not read it, and is it true?' },
  { title: 'PEST CONTROL', text: 'Moths, mice, nephews. Humane where possible.' },
  { title: 'TEA ROOMS', text: 'Quiet corners for difficult conversations. All cups counted.' },
  { title: 'HEARING TESTS', text: 'Free. We said FREE. Results sent to family on request.' },
  { title: 'VALUATIONS', text: 'We come to you while she is out. Bring a bag.' },
];

/** Ads this match placed itself. */
function reasoned(f: Facts, pen: Pen): Ad[] {
  const out: Ad[] = [];
  const put = (title: string, lines: readonly string[], v: Slots = {}): void => { const text = pen.line(lines, v); if (text) out.push({ title, text: cap(text) }); };
  const ev = f.input.events;
  const breaks = ev.filter((e) => e.kind === 'break');
  const b = breaks.length ? pen.one(breaks) : null;
  if (b?.kind === 'break') {
    const x = f.thing(b.heirloom);
    put('FOR SALE', ['One {x}, some assembly required. Apply {by}.', 'Antique {x}. Would suit patient person with tweezers.', 'Jigsaw, 400 pieces, no picture. Formerly {aThing}.'], { x, by: b.by ? f.nm(b.by) : '', ...agree(x) });
  }
  if (breaks.length > 1) put('WANTED', ['Glue. {k} heirlooms\' worth, before anybody counts them.'], { k: cap(count(breaks.length)) });
  const stolen = ev.filter((e) => e.kind === 'steal');
  const s = stolen.length ? pen.one(stolen) : null;
  if (s?.kind === 'steal') {
    const x = f.thing(s.item);
    put(pen.roll() < 0.5 ? 'LOST' : 'MISSING', ['{v}\'s {x}. {by} is helping to look.', '{aThing}. Last seen where {v} {vwas} not. Reward. No cousins.', 'Will whoever has {v}\'s {x} please stop leaving {it} at things.'], { x, v: f.nm(s.owner), by: f.nm(s.by), vwas: 'was', ...agree(x), aThing: cap(agree(x).aThing) });
  }
  const shoved = f.cousins.filter((c) => c.shoved.length).sort((x, y) => y.shoved.length - x.shoved.length)[0];
  if (shoved) put('WANTED', ['Cushions, wearable. {v} will not be turning round to collect.', 'Suit of armour, any size, by {v}. Will take it as seen.'], { v: shoved.name });
  const pusher = f.cousins.find((c) => c.crimes.some((x) => x.kind === 'shove'));
  if (pusher) put('REMOVALS', ['{a} & Co. Cousins shifted at short notice.', '{a} & Co. No relative too heavy. Mind your backs.'], { a: pusher.name });
  const flatterer = f.cousins.find((c) => c.flattery.length > 1);
  if (flatterer) put('TUITION', ['Sincerity in a week, with {a}. Mirrors provided.', 'Learn to say “you look lovely” from {a}. Nobody has been hurt by the words.'], { a: flatterer.name });
  const zero = f.cousins.find((c) => c.share === 0);
  if (zero) put('ROOM WANTED', ['{v}, tidy, disinherited. Will share. Has nothing to share.'], { v: zero.name });
  const max = Math.max(...f.cousins.map((c) => c.share));
  const heir = f.cousins.filter((c) => c.share === max);
  if (heir.length === 1) put('LOCKSMITH', ['Wanted by {h}, today, before the others finish their tea.', 'Seven locks changed for {h}. Can also do yours. Do ring before {h} does.'], { h: heir[0].name });
  if (f.dead.length && pen.roll() < 0.4) put('APOLOGY', ['The wreaths sent to {nana} were premature. Please keep them somewhere cool.'], { nana: f.nana });
  if (ev.some((e) => e.kind === 'ash')) put('FOUND', ['Grandfather, on doormat. Owner may collect with dustpan.', 'Grandfather, most of. Apply all rooms.']);
  const cat = f.cousins.find((c) => c.cats.length);
  if (cat) put('PETS', ['Cat, one, slightly thrown. Not to go to {a}.'], { a: cat.name });
  if (ev.some((e) => e.kind === 'overboard')) put('SWIMMING LESSONS', ['For families. Fully clothed, no notice given.']);
  if (ev.some((e) => e.kind === 'buried')) put('FOR SALE', ['Coffin, ex-display. Knocking noise. Otherwise as new.']);
  const eaten = f.cousins.find((c) => c.served.length);
  if (eaten) {
    put('LAUNDRY', ['Gravy removed from relatives. Relatives removed from gravy, extra.']);
    put('FOR SALE', ['Dumbwaiter, one careless owner. Smells of lamb, and of {v}.'], { v: eaten.name });
  }
  if (ev.some((e) => e.kind === 'tannoy')) put('VOICE COACHING', ['Be heard on every floor and recognised on none.']);
  return out;
}

/** `n` ads with no two titles alike: two or three from this match where it gave any, the rest from the usual people. */
export function adsFor(f: Facts, pen: Pen, n: number): Ad[] {
  const out: Ad[] = [];
  const draw = (from: readonly Ad[], upTo: number): void => {
    const pool = [...from];
    while (out.length < upTo && pool.length) {
      const [ad] = pool.splice(pen.int(0, pool.length - 1), 1);
      if (!out.some((o) => o.title === ad.title)) out.push(ad);
    }
  };
  draw(reasoned(f, pen), pen.int(2, 3));
  draw(ANYTIME, n);
  return out.map((ad) => ({ ad, k: pen.roll() })).sort((a, b) => a.k - b.k).map((x) => x.ad);
}

/** Titles of the ads that need no reason (tests). */
export const ANY_AD_TITLES: readonly string[] = ANYTIME.map((a) => a.title);
