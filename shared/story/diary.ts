// Nana's Diary: one page in her own hand, written the evening after, about
// what she believed of each cousin. Every belief starts from something she
// really perceived (or notably failed to), and the solicitor has pencilled the
// truth in beside it. She is never in doubt. She is frequently wrong.
//
// For each cousin every entry the log can support is a candidate; wrong ones
// score higher, no two entries on a page work the same way if it can be
// helped, and nothing the reading's margin already told is told again.
import { DUMBWAITER } from '../constants.js';
import { EMOTES, type EmoteId } from '../emotes.js';
import type { MapId } from '../maps/types.js';
import type { DiaryPage, NanaReason } from '../types.js';
import { gather, guiltyBetween, quoted, rapSheet, type Crime, type Dossier, type Facts, type StoryInput } from './facts.js';
import { Pen, agree, cap, dayOf, list, plural, printed, said, saidFull, times, type Slots } from './words.js';

export type BeliefKind =
  | 'misheard' | 'framed' | 'tattle' | 'flattery' | 'errand' | 'quiet' | 'behind' | 'rude' | 'shove' | 'crash' | 'thief' | 'near'
  | 'whim-tut' | 'whim-bless' | 'left' | 'mourner' | 'grave' | 'ash' | 'tannoy' | 'coffin' | 'gravy' | 'swim' | 'cane' | 'promise' | 'cat' | 'nap' | 'nothing';

interface Candidate {
  kind: BeliefKind;
  /** How good it is: wrong beats right, strange beats plain. */
  score: number;
  wrong: boolean;
  belief: readonly string[];
  truth: readonly string[];
  slots: Slots;
}

const OPENINGS: Record<MapId, readonly string[]> = {
  manor: [
    'The whole family came to tea. Nobody mentioned the will, all afternoon, very loudly.',
    'Family round. I counted the spoons before and I have counted them since.',
    'They all came. They said it was to see me. They looked mostly at the ceilings, for damp.',
    'Ten rooms and a staircase, and every one of them wanted to stand exactly where I was sitting.',
    'A full house today. Somebody measured the landing. For a carpet, they said.',
  ],
  carehome: [
    'Visiting day. They all came at once, like buses, and like buses they wanted money.',
    'The family came to Sunny Pines. Matron asked if they were bailiffs. I said not yet.',
    'Visitors. I missed the bingo for this. Mrs Cribbins won a flannel that was rightfully mine.',
    'They came to see how I was. I was fine. They took it bravely.',
  ],
  parlour: [
    'The family took me coffin shopping. Everyone was so keen. Several had brought a tape measure.',
    'We went to choose my coffin. They all said take your time, and looked at their watches.',
    'A day at Pettigrew & Sons. I only said I was tired. They had the car out in four minutes.',
    'I went to try coffins. I have had worse mattresses. I have had worse company in them, too.',
  ],
  cruise: [
    'At sea with the family. They keep asking whether I would like to stand nearer the rail.',
    'Day one of the cruise. The family are being so attentive that I have moved my chair away from the edge.',
    'A cruise, all of us together, and nowhere to go. I chose it for that.',
    'Sea air. The family say it will do me good. They have been reading the insurance to each other.',
  ],
};
/** The day she did not get up from her lie-down and a cousin did instead. */
const NEW_NANA: readonly string[] = [
  'Had a lie down after lunch and got up feeling like a different person. The family have been so much more polite since.',
  'I had a little sleep, and woke up with somebody else\'s knees. I have decided to say nothing. It all still seems to be mine.',
  'I went to lie down, and then it was me who got up. I had not realised she could hear all that.',
];
const WEATHER = ['Drizzle', 'Overcast, inside and out', 'Damp', 'Bright, with relatives', 'Fog, or my spectacles', 'Close', 'Rain later. Family now', 'Windy, mostly at lunch'];
const PLACE: Record<MapId, string> = { manor: 'Harrowgate', carehome: 'Room 12', parlour: 'Pettigrew & Sons', cruise: 'At sea' };

const CLOSINGS: readonly string[] = [
  'All in all I think I had the measure of them. I miss very little.',
  'I went to bed quite certain about every one of them. It is a gift.',
  'They think I do not notice. I notice everything. I have written it all down here so I can check.',
  'Tomorrow I may change it all round again. It keeps them visiting.',
  'A lovely day. I do hope they all come back. I have not finished with them.',
  'Mr Pettigrew asked if I was sure. I said I had never needed to be.',
  'They are none of them as clever as they think, and I am.',
  'I shall sleep soundly. I generally do, from about four o\'clock.',
  'It is a comfort to know one\'s own family inside out. Lamb tomorrow.',
  'If any of them is reading this: put it back where you found it, and I know it was you.',
  'I have been fair. I have been more than fair. I have been guessing, but fairly.',
];
const NOTES_BAD: readonly string[] = [
  'I make that {score} out of 100. I have witnessed blindfolded raffles that did better. J. Pettigrew, solicitor',
  '{score} out of 100. A coin would have got 50, and the coin would not have needed tea. J. Pettigrew, solicitor',
  '{score} out of 100. The guilty have asked me to pass on their thanks. J. Pettigrew, solicitor',
  '{score} out of 100. I have seen better detection from the furniture. J. Pettigrew, solicitor',
  'Judgement: {score} out of 100. It is legally binding, which is the worrying part. J. Pettigrew, solicitor',
];
const NOTES_MID: readonly string[] = [
  '{score} out of 100. Right about as often as the weather forecast, and delivered in the same tone. J. Pettigrew, solicitor',
  '{score} out of 100. Some of this is justice. I could not tell you which. J. Pettigrew, solicitor',
  '{score} out of 100. She could have done it with her eyes shut, and for some of it she did. J. Pettigrew, solicitor',
  '{score} out of 100. In law we call this “the benefit of the doubt”, and there is a good deal of doubt. J. Pettigrew, solicitor',
  'I make it {score} out of 100. She will tell you it was all of them. J. Pettigrew, solicitor',
];
/** Nobody did anything: there was nothing to be right or wrong about. */
const NOTES_NONE: readonly string[] = [
  'Nobody did anything wrong today. She has marked them down for it. J. Pettigrew, solicitor',
  'A day without a single crime. I have advised her not to get used to it. J. Pettigrew, solicitor',
  'There was nobody to be right about. I have never seen her so put out. J. Pettigrew, solicitor',
];
const NOTES_GOOD: readonly string[] = [
  '{score} out of 100. I have begun to wonder whether she is deaf at all. J. Pettigrew, solicitor',
  '{score} out of 100. Wrong in nearly every particular and right about nearly all of them. J. Pettigrew, solicitor',
  '{score} out of 100. I asked her how. She said “Pardon?” J. Pettigrew, solicitor',
  '{score} out of 100. I shall be paying my own mother a visit. J. Pettigrew, solicitor',
  '{score} out of 100. She got there by several wrong roads, but she got there. J. Pettigrew, solicitor',
];

