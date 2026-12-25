// Core data types shared by server and client.
import type { EmoteId } from './emotes.js';
import type { MapId } from './maps/types.js';
import type { PracticeRole } from './practice.js';
import type { ItemKey, VisitId } from './constants.js';

export interface Vec3 { x: number; y: number; z: number }

export type Role = 'grandma' | 'cousin';
export type Phase = 'lobby' | 'roles' | 'visit' | 'intermission' | 'reading' | 'vote' | 'results';

/** Movement / body state of a character. */
export type BodyState = 'normal' | 'ragdoll' | 'sleeping';

export interface PlayerInfo {
  id: string;
  name: string;
  isBot: boolean;
  isHost: boolean;
  /** Ticked "Willing to be Grandma" (requires the Grandma tutorial in the full game; free in the prototype). */
  willingGrandma: boolean;
  connected: boolean;
}

export interface CousinInfo {
  id: string;
  name: string;
  color: string;
  /** Their signature item key (always carried unless stolen). */
  item: ItemKey;
  itemName: string;
}

/** One character in a snapshot. */
export interface CharSnap {
  id: string;
  role: Role;
  pos: Vec3;
  /** Facing yaw in radians (0 = -Z). */
  yaw: number;
  /** Camera pitch, for head tilt. */
  pitch: number;
  vel: Vec3;
  state: BodyState;
  /** Seconds left in ragdoll. */
  ragdollT: number;
  /** Entity id of what they hold in their hands, if anything. */
  holding: string | null;
  running: boolean;
  sneaking: boolean;
  whispering: boolean;
  /** Charging a throw, 0..1. */
  charge: number;
  /** Planting progress, 0..1. */
  plant: number;
  /** "Nana's Pet" glow: the current leader. */
  leader: boolean;
  /** Grandma is playing dead (lying on the floor; everyone can see it). */
  dead?: boolean;
  /** Shut in an open coffin (its box label): hidden under the lid. */
  buried?: string;
  /** Going down in the dumbwaiter (the hatch's box label): hidden until tipped out. */
  riding?: string;
  /** Covered in gravy, dripping. Grandma: only on someone she can identify. */
  gravy?: boolean;
  /** Grey to the ankles from Grandpa's ashes (still leaving footprints). Grandma: only on someone she can identify. */
  ashy?: boolean;
  /** A gesture or dance under way, and how far into it (s). */
  emote?: EmoteId;
  emoteT?: number;
  /** Grandma only. */
  parchmentOpen?: boolean;
  aidActive?: boolean;
  aidCooldown?: number;
  specsActive?: boolean;
  specsCooldown?: number;
  specsOff?: boolean;
  caneCooldown?: number;
  summonCooldown?: number;
  /** Last processed input seq for this character's owner (for client reconciliation). */
  ack?: number;
}

export type PropKind = 'heirloom' | 'item' | 'cat' | 'teacup' | 'pills';

export interface PropSnap {
  id: string;
  kind: PropKind;
  pos: Vec3;
  yaw: number;
  /** Who holds it, if anyone. */
  heldBy: string | null;
  /** Heirlooms: broken into shards. */
  broken?: boolean;
  /** Heirloom visual variant (vase, bust, clock, urn, portrait, teapot). */
  variant?: string;
  /** Signature items: whose it is, and whether it has been planted as evidence. */
  owner?: string;
  planted?: boolean;
  /** Grandma has found this planted item. */
  found?: boolean;
  /** Only ever sent to Grandma: this heirloom is her secret Favourite. */
  favourite?: boolean;
}

export interface WishInfo {
  id: string;
  kind: 'fetch-cat' | 'tea' | 'pills';
  text: string;
  endsAt: number;
}

/** A tagged moment (for the Reading of the Will highlight list and achievements). */
export type MomentKind = 'love-you-nana' | 'framed' | 'caught-red-handed' | 'big-cut' | 'favourite-broken' | 'behind-her-back' | 'cheek' | 'overboard' | 'thunder' | 'grandpa' | 'graveside' | 'mourner' | 'catapult' | 'buried' | 'tumble' | 'tannoy' | 'promise' | 'dumbwaiter';
export interface Moment {
  kind: MomentKind;
  t: number;
  /** Who did it. */
  actor: string;
  /** Who it was done to, if anyone. */
  victim?: string;
  text: string;
}

/** Server-only log of everything that happened, used for scoring and moments. */
/**
 * `seen`: Grandma could identify who did it (soft or sharp vision, line of
 * sight). `sharp`: it happened inside her sharp vision (Caught Red-Handed).
 */
