// The newspaper's copy: each house's paper, and what it can say about each
// kind of story. {a} is who did it, {v} who it was done to, {x} a thing (with
// {aThing}, {it}, {was} to agree with it), {day} the day of the week. Lines
// whose slots are empty are never used. Nothing here is a player's text.
import type { MapId } from '../maps/types.js';

export interface House {
  title: string;
  mottoes: readonly string[];
  price: readonly string[];
  weather: readonly string[];
  /** Who the paper asks about what happened... */
  quotes: readonly string[];
  /** ...and about who got what. */
  money: readonly string[];
  /** What each size of share comes to, largest first: [least %, what they get]. */
  gets: readonly (readonly [number, readonly string[]])[];
}

export const HOUSES: Record<MapId, House> = {
  manor: {
    title: 'The Harrowgate Mourning Post',
    mottoes: ['All the news that is left', 'Read by the bereaved, and by the hopeful', 'Est. 1802. Contested since 1803'],
    price: ['one silver spoon', 'tuppence, or offers', 'sixpence (heirs, ninepence)'],
    weather: ['Damp in the east wing. Damp in the west wing.', 'Dry, like the sherry. Gone by six, like the sherry.', 'Portraits falling from the north.'],
    quotes: [
      'The gardener, who saw it through a window, has moved to a better window.',
      '“They have always been close,” said the butler. “It is how they reach each other.”',
      'The ancestors, whose portraits line the gallery, are understood to be facing the wall by choice.',
      'The housekeeper has asked whether any more of this will be on the carpet.',
    ],
    money: ['The butler has given notice, and kept a copy of the will.', 'The bank has sent a man round with a tape measure and a sorry expression.', 'Portraits of the losers will be hung in the coal cellar.'],
    gets: [
      [100, ['Every brick of it']], [45, ['The house, and the draught', 'The house and its debts']], [30, ['The east wing and its bats', 'The house, less one wall']],
      [22, ['The library, not the books', 'Four bedrooms, no beds']], [16, ['The billiard room, one ball', 'The conservatory, in panes', 'The scullery, and what lives there']],
      [10, ['One staircase, buyer collects', 'The key to the greenhouse', 'The good gravel']], [5, ['Half a suit of armour', 'The better hatstand']], [1, ['A spoon', 'One curtain']], [0, ['A firm handshake', 'Directions to the gate', 'The weather']],
    ],
  },
  carehome: {
    title: 'The Sunny Pines Recliner',
    mottoes: ['Large print, small mercies', 'The paper that sits with you', 'Delivered before lunch. Lunch is at eleven'],
    price: ['one custard cream', 'free with a clean plate', 'two biscuits, no pink ones'],
    weather: ['Twenty-six degrees in all rooms, at all times.', 'Unknown. The windows only open an inch.', 'Outlook: car park.'],
    quotes: [
      '“I have sixpence on the quiet one,” said a resident, moving her chair for a better view.',
      'Matron says visiting hours are to be cut to visiting minutes.',
      'The bingo was stopped for as long as it took to see who won, and then the bingo was resumed.',
      '“You get this with the nice families too,” said a member of staff, sweeping.',
    ],
    money: ['Several residents have offered to adopt the winner.', 'The home has asked, while everybody is here, about the arrears.', '“They will be back on Sunday,” said Matron of the losers. “They always forget to stop.”'],
    gets: [
      [100, ['The lot, and the armchair']], [45, ['The savings and the good chair', 'The bungalow she never mentioned']], [30, ['The savings book, first half', 'The bungalow, less the roof']],
      [22, ['The television and its remote', 'Her seat at the bingo, for life']], [16, ['The premium bonds, unlucky ones', 'One stairlift, no stairs', 'The caravan, on bricks']],
      [10, ['The good blanket', 'The biscuit tin (buttons)', 'The view of the car park']], [5, ['A jigsaw, nearly', 'Her library fines']], [1, ['One slipper', 'A mint, unwrapped']], [0, ['A visitor\'s sticker', 'The parking ticket', 'The washing-up']],
    ],
  },
  parlour: {
    title: 'The Daily Remains',
    mottoes: ['You will be in it eventually', 'Every reader a future subject', 'Read by people with time on their hands'],
    price: ['all that you have', 'an arm, or 90p', 'pay on the way out'],
    weather: ['Still. Very still.', 'Cold, by arrangement.', 'Six feet of it, turning to clay.'],
    quotes: [
      '“We do a family rate,” said Mr Pettigrew, who had been watching and doing the sum.',
      'Mr Pettigrew has measured everybody present, to save time later.',
      '“In thirty years I have not had one complaint,” said Mr Pettigrew, “until this family tried them.”',
      'The hearse was kept running throughout, for warmth.',
    ],
    money: ['Mr Pettigrew, who also does the flowers, has offered the losers a wreath at cost.', '“It was just the same with the pharaohs,” said Mr Pettigrew.', 'The losers have asked for their coffin deposits back. She is keeping hers.'],
    gets: [
      [100, ['Everything but the coffin']], [45, ['The estate. Flowers extra', 'The money, and a lift home in the hearse']], [30, ['Most of the estate, none of the tact', 'The plot next door']],
      [22, ['The brass handles', 'First refusal on the organ']], [16, ['A wreath, second hand', 'The hymn books', 'The hat, with veil']],
      [10, ['The ham sandwiches', 'One black glove', 'Six matching bearers, one hour']], [5, ['A box of tissues, opened', 'Some of the lilies']], [1, ['An order of service', 'A brochure']], [0, ['Her sympathies', 'The bill', 'A seat at the back']],
    ],
  },
  cruise: {
    title: 'The Listing Times',
    mottoes: ['Slightly to port since 1974', 'The only paper on board. Kindly do not throw it over', 'All the news, and then the buffet'],
    price: ['charged to your cabin', 'one towel swan', 'included (nothing is included)'],
    weather: ['Sea: large. Sky: also large. Rail: low.', 'Swell from the west. Relatives from all sides.', 'Fair, with a chance of cousins past the porthole.'],
    quotes: [
      '“It is always the buffet or the will,” said the purser.',
      'The captain has confined himself to his cabin until the family gets off.',
      'Passengers are reminded that the rail is there for a reason, and that the reason is other passengers.',
      'The pianist played throughout. He has seen what happens to people who stop.',
    ],
    money: ['The ship\'s casino has asked to be introduced to the winner.', 'The purser has moved the losers to a cabin nearer the engine.', '“Money is no use at sea,” said the captain, asking how much.'],
    gets: [
      [100, ['The lot, duty free']], [45, ['The fortune, and the cabin', 'The money and the window table']], [30, ['The fortune, less the bar bill', 'Half a yacht (which half, tbc)']],
      [22, ['A cabin for life, no window', 'The jewels she swims in']], [16, ['The captain\'s photograph, signed', 'The shuffleboard, all of it', 'One lifeboat, shared']],
      [10, ['Forty miniature soaps', 'The deckchair, ten until noon', 'The ice sculpture']], [5, ['A towel swan', 'Somebody\'s snorkel']], [1, ['A lifebelt, on loan', 'An olive']], [0, ['The gangplank', 'A postcard', 'The tip']],
    ],
  },
};