/** What she takes each rude gesture for, at the distance she sees it from, and what it was. */
const TAKEN_FOR: Partial<Record<EmoteId, readonly (readonly [belief: string, truth: string])[]>> = {
  moon: [
    ['{n} showed me something today. I have not had my eyes tested since, and I do not intend to.', 'She is right not to.'],
    ['{n} has such a round, honest face. A little pale.', 'It was not {n}\'s face.'],
  ],
  'coffin-measure': [
    ['{n} was measuring up beside me. Curtains, I hope. They do want doing.', 'It was for a box. She was the contents.'],
    ['{n} had the tape measure out. So good with their hands. A shelf, I expect.', '{n} was measuring her, for a coffin, and rounding down.'],
  ],
  'the-bird': [
    ['{n} waved to me with just the one finger. No sense in tiring the others.', 'It was not a wave.'],
    ['{n} put a finger up. A question, I suppose, but they never asked it.', 'It was more of a statement.'],
  ],
  raspberry: [
    ['{n} blew me a kiss across the room. Rather a wet one.', 'It was a raspberry.'],
    ['{n} has a nasty chest. I could hear it from my chair.', '{n} is in excellent health. It was a raspberry.'],
  ],
  'nose-thumb': [
    ['{n} has taken up the trumpet. I could not hear a note, but the fingering was good.', 'There is no trumpet.'],
    ['{n} saluted me. We were always a forces family.', 'It is not a salute in any of the forces.'],
  ],
  'money-count': [
    ['{n} was counting on their fingers. Sums were never their strong point, bless them.', 'It was her money. The sum was correct.'],
    ['{n} was rubbing their fingers together. I must have the heating looked at.', 'It was not the cold. It was the money.'],
  ],
  'gold-digger': [
    ['{n} did a little dance for me. A cha-cha, very nearly.', 'It was the gold-digger shimmy. The clue is in the name.'],
    ['{n} was shimmying. In my day we had that looked at.', 'It has been looked at. It is greed.'],
  ],
  'grave-stomp': [
    ['{n} was stamping about. Cold feet. I shall knit something.', '{n} was dancing on her grave, some way in advance.'],
    ['{n} was treading in the turf, I think, though we were indoors.', 'It was a rehearsal. The turf was hers.'],
  ],
  'funeral-march': [
    ['{n} walks beautifully. Slow, upright, arms out. They could go into service.', '{n} was carrying an imaginary coffin. She was in it.'],
    ['{n} has slowed down such a lot lately. So considerate, on a carpet.', 'It was a funeral march. Hers.'],
  ],
  'hip-replacement': [
    ['{n} did an impression of somebody with a terrible walk. I laughed till I had to sit down.', 'It was an impression of her.'],
    ['{n} was walking badly. I offered them the name of my man.', 'It was her walk. It was very accurate.'],
  ],
};