export type LogEvent =
  | { t: number; kind: 'shove'; by: string; victim: string; pos: Vec3; seen: boolean; sharp?: boolean }
  | { t: number; kind: 'break'; by: string | null; heirloom: string; favourite: boolean; pos: Vec3; seen: boolean; sharp?: boolean; thunder?: boolean }
  | { t: number; kind: 'steal'; by: string; item: string; owner: string; pos: Vec3; seen: boolean; sharp?: boolean }
  | { t: number; kind: 'plant'; by: string; item: string; owner: string; pos: Vec3; seen: boolean; sharp?: boolean }
  /** Grandma found a planted item (it was still planted, in this visit). */
  | { t: number; kind: 'found'; item: string; owner: string; plant: number | null; visit: number }
  | { t: number; kind: 'compliment'; by: string; line: string }
  | { t: number; kind: 'tattle'; by: string; accused: string }
  /** A Tut that landed on a cousin linked to a crime (`crime` = log index of it), in visit `visit`. */
  | { t: number; kind: 'accuse'; target: string; crime: number | null; visit: number }
  /** A cousin has their own signature item back on them (picked up, snatched back, returned): evidence no more. */
  | { t: number; kind: 'recovered'; by: string; item: string }
  | { t: number; kind: 'will'; target: string; moved: number; via: 'bless' | 'tut' | 'parchment' | 'takeover' }
  | { t: number; kind: 'wish'; by: string; wish: WishInfo['kind'] }
  | { t: number; kind: 'cane'; victim: string }
  /** Family Dinner: Nana noticed this cousin's empty chair. */
  | { t: number; kind: 'left-table'; by: string }
  /**
   * A rude gesture or dance: `atNana` if aimed at her (`at`: whoever it was aimed
   * at), `seen` if she could tell who it was, `sharp` if she saw it up close.
   */
  | { t: number; kind: 'rude'; by: string; emote: EmoteId; at: string | null; atNana: boolean; seen: boolean; sharp?: boolean }
  /** Someone went over the side (a ship's drop zone); `by`: whoever knocked them flying just before, if anyone. */
  | { t: number; kind: 'overboard'; by: string | null; victim: string }
  /** An announcement over the tannoy; `seen`: Grandma could see who made it. */
  | { t: number; kind: 'tannoy'; by: string; text: string; seen: boolean }
  /** Knocked flying by `by` and ended up `height` m lower: down the `stairs`, or over the banister. */
  | { t: number; kind: 'tumble'; by: string; victim: string; height: number; stairs: boolean }
  /** Shoved into an open coffin and shut in (`by`: whoever knocked them flying). */
  | { t: number; kind: 'buried'; by: string | null; victim: string; coffin: string }
  /**
   * Knocked into the dumbwaiter by `by` and sent down to the scullery; `hatch`: which one, by name.
   * Filled in later: `out`, when they were tipped out covered in gravy (never, if the visit ended
   * first), and `sawGravy`, when Nana first saw them dripping and could tell who it was.
   */
  | { t: number; kind: 'dumbwaiter'; by: string | null; victim: string; hatch: string; out?: number; sawGravy?: number }
  /** Mittens, thrown by `by`, knocked an heirloom flying. */
  | { t: number; kind: 'catapult'; by: string; heirloom: string }
  /** Grandma dropped to play dead (`up`: and got up again). */
  | { t: number; kind: 'dead'; up: boolean }
  /** Trod in Grandpa's ashes (`pushedBy`: shoved into them); `seen`: Grandma could tell who. */
  | { t: number; kind: 'ash'; by: string; pushedBy: string | null; seen: boolean }
  /** A quick-chat line that reached her muffled: what was `said`, and what she made of it. `seen`: she could tell who said it. */
  | { t: number; kind: 'heard'; by: string; line: number; said: string; heard: string; seen: boolean }
  /** Nana took a cousin aside and told them it was all going to them (Our Little Secret). */
  | { t: number; kind: 'promise'; to: string }
  /** A cousin's player dropped out and the cousin fell asleep where they stood (`up`: and woke again). */
  | { t: number; kind: 'doze'; by: string; up: boolean }
  /** Nana did not get up from her lie-down, and this cousin became Nana. */
  | { t: number; kind: 'takeover'; by: string }
  | { t: number; kind: 'knock-specs'; by: string; seen?: boolean; sharp?: boolean };

export interface MatchOptions {
  /** false = Visit 1 only (first playable); true = Tea, Dinner, Storm. */
  fullMatch: boolean;
  /** Fill empty cousin slots (and Grandma, if nobody volunteers) with bots. */
  fillBots: boolean;
  /** Custom-lobby rule: cousins may shove Grandma (off by default). */
  pushGrandma: boolean;
  /** Where the family gathers: a map, or 'random' (the room picks one when the match starts). */
  map: MapId | 'random';
  /** A practice round (shared/practice.ts): the host plays this role against bots, with a checklist. */
  practice?: PracticeRole;
  /** Rotate Grandma (GDD): the willing cousin with the smallest share last match is the next Grandma. */
  rotateGrandma?: boolean;
}

export interface ReadingResult {
  /** Final shares by cousin id. */
  shares: Record<string, number>;
  /** Lowest to highest, for the lawyer's reading. */
  order: string[];
  moments: Moment[];
  /** What Nana Saw: the best moments replayed, the truth beside her perception of it. */
  replays?: Replay[];
  /** Nana's reasons: her biggest decisions, why she made them, and what really happened. */
  reasons?: NanaReason[];
}

/**
 * One of Grandma's will decisions at the reading: what she did, what she had
 * just perceived that explains it, and the truth beside it.
 */
