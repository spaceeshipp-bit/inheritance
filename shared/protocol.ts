// WebSocket protocol between the browser client and the game server.
// JSON messages, one object per frame, discriminated by `t`.
// The server is the authority on everything; clients send intents.
import type { EmoteId } from './emotes.js';
import type { MapId } from './maps/types.js';
import type {
  CharSnap, CousinInfo, FinalResult, MatchOptions, Phase, PlayerInfo, PropSnap,
  ReadingResult, Role, Vec3, VisitId, WishInfo, Moment,
} from './types.js';

// ───────────────────────── Client → Server ─────────────────────────

/** Sent at TICK_HZ while in a match. Buttons are "held" booleans; the server detects edges. */
export interface InputMsg {
  t: 'input';
  seq: number;
  /** Desired move in camera space: x = strafe right, z = forward. Each -1..1. */
  move: { x: number; z: number };
  /** Camera yaw (radians, 0 = -Z) and pitch. Characters face their camera yaw. */
  yaw: number;
  pitch: number;
  run: boolean;
  sneak: boolean;
  jump: boolean;
  whisper: boolean;
  /** Cousin: grab/carry (held). Grandma: cane (edge). Left mouse / RT. */
  primary: boolean;
  /** Cousin: charge throw while held, release to throw. Grandma: hearing aid (edge). Right mouse / RB or LT. */
  secondary: boolean;
  /** Cousin: shove (edge). Grandma: spectacles (edge). F / X or Y. */
  shove: boolean;
  /** Cousin: interact - deliver wish item, steal an item, pick up evidence (edge). E / Y. */
  interact: boolean;
  /** Cousin: plant held stolen item (hold PLANT_HOLD seconds). G / D-pad down. */
  plant: boolean;
}

export type GrandmaAction =
  | { a: 'bless'; target: string }
  | { a: 'tut'; target: string }
  | { a: 'set'; target: string; value: number }
  | { a: 'parchment'; open: boolean }
  | { a: 'summon' }
  | { a: 'pin'; item: string }
  /** Drop and play dead (`on`), or get up again. */
  | { a: 'play-dead'; on: boolean };

/**
 * The playtest survey on the results screen (GDD "Playtest metrics"): would
 * you play this role again, did anything make you laugh out loud, did you see
 * a moment worth clipping. One click each; the latest answer counts.
 */
export const SURVEY_QUESTIONS = ['again', 'laughed', 'clip'] as const;
export type SurveyQuestion = (typeof SURVEY_QUESTIONS)[number];
export const SURVEY_ANSWERS = ['yes', 'maybe', 'no'] as const;
export type SurveyAnswer = (typeof SURVEY_ANSWERS)[number];

export type ClientMsg =
  | { t: 'hello'; name: string; room: string; protocol: number; /** Rejoin token from a previous welcome. */ token?: string }
  | { t: 'lobby'; willingGrandma?: boolean; options?: Partial<MatchOptions> }
  | { t: 'start' }
  | InputMsg
  | ({ t: 'grandma' } & GrandmaAction)
  /** Quick-chat wheel line (index into QUICKCHAT[role]). */
  | { t: 'quick'; line: number }
  /** Typed chat (text bubble over your head). */
  | { t: 'chat'; text: string }
  /** Tattle on a cousin (must be within tattle range of Grandma). */
  | { t: 'tattle'; accused: string }
  /** Start a gesture or dance (shared/emotes.ts). */
  | { t: 'emote'; id: EmoteId }
  /** Nana has nodded off (disconnected): take over as Grandma. Leaves "willing" as it was. */
  | { t: 'takeover' }
  | { t: 'vote'; target: string }
  /** One click on the results screen's playtest survey (about the match just played). */
  | { t: 'survey'; q: SurveyQuestion; a: SurveyAnswer }
  /** Seen enough of the results: once every player still here has, the room goes back to its lobby. */
  | { t: 'read' }
  /** WebRTC signalling, relayed by the server to `to` within the same room. */
  | { t: 'rtc'; to: string; data: RtcSignal }
  | { t: 'ping'; ts: number };