/** What she made of each thing she misheard (MISHEARD, shared/constants.ts). The truth beside it says what it was. */
const HEARD_AS: Record<string, readonly string[]> = {
  'Shove you, Nana?': ['{n} asked, ever so politely, if they could shove me. I said not before lunch.'],
  'Glove shoe, banana!': ['{n} came over and said “{heard}” I believe it is a game. I said pears.'],
  'Love stew, Nana?': ['{n} asked me if I love stew. I do. Nobody else in this family has ever thought to ask.'],
  'It was HYMN!': ['{n} tells me it was a hymn. I always said there was a good soul in there somewhere.', '“{heard}” said {n}, with such feeling. So few of them go to church now.'],
  'Is it ham?': ['{n} asked me if it was ham. It was tongue. I thought that they might have offered to share it.', '“{heard}” {n} says to me, right in the middle of everything. A growing child.'],
  'It was tin?': ['{n} asked me if it was tin. It is silver, and it is staying where it is.', '“{heard}” said {n}. I said it is hallmarked, dear, and I know how many there are.'],
  "I'll pinch your pills!": ['{n} told me to my face that they would pinch my pills. I do like a bit of honesty.'],
  "I'll stretch your bills!": ['{n} has offered to do something about my bills. Stretch them, I think it was. So clever with money.'],
  'Aisle, fetch the hills!': ['“{heard}” said {n}. A psalm, I think. I said amen.'],
  'Was it me?': ['{n} asked me if it was them. I said I expected so.'],
  "Wasn't tea!": ['{n} says it wasn\'t tea. I thought it tasted odd. I had two cups.'],
  'Was then he!': ['“{heard}” {n} said to me. All that money on schools.'],
  'You look lumpy today, Nana.': ['{n} told me I look lumpy. It is the cushion. I have moved the cushion, and I have moved {n}.'],
  'Ooh, look, lovely tray, Nana.': ['{n} admired my tray. It is a nice tray. They are not getting it.'],
  'You cook lovely toast, Nana.': ['{n} praised my toast. I have not made toast since 1987. It must have been very good.'],
  "Nana, look, I'm a bear!": ['“{heard}” said {n}. I said of course you are.'],
  'Banana, cook over there!': ['{n} called me a banana and told me to go and cook. I have made a note of it, in the will.'],
  'Nana, hook over chair!': ['{n} wanted something hooked over a chair. I kept my coat on. I have seen how they look at that coat.'],
  'Starry!': ['{n} said “{heard}” and looked quite overcome. A poet. There is one in every family, and it is a worry.'],
  'Saury?': ['{n} offered me a saury. It is a sort of fish. I said not on a {day}.'],
  'Sari!': ['{n} shouted “{heard}” at me. I said I would sooner a cardigan.'],
  'Kelp!': ['{n} was shouting “{heard}” Seaweed, at their age.'],
  'Yelp!': ['{n} said “{heard}” I do not know why they announce it. In my day we just yelped.'],
  'Help?': ['{n} asked me if I wanted help. I said no thank you, I am quite comfortable.'],
};