export interface NanaReason {
  target: string;
  via: 'bless' | 'tut' | 'parchment';
  /** Points moved (negative: taken away). */
  moved: number;
  /** Her reason, as she saw it ("found Barnaby's phone where it shouldn't be"). */
  why: string;
  /** What really happened ("Clementine planted it."), or null if her reason was true. */
  truth: string | null;
}

/**
 * What Nana Saw: a few seconds around a moment, ten frames a second: where
 * everyone really was and what they did, beside how Grandma perceived each of
 * them, and what was said beside what she heard. Sent at the reading only.
 */
export interface Replay {
  moment: Moment;
  /** Match time (s) the clip covers. */
  from: number;
  to: number;
  frames: ReplayFrame[];
  speech: ReplaySpeech[];
}

/** How Grandma perceived a character in one frame (her own entry is 'self'). */
export type ReplaySeen = 'self' | 'sharp' | 'soft' | 'shape' | 'heard' | 'none';

export interface ReplayFrame {
  t: number;
  chars: ReplayChar[];
  /** Props that appeared or changed since the previous frame (all of them in the first). */
  props: ReplayProp[];
  /** Grandma's view; null if she was not in the house (a take-over gap). */
  nana: ReplayNana | null;
}

export interface ReplayChar {
  id: string;
  x: number; y: number; z: number;
  yaw: number;
  state: BodyState;
  holding: string | null;
  seen: ReplaySeen;
  /** A gesture or dance under way, and how far into it (s). */
  emote?: EmoteId;
  emoteT?: number;
}

export interface ReplayProp {
  id: string;
  kind: PropKind;
  x: number; y: number; z: number;
  yaw: number;
  broken: boolean;
  heldBy: string | null;
  hidden: boolean;
  /** Which heirloom it is (vase, bust...). */
  variant?: string;
  /** Whose signature item it is. */
  owner?: string;
}

export interface ReplayNana {
  x: number; y: number; z: number;
  yaw: number;
  pitch: number;
  specs: boolean;
  aid: boolean;
  dark: boolean;
  flash: boolean;
  /** Thunder rolling: she heard nothing (only present while true). */
  thunder?: boolean;
  /** Playing dead (only present while true). */
  dead?: boolean;
}

/** A line spoken in the clip, and what Grandma heard of it (null: nothing). */
export interface ReplaySpeech { t: number; from: string; said: string; heard: string | null }

export interface FinalResult extends ReadingResult {
  /** Sabotage points per cousin (revealed only now). */
  sabotage: Record<string, number>;
  grandmaScore: number;
  /** "Who was actually worst" vote: votes per cousin id, and the winner. */
  votes: Record<string, number>;
  votedWorst: string | null;
  /** Nana's Diary, and the front page of the local paper (the same for everyone in the room). */
  diary?: DiaryPage;
  paper?: FrontPage;
  /** Playtest metrics for this match. */
  metrics: {
    plants: number;
    plantsAccusedOwner: number;
    framingAccuracy: number | null;
    shoves: number;
    breaks: number;
  };
}

/**
 * Nana's Diary, shown once the votes are in: a page in her own words about
 * what she believed of each cousin, from what she actually saw and heard, with
 * the truth pencilled in beside it by the solicitor.
 */
export interface DiaryPage {
  /** "Tuesday. Harrowgate. Drizzle." */
  heading: string;
  opening: string;
  entries: DiaryEntry[];
  closing: string;
  /** The last pencil note, under her signature. */
  footnote: string;
}

export interface DiaryEntry {
  /** The cousin it is about. */
  id: string;
  name: string;
  belief: string;
  truth: string;
  /** She had it wrong. */
  wrong: boolean;
  /** Points she moved for them over the match (what the belief cost, or paid). */
  net: number;
}

/** The pictures the newspaper can print (drawn in code: client/src/hud/paper/woodcuts.ts). */
export type Woodcut =
  | 'vase' | 'bust' | 'clock' | 'urn' | 'portrait' | 'teapot' | 'coffin' | 'lifebelt' | 'stairs' | 'cat' | 'tannoy' | 'tears'
  | 'footprints' | 'scissors' | 'exhibit' | 'nana' | 'eye' | 'crown' | 'saw' | 'secret' | 'push' | 'sleeper' | 'tea' | 'dumbwaiter';

/** The front page of the local paper: this match, as reported. */
export interface FrontPage {
  /** Which house it is (the masthead's look). */
  map: MapId;
  title: string;
  motto: string;
  /** The date line, left to right. */
  dateline: string[];
  /** The two boxes beside the masthead. */
  ears: [string, string];
  lead: PaperStory & { deck: string; picture: Woodcut; caption: string };
  stories: PaperStory[];
  obituary: { name: string; text: string };
  standings: { id: string; name: string; share: number; crimes: number; votes: number; gets: string }[];
  /** One line under the standings: Nana's judgement, out of 100. */
  judgement: string;
  brief: string[];
  ads: { title: string; text: string }[];
  footer: string;
}

export interface PaperStory { headline: string; paras: string[] }

export type { VisitId };