export type RtcSignal =
  | { type: 'offer'; sdp: string }
  | { type: 'answer'; sdp: string }
  | { type: 'ice'; candidate: RTCIceCandidateInit | null };

// ───────────────────────── Server → Client ─────────────────────────

export interface SnapMsg {
  t: 'snap';
  /** Server match time in seconds. */
  time: number;
  tick: number;
  chars: CharSnap[];
  props: PropSnap[];
  /** Current shares by cousin id. */
  shares: Record<string, number>;
  /** Will points Grandma can move right now: { budget, rolling } (sent to everyone; cousins see the bar too). */
  willAvail: { budget: number; rolling: number };
  /** The Storm: power out right now, and lightning flash active. */
  dark: boolean;
  flash: boolean;
  /** The Storm: thunder rolling (Grandma hears nothing). Only sent while true. */
  thunder?: boolean;
}

/** One grey footprint: where, which way the foot pointed, which foot (0 left, 1 right), and when (match time). */
export interface AshPrint { x: number; y: number; z: number; yaw: number; side: 0 | 1; t: number; gravy?: boolean }

export type GameEvent =
  /**
   * An heirloom broke. Everyone hears it. For Grandma: `favourite` is set,
   * and when she did not see it `heirloom` is '' and `pos` is only rough.
   */
  | { e: 'crash'; pos: Vec3; heirloom: string; favourite?: boolean }
  | { e: 'quill'; pos: Vec3 }
  | { e: 'whistle'; pos: Vec3 }
  | { e: 'will'; target: string; moved: number; via: 'bless' | 'tut' | 'parchment' | 'takeover'; reason?: string }
  /** Rejected will change (Grandma only): out of budget, rolling cap, needs parchment... */
  | { e: 'will-rejected'; target: string; reason: string }
  /**
   * A speech bubble. For Grandma `text` is what she heard (misheard or
   * scrambled when muffled); `from` is '' when she could not see who spoke,
   * and then `pos` says roughly where it came from.
   */
  | { e: 'bubble'; from: string; text: string; quick: boolean; whisper: boolean; pos?: Vec3; tannoy?: boolean }
  | { e: 'wish'; wish: WishInfo | null }
  | { e: 'wish-done'; by: string; wish: WishInfo }
  /** Grandma found a planted item. Grandma only. */
  | { e: 'found'; item: string; owner: string; pos: Vec3 }
  | { e: 'tattle'; from: string; accused: string }
  | { e: 'summon'; pos: Vec3; endsAt: number }
  /** Grandma only: who ignored her summon. */
  | { e: 'summon-ignored'; ids: string[] }
  /** For Grandma: only within earshot; `by`/`victim` are '' unless she could see them, `pos` rough if unseen. */
  | { e: 'shove'; by: string; victim: string; pos: Vec3 }
  | { e: 'cane'; victim: string; pos: Vec3 }
  | { e: 'specs-off'; pos: Vec3 }
  | { e: 'lightning' }
  /** Nana dropped to the floor (playing dead), or sat bolt upright again. */
  | { e: 'collapse'; pos: Vec3 }
  /** Mittens, thrown (or landing): a yowl (Grandma only if she can hear it). */
  | { e: 'yowl'; pos: Vec3 }
  /** A coffin lid slams on someone (`id`), or someone inside knocks to be let out. */
  | { e: 'buried'; id: string; pos: Vec3 }
  | { e: 'knock'; pos: Vec3 }
  /**
   * The dumbwaiter: its doors clap shut on someone and down they go; the bell,
   * rung from inside; and the ding as it tips them out. For Grandma: only what
   * she can hear, `id` is '' unless she could see who, `pos` rough if unseen.
   */
  | { e: 'dumbwaiter'; id: string; pos: Vec3 }
  | { e: 'ring'; pos: Vec3 }
  | { e: 'delivered'; id: string; pos: Vec3 }
  /** Ding-dong: someone has the tannoy microphone (an announcement follows). */
  | { e: 'dingdong'; pos: Vec3 }
  | { e: 'risen'; pos: Vec3 }
  /**
   * Ash footprints: new ones (cousins: all; Grandma: those she has now seen).
   * `clear`: a new visit, the floors have been hoovered. Never says whose they are.
   */
  | { e: 'prints'; prints: AshPrint[]; clear?: boolean }
  /** The thunder after a lightning flash: for `duration` s Grandma hears nothing. */
  | { e: 'thunder'; duration: number }
  | { e: 'moment'; moment: Moment }
  /**
   * A gesture or dance aimed at you (`at` is your id), or, for Grandma, one she
   * clearly saw a cousin make (`at` is whoever it was aimed at, or null).
   */
  | { e: 'gesture'; by: string; emote: EmoteId; at: string | null }
  /** Only to the cousin she whispers it to: Nana says it is all going to them (`again`: she has told them before). */
  | { e: 'promise'; again: boolean }
  /** Practice rounds: the checklist steps done so far (shared/practice.ts), and whether that is all of them. */
  | { e: 'practice'; done: string[]; all: boolean }
  | { e: 'toast'; text: string };