/** Which of her beliefs the reading's margin has already told (by the reason it printed). */
export function toldKind(r: Pick<NanaReason, 'why'>): BeliefKind | null {
  const w = r.why;
  if (/where it shouldn't be$/.test(w)) return 'framed';
  if (/ was near /.test(w)) return 'near';
  if (/^saw .* at a shove$/.test(w)) return 'shove';
  if (/^saw .* at (a broken|the favourite) heirloom$/.test(w)) return 'crash';
  if (/^saw .* at (a theft|planting evidence)$/.test(w)) return 'thief';
  if (/ was dripping gravy$/.test(w)) return 'gravy';
  if (/^saw /.test(w)) return 'rude';
  if (/ left the dinner table$/.test(w)) return 'left';
  if (/ told her it was /.test(w)) return 'tattle';
  if (/ ran her errand$/.test(w)) return 'errand';
  if (/ said such lovely things$/.test(w)) return 'flattery';
  if (w === 'a feeling in her bones') return 'whim-tut';
  if (w === 'a soft spot for them') return 'whim-bless';
  return null;
}

/** Every entry the log can support for one cousin. */
function candidates(f: Facts, d: Dossier): Candidate[] {
  const out: Candidate[] = [];
  const n = d.name;
  const hidden = d.crimes.filter((c) => !c.seen);
  const guilty = d.crimes.length > 0;
  const did = rapSheet(f, d.crimes);
  const didHidden = rapSheet(f, hidden);
  const add = (kind: BeliefKind, score: number, wrong: boolean, belief: readonly string[], truth: readonly string[], slots: Slots = {}): void => {
    if (belief.length && truth.length) out.push({ kind, score, wrong, belief, truth, slots: { n, did, hid: didHidden, share: d.share, ...slots } });
  };

  // What they said, as it reached her.
  const calls = d.misheard.filter((m) => m.seen);
  // "It was HIM!" is what everybody says; anything else is a better story.
  const call = calls.find((m) => m.line !== 1) ?? calls[f.input.seed % Math.max(1, calls.length)];
  for (const m of call ? [call] : []) {
    const recent = d.shoved.find((s) => s.t <= m.t && m.t - s.t < 10);
    const justDone = guiltyBetween(d, m.t - 20, m.t);
    const after = rapSheet(f, d.crimes.filter((c) => c.t > m.t), 2);
    // Told tales a moment before: then we know who they meant.
    const tale = d.tattlesMade.find((x) => Math.abs(x.t - m.t) < 3);
    const accused = tale ? f.nm(tale.accused) : '';
    const v = { day: dayOf(f.input.seed), accused, heard: saidFull(m.heard), said: said(m.said), o: recent ? f.nm(recent.by) : '', after };
    const truth: readonly string[] =
      m.line === 1 ? (accused ? ['It was “{said}”, meaning {accused}. {accused} got away with it.', '“{said}” was the accusation, and {accused} was the him.', '{n} was informing on {accused}. It took some courage, and it reached her as that.', 'It was “{said}”, with a finger pointed at {accused}. She admired the finger.', '{n} meant {accused}, and could hardly have been plainer. It was not enough.', '“{said}” {n} said, of {accused}, who has not stopped smiling.'] : ['It was “{said}” Nobody ever found out who.', 'It was “{said}” An accusation. It has been filed under groceries.', '“{said}”, in fact. Several people looked relieved.'])
        : m.line === 2 ? ['What {n} said was “{said}”', '“{said}” was the offer. It is not known what she thinks she agreed to.']
          : m.line === 3 ? (justDone ? ['It was “{said}”, unprompted. It was, though.', '“{said}” were the words. {n} {did}.'] : guilty ? ['It was “{said}” For the moment that was true.'] : ['It was “{said}” It wasn\'t, either. It never was, all day.'])
            : m.line === 5 ? ['It was “{said}” There was nothing over there. That was the point of over there.', '“{said}”, in fact. She was looking at the wrong thing even before that.']
              : m.line === 6 ? (guilty ? ['It was “{said}” It covered rather a lot. {n} {did}.', 'It was an apology. She will not be getting another.'] : ['It was “{said}” {n} had nothing to be sorry for, which is why {n} said it.'])
                : m.line === 7 ? (recent ? ['It was “{said}” {o} had just pushed them.', 'It was “{said}” It was about {o}, and it was urgent.'] : ['It was “{said}” None came.'])
                  : after ? ['It was “{said}” Then {n} {after}.', 'It was “{said}” The feeling passed. {n} {after}.'] : ['It was “{said}” The kindest thing said all day, and it never arrived.'];
    add('misheard', 9.3, true, HEARD_AS[m.heard] ?? [
      '{n} came over specially to say “{heard}” I thanked them. One does.',
      '“{heard}” said {n}, quite distinctly. I have written it down in case it is a password.',
      '{n} said “{heard}” and seemed to want an answer. I said Thursdays.',
      'Had a proper talk with {n} at last. “{heard}” they said, and I could not have put it better.',
      '{n} said “{heard}” I worry about that one.',
      '“{heard}” {n} tells me. The things they learn at university.',
    ], truth, v);
  }

  // Their belongings, found where a guilty person would leave them.
  for (const x of d.framed.slice(0, 1)) {
    add('framed', 8.7, true, [
      'Found {n}\'s {item} lying about, bold as brass. Dropped in the getaway, I should think.',
      '{n} has gone and left their {item} at the scene of the crime. It is always the little things that hang them.',
      '{n}\'s {item}, practically at my feet. It was as good as a signature.',
      'I asked myself, who would leave {n}\'s {item} there? And the answer came to me: {n}. I have read all of Agatha Christie.',
      'If {n} did not want to be suspected, {n} should not have left {aThing} behind. I was not born yesterday. I have the certificate.',
    ], [
      '{o} put {it} there.',
      '{o} left {it} there on purpose, and then stood where the view was good.',
      'As evidence it was perfect. {o} had seen to that.',
      '{o} stole {it}, carried {it} over and set {it} down by hand. It was the most care {o} took over anything all day.',
      '{n} had been robbed. {o} had been thorough.',
      '{It} arrived with {o}. {n} was left with the explaining.',
    ], { item: x.item, o: f.nm(x.by), ...agree(x.item) });
  }

  // What the others told her.
  const lie = d.tattlesOn.find((t) => !guiltyBetween(d, t.t - 30, t.t));
  const tat = lie ?? d.tattlesOn[0];
  if (tat) {
    const o = f.nm(tat.by);
    const theirs = f.by.get(tat.by);
    const od = theirs ? rapSheet(f, theirs.crimes, 2) : '';
    const believed = d.will.some((w) => w.moved < 0 && w.t >= tat.t && w.t - tat.t < 20);
    add('tattle', lie ? 8.5 : 5, !!lie === believed, believed ? [
      '{o} tells me it was {n}. I did not catch what. But {o} has such an honest voice, the parts I get of it.',
      '{o} came to me about {n}, in confidence. {o} hates to gossip. You could see it hurting.',
      'It is always {n}, according to {o}, and {o} would know. {o} is always there.',
    ] : [
      '{o} says {n} is a wrong \'un. Jealousy. So ugly in the young.',
      '{o} came over to tell tales about {n}. I nodded. I find it moves them along.',
      '{o} had a good deal to say about {n}. I had my eye on the trifle.',
      '{o} tried to turn me against {n}. I turned over instead.',
      '{o} whispered something dreadful about {n}. I said and the same to you, dear.',
    ], lie ? [
      '{n} had done nothing.', '{n} had done nothing. {o} {od}.', 'There was no truth in it. {o} simply wanted to be first.', '{n} was innocent. {o} was nearby, which in this family is the same as evidence.', 'It was invented, on the way over, by {o}.',
      'Not {n}. Not that time. {o} {od}.',
    ] : believed ? ['{o} was telling the truth. It may have been an accident.', 'A rare collaboration between {o} and the facts.'] : ['{o} was telling the truth, and has not tried it since.', 'It was all true. {n} {did}.'], { o, od });
  }

  // Sweet talk that reached her.
  const sweet = d.flattery.filter((c) => !EMOTE_LINES.has(c.line));
  if (sweet.length) {
    const first = sweet[0];
    const after = rapSheet(f, d.crimes.filter((c) => c.t > first.t && c.t - first.t < 45), 2);
    add('flattery', guilty ? 7 : 3.5, guilty, [
      '{n} came all that way across the room to say something nice, and went all the way back again. Manners.',
      '{n} says I look lovely. {n} is not the sort to say a thing just because it is untrue.',
      '{n} told me they love me, and wanted nothing for it. I asked twice.',
      ...(sweet.length > 1 ? ['{n} came over {k} just to be kind to me. I shall not forget it, I have put it in the will.', 'Kind words from {n}, {k}. You cannot fake that sort of repetition.'] : ['One kind word from {n}, out of nowhere, like a bird hitting the window.']),
    ], guilty ? [
      ...(after ? ['Straight from there, {n} {after}.', 'The compliment took two seconds. Then {n} {after}.'] : []),
      '{n} also {did}. It did not come up.', 'In the same visit {n} {did}. {n} loves her very much.',
    ] : ['As far as I can establish, {n} meant it. I have checked twice.', '{n} is either sincere or the best of them.'], { k: times(sweet.length), after });
  }

  // Errands.
  const errand = d.errands[0];
  if (errand) {
    const catCrime = d.cats[0];
    add('errand', guilty ? 7.2 : 4, guilty, errand.wish === 'tea' ? [
      '{n} brought my tea with not one drop in the saucer. You cannot teach that. It is in the blood.',
      'Tea from {n}. Weak, but so was the Vicar, and I was fond of him.',
    ] : errand.wish === 'pills' ? [
      '{n} found my pills. There are some in this family who would have let me go on looking.',
      '{n} brought my pills and watched me take them. So caring. They asked how many was too many.',
    ] : [
      '{n} brought Mittens to me, held properly, under the arms. Mittens does not go to just anybody.',
      '{n} fetched Mittens. I judge people by how a cat leaves them, and she left {n} at once, but politely.',
    ], errand.wish === 'fetch-cat' && catCrime ? ['{n} is also the one who threw her at the {x}.'] : guilty ? [
      'The same hands had a busy day. {n} {did}.', '{n} also {did}. The errand was the short part of the day.', 'True. {n} {did} as well, but nobody rang a bell for that.',
    ] : ['True, and {n} did nothing else all day, good or bad. The others have remarked on it.', 'Entirely true. I had to sit down.'], { x: catCrime ? f.thing(catCrime.heirloom) : '' });
  }

  // Behind her back.
  const back = d.rude.find((r) => r.atNana && !r.seen);
  if (back) {
    add('behind', 9.2, true, [
      'I do feel that {n} is right behind me. I cannot say that of all of them.',
      'It is a comfort at my time of life to have somebody like {n} in the background.',
      'Did not see much of {n}, but I had such a strong sense of their support.',
      'Whatever happens, I know I shall have {n} at my back.',
      '{n} has been behind me from the start. You can feel a thing like that.',
      'I never have to look round for {n}. I simply know they are there.',
      '{n} is the one I would turn to. I must remember to, one day.',
    ], [
      '{n} was right behind her. {n} {emote}.', 'Quite literally. {n} stood there and {emote}.', '{n} was there, certainly. {n} {emote} while they were at it.', 'About two yards behind her, in fact. {n} {emote}, and left.',
    ], { emote: EMOTES[back.emote].did });
  }

  // To her face, more or less.
  const dying = (t: number): boolean => f.dead.some((x) => t >= x.from && t <= x.to);
  const face = d.rude.find((r) => r.atNana && r.seen && !dying(r.t));
  if (face) {
    const took = TAKEN_FOR[face.emote];
    const tutted = d.will.some((w) => w.moved < 0 && w.t >= face.t && w.t - face.t < 20);
    if (tutted) add('rude', 6, false, ['{n} did something at me that I have not seen since the Navy was in.', '{n} made a gesture. I may be short-sighted, but I was married forty years. I know that one.'], ['She was right. {n} {emote}.', 'It was exactly what she thought it was. {n} {emote}.'], { emote: EMOTES[face.emote].did });
    else if (took) {
      const [belief, truth] = took[f.input.seed % took.length];
      add('rude', 9.4, true, [belief], [truth]);
    }
  }

  // Playing dead: who came, and what they did about it.
  const wept = d.flattery.find((c) => dying(c.t));
  if (wept) {
    const next = rapSheet(f, d.crimes.filter((c) => c.t > wept.t), 2);
    add('mourner', 7.8, guilty, ['{n} wept over my body. Real tears. I nearly stayed down, they were doing so well.', 'I died for a few seconds and {n} came straight over. It is nice to know who would.', '{n} made such a noise over my body that I got up again out of politeness.', 'I must die more often. I had no idea {n} felt that way.'],
      next ? ['{n} recovered well, and then {n} {next}.', 'The grief lasted as long as she did. {n} {next}.'] : guilty ? ['Beforehand, {n} {did}. The tears may have been about that.'] : ['They were real, as far as anybody can tell. {n} had not read the will.'], { next });
  }
  const danced = d.rude.find((r) => r.seen && dying(r.t));
  const crimeOver = d.crimes.find((c) => c.seen && dying(c.t));
  if (danced || crimeOver) {
    add('grave', 8.2, false, ['I lay there with one eye open and watched {n}. I have never felt more alive.', 'I was dead for a few seconds and {n} did not waste one of them. That is a worker.', 'I died, briefly, and {n} got on with things. I have made a note of which things.'],
      ['{n} {act}. She saw all of it.', 'She was not asleep. {n} {act}, thinking that she was worse than asleep.'], { act: danced ? EMOTES[danced.emote].did : rapSheet(f, [crimeOver as Crime]) });
  }

  // What she saw with her own eyes.
  const sawShove = d.crimes.find((c) => c.kind === 'shove' && c.seen && c.victim && c.victim !== f.input.grandma && !dying(c.t));
  if (sawShove) {
    const v = f.nm(sawShove.victim as string);
    const all = d.crimes.filter((c) => c.kind === 'shove').length;
    const first = f.by.get(sawShove.victim as string)?.crimes.find((c) => c.kind === 'shove' && c.victim === d.id && !c.seen && c.t < sawShove.t);
    add('shove', first ? 8.8 : all > 2 ? 6.6 : 5.5, !!first, ['Saw {n} push {v}, with my own eyes, such as they are.', '{n} gave {v} a shove right in front of me. In my day we at least said excuse me.', '{n} sent {v} flying. No follow-through. I did not raise them to stop at one.'],
      first ? ['{v} had pushed {n} first. She was facing the other way for that one.', 'It was a reply. {v} had started it, out of her sight.']
        : all > 1 ? ['She saw one. There were {all}.', 'That was one of {all}. The rest were better hidden.'] : ['It was the only shove {n} gave all day, and she was looking. Some people have no luck.', 'Correct. {n} has asked me to say that {v} slipped.'], { v, all });
  }
  const sawBreak = d.crimes.find((c) => c.kind === 'break' && c.seen && !dying(c.t));
  if (sawBreak) {
    add('crash', 5.8, false, ['Caught {n} with the {x}, and then heard the last of the {x}.', '{n} and the {x} were together, and then only {n} was.'],
      sawBreak.favourite ? ['It was her favourite. {n} is asked not to come to the house for a while.', 'It was the one thing in the building she actually loved. {n} chose well.'] : ['She saw it perfectly. {n} maintains it was like that already, on the way down.', 'All true. The {x} is not expected to make a statement.'], { x: sawBreak.thing });
  }
  const sawThief = d.crimes.find((c) => (c.kind === 'steal' || c.kind === 'plant') && c.seen && c.victim);
  if (sawThief) add('thief', 5.6, false, ['{n} was carrying {v}\'s {x} about. Borrowing is how it starts. Then it is silver.', 'Saw {n} with {v}\'s {x}. I expect it was a surprise for {v}.'], ['It was a surprise for {v}.', '{v} is still under the impression it was mislaid.'], { v: f.nm(sawThief.victim as string), x: sawThief.thing });

  // Blamed for standing there.
  for (const a of d.accused) {
    const c = a.crime !== null ? f.input.events[a.crime] : null;
    if (!c || !('by' in c) || !c.by || c.by === d.id || c.kind === 'plant') continue;
    if (c.kind !== 'break' && c.kind !== 'shove' && c.kind !== 'steal') continue;
    add('near', 8.6, true, [
      c.kind === 'break' ? 'Something went smash, and there was {n} beside it, having a face.' : 'There was a commotion and there was {n}, right in the middle of it, looking innocent. Nobody looks that innocent.',
      'When there is trouble I look for whoever is nearest. It was {n}. It was good enough for the police in my day.',
    ], [
      c.kind === 'break' ? '{o} broke it. {n} was guilty of standing there.' : '{o} did it. {n} was guilty of standing there.', 'It was {o}. {n} had only come to see what the noise was.',
    ], { o: f.nm(c.by) });
    break;
  }

  // Grey shoes, voices from above, lids and rails.
  const ash = d.ash.find((a) => a.seen);
  if (ash) add('ash', 9.3, true, ['{n} has new grey shoes. Suede, I think. Somebody is doing well for themselves.', '{n} has let their shoes go a shocking grey. I shall leave them some polish.'],
    ash.pushedBy ? ['The grey is Grandpa. {o} pushed {n} into him.', 'They were clean this morning. {o} pushed {n} into Grandpa.'] : ['The grey is Grandpa.', 'The grey is Grandpa. {n} had walked straight through him.'], { o: ash.pushedBy ? f.nm(ash.pushedBy) : '' });
  const spoke = d.tannoy.find((t) => !t.seen);
  if (spoke) add('tannoy', 9.1, true, ['A voice from the ceiling said “{text}” I said thank you, Lord, and is that all?', 'Somebody on the loudspeaker said “{text}” The staff here are very frank.', 'Heard a voice say “{text}” Nobody there. I said amen to be on the safe side.'],
    ['It was {n}, at reception, with a finger on the button.', 'That was {n}. The management has asked for its microphone back.'], { text: saidFull(quoted(spoke.text, 100)) });
  const shut = d.buried[0];
  if (shut) add('coffin', 8.9, true, ['{n} had a little lie down in one of the coffins. Always was a sensible sleeper.', 'There was a slam, and then no {n}. Then {n} again. I did not like to ask.', '{n} tried a coffin for me, to see if it was comfy. Nobody asked them to. That is love.'],
    shut.by ? ['{o} put {n} in there and shut the lid.', '{n} did not lie down. {o} saw to it that {n} fell down, in the right place.'] : ['{n} fell in. The lid did the rest.'], { o: shut.by ? f.nm(shut.by) : '' });
  // The best ride for her page is one she met the end of.
  const ride = d.served.find((e) => e.sawGravy !== undefined) ?? d.served.find((e) => e.by !== f.input.grandma);
  if (ride) {
    const met = ride.sawGravy;
    const own = ride.by === f.input.grandma;
    const tutted = met !== undefined && d.will.some((w) => w.via === 'tut' && w.t >= met && w.t - met < DUMBWAITER.gravy);
    add('gravy', met !== undefined ? 9.35 : 8.2, true, met === undefined ? [
      'Lost sight of {n} for a bit. Gone down to help with the washing-up, I expect. Somebody has to.',
      'Looked round for {n} and there was no {n}. Then there was. I put it down to the sherry.',
      '{n} slipped out for a minute. One does not ask. We all get to that age.',
    ] : tutted ? [
      '{n} walked in covered in gravy. I took some off their share. I did not need to know what it was for.',
      '{n} was brown to the ears and leaving a trail. I have never seen anybody look so guilty, so I saw to it.',
    ] : [
      '{n} was brown all over, and shining. Somebody has been abroad and not said.',
      '{n} came past covered in gravy. I said nothing. I have hidden the trifle.',
      '{n} has been at the gravy with both hands and, by the look of it, both feet.',
      'There was a smell of Sunday lunch, and when I looked it was {n}.',
      '{n} has taken to wearing brown. It does not suit them, and it is coming off on the door handles.',
    ], own ? ['{n} got that in the dumbwaiter. {n} got into the dumbwaiter by way of her cane.', 'She did that herself, with the cane, and had forgotten it by the time the gravy came round.']
      : ride.by ? ['{o} pushed {n} into the dumbwaiter. The gravy was in there already.', 'That was {o}, by way of {hatch}. {n} was only the contents.', '{n} was in the dumbwaiter. It was {o} who sent it down.', '{o} had posted {n} through {hatch}, without a stamp.']
        : ['{n} fell into the dumbwaiter. Nobody pushed. I asked everybody, and they were all sorry to have missed it.'], { o: ride.by && !own ? f.nm(ride.by) : '', hatch: ride.hatch });
  }
  const swim = d.overboard[0];
  if (swim) add('swim', 9, true, ['{n} went for a dip in all their clothes. We had an uncle like that. He was very happy.', '{n} left early, over the side. I do like a person who knows when to go.'],
    swim.by ? ['{o} pushed them.', 'It was not a dip. It was {o}.'] : ['Nobody pushed them. We have checked, because nobody could believe it.'], { o: swim.by ? f.nm(swim.by) : '' });

  const caned = d.caned[0];
  if (caned) {
    const before = guiltyBetween(d, 0, caned.t);
    add('cane', before ? 4.8 : 7, !before, ['Gave {n} a tap with the cane. It does them good and it does me good.', 'I found {n} within reach, so I used the cane. One has to keep one\'s eye in.'],
      before ? ['{n} had it coming. She did not know that. She just had the cane out.', 'By then, {n} {did}. The two facts have never met.'] : ['{n} had done nothing. {n} had been standing within reach.', 'There was no charge. There has been no apology.']);
  }
  const left = d.leftTable[0];
  if (left) {
    const away = rapSheet(f, d.crimes.filter((c) => c.t >= left.t - 20 && c.t <= left.t + 25), 2);
    add('left', away ? 7.8 : 5.4, !!away, ['{n} left the table and was gone some while. A weak bladder. It comes down from the grandfather.', '{n} got down without asking and missed the sprouts. I suppose that is the point of it.'],
      away ? ['While {n} was out, {n} {away}.', '{n} had not gone for the reason given. {n} {away}.'] : ['{n} only went for a wander. Nobody believes it, including me.', 'For once it was exactly what it looked like. I was as surprised as anybody.'], { away });
  }

  // Our Little Secret.
  if (d.promised.length) {
    const also = f.cousins.filter((c) => c.id !== d.id && c.promised.length).map((c) => c.name);
    const top = Math.max(...f.cousins.map((c) => c.share));
    add('promise', also.length ? 9.8 : 8, also.length > 0 || d.share < top, ['Told {n} it was all going to them, and not to tell a soul. The little face! It cost me nothing.', 'I whispered to {n} that they are my favourite. Well, they were nearest.'],
      also.length ? ['She said the same to {also}.', 'It has also all gone to {also}.'] : d.share === top ? ['Astonishingly, she meant it.', 'It more or less did go to {n}. {n} did not believe a word of it.'] : ['{n} got {share}%.', '{n} has framed the moment. {n} got {share}%.'], { also: list(also) });
  }

  // The cat, by hearsay.
  const cat = d.cats[0];
  if (cat && !errand) add('cat', 8.7, true, ['They say Mittens broke the {x}. I will not hear a word against her. She was brought up on that shelf.', 'It seems Mittens has learned to fly, and that {n} was there when she did. What a thing to witness.'],
    ['Mittens was thrown. {n} has a good arm.', '{n} was not a witness. {n} was the launch.'], { x: f.thing(cat.heirloom) });

  // Asleep on the spot (their player had gone).
  if (d.naps.length) {
    const back = d.naps[d.naps.length - 1].up;
    add('nap', back ? 6.8 : 8.2, true, ['{n} fell asleep standing up, in the middle of the carpet. I have never felt so understood.', '{n} nodded off while the others were talking about money. The only one of them with any manners.'],
      back ? ['{n} had been cut off, and came back as soon as they could. In case they were cut off.', 'It was a bad line. {n} came round, and asked what they had missed, in per cent.'] : ['{n} had been cut off. Not in that sense. Though do see the will.', 'It was a bad line. {n} is still asleep there now, and has been dusted.']);
  }

  // Edits she could not have told you the reason for.
  const reasonless = (w: { t: number }): boolean => {
    const near = (t: number): boolean => t <= w.t && w.t - t <= 20;
    return !(d.accused.some((x) => near(x.t)) || d.framed.some((x) => near(x.t)) || d.tattlesOn.some((x) => near(x.t)) || d.flattery.some((x) => near(x.t))
      || d.errands.some((x) => near(x.t)) || d.leftTable.some((x) => near(x.t)) || d.rude.some((x) => x.seen && near(x.t)) || d.crimes.some((x) => x.seen && near(x.t))
      || d.served.some((x) => x.sawGravy !== undefined && near(x.sawGravy)));
  };
  const own = d.will.filter((w) => w.via !== 'takeover' && Math.abs(w.moved) >= 3);
  const tutted = own.find((w) => w.moved < 0 && reasonless(w));
  if (tutted) add('whim-tut', guilty ? 5 : 7.4, !guilty, ['Took some off {n}. I had a reason at the time, and I stand by it, whatever it was.', 'Cut {n} down a little. They know what they did.', 'I did not like the look of {n} today. I could not see {n}, but I did not like the look of them.'],
    guilty ? ['As it happens, {n} {did}. She had no way of knowing. She did not know.', 'They did know. {n} {did}. It was still a guess.'] : ['They do not. Nor does anybody.', '{n} had done nothing. {n} would like that minuted.']);
  const blessed = own.find((w) => w.moved > 0 && reasonless(w));
  if (blessed) add('whim-bless', guilty ? 7.3 : 4.2, guilty, ['Put {n} up a bit. No reason. It keeps the rest of them sharp.', 'A little more for {n}. They put me in mind of somebody. It will come to me.', 'I have always had a soft spot for {n}. I shall have it seen to.'],
    guilty ? ['{n} {did}.', 'For the record, {n} {did}. The soft spot has been noted.'] : ['{n} had done nothing to deserve it, or anything else.', 'It was the nicest thing that happened to {n} all day, and {n} was not told why.']);

  // Nothing at all to go on. Always true of somebody.
  const known = calls.length + d.flattery.length + d.errands.length + d.tattlesOn.length + d.crimes.filter((c) => c.seen).length + d.framed.length;
  if (hidden.length && !known) {
    add('quiet', 7.6 + Math.min(1.5, hidden.length * 0.3), true, ['Hardly a peep out of {n}. I respect that. I was a quiet child.', '{n} kept to themselves all day. Shy, that one. I must draw them out.', 'I must make more of {n}. I do not believe I saw them do a single thing.', '{n} was no trouble. You would hardly know they were in the house.'],
      ['{n} {hid}. She saw none of it.', 'That was the idea. {n} {hid}.', '{n} {hid}, all of it out of her sight, which is what the quiet was for.']);
  }
  add('nothing', guilty ? 2.6 : 3, guilty, guilty ? [
    'I have written “{n}” here and nothing whatever comes to mind. A restful child.', '{n} was there, I am told.', '{n} made no impression on me at all, and I mean that as praise.',
  ] : [
    '{n} did nothing all day. I do not trust it.', 'I cannot think of a thing to say about {n}. That is how it starts.', '{n} sat so still that I had a look for the switch.', 'If {n} wanted anything, {n} did not say so. Deep, that is. Deep and expensive.',
    '{n} kept looking at me, and I kept looking at {n}. We are both good at it.', 'Nobody has said a word against {n}. I find that very suspicious in this house.', '{n}: no trouble. See also: no use.', 'I waited all day for {n} to try something. My tea went cold.',
  ], guilty ? ['{n} {did}.', 'What ought to come to mind is that {n} {did}.', 'For completeness, {n} {did}.'] : [
    '{n} did do nothing. It is the only alibi in the family.', 'Correct. {n} did nothing whatever, and got {share}% for it.', 'There is nothing to correct. I have sharpened the pencil anyway.', '{n} has done nothing, and has not been thanked for it.',
    'I followed {n} about for a while, professionally. We both sat down.', 'No crimes, no compliments, {share}%. It is the best hourly rate in the room.', '{n} may simply be nice. I have not come across it before in this line of work.', 'I can find nothing against {n}. I have billed for the looking.',
  ]);
  return out;
}

/** Sweet gestures go in the log as compliments under the gesture's name: not something to quote as said. */
const EMOTE_LINES = new Set(Object.values(EMOTES).map((e) => e.name));

/** Write the page. */
export function writeDiary(input: StoryInput): DiaryPage {
  const f = gather(input);
  const pen = new Pen(input.seed ^ 0x3d1a27);
  const told = new Map<string, BeliefKind | null>((input.told ?? []).map((r) => [r.target, toldKind(r)]));
  const open = f.cousins.map((d) => ({ d, c: candidates(f, d).filter((x) => x.kind === 'nothing' || x.kind !== told.get(d.id)).map((x) => ({ ...x, score: x.score + pen.roll() * 3 })) }));
  // Best first over the whole family, each kind of entry once if that can be managed.
  const chosen = new Map<string, Candidate>();
  const kinds = new Map<BeliefKind, number>();
  while (chosen.size < open.length) {
    let best: { id: string; c: Candidate; s: number } | null = null;
    for (const o of open) {
      if (chosen.has(o.d.id)) continue;
      for (const c of o.c) {
        const s = c.score - 3.5 * (kinds.get(c.kind) ?? 0);
        if (!best || s > best.s) best = { id: o.d.id, c, s };
      }
    }
    if (!best) break;
    chosen.set(best.id, best.c);
    kinds.set(best.c.kind, (kinds.get(best.c.kind) ?? 0) + 1);
  }
  const entries = f.cousins.map((d) => {
    const c = chosen.get(d.id) as Candidate;
    return { id: d.id, name: d.name, belief: cap(pen.line(c.belief, c.slots)), truth: cap(pen.line(c.truth, c.slots)), wrong: c.wrong, net: d.net };
  });
  const storm = input.events.some((e) => e.kind === 'break' && e.thunder);
  const notes = input.grandmaScore >= 70 ? NOTES_GOOD : input.grandmaScore >= 45 ? NOTES_MID : NOTES_BAD;
  const spotless = Object.values(input.sabotage).every((n) => !n);
  const wrongs = entries.filter((e) => e.wrong).length;
  return printed({
    heading: `${dayOf(input.seed)}. ${PLACE[input.map] ?? PLACE.manor}. ${storm ? 'Thunder' : pen.line(WEATHER)}.`,
    opening: f.usurper ? pen.line(NEW_NANA) : pen.line(OPENINGS[input.map] ?? OPENINGS.manor),
    entries,
    closing: pen.line(CLOSINGS),
    footnote: `${wrongs ? `Mistaken about ${wrongs === entries.length ? 'all of them' : plural(wrongs, 'cousin')}${!spotless && notes === NOTES_GOOD ? ', and still ' : '. '}` : ''}${pen.line(spotless ? NOTES_NONE : notes, { score: input.grandmaScore })}`,
  });
}