/** Said about any family, anywhere. */
export const QUOTES: readonly string[] = [
  '“We are a very close family,” said a very close relative, backing away.',
  '“Nobody saw anything,” said everybody, before anybody had asked.',
  'Mittens was approached for comment, and left.',
  'The police have not been told. The police have asked that this continue.',
  '“It was like that when I got here,” said {a}, of the entire afternoon.',
  '“These things happen,” said {a}, who had been standing next to them when they did.',
  '{a} would like it known that some of their best friends are relatives.',
  'A cousin who did not wish to be named was named, by all the others.',
];
/** Said when there was nothing to say anything about. */
export const QUOTES_QUIET: readonly string[] = [
  '“I do not like it,” said {nana}. “They are planning something, or they are ill.”',
  'Mr Pettigrew had cleared the whole week for the arguments, and has gone home.',
  '“We just sat,” said one cousin, still shaken.',
  'Everybody helped with the washing-up. The plates have been checked for prints.',
  'The family denied that it had been on its best behaviour, saying it did not have one.',
  'A cup was put down rather firmly at ten past four, and has apologised.',
];
/** Said about what was said. */
export const QUOTES_HEARD: readonly string[] = [
  '“I heard every word,” said {nana}, and gave us several examples, all of them wrong.',
  'The hearing aid was found to be switched on, and doing its best.',
  '{a} has been advised to write it down next time, in capitals, on a cheque.',
  '“You can talk to {nana} about anything,” said {a}. “You just cannot choose what.”',
];
/** Said about the money. */
export const QUOTES_MONEY: readonly string[] = [
  '“I love them all equally,” said {nana}, holding a document that says otherwise.',
  'The family has asked for privacy, and for an itemised list of the silver.',
  'Asked whether it was about the money, the family asked how much money.',
  'Mr Pettigrew, who acts for the estate and charges by the hour, called it “a tonic”.',
  '“It was never about the money,” said several people who did not get much of it.',
  'Mittens was approached for comment, and left. She has her own money.',
  'All of them have promised to go on visiting. Two were asked to put it in writing, and left.',
  '{nana} has asked us to point out that she can change it again on Monday.',
  'Contesting it will take years, said Mr Pettigrew, pricing a boat.',
];
/** ...and about whoever came off worse. */
export const QUOTES_VICTIM: readonly string[] = [
  '{v} is described as comfortable, though not by {v}.',
  '“I have forgiven {a},” said {v}, writing the name down.',
  '{v} is resting, facing the door.',
  '{v} has asked not to be sat next to {a} at anything, ever.',
];

export type StoryKind =
  | 'overboard' | 'swim' | 'buried' | 'fellin' | 'served' | 'sent-back' | 'served-self' | 'stairs' | 'banister' | 'framed' | 'loveyou' | 'grave' | 'mourner' | 'catapult' | 'favourite' | 'ash-pushed' | 'ash'
  | 'thunder' | 'tannoy' | 'bigcut' | 'behind' | 'caught' | 'cheek' | 'crook' | 'saint' | 'heir' | 'landslide' | 'narrow' | 'tie' | 'level' | 'nothing-left' | 'wrongvote' | 'fooled' | 'sharp' | 'promise'
  | 'misheard' | 'lie' | 'spree' | 'quiet' | 'usurper' | 'nap';

export interface Copy {
  headlines: readonly string[];
  decks: readonly string[];
  opens: readonly string[];
  captions: readonly string[];
  /** The one-line version, when it did not make a story of its own. */
  brief?: readonly string[];
}