/**
 * How to reach the others' voices: TURN relays with credentials good for
 * `expiresIn` seconds (another message comes before they run out). With
 * `relayOnly`, only through them. Not sent when the server has no relay: clients
 * then connect directly, helped by a public STUN server.
 */
export interface IceMsg {
  t: 'ice';
  servers: { urls: string[]; username: string; credential: string }[];
  relayOnly: boolean;
  expiresIn: number;
}

export type ServerMsg =
  | { t: 'welcome'; you: string; token: string; room: string; protocol: number }
  | {
      t: 'error'; message: string;
      /** The server refused this connection or its hello (limits, full, bad code...): stop reconnecting and show it. */
      refused?: boolean;
    }
  | {
      t: 'lobby'; room: string; players: PlayerInfo[]; hostId: string; options: MatchOptions; phase: Phase;
      /** Only to players who are not in the running match (joined mid-match, replaced, or back too late). */
      inProgress?: MatchInProgress;
    }
  /** Sent to each player when a match starts. `prefCards` only for Grandma. */
  | {
      t: 'match';
      role: Role;
      grandmaId: string;
      cousins: CousinInfo[];
      names: Record<string, string>;
      visits: VisitId[];
      prefCards?: string[];
      options: MatchOptions;
    }
  | { t: 'phase'; phase: Phase; visit: VisitId | null; endsAt: number; time: number }
  | SnapMsg
  | ({ t: 'ev' } & GameEvent)
  | { t: 'reading'; result: ReadingResult }
  | { t: 'results'; result: FinalResult }
  /**
   * Room members you should hold a voice connection with. While a match runs, its
   * participants pair only with each other and everyone else only with each other.
   */
  | { t: 'peers'; ids: string[] }
  /** To each connection as it joins, before `peers`, and again at half its credentials' life. */
  | IceMsg
  | { t: 'rtc'; from: string; data: RtcSignal }
  | { t: 'pong'; ts: number; time: number };

export function encode(msg: ClientMsg | ServerMsg): string {
  return JSON.stringify(msg);
}

/**
 * The running match as seen from the lobby by someone not in it. Public facts
 * only: the phase, its clock, and the will (names and shares are public).
 */
export interface MatchInProgress {
  phase: Phase;
  visit: VisitId | null;
  /** Match clock (seconds) when this phase ends, and the match clock now. */
  endsAt: number;
  time: number;
  /** The live will by cousin id. */
  shares: Record<string, number>;
  /** Names of the cousins in `shares`, and of Grandma. */
  names: Record<string, string>;
  grandmaId: string;
  /** Where it is being played. */
  map?: MapId;
}

/** WebSocket close codes the server uses (4000-4999 are for applications). */
export const CLOSE_CODES = {
  /** Another connection joined with this player's rejoin token (usually a second tab). Never redial on it. */
  replaced: 4000,
  /** The server refused or timed out this connection; an `error` with `refused` says why when it can. */
  refused: 4001,
} as const;