export const COPY: Record<StoryKind, Copy> = {
  overboard: {
    headlines: ['{v} leaves ship without telling anyone', 'Ship lighter by one relative', '{a} launches {v}', 'Cousin overboard; family on deck, dry', 'Sea returns {v} as unsuitable'],
    decks: ['Rail “came up to meet them”, says {a}, who was behind them', 'Lifebelt thrown after a short discussion', '{v} calls the water cold, and {a} colder'],
    opens: [
      '{v} left The Golden Years on {day} by way of the rail, having been shown the quickest route by {a}.',
      'Passengers on the Lido Deck looked up from their drinks on {day} as {v} went past them, outwards. {a} was standing where {v} had been.',
      'A cry of “cousin overboard” went up on {day}, the cousin being {v}. There was a short silence while the others divided by one fewer. {a}, who had done the pushing, had already done the sum.',
    ],
    captions: ['The lifebelt, which was not consulted.', 'The spot. The sea has been left as it was.'],
    brief: ['{v} is back on board, and is standing in the middle.'],
  },
  swim: {
    headlines: ['{a} goes overboard without assistance', 'Cousin falls off ship; nobody to thank', '{a} misses ship while standing on it'],
    decks: ['Family “devastated” not to have been involved', 'Inquiry rules out a push, with regret'],
    opens: ['{a} went over the side on {day}, and an inquiry has established that, for once in this family, nobody helped.', '{a} got off The Golden Years on {day}, some way before it stopped.'],
    captions: ['The lifebelt, on the wrong side of the rail.', 'The ship, continuing.'],
    brief: ['{a} fell off the ship. The ship is fine.'],
  },
  buried: {
    headlines: ['{v} laid to rest; {v} objects', 'Funeral held for cousin, who complains throughout', '{a} buries hatchet, and {v}', '{v} tries coffin for size', 'Knocking heard'],
    decks: ['Service brief; deceased louder than usual', '“It was open,” says {a}', '{a} says a few words, all of them “goodbye”'],
    opens: [
      '{v} was laid to rest on {day} in {coffin}, and got up again six seconds later, much changed. {a} had made all the arrangements, including the push.',
      'Mourners were surprised on {day} by the burial of {v}, though not as surprised as {v}. {a} had chosen {coffin} personally.',
      'On {day} {a} put {v} in {coffin} and let the lid do the talking. {v} did the knocking.',
    ],
    captions: ['{coffinCap}. One careful owner, briefly.', 'The lid, in happier times.'],
    brief: ['{v} has asked for the lid to be left off next time.'],
  },
  fellin: {
    headlines: ['{a} climbs into coffin, unprompted', 'Cousin buried by nobody', '{a} finds own level'],
    decks: ['Lid closes the matter', 'Undertaker calls it “keen”'],
    opens: ['{a} fell into {coffin} on {day} without anybody\'s help, and the lid, seeing its chance, took it.'],
    captions: ['{coffinCap}, occupied.', 'The lid, in happier times.'],
    brief: ['{a} was buried by accident, which in this family counts as news.'],
  },
  served: {
    headlines: ['{v} sent down with the gravy', 'Cousin served', '{v} goes below stairs without using any', '{a} orders {v}, to take away', 'Dumbwaiter used on the wrong sort of joint'],
    decks: ['Lift intended for “lamb, or similar”', '“They looked finished with,” says {a}', '{a} says {v} “went down very well”', 'Portion described as generous'],
    opens: [
      '{v} left by {hatch} on {day}, in the manner of a used plate, and turned up in the scullery five seconds later wearing most of the gravy. {a} had done the clearing away.',
      'The dumbwaiter at Harrowgate Manor was built to carry one leg of lamb. On {day} it carried two of {v}\'s, and the rest of {v}, after a push from {a}. The gravy was already aboard.',
      'On {day} {a} put {v} through {hatch} and the doors shut behind them. What came out in the scullery was {v}, technically, but it wanted potatoes.',
      '{v} was standing near {hatch} on {day}, which is all it takes. {a} did for {v}, and then the gravy did.',
      'Nothing had been sent down to the scullery since the last cook left. On {day} {a} sent {v}, by {hatch}. The gravy had been waiting for somebody.',
      'A thump in the scullery on {day} turned out to be {v}, garnished. {a}, who had seen them off at {hatch} with both hands, sends their compliments to the kitchen.',
    ],
    captions: ['The dumbwaiter. One relative, or two geese.', 'The hatch, which only takes what it is given.'],
    brief: ['There was no gravy at supper. Complaints should be addressed to {v}, who was in it.', '{v} has been wiped down, and is not to be sent up again.'],
  },
  'sent-back': {
    headlines: ['{nana} sends {v} back to the kitchen', '{nana} clears the table, starting with {v}', '{v} returned as not what was ordered'],
    decks: ['Cane “slipped”, in a perfectly straight line', 'No tip was left'],
    opens: [
      '{nana} took her cane to {v} on {day}, and {v} took the dumbwaiter, by {hatch}, as far as the scullery and the gravy. She has asked what is for pudding.',
      'In her time {nana} has sent back soup, fish and a vicar. On {day} she sent back {v}, by cane, through {hatch}, to be seen to in the scullery.',
    ],
    captions: ['The dumbwaiter. One relative, or two geese.', 'The hatch. She has a good arm.'],
    brief: ['{v} was sent back to the kitchen by {nana}, who has not asked for another.'],
  },
  'served-self': {
    headlines: ['{a} gets into the gravy unaided', '{a} serves self', 'Cousin takes dumbwaiter; nobody to thank'],
    decks: ['Family “would have been only too happy to help”', 'Hatch found to be open, and {a} to be passing'],
    opens: ['{a} fell into {hatch} on {day} without a hand laid on them, and was delivered to the scullery in the gravy. The others have asked to be told next time, so that they can be there.'],
    captions: ['The dumbwaiter. One relative, or two geese.', 'The hatch, which was only standing there.'],
    brief: ['{a} went down with the gravy, and it was nobody\'s doing. The family is looking into how.'],
  },
  stairs: {
    headlines: ['{v} takes the stairs, all of them', 'Gravity blamed', '{v} comes down in the world', 'Staircase cleared of wrongdoing', 'Fifteen steps, one cousin'],
    decks: ['{a} “only went to help”, and got there first', '{v} arrives in hall ahead of schedule', '{a} says {v} “seemed in a hurry”'],
    opens: [
      '{v} descended the grand staircase on {day} in one movement, begun by {a}.',
      'There are fifteen steps in the grand staircase at Harrowgate Manor. On {day} {v} was introduced to each of them by {a}.',
      'Guests in the front hall on {day} could hear {v} approaching for some time. {a} followed at a walk.',
    ],
    captions: ['{v}, between the ninth step and the hall.', 'The staircase. It has been spoken to.'],
    brief: ['{v} is living on the ground floor for the time being.'],
  },
  banister: {
    headlines: ['{v} finds quicker way down', 'Banister “too low for this family”', '{v} drops in', '{v} arrives in hall from above'],
    decks: ['{a} was “just showing them the view”', 'Hall floor breaks fall, and very little else'],
    opens: ['{v} left the gallery on {day} by the side that has no stairs. {a} had suggested it, with both hands.', '{v} arrived in the front hall on {day} from directly above. {a} was seen at the top, listening for it.'],
    captions: ['{v}, on the way to the hall.', 'The route, which is not recommended.'],
    brief: ['{v} is living on the ground floor for the time being.'],
  },
  framed: {
    headlines: ['The {x} did it', '{v} framed; not yet hung', 'All the evidence points to {v}, says {a}, pointing', 'Frame made for {v}; perfect fit', '{nana} solves the wrong crime', '{v}\'s {x} found at scene. {v} {vwas} not', 'Evidence “walked in by itself”'],
    decks: ['{a} “only ever wanted justice”, and {v}\'s share', 'Case closed in seconds, on the wrong person', 'The {x} could not be reached for comment'],
    opens: [
      '{nana} closed the case against {v} on {day}, moments after finding {aThing} that {a} had put there for her to find.',
      'It was a perfect investigation. There was a scene, there was {aThing}, and there was {v}, the owner. The only thing {nana} missed on {day} was {a}, who had carried {it} in.',
      'A clear trail led {nana} straight to {v} on {day}. {a} had laid it, and left {aThing} at the end.',
      '{a} went shopping in {v}\'s pockets on {day}, came away with {aThing}, and made {nana} a present of {it}. She has drawn her own conclusions. They are wrong.',
      '{v} was found guilty on {day} of owning {aThing}. {a}, who stole {it}, planted {it} and stood well back, has not been troubled.',
    ],
    captions: ['Exhibit A. The rest of the case is {a}.', 'The {x}, which came in by hand.'],
    brief: ['{v} no longer owns the {x}, if anybody asks.', '{v} was framed with {aThing}. {a} says it suits them.'],
  },
  loveyou: {
    headlines: ['“Love you, Nana,” then a thud', '{a} hugs one relative, launches another', 'Devoted grandchild had a hand free', 'Affection ends in injury', '{a} loves {nana}, and there it stops', 'Kind word followed by shove', 'Heart in right place; elbow in {v}'],
    decks: ['Both feelings said to be sincere', '{v} found the moment touching, chiefly in the back', '{nana} heard the first half'],
    opens: [
      '{a} told {nana} they loved her on {day} and, before the smile had gone, shoved {v}. Both remarks were heartfelt.',
      '“Love” was the word {a} used to {nana} on {day}. The word {v} used, a few seconds later and lower down, cannot be printed.',
      '{a} had something to say to {nana} on {day} (“love you”) and something to say to {v} (nothing; it was more of a push).',
      'It took {a} under five seconds on {day} to go from telling {nana} they loved her to pushing {v} over. {a} is thought to have been practising.',
    ],
    captions: ['{a}, moments after the tender part.', 'An artist\'s impression of {a}\'s other hand.'],
    brief: ['{a} loves {nana}. {v} has a bruise that says so.'],
  },
  grave: {
    headlines: ['Not dead, says {nana}', 'Grave still in use, {a} told', '{nana} rises; {a} sits down', 'Death exaggerated. Celebrations were not', 'She was only resting'],
    decks: ['Body “had one eye open”', 'Next of kin asked to wait for it'],
    opens: [
      '{nana} collapsed on {day} and lay still just long enough to see what everybody would do about it. {a} {act}. She then got up.',
      'The late {nana} attended her own passing on {day} and took notes. The notes say that {a} {act}.',
      '{nana} dropped to the floor on {day} and the family gathered round. {a} {act}. It was at about this point that the body cleared its throat.',
      'On {day} {nana} was dead for a matter of seconds. In that time {a} {act}, which shows what can be done with a little organisation.',
    ],
    captions: ['{nana}, late, and then not.', 'The deceased, taking an interest.'],
    brief: ['{a} {act} while {nana} lay dead. The dead woman has kept the time and date.'],
  },
  mourner: {
    headlines: ['{a} gives fine performance at deathbed', 'Corpse impressed', 'Tears shed over {nana}, who was listening', '{a} heartbroken for several seconds'],
    decks: ['{nana} “would have clapped, but it would have spoiled it”', 'Deceased gives it four stars'],
    opens: ['{a} wept over the body of {nana} on {day}. The body has given it four stars.', '{nana} died on {day}, to see who would mind. {a} minded beautifully, and was still minding when she sat up.'],
    captions: ['{a}\'s tears, not to scale.', 'The handkerchief. It was dry.'],
    brief: ['{a} cried at a death that did not take place.'],
  },
  catapult: {
    headlines: ['Cat leaves hand, {x} leaves shelf', 'Mittens 1, {x} 0', '{x} killed by cat', 'Flying cat “not mine”, says thrower', 'Mittens found to be aerodynamic'],
    decks: ['{a} was “giving her some air”', 'Mittens lands on feet; {x} does not', 'Animal had no licence'],
    opens: [
      'The {x} was struck by Mittens on {day}, at speed and at shelf height. {a} says she jumped, and has been asked to show us how.',
      'Mittens crossed the room on {day} without touching the floor. {a} was at one end of the journey. The {x} was at the other.',
      'Only one of them landed on her feet on {day}, and it was not the {x}. {a} did the throwing.',
    ],
    captions: ['Mittens, at the height of her career.', 'Mittens. She regrets nothing.'],
    brief: ['Mittens has been offered a place in a circus. So has {a}.'],
  },
  favourite: {
    headlines: ['Not that one', 'Her favourite, in several places', 'Six heirlooms in the house, and {a} chose that', 'The {x} she loved'],
    decks: ['{a} “had no idea”, and now has some', '{nana} asks for all of the pieces, and all of the names', '“It can be glued,” says person who will not be gluing it'],
    opens: ['There was one thing in the house that {nana} truly loved, and it was the {x}. {a} broke it on {day}.', 'There were six heirlooms in the house, and {nana} could have lived without five of them. On {day} {a} broke the {x}.'],
    captions: ['The {x}, as it will be remembered.', 'The {x}. It was only used for best.'],
    brief: ['The {x} was her favourite. This has been explained to {a}, slowly.'],
  },
  'ash-pushed': {
    headlines: ['Grandpa gets about', '{v} walks Grandpa round the house', 'Late grandfather spread further than he wished', '{v} up to ankles in family'],
    decks: ['{a} “thought they should meet”', 'Trail leads to {v}, as intended'],
    opens: ['Grandpa left the urn on {day} and has since been seen in most of the house, on the shoes of {v}. {a} had introduced them, from behind.', '{a} pushed {v} into Grandpa on {day}. The footprints lead to {v}, which is what footprints are for.'],
    captions: ['Grandpa, on his way out.', 'His last known movements.'],
    brief: ['Grandpa is to be hoovered on Monday. {v} is to wait outside.'],
  },
  ash: {
    headlines: ['Grandpa trodden in', '{a} takes Grandpa for a walk', 'Grandpa back on his feet, or on {a}\'s'],
    decks: ['Late grandfather “very hard to get out of a carpet”', 'Nobody pushed {a}, records show'],
    opens: ['{a} walked through Grandpa on {day}, and then walked Grandpa through everywhere else.', 'Grandpa was in the urn. As of {day} he is in the carpet, the hall and the shoes of {a}, who did not look down.'],
    captions: ['Grandpa, on his way out.', 'His last known movements.'],
    brief: ['Grandpa is to be hoovered on Monday. All welcome.'],
  },
  thunder: {
    headlines: ['Thunder, says family, all of it', '{x} lost in storm, indoors', 'Weather blamed for {x}', '{a} breaks {x}, in time'],
    decks: ['{nana} “heard only God”', 'Forecasters say no china was due'],
    opens: ['The {x} came down on {day} on the stroke of a thunderclap. {nana} heard the thunder. She did not hear {a}.', 'Lightning did not strike the {x} on {day}. {a} did, and had the manners to wait for the thunder.'],
    captions: ['The {x}, on the clap.', 'The {x}. The storm has an alibi.'],
    brief: ['The {x} was insured against weather, but not against {a}.'],
  },
  tannoy: {
    headlines: ['“{short}”', 'Voice from ceiling has opinions', 'Lunch announcement goes further than usual', '{a} says it to the whole building'],
    decks: ['{nana} heard every word, and thanked the ceiling', 'Reception “only turned round for a minute”', 'Management would like its microphone back from {a}'],
    opens: ['The tannoy at Sunny Pines is kept for lunch and for fire. On {day} it said: “{text}” It was {a}.', 'Residents at Sunny Pines put down their knitting on {day} when the ceiling said: “{text}” The ceiling has been traced to {a}, at reception.'],
    captions: ['The tannoy. It only repeats what it is told.', 'The voice of authority, on {day}.'],
    brief: ['Whoever announced “{short}” is asked to come to reception. {a} is already there.'],
  },
  bigcut: {
    headlines: ['{v} cut; will bleeds', '{nana} takes the long scissors to {v}', '{k}% off, this week only', '{v} trimmed'],
    decks: ['Quill had to be rested', 'Relatives look on, and move their chairs away from {v}'],
    opens: ['{nana} opened the will on {day}, looked at {v}, and took off {k}% in one sitting.', 'It takes years to become an heir and one stroke to stop. {nana} took {k}% from {v} on {day} and did not look up.'],
    captions: ['The instrument.', '{v}\'s inheritance, during alterations.'],
    brief: ['{v} is {k}% lighter, and feels it.'],
  },
  behind: {
    headlines: ['{a} says it to her back', 'Gesture made; {nana} facing the other way', 'Sighting reported behind {nana}', '{a} makes feelings known, but not to her'],
    decks: ['{nana} “felt a draught”', 'Witnesses would like their afternoon back'],
    opens: ['{a} {act} on {day}. {nana}, who was facing the other way, was remarking at the time on how close the family has become.', 'Something happened behind {nana} on {day}. {a} {act}. Everybody saw it except the person it was for.'],
    captions: ['{nana}, looking at something else.', 'The view {nana} had. The other one is not suitable.'],
    brief: ['{a} {act}. {nana} was not told, until now.'],
  },
  caught: {
    headlines: ['She saw that', '{a} caught; hands described as red', 'Woman who sees nothing sees everything', '{nana} looks up at exactly the wrong moment'],
    decks: ['{a} “was only standing there”', 'Family shocked that {nana} was facing this way'],
    opens: ['{nana} cannot see to the end of the room. On {day} she did not have to. {a} {act}, right in front of her.', 'There are a great many places in the house where {nana} cannot see you. On {day} {a} {act} in one of the others.'],
    captions: ['The eye. It is better than they thought.', 'What {a} saw, on looking up.'],
    brief: ['{a} was seen. {a} had made no plans for that.'],
  },
  cheek: {
    headlines: ['The cheek of it', '{a} makes gesture to benefactor', 'To her face, too'],
    decks: ['{nana} “knew what that one meant”', 'Etiquette column suspended'],
    opens: ['{a} {act} on {day}, in front of her, at a distance from which even {nana} can count fingers.', '{nana} was looking directly at {a} on {day} when {a} {act}. She has asked us to describe it, and we have declined.'],
    captions: ['The eye that saw it.', 'What {a} saw, on looking up.'],
    brief: ['{a} {act}, to her face. There is no more to add, and {a} would only add it.'],
  },
  crook: {
    headlines: ['Crime pays {s}%', 'Worst of them gets the most', '{a} inherits; witnesses dismayed', 'Good behaviour “a waste of time”, family finds'],
    decks: ['{nana} calls the culprit “no trouble at all”', 'Runners-up ask for their manners back'],
    opens: ['{a}, who {did}, has been left {s}% of everything by a grandmother who calls them no trouble at all.', 'In the course of the visit {a} {did}. For this {nana} has left them {s}%, and her love.', 'The record shows that {a} {did}. The will shows that {a} gets {s}%. {nana} was shown only the one document.'],
    captions: ['The crown. It was found in {a}\'s coat.', '{a}\'s new hat.'],
    brief: ['{a} has thanked {nana} for the {s}%, and the rest of us for not saying anything.'],
  },
  saint: {
    headlines: ['Nice one wins; inquiry demanded', 'No crimes found on heir. Search continues', '{a} inherits by behaving', 'Family stunned as decency pays'],
    decks: ['Relatives “sick at the thought of what we could have saved ourselves”', '{a} did nothing wrong all day, and is asked to say how'],
    opens: ['{a} has been left {s}% after a visit in which they broke nothing, pushed nobody and framed no one. The rest of the family is calling it a stunt.', 'The biggest share, {s}%, went to {a}, who had simply been nice. Nobody else had thought of it.'],
    captions: ['The crown, which fitted.', '{a}\'s new hat. The halo is on order.'],
    brief: ['{a} won by being nice. Others are looking into it.'],
  },
  heir: {
    headlines: ['{a} gets the house, others get their coats', '{a} to inherit; measures curtains', '{s}% for {a}, silence for the rest', '{a} “humbled”, asks for keys', 'Money goes to {a}', '{a} named heir; asked to look surprised'],
    decks: ['{a} promises nothing will change, except the locks', 'Losing relatives let down gently, and by the back door'],
    opens: ['{a} is to inherit {s}% of the estate of {nana}, who is alive, well, and enjoying everybody\'s faces.', 'The will was read on {day} and {a} came out of it with {s}%. The others came out of it with each other.', '{a} has come into {s}% of a fortune, and out in a sort of glow. It is not thought to be modesty.', 'It is {a}, with {s}%. The family rose as one to offer its congratulations, and then to check the arithmetic.'],
    captions: ['The crown, being tried on.', '{a}\'s new hat.'],
    brief: ['{a} has {s}%, and has started waving from windows.'],
  },
  landslide: {
    headlines: ['{a} takes nearly all of it', '{s}% for {a}; crumbs contested', 'Landslide; survivors sought', '{a} cleans up, for once'],
    decks: ['Others to share what is left, and a taxi', '{nana} “saw no reason to spread it about”', 'Remaining cousins form orderly queue for nothing'],
    opens: ['{a} has been left {s}% of everything. The other cousins have been left with {a}.', '{nana} has always said that money should be kept in the family. On {day} she kept {s}% of it in {a}.', 'It was all but over by teatime. {a} walked off with {s}%, and a number of people walked after them.'],
    captions: ['The crown. It would not go through the door.', '{a}\'s new hat.'],
    brief: ['{a} has {s}%, and suddenly a great many cousins.'],
  },
  narrow: {
    headlines: ['{a} wins it by a whisker', '{a} home by {gap}%; recount demanded', 'Close-run thing; {second} not taking it well', '{gap}% in it, and a lifetime of it'],
    decks: ['{second} “only ever a compliment away”', '{second} asks if anybody else would like to be looked in the eye', 'Difference said to be one cup of tea'],
    opens: ['{a} beat {second} by {gap}% on {day}, which is roughly one cup of tea, brought or not brought.', 'With {s}% to {a} and {gap}% less to {second}, both of them have been able to name the exact moment, and the exact cousin, that cost it them.'],
    captions: ['The crown. {second} touched it.', 'The crown, which was very nearly somebody else\'s.'],
    brief: ['{second} missed it by {gap}%, and will be bringing it up.'],
  },
  tie: {
    headlines: ['House to be sawn in half', 'Joint heirs already not speaking', 'Dead heat; nobody dead', 'Everything to be shared. Carnage expected'],
    decks: ['{heirs} “delighted for each other”, through teeth', 'Solicitor buys saw'],
    opens: ['{heirs} are to split the lot, {s}% each. {nana} calls it fair. Mr Pettigrew calls it three more years\' work.', '{heirs} came out exactly level on {day}, with {s}% each and one front door between them.'],
    captions: ['The solicitor\'s proposal.', 'The division of the estate. Mind your fingers.'],
    brief: ['{heirs} are to share, a thing none of them has done before.'],
  },
  level: {
    headlines: ['All square; all furious', 'Everybody wins, to everybody\'s disgust', 'Will read out; nothing in it'],
    decks: ['{nana} treats them all alike, and means it as an insult', 'Hours of flattery “for the same as him”'],
    opens: ['{nana} has left every one of them exactly the same, {s}%. There has been nothing like the outcry since the last time a family was treated fairly.', 'After a whole visit of fetching, flattering and worse, each cousin got {s}% on {day}, which is what they walked in with.'],
    captions: ['The solicitor\'s proposal.', 'The division of the estate, into identical grudges.'],
    brief: ['Everybody got {s}%. Nobody has forgiven anybody for it.'],
  },
  'nothing-left': {
    headlines: ['{v} to receive nothing, in instalments', 'Nought for {v}', '{v} remembered in will, by name only', '{v} left out; door also locked'],
    decks: ['“I would like to thank everyone,” begins {v}, looking for them', '{v} contests it; nothing to contest'],
    opens: ['{v} has been left nothing at all by {nana}, who hopes it will be spent wisely.', '{nana} has cut {v} off without a penny. {v} has asked to see the penny.'],
    captions: ['The instrument.', 'What was used on {v}. It has been wiped.'],
    brief: ['{v} is to receive nothing, and has asked for it in writing.'],
  },
  wrongvote: {
    headlines: ['Family votes {v} the worst; {a} breathes out', 'Wrong cousin elected', '{v} wins vote {v} did not stand in', 'Justice done, to somebody'],
    decks: ['Real culprit “as surprised as anybody”', '{a} thanks voters, quietly'],
    opens: ['Asked who had been the worst of them, the family pointed at {v}. The record shows that it was {a}, who {did}.', 'The family has named {v} its worst member. It was {a}. It was not even close. {a} {did}.'],
    captions: ['Exhibit A, which nobody asked to see.', 'The evidence, unopened.'],
    brief: ['{v} was voted the worst of them. {a} has sent flowers.'],
  },
  fooled: {
    headlines: ['{nana} sees all, asks who is there', 'She has it exactly the wrong way round', 'Worst rewarded, best told off', 'Judge of character retires hurt'],
    decks: ['Score of {score} out of 100 “took real application”', 'A coin would have done better, says coin'],
    opens: ['{nana} went through her family on {day} with a sharp eye and a sure hand, and got nearly every one of them wrong.', 'By rewarding the guilty and docking the rest, {nana} scored {score} out of 100 on {day}. Experts say it cannot be done by accident.'],
    captions: ['{nana}, sure of herself.', '{nana}, on the wrong trail.'],
  },
  sharp: {
    headlines: ['She knew', 'Nothing wrong with her ears, family learns', '{nana} was listening', '{nana} gets nearly all of them'],
    decks: ['{score} out of 100; family asks for a recount', 'Hearing aid “was never the problem”'],
    opens: ['The family spent {day} saying what it liked in front of {nana}, on the understanding that she could not hear. She could. She scored {score} out of 100.', '{nana} let them all think she had missed it. She had not missed it. She scored {score} out of 100, and has kept the list.'],
    captions: ['The eye. It is better than they thought.', 'What the family should have been looking at.'],
  },
  promise: {
    headlines: ['Sole heir, says each of {kc} heirs', '“It\'s all yours,” {nana} tells {kc} people', '{nana} leaves everything to everybody', 'Secret kept by {kc} cousins, from each other'],
    decks: ['{also} now comparing notes', '{nana} says she meant it every time'],
    opens: ['{nana} took a cousin aside, put a finger to her lips and said it was all going to them. She then did it again. {also} had each kept the secret, until this edition.', 'In strict confidence, {nana} has promised the lot to {also}. That is more lots than there are.'],
    captions: ['{nana}, being discreet.', 'Our little secret, and everybody else\'s.'],
    brief: ['{nana} told {also} it was all going to them. Each of them told nobody.'],
  },
  misheard: {
    headlines: ['“{heardS}”', '{a} says one thing, {nana} hears another', 'Message received, in a manner of speaking', 'Misunderstanding enters second hour'],
    decks: ['{a} had said “{said}”', '{nana} “heard every word”, lists other words'],
    opens: ['{a} went over to {nana} on {day} to say “{said}” What arrived was “{heard}” She has thanked them for it.', '“{said}” said {a} to {nana} on {day}. She maintains that it was “{heard}” and will not hear otherwise. She will not hear, full stop.'],
    captions: ['{nana}, getting the gist.', '{nana}, listening to somebody else.'],
    brief: ['Correction: {a} did not say “{heard}”'],
  },
  lie: {
    headlines: ['{a} tells on {v}. {v} had done nothing', 'Witness very willing, not very accurate', '“It was {v},” says {a}, first', 'Tale told; tale turns out to be tale'],
    decks: ['{a} “just thought she should know”', 'Informant moved by conscience, and percentage'],
    opens: ['{a} went to {nana} on {day} and named {v}. {v} had done nothing. That is why it needed saying quickly.', 'There had been no crime, but on {day} there was a culprit. {a} took {v}\'s name to {nana} and left it there.'],
    captions: ['{a}\'s evidence. Handle with tongs.', 'Exhibit A, which turned out to be nothing.'],
    brief: ['{a} told on {v}. {v} would like to know what for.'],
  },
  spree: {
    headlines: ['Heirlooms down to last {left}', 'Shards to be divided equally', 'Antiques now more numerous, smaller', 'House valued again, sharply lower'],
    decks: ['{k} gone; glue sold out', 'Auctioneer seen sitting down on kerb'],
    opens: ['{kcap} heirlooms were broken on {day}: {things}. The insurers have asked whether the family was in at the time. It was. That was the cause.', 'The family came to see what it would inherit on {day}, and will now inherit less of it. Lost: {things}.'],
    captions: ['One of the {k}.', 'The collection, partly.'],
  },
  usurper: {
    headlines: ['{b} becomes grandmother overnight', '{b} promoted to Nana', '{nana} lies down, gets up as somebody else', 'New Nana “feels no different”, takes the chair'],
    decks: ['Family asked not to mention the shoes', 'Cardigan passed on while still warm', '{b} “sees it all differently now”, owing to the spectacles'],
    opens: ['{nana} went for a lie-down on {day} and was replaced by one of the people who wanted her money. It is not thought to be unusual.', 'Until {day} {b} was a cousin with expectations. {b} is now {nana}, and has begun to wonder why everybody is being so nice.'],
    captions: ['{nana}. The spectacles came with the post.', '{nana}, settling in.'],
    brief: ['{b} is now {nana}. Those who were rude to {b} have asked for a word.'],
  },
  nap: {
    headlines: ['{a} sleeps through inheritance', '{a} nods off; share does not', 'Cousin found asleep, checked, still asleep'],
    decks: ['Relatives “did not like to wake them”, or to say when it was', 'Money continues to be handed round, over sleeper\'s head'],
    opens: ['{a} fell asleep on {day} in the middle of the most important conversation this family has ever had about money.', '{a} dozed off on {day}, on the spot. The family tiptoed round them all afternoon, chiefly in order to stand where they had been standing.'],
    captions: ['{a}, contributing.', 'The scene. Kindly keep your voice down.'],
    brief: ['{a} fell asleep during it, and has been told that it was lovely.'],
  },
  quiet: {
    headlines: ['Nothing happened. Alarm raised', 'Family gathering passes off peacefully; foul play suspected', 'Relatives civil. Doctor called'],
    decks: ['Neighbours “kept awake by the quiet”', 'Everybody\'s story agrees, which is odd'],
    opens: ['The family of {nana} met on {day} and nothing happened to any of them. This newspaper is sending a second reporter.', 'Tea was poured, tea was drunk, and nobody was pushed down anything. {nana} is said to be disappointed.'],
    captions: ['The teapot, whole. Eerie.', 'The only witness.'],
  },
};

export const FOOTERS: readonly string[] = [
  'CROSSWORD, 4 across: Relative, disappointing (6). Yesterday\'s answer: PROBATE.',
  'CROSSWORD, 9 down: What {heir} did to get the money (7). Answers to Mr Pettigrew.',
  'TOMORROW: How to contest a will using things you already have at home.',
  'INSIDE: Ten ways to look sorry. Sport: none, but there was some running.',
  'LETTERS: “Sir, I am not in the will. Is this usual?” Name and address withheld by family.',
  'TODAY\'S HYMN: “Abide With Me”, first verse only. The car is waiting.',
  'HOROSCOPE: A tall relative will come between you and some money. Avoid stairs.',
  'NEXT WEEK: Win a weekend with this family. Second prize, two weekends.',
  'WANTED IN FOUR COUNTIES: page 5. Wanted by nobody: page 6, with photographs of the family.',
  'BRIDGE COLUMN: Trumping your partner, and where to stand when you do.',
  'ASK MATRON: “My cousin has been so helpful lately. Should I sleep with the light on?”',
  'CORRECTION: Yesterday we printed “beloved”. It should have read “belated”.',
  'POETS\' CORNER: “She is not gone, she is in the next room, and she heard that.”',
  'GARDENING: Getting rid of close relations of the dock and the nettle.',
  'RECIPE: Humble pie. Serves one. Serves them right.',
];
export const EDITIONS: readonly string[] = ['Late Edition', 'Very Late Edition', 'Final Edition', 'Final Edition (2nd)', 'Evening Edition', 'Black Edges Extra'];

/** The box to the right of the masthead. */
export const EARS: readonly string[] = [
  'THE HEIR\n{h}. We knew them when they were nobody.',
  'STILL ALIVE\n{nana}, at the time of going to press.',
  'THE WILL\nWhat {h} got, and how you could have had it.',
  'THE LATE\n{nana} is not. See obituaries.',
  'COMPETITION\nSpot the cousin. Win the cousin.',
  'IN THIS ISSUE\nGrief: is yours showing enough?',
  'FREE INSIDE\nOne black armband. One size fits all.',
  'TOMORROW\n{h}: the first regrets.',
  'READER OFFER\nLocks. Bolts. A dog.',
];

/** After "Nana Dot scored 63 out of 100:". */
export const JUDGED = {
  well: ['sharp as a hatpin.', 'she knew all along.', 'nobody is to tell her she is deaf.', 'she sees more with her eyes shut.', 'the police have asked how.'],
  fairly: ['mostly the right ones.', 'better than the police.', 'more hits than misses, like the cane.', 'justice, give or take a cousin.', 'she got there, by the scenic route.'],
  hardly: ['a guess, made with confidence.', 'nobody could tell if she was in.', 'as good as a coin, and better company.', 'half right, but not sure which half.'],
  badly: ['bamboozled.', 'she gave it to the worst of them.', 'robbed, by appointment.', 'taken for a ride, and for her purse.', 'the guilty are delighted for her.'],
} as const;
