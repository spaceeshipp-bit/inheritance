// One match of Inheritance: phases, the fixed-step simulation, every cousin and
// Grandma action, wishes, crime scenes, accusations, the live will, the Storm,
// the Reading of the Will, the vote and the results.
//
// The match owns no timers: the room (or a test) calls `step(dt)` and the
// match advances its own clock in fixed ticks of 1/TICK_HZ. Everything it
// says goes through `cfg.send(playerId, msg)`, once per human recipient, so
// secrets (favourite flag, preference cards, unscrambled bubbles) never leave
// for the wrong player.
import {
  COUSIN, COUSINS, CRIME_SCENE, DISCONNECT, FULL_VISITS, GRANDMA, HEARING_AID, HEIRLOOM, INTERMISSION_TIME, MISHEARD,
  PREFERENCE_CARDS, QUICKCHAT, READING_TIME, RESULTS_TIME, ROLE_REVEAL_TIME, SECRET, SENSES, SLICE_VISITS, SNAPSHOT_HZ,
  SPECTACLES, STORM, TICK_HZ, VISITS, VOICE, VOTE_TIME, WILL, WISH, INPUT, PROTOCOL_VERSION, DINNER, ASH, PLAY_DEAD, COFFIN, DUMBWAITER, TANNOY,
} from '../shared/constants.js';
import { key } from '../shared/controls.js';
import { HEIRLOOM_VARIANTS, MAP_IDS, groundHeight, mapById, type MapDef, type MapId } from '../shared/map.js';
import { createBody, forwardOf, integrateBody, wrapAngle, yawToward, type BodyShape, type MoveBody } from '../shared/movement.js';
import type { AshPrint, GameEvent, GrandmaAction, InputMsg, ServerMsg, ClientMsg } from '../shared/protocol.js';
import { grandmaScore } from '../shared/scoring.js';
import { dist, flatDist, hearingBand, scrambleText, visionBand, type GrandmaSenseState, type HearingBand, type VisionBand } from '../shared/senses.js';
import { CHEST_HEIGHT, PROP_MID, eyeOf, lineOfSight } from '../shared/sight.js';
import type {
  CharSnap, CousinInfo, FinalResult, LogEvent, MatchOptions, Phase, PropKind, PropSnap, ReadingResult, ReplaySeen, Role, Vec3, VisitId, WishInfo,
} from '../shared/types.js';
import { applyChange, available, createWill, leader, readingOrder, resetVisitBudget, setShare, type WillResult, type WillState } from '../shared/will.js';
import { CousinBot, GrandmaBot, type Bot } from './bots.js';
import { EMOTE, EMOTES, type EmoteId } from '../shared/emotes.js';
import { PRACTICE, type PracticeRole } from '../shared/practice.js';
import { shutIn } from './housetricks.js';
import { EventLog } from './log.js';
import { ReplayRecorder, type FullFrame } from './replay.js';
import { writeDiary } from '../shared/story/diary.js';
import type { StoryInput } from '../shared/story/facts.js';
import { writeFrontPage } from '../shared/story/paper.js';
import { replaysSeconds } from '../shared/replay.js';
import { hasLOS, levelOf, waypoints } from './nav.js';
import {
  bodyItemPos, bumpsPedestal, handPos, inFrontClear, knockback, propHitsChar, propOutside, rescueIfLost, separateCharacters,
  setDownPos, stepCharacter, stepProp, type PhysChar, type PhysProp,
} from './physics.js';

// ───────────────────────── Types ─────────────────────────

export interface MatchPlayer { id: string; name: string; isBot: boolean }

export interface MatchConfig {
  /** Everyone in the match, Grandma included. Order decides cousin colours/items. */
  players: MatchPlayer[];
  grandmaId: string;
  options: MatchOptions;
  /** Scale phase durations down for end-to-end tests (visits 40 s, other phases 3–5 s). */
  fast?: boolean;
  /** With `fast`: override the visit length in seconds (end-to-end tests that script a lot). */
  visitSeconds?: number;
  /** Test-only: bots take their seats but do nothing (scripted end-to-end scenarios). */
  botsIdle?: boolean;
  /** Seed for the match's random numbers (tests use it for determinism). */
  seed?: number;
  /**
   * Humans playing their first match in this room: bots mostly leave them be in
   * the first visit. Unset: every human counts as new.
   */
  newcomers?: string[];
  /** Deliver one message to one human player. */
  send: (to: string, msg: ServerMsg) => void;
  /** Called once when the results phase ends. */
  onEnd?: (m: Match) => void;
}

type Btn = 'primary' | 'secondary' | 'shove' | 'interact' | 'plant' | 'jump';
const BTNS: Btn[] = ['primary', 'secondary', 'shove', 'interact', 'plant', 'jump'];
type Btns = Record<Btn, boolean>;
const noBtns = (): Btns => ({ primary: false, secondary: false, shove: false, interact: false, plant: false, jump: false });

export interface Char extends PhysChar {
  name: string;
  isBot: boolean;
  connected: boolean;
  pitch: number;
  holding: string | null;
  /** Held without the grab button (stolen/picked-up items): stays until planted, thrown or dropped. */
  sticky: boolean;
  running: boolean;
  sneaking: boolean;
  whispering: boolean;
  charge: number;
  plantT: number;
  /** The input in effect: this tick's, or the last one, repeated while the next is late. */
  input: InputMsg;
  /** Inputs received for ticks not simulated yet, in seq order. */
  inputQueue: InputMsg[];
  /** Highest input seq received (stale or duplicate inputs are dropped). */
  lastSeq: number;
  /** Ticks in a row stood in for by repeating `input` because the next had not arrived. */
  repeats: number;
  /** Extra steps owed for ticks spent waiting for input, to catch up a backlog with. */
  credit: number;
  /** Fewest inputs left waiting after a tick, over the current drift window, and that window's ticks so far. */
  queueLow: number;
  queueWindow: number;
  /** Ticks simulated with a guessed (repeated) input, to replay when the real inputs turn up. */
  guess: Guess | null;
  /**
   * After a respawn, the spawn facing holds against inputs still facing the old
   * way (`yawHoldFrom`: sent before the client saw the respawn) until this match time.
   */
  yawHold: number;
  yawHoldFrom: number;
  last: Btns;
  pressed: Btns;
  released: Btns;
  ack: number;
  shoveCd: number;
  /** A gesture or dance under way (`judged`: Nana's view of it has been taken), and when the next may start. */
  emote: { id: EmoteId; at: number; until: number; judged: boolean } | null;
  emoteCd: number;
  /** A shove pressed just before the cooldown ended fires when it does (until this match time). */
  shoveBufferUntil: number;
  cousinIndex: number;
  itemId: string | null;
  // Grandma only
  parchmentOpen: boolean;
  aidT: number;
  aidCd: number;
  specsT: number;
  specsCd: number;
  specsOff: boolean;
  caneCd: number;
  summonCd: number;
  quillT: number;
  whistleT: number;
  /** Grandpa's ashes: footprints still to leave, where the last one was, which foot is next, and whether they have trodden in him yet. */
  ashy: number;
  ashFrom: Vec3 | null;
  ashSide: 0 | 1;
  ashTrod: boolean;
  /** Grandma playing dead: since when, until when (the latest she gets up), and the visit she last did it in. */
  deadFrom: number;
  deadUntil: number;
  deadVisit: number;
  /** Shut in an open coffin (its box label) until `buriedUntil`; may knock again from `knockAt`. */
  buriedIn: string | null;
  buriedUntil: number;
  knockAt: number;
  /** Going down in the dumbwaiter (the box label of the hatch they went in by) until `ridingUntil`; may ring again from `ringAt`. */
  riding: string | null;
  ridingUntil: number;
  ringAt: number;
  /** Tumbling: where this tick would have taken them had nothing been in the way (a body bounces off a shut door within the tick). */
  headedFor: Vec3 | null;
  /** Tipped out covered in gravy: dripping until then, and which ride (its log index) it came from. */
  gravyUntil: number;
  rideLog: number;
  /** The knock (its knockedAt) a tumble is being followed for, the height it started at, and whether it took the stairs. */
  tumbleOf: number;
  tumbleY: number;
  tumbleStairs: boolean;
  /** Holding the tannoy microphone until this time; may take it again from `micAgain`. */
  micUntil: number;
  micAgain: number;
}

/** A footprint in Grandpa's ashes, with who left it (server only) and whether Grandma has seen it yet. */
interface Print extends AshPrint { by: string; nanaSaw: boolean; sent: boolean }

export interface Prop extends PhysProp {
  yaw: number;
  heldBy: string | null;
  /** Signature item carried on its owner's body (not in hands). */
  onBody: boolean;
  hidden: boolean;
  broken: boolean;
  variant?: string;
  owner?: string;
  planted: boolean;
  found: boolean;
  favourite: boolean;
  /** Heirlooms: the pedestal spot it is standing on, if any. */
  spot: Vec3 | null;
  /** Who is to blame if it breaks now. */
  lastBy: string | null;
  thrownBy: string | null;
  thrownAt: number;
  plantLog: number | null;
  cat?: { body: MoveBody; goal: Vec3 | null; waitUntil: number; giveUpAt: number; fleeUntil?: number };
  /** Knocked off its pedestal by a flying cat, thrown by this cousin. */
  catBy?: string;
}

/** What Grandma perceives of a point (see Match.perceive). */
export interface Perception {
  band: VisionBand;
  /** In her view cone and not behind a wall. */
  visible: boolean;
  /** She could tell who (or what) it is: soft or sharp vision. */
  identifiable: boolean;
  /** Inside her sharp vision (Caught Red-Handed). */
  sharp: boolean;
  dist: number;
}

export interface Crime {
  t: number;
  pos: Vec3;
  kind: 'shove' | 'break' | 'steal' | 'plant' | 'knock-specs';
  by: string | null;
  logIndex: number;
  /** Cousins within CRIME_SCENE.radius when it happened. */
  near: string[];
}

export interface PhaseDurations { roles: number; intermission: number; reading: number; vote: number; results: number; visit: (v: VisitId) => number }

export const NORMAL_DURATIONS: PhaseDurations = {
  roles: ROLE_REVEAL_TIME, intermission: INTERMISSION_TIME, reading: READING_TIME, vote: VOTE_TIME, results: RESULTS_TIME,
  visit: (v) => VISITS[v].duration,
};
export const FAST_DURATIONS: PhaseDurations = {
  roles: 3, intermission: 4, reading: 5, vote: 5, results: 4, visit: () => 40,
};

const WISH_TEXT: Record<WishInfo['kind'], string> = {
  'fetch-cat': 'Fetch Mittens for me, dear.',
  tea: "I'd love a nice cup of tea.",
  pills: 'Where are my pills? Find them!',
};
/** A knock that leaves a cousin this many metres lower is a moment (down the stairs, or over the banister). */
const TUMBLE_HEIGHT = 2.2;

const WISH_PROP: Record<WishInfo['kind'], string> = { 'fetch-cat': 'cat', tea: 'teacup', pills: 'pills' };
/** What everyone is told as a visit opens (Family Dinner has its own, with the table's rules). */
const VISIT_OPENING: Record<VisitId, string> = {
  tea: 'Afternoon Tea begins. Nana has had her first sherry.',
  dinner: 'Family Dinner begins.',
  storm: 'The Storm begins. The lights flicker. So does Nana.',
};
const CAT_SHAPE: BodyShape = { radius: 0.2, height: 0.35, stepUp: 0.2 };
const COMPLIMENT_LINES = [0, 4];
const COMPLIMENT_RE = /\b(love|lovely|beautiful|wonderful|best|gorgeous|adore)\b/i;
const NANA_RE = /\b(nana|gran|granny|grandma|grandmother)\b/i;

/** Small deterministic PRNG (mulberry32). */
export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Ticks simulated by repeating the last input because the next had not
 * arrived. When the real inputs turn up, the character is put back where it
 * was and those ticks are simulated again with them, so a stall costs the
 * player nothing as long as nothing else moved them meanwhile.
 */
interface Guess {
  /** The body before the first guessed tick (a copy), and the body it was (respawns replace it). */
  from: MoveBody;
  body: MoveBody;
  /** Seq of the last real input simulated before the guessing began. */
  base: number;
  /** Ticks guessed so far: they stand for seq base+1 .. base+ticks. */
  ticks: number;
  /** The input repeated, and the real ones as they turn up (index 0 is seq base+1). */
  held: InputMsg;
  real: (InputMsg | undefined)[];
}

const copyBody = (b: MoveBody): MoveBody => ({ pos: { ...b.pos }, vel: { ...b.vel }, onGround: b.onGround, peakY: b.peakY });

/** One match as a playtest record (see Match.summary). */
export interface MatchSummary {
  protocol: number;
  /** Reached the results (not stopped part-way). */
  finished: boolean;
  endedEarly: boolean;
  seconds: number;
  visits: VisitId[];
  visitsPlayed: number;
  options: { fullMatch: boolean; fillBots: boolean; pushGrandma: boolean; map: MapId };
  humans: number;
  grandma: 'human' | 'bot';
  /** By seat; no names. */
  cousins: { human: boolean; share: number; sabotage: number }[];
  grandmaScore: number | null;
  plants: number;
  plantsAccusedOwner: number;
  framingAccuracy: number | null;
  shoves: number;
  breaks: number;
  moments: Record<string, number>;
  leaders: { visit: number; at: 'half' | 'end'; leader: number | null }[];
  /** Did the leader after Visit 2 (one visit: at its halfway mark) win? Null when either had no single leader. */
  leaderKept: boolean | null;
  /** Did the family's vote for "worst" pick the real worst saboteur? */
  voteFoundWorst: boolean | null;
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
/** Seconds into Grandma's lie-down before a cousin may take over (time for her to reconnect). */
export const GRANDMA_TAKEOVER_GRACE = 2;
/** A position rounded to the metre: "somewhere over there" for things Grandma only heard. */
const coarse = (p: Vec3): Vec3 => ({ x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z) });

/**
 * What Grandma makes of a cousin's quick-chat line: the line itself when she
 * hears clearly, a plausible mishearing when muffled, a mumble beyond that.
 */
export function mishear(line: number, band: HearingBand, secret: number, tick: number): string {
  const text = QUICKCHAT.cousin[line] ?? '';
  if (band === 'clear') return text;
  if (band !== 'muffled') return '…';
  const options = MISHEARD[line] ?? ['…'];
  return options[(hashStr(`${secret}:${line}:${tick}`) >>> 0) % options.length];
}
const r2 = (v: number): number => Math.round(v * 100) / 100;
const v3 = (p: Vec3): Vec3 => ({ x: r3(p.x), y: r3(p.y), z: r3(p.z) });
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ───────────────────────── Match ─────────────────────────

export class Match {
  readonly options: MatchOptions;
  /** The map this match is played on (options.map, with 'random' already chosen). */
  readonly mapDef: MapDef;
  /** A practice round: who is practising, as what, and the checklist steps done. */
  practice: { role: PracticeRole; who: string; done: Set<string> } | null = null;
  readonly visits: VisitId[];
  readonly fast: boolean;
  readonly durations: PhaseDurations;
  /** Who led the will at each visit's halfway mark and end (the leader-flip metric). */
  readonly leaders: { visit: number; at: 'half' | 'end'; id: string | null }[] = [];
  private halfMarked = -1;
  /** The will was read before the last visit ended (Nana fell, too few cousins, her lie-down ran out). */
  private endedEarly = false;
  /** What Nana Saw: frames and clips around sabotage, for the reading. */
  private readonly replay = new ReplayRecorder();
  /** Family Dinner: seconds each cousin has been away from the table, whose empty chair she has noticed, and excuses. */
  private dinnerAway = new Map<string, number>();
  private dinnerNoticed = new Set<string>();
  private excusedUntil = new Map<string, number>();
  private excuseUsed = new Set<string>();
  readonly rng: () => number;
  readonly log: EventLog;
  readonly chars = new Map<string, Char>();
  readonly props = new Map<string, Prop>();
  readonly crimes: Crime[] = [];
  readonly bots = new Map<string, Bot>();
  readonly prefCards: string[];
  /** Seeds what Grandma mishears; never sent to anyone (so lines cannot be decoded). */
  readonly secret: number;
  /** Seeds the wording of the diary and the newspaper (its own dice: writing them never touches the match's). */
  private readonly storySeed: number;
  /** Points moved against the budget in each visit (free Tuts excluded). */
  readonly visitUsed: number[] = [];
  will: WillState;
  grandmaId: string;
  cousinIds: string[] = [];
  time = 0;
  tick = 0;
  phase: Phase = 'roles';
  phaseEndsAt = 0;
  visitIndex = 0;
  started = false;
  over = false;
  /** The wish under way: what clients are told (`info`, its deadline rounded for the wire) and its exact deadline (`until`). */
  wish: { info: WishInfo; propId: string; until: number } | null = null;
  summon: { pos: Vec3; endsAt: number } | null = null;
  dark = false;
  flash = false;
  freeTuts = 0;
  willFrozen = false;
  /** "Nana's Pet": the leader as of the last intermission (none during the first visit). */
  petId: string | null = null;
  /** Grandma's lie-down: she dropped; `since` when, `until` when the will is read if nobody takes over. */
  pause: { since: number; until: number } | null = null;
  reading: ReadingResult | null = null;
  results: FinalResult | null = null;
  readonly votes = new Map<string, string>();
  /** Players who have seen enough of the results. */
  private readers = new Set<string>();
  readonly pinned = new Set<string>();

  private cfg: MatchConfig;
  private humans: string[];
  private acc = 0;
  private snapAcc = 0;
  private nextWishAt = Infinity;
  private wishCount = 0;
  private lastWishKind: WishInfo['kind'] | null = null;
  private flashUntil = 0;
  /** The Storm: the next (or current) thunderclap, from..until; she hears nothing while it rolls. */
  private thunderFrom = Infinity;
  private thunderUntil = -Infinity;
  private thunderSent = true;
  /** Grandpa's ashes: where the urn broke (piles stay all match), this visit's footprints, and when new ones next go out. */
  ashPiles: Vec3[] = [];
  prints: Print[] = [];
  private nextPrintFlush = 0;
  private nextLightning = Infinity;
  private sharesAtOpen: Record<string, number> | null = null;
  private allNames: Record<string, string> = {};
  /** When each sleeping (disconnected) cousin dozed off: gone for the too-few rule after DISCONNECT.cousinGrace. */
  private dozedAt = new Map<string, number>();
  /** The last tick was paused (Grandma's lie-down): resuming re-sends the moved wish deadline. */
  private wasPaused = false;
  /**
   * Free Tuts spent (this visit, and when): the bar cousins see counts them like
   * any Tut, so a Tut that costs nothing never tells them the Favourite broke.
   */
  private freeThisVisit = 0;
  private freeRecent: { t: number; points: number }[] = [];

  constructor(cfg: MatchConfig) {
    this.cfg = cfg;
    this.options = { ...cfg.options };
    this.visits = this.options.fullMatch ? [...FULL_VISITS] : [...SLICE_VISITS];
    this.fast = !!cfg.fast;
    const vs = cfg.visitSeconds;
    this.durations = !this.fast ? NORMAL_DURATIONS
      : vs !== undefined && Number.isFinite(vs) && vs > 0 ? { ...FAST_DURATIONS, visit: () => vs } : FAST_DURATIONS;
    if (this.options.practice && !this.fast) {
      const secs = PRACTICE[this.options.practice].minutes * 60;
      this.durations = { ...this.durations, visit: () => secs };
    }
    const seed = cfg.seed ?? Math.floor(Math.random() * 2 ** 31);
    this.rng = makeRng(seed);
    if (this.options.map === 'random') this.options.map = MAP_IDS[Math.floor(makeRng(seed ^ 0x2545f491)() * MAP_IDS.length)];
    this.mapDef = mapById(this.options.map);
    this.secret = Math.floor(makeRng(seed ^ 0x5bd1e995)() * 2 ** 31);
    this.storySeed = Math.floor(makeRng(seed ^ 0x1b873593)() * 2 ** 31);
    this.grandmaId = cfg.grandmaId;
    this.humans = cfg.players.filter((p) => !p.isBot).map((p) => p.id);
    this.log = new EventLog((id) => this.nameOf(id));
    this.log.nana = this.grandmaId;

    let cousinIndex = 0;
    for (const p of cfg.players) {
      this.allNames[p.id] = p.name;
      const role: Role = p.id === cfg.grandmaId ? 'grandma' : 'cousin';
      const c = this.makeChar(p, role, role === 'cousin' ? cousinIndex++ : -1);
      this.chars.set(p.id, c);
      if (role === 'cousin') this.cousinIds.push(p.id);
    }
    if (!this.chars.has(this.grandmaId)) throw new Error('grandmaId is not a player');
    if (this.options.practice) {
      // The human practising: Grandma for a Grandma practice, else the first human cousin.
      const who = this.options.practice === 'grandma' ? this.grandmaId : this.humans.find((h) => h !== this.grandmaId) ?? null;
      if (who) this.practice = { role: this.options.practice, who, done: new Set() };
    }
    this.will = createWill(this.cousinIds);
    this.prefCards = this.shuffle([...PREFERENCE_CARDS]).slice(0, 2);
    this.makeProps();
    this.spawnAll();

    for (const p of cfg.players) {
      if (!p.isBot) continue;
      this.bots.set(p.id, p.id === this.grandmaId ? new GrandmaBot(this, p.id) : new CousinBot(this, p.id));
    }
    // Moments are secret while the match runs: telling Grandma (or the room) that
    // "X complimented Nana, then shoved Y" would hand her the answer. In-match, a
    // moment goes only to the cousin who earned it; Grandma also sees the ones she
    // caused or witnessed (Big Cut, Caught Red-Handed), and Big Cut is public
    // because the will is. Everything is revealed at the Reading of the Will.
    // Favourite-broken would name her secret Favourite, and Framed would tell the
    // framer that Nana fell for it: both wait for the reading.
    this.log.onMoment((moment) => this.emitAll((to) => {
      if (moment.kind === 'big-cut') return { e: 'moment', moment };
      if (moment.kind === 'favourite-broken' || moment.kind === 'framed') return null;
      if (to === moment.actor) return { e: 'moment', moment };
      if (to === this.grandmaId && (moment.kind === 'caught-red-handed' || moment.kind === 'cheek' || moment.kind === 'graveside' || moment.kind === 'mourner')) return { e: 'moment', moment };
      return null;
    }));
    this.log.onLog((ev, i) => {
      for (const b of this.bots.values()) b.onLog(ev, i);
      this.replay.event(ev, i, ev.kind === 'shove' ? this.lastComplimentAt(ev.by, ev.t) : null);
      this.practiceFromLog(ev);
    });
  }

  // ───────────── practice rounds ─────────────

  /** What the practising player just did, from the log (only the server knows). */
  private practiceFromLog(ev: LogEvent): void {
    const p = this.practice;
    if (!p) return;
    if (p.role === 'cousin') {
      const by = 'by' in ev ? ev.by : null;
      if (by !== p.who) return;
      if (ev.kind === 'compliment') this.practiceDone('compliment');
      else if (ev.kind === 'steal') this.practiceDone('steal');
      else if (ev.kind === 'plant') this.practiceDone('plant');
      else if (ev.kind === 'break') this.practiceDone('break');
      else if (ev.kind === 'rude' && ev.atNana) this.practiceDone('cheek');
    } else if (ev.kind === 'will' && (ev.via === 'bless' || ev.via === 'tut' || ev.via === 'parchment')) {
      this.practiceDone(ev.via);
    }
  }

  /** Tick a step off the practising player's checklist; all done, and the visit wraps up shortly. */
  private practiceDone(step: string): void {
    const p = this.practice;
    if (!p || p.done.has(step) || !PRACTICE[p.role].steps.some((s) => s.id === step)) return;
    p.done.add(step);
    const all = PRACTICE[p.role].steps.every((s) => p.done.has(s.id));
    this.emit(p.who, { e: 'practice', done: [...p.done], all });
    if (all && this.phase === 'visit') {
      this.emit(p.who, { e: 'toast', text: 'Practice complete. You are ready to inherit (or to disinherit).' });
      this.phaseEndsAt = Math.min(this.phaseEndsAt, this.time + 8);
    }
  }

  // ───────────── setup ─────────────

  private makeChar(p: MatchPlayer, role: Role, cousinIndex: number): Char {
    return {
      id: p.id, name: p.name, isBot: p.isBot, connected: true, role,
      body: createBody({ x: 0, y: 0, z: 0 }), yaw: 0, pitch: 0, state: 'normal', ragdollT: 0, knockedBy: null, knockedAt: -Infinity,
      holding: null, sticky: false, running: false, sneaking: false, whispering: false, charge: 0, plantT: 0,
      input: this.blankInput(), inputQueue: [], lastSeq: 0, repeats: 0, credit: 0, queueLow: Infinity, queueWindow: 0, guess: null, yawHold: 0, yawHoldFrom: 0, last: noBtns(), pressed: noBtns(), released: noBtns(), ack: 0, shoveCd: 0, emote: null, emoteCd: 0, shoveBufferUntil: -Infinity,
      cousinIndex, itemId: role === 'cousin' ? `item-${COUSINS[cousinIndex % COUSINS.length].key}` : null,
      parchmentOpen: false, aidT: 0, aidCd: 0, specsT: 0, specsCd: 0, specsOff: false, caneCd: 0, summonCd: 0, quillT: 0, whistleT: 0,
      ashy: 0, ashFrom: null, ashSide: 0, ashTrod: false,
      deadFrom: -Infinity, deadUntil: -Infinity, deadVisit: -1,
      buriedIn: null, buriedUntil: -Infinity, knockAt: -Infinity,
      riding: null, ridingUntil: -Infinity, ringAt: -Infinity, headedFor: null, gravyUntil: -Infinity, rideLog: -1,
      tumbleOf: -Infinity, tumbleY: 0, tumbleStairs: false,
      micUntil: -Infinity, micAgain: -Infinity,
    };
  }

  blankInput(seq = 0, yaw = 0): InputMsg {
    return { t: 'input', seq, move: { x: 0, z: 0 }, yaw, pitch: 0, run: false, sneak: false, jump: false, whisper: false, primary: false, secondary: false, shove: false, interact: false, plant: false };
  }

  private shuffle<T>(a: T[]): T[] {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  private newProp(id: string, kind: PropKind, pos: Vec3): Prop {
    return {
      id, kind, pos: { ...pos }, vel: { x: 0, y: 0, z: 0 }, resting: true, yaw: 0, heldBy: null, onBody: false, hidden: false,
      broken: false, planted: false, found: false, favourite: false, spot: null, lastBy: null, thrownBy: null, thrownAt: -Infinity, plantLog: null,
    };
  }

  private makeProps(): void {
    const spots = this.shuffle(this.mapDef.heirloomSpots.map((s) => ({ ...s }))).slice(0, HEIRLOOM.perMatch);
    const fav = Math.floor(this.rng() * spots.length);
    spots.forEach((spot, i) => {
      const variant = HEIRLOOM_VARIANTS[i % HEIRLOOM_VARIANTS.length];
      const p = this.newProp(`heirloom-${variant}`, 'heirloom', spot);
      p.variant = variant;
      p.spot = { ...spot };
      p.favourite = i === fav;
      this.props.set(p.id, p);
    });
    for (const id of this.cousinIds) {
      const c = this.chars.get(id)!;
      const p = this.newProp(c.itemId!, 'item', bodyItemPos(c));
      p.owner = id;
      p.heldBy = id;
      p.onBody = true;
      this.props.set(p.id, p);
    }
    const SPAWNS = this.mapDef.spawns;
    const cat = this.newProp('cat', 'cat', SPAWNS.cat);
    cat.cat = { body: createBody(SPAWNS.cat), goal: null, waitUntil: 0, giveUpAt: 0 };
    this.props.set(cat.id, cat);
    this.props.set('teacup', this.newProp('teacup', 'teacup', SPAWNS.teacup));
    const pills = this.newProp('pills', 'pills', SPAWNS.pills[0]);
    pills.hidden = true;
    this.props.set('pills', pills);
  }

  /** Put everyone at their spawn point (match start and each visit). */
  private spawnAll(): void {
    // Family Dinner is round the kitchen table; the other visits start in the hall.
    const dinner = this.visits[this.visitIndex] === 'dinner';
    const SPAWNS = this.mapDef.spawns;
    const nana = dinner ? SPAWNS.dinnerGrandma : SPAWNS.grandma;
    const seats = dinner ? SPAWNS.dinnerCousins : SPAWNS.cousins;
    for (const c of this.chars.values()) {
      this.dropHeld(c, false);
      c.emote = null;
      if (c.role === 'grandma') {
        c.body = createBody(nana);
        c.yaw = dinner ? SPAWNS.dinnerGrandmaYaw : SPAWNS.grandmaYaw;
      } else {
        const i = this.cousinIds.indexOf(c.id);
        const at = seats[i % seats.length];
        c.body = createBody(at);
        // Everyone starts facing Nana.
        c.yaw = yawToward(nana.x - at.x, nana.z - at.z);
      }
      if (c.state === 'ragdoll') c.state = 'normal';
      c.ragdollT = 0;
      // The client still faces the old way until it sees this snapshot and turns.
      c.yawHoldFrom = c.input.yaw;
      c.yawHold = this.time + 1.5;
      c.input = this.blankInput(c.input.seq, c.yaw);
      this.resetInputs(c, c.lastSeq);
    }
    for (const p of this.props.values()) if (p.heldBy && p.onBody) this.followHolder(p);
  }

  // ───────────── public API ─────────────

  nameOf(id: string): string {
    if (this.allNames[id]) return this.allNames[id];
    const p = this.props.get(id);
    if (p?.kind === 'item' && p.owner) {
      const c = this.chars.get(p.owner);
      return c ? COUSINS[c.cousinIndex % COUSINS.length].item : 'item';
    }
    if (p?.kind === 'heirloom') return p.variant ?? 'heirloom';
    return id;
  }

  get grandma(): Char | undefined {
    return this.chars.get(this.grandmaId);
  }

  isHuman(id: string): boolean {
    return this.humans.includes(id);
  }

  /** Human players taking part (they get snapshots). */
  humanIds(): string[] {
    return [...this.humans];
  }

  cousinInfo(): CousinInfo[] {
    return this.cousinIds.map((id) => {
      const c = this.chars.get(id)!;
      const k = COUSINS[c.cousinIndex % COUSINS.length];
      return { id, name: c.name, color: k.color, item: k.key, itemName: k.item };
    });
  }

  matchMsgFor(id: string): ServerMsg {
    const role: Role = id === this.grandmaId ? 'grandma' : 'cousin';
    const names: Record<string, string> = {};
    for (const c of this.chars.values()) names[c.id] = c.name;
    return {
      t: 'match', role, grandmaId: this.grandmaId, cousins: this.cousinInfo(), names, visits: [...this.visits],
      ...(role === 'grandma' ? { prefCards: [...this.prefCards] } : {}), options: { ...this.options },
    };
  }

  phaseMsg(): ServerMsg {
    return { t: 'phase', phase: this.phase, visit: this.currentVisitForPhase(), endsAt: r3(this.phaseEndsAt), time: r3(this.time) };
  }

  private currentVisitForPhase(): VisitId | null {
    if (this.phase === 'roles') return this.visits[0];
    if (this.phase === 'visit') return this.visits[this.visitIndex];
    if (this.phase === 'intermission') return this.visits[this.visitIndex + 1] ?? null;
    return null;
  }

  /** Send the match intro and the first phase. */
  start(): void {
    if (this.started) return;
    this.started = true;
    for (const id of this.humans) this.cfg.send(id, this.matchMsgFor(id));
    this.setPhase('roles', this.durations.roles);
  }

  /** Everything a (re)joining participant needs to catch up. */
  sendStateTo(id: string): void {
    if (!this.chars.has(id) || !this.isHuman(id)) return;
    this.cfg.send(id, this.matchMsgFor(id));
    this.cfg.send(id, this.phaseMsg());
    if (this.wish) this.emit(id, { e: 'wish', wish: this.wish.info });
    if (this.reading && (this.phase === 'reading' || this.phase === 'vote')) this.cfg.send(id, { t: 'reading', result: this.reading });
    if (this.results && this.phase === 'results') this.cfg.send(id, { t: 'results', result: this.results });
  }

  /** Advance the match by `dt` seconds in fixed ticks. */
  step(dt: number): void {
    if (this.over || !this.started || !(dt > 0)) return;
    this.acc += dt;
    const h = 1 / TICK_HZ;
    let guard = 0;
    while (this.acc >= h - 1e-9 && !this.over && guard++ < 100000) {
      this.acc -= h;
      this.tickOnce(h);
    }
  }

  /** Route one validated client message from a participant. Never throws. */
  handle(id: string, msg: ClientMsg): void {
    try {
      switch (msg.t) {
        case 'input': this.handleInput(id, msg); break;
        case 'grandma': this.handleGrandma(id, msg); break;
        case 'quick': this.handleQuick(id, msg.line); break;
        case 'chat': this.handleChat(id, msg.text); break;
        case 'tattle': this.handleTattle(id, msg.accused); break;
        case 'emote': this.handleEmote(id, msg.id); break;
        case 'vote': this.handleVote(id, msg.target); break;
        case 'read': this.handleRead(id); break;
        default: break;
      }
    } catch (err) {
      console.error('[match] error handling', msg.t, 'from', id, err);
    }
  }

  /**
   * An input from a client (or a bot). Inputs carry consecutive seq numbers,
   * one per client tick, and the server simulates one per tick, in order, so a
   * character moves exactly once per input, just as the client's prediction
   * moved it (`ack` tells the client how far the server has got).
   *
   * - Button presses and releases count with the input that carries them, in
   *   order, so F shoves the way you were facing when you pressed it. (The
   *   client latches a tap shorter than its own tick into the next input, so
   *   none is lost; an input that arrives late presses its buttons at once.)
   * - When the next input has not arrived in time (network jitter, a lost
   *   packet), the last one is repeated in its place for up to
   *   INPUT.repeatMax ticks (a Guess). When the real ones turn up, those ticks
   *   are simulated again with them. Meanwhile the player's own snapshots
   *   show where they were before the guessing, so their prediction is never
   *   disturbed by a wrong guess.
   * - After a longer gap the character stands still and the ticks spent
   *   waiting become credit: the backlog that then arrives is caught up a
   *   second step per tick. Credit, and one step a second for a client whose
   *   clock runs fast (INPUT.driftWindow), are the only ways to take two steps
   *   in a tick, so sending inputs faster than the tick rate cannot make
   *   anyone faster.
   */
  handleInput(id: string, msg: InputMsg): void {
    const c = this.chars.get(id);
    if (!c) return;
    if (c.lastSeq === 0 || msg.seq <= c.lastSeq) {
      // A duplicate or out-of-order input: ignored. The first input (of the
      // match, or since a reconnect), or a client that restarted its counter
      // (a reloaded page): the count starts from here.
      if (c.lastSeq !== 0 && c.lastSeq - msg.seq < 300 && msg.seq !== 0) return;
      this.resetInputs(c, msg.seq - 1);
    }
    c.lastSeq = msg.seq;
    if (msg.seq <= c.ack) {
      // Late: its tick was guessed. Its buttons count now; keep it for the
      // replay; it is also what to repeat from now on.
      this.edges(c, msg);
      const g = c.guess;
      if (g && msg.seq > g.base && msg.seq <= g.base + g.ticks) g.real[msg.seq - g.base - 1] = msg;
      c.input = msg;
      return;
    }
    c.inputQueue.push(msg);
    if (c.inputQueue.length > INPUT.queueMax) {
      const dropped = c.inputQueue.shift() as InputMsg;
      this.edges(c, dropped);
      c.ack = dropped.seq;
    }
  }

  /** The presses and releases in one input, against the input before it. */
  private edges(c: Char, msg: InputMsg): void {
    for (const k of BTNS) {
      if (msg[k] && !c.last[k]) c.pressed[k] = true;
      if (!msg[k] && c.last[k]) c.released[k] = true;
      c.last[k] = msg[k];
    }
  }

  /** Forget queued inputs: the client starts afresh after `seq` (a new page, a respawn). */
  private resetInputs(c: Char, seq: number): void {
    c.inputQueue = [];
    c.ack = Math.max(0, seq);
    c.repeats = 0;
    c.credit = 0;
    c.queueLow = Infinity;
    c.queueWindow = 0;
    c.guess = null;
  }

  /**
   * Pick this tick's input. True: simulate one step with `c.input` (the next
   * input, or the last one repeated as a guess). False: no input for this
   * tick: none yet from this player, or none after a long gap (then the
   * character waits and is owed the tick).
   */
  private takeInput(c: Char, h: number): boolean {
    this.settleGuess(c, h);
    if (c.lastSeq === 0) return false;
    const next = c.inputQueue.shift();
    if (next) {
      // Inputs arrive in order, so any guessed ticks before this one have been replayed.
      c.guess = null;
      this.edges(c, next);
      c.input = next;
      c.ack = next.seq;
      c.repeats = 0;
      return true;
    }
    if (c.repeats < INPUT.repeatMax) {
      c.guess ??= { from: copyBody(c.body), body: c.body, base: c.ack, ticks: 0, held: c.input, real: [] };
      c.guess.ticks++;
      c.repeats++;
      c.ack++;
      return true;
    }
    c.credit = Math.min(INPUT.creditMax, c.credit + 1);
    return false;
  }

  /**
   * Real inputs have turned up for guessed ticks: put the character back where
   * it was before the guessing and simulate those ticks again with them (and
   * the latest real input for any still missing). A guess stands when the
   * character was knocked over, respawned or rescued meanwhile.
   */
  private settleGuess(c: Char, h: number): void {
    const g = c.guess;
    if (!g) return;
    if (c.body !== g.body || c.state !== 'normal' || !c.connected) { c.guess = null; return; }
    if (!g.real.some(Boolean)) return;
    c.body.pos = { ...g.from.pos };
    c.body.vel = { ...g.from.vel };
    c.body.onGround = g.from.onGround;
    c.body.peakY = g.from.peakY;
    let inp = g.held, complete = true;
    for (let j = 0; j < g.ticks; j++) {
      if (g.real[j]) inp = g.real[j] as InputMsg;
      else complete = false;
      this.faceInput(c, inp);
      const r = stepCharacter(c, { move: inp.move, yaw: inp.yaw, run: inp.run, sneak: inp.sneak, jump: inp.jump }, h, c.parchmentOpen);
      if (r.fellOver) {
        c.guess = null;
        this.dropHeld(c, true);
        if (c.role === 'grandma') this.grandmaFell();
        return;
      }
    }
    if (complete) c.guess = null;
  }

  /**
   * Face the way an input says, except an input from before the client saw its
   * respawn (still facing the old way): the first input that turns, whether to
   * the new facing or because the player moved the mouse, counts again.
   */
  private faceInput(c: Char, inp: InputMsg): void {
    if (this.time < c.yawHold && Math.abs(wrapAngle(inp.yaw - c.yawHoldFrom)) < 0.02) return;
    c.yawHold = 0;
    c.yaw = inp.yaw;
    c.pitch = inp.pitch;
  }

  /** The match is paused: inputs are used up without moving anyone. */
  private skipInputs(c: Char): void {
    const last = c.inputQueue[c.inputQueue.length - 1];
    if (last) c.input = last;
    this.resetInputs(c, Math.max(c.ack, c.lastSeq));
  }

  /**
   * Take one more queued input's step this tick: to work off a backlog after a
   * gap (paid for with credit), or once a window when inputs have been piling
   * up the whole time (a client clock running fast). Buttons need nothing
   * here: they latched on arrival.
   */
  private catchUp(c: Char, h: number): void {
    c.queueLow = Math.min(c.queueLow, c.inputQueue.length);
    let drift = false;
    if (++c.queueWindow >= INPUT.driftWindow) {
      drift = c.queueLow >= 2;
      c.queueLow = Infinity;
      c.queueWindow = 0;
    }
    const backlog = c.credit >= 1 && c.inputQueue.length >= INPUT.catchUpAt;
    const live = this.phase === 'visit' || this.phase === 'intermission';
    if (!(drift || backlog) || c.inputQueue.length === 0 || !live || c.state !== 'normal' || !c.connected) return;
    if (!drift) c.credit -= 1;
    const inp = c.inputQueue.shift() as InputMsg;
    this.edges(c, inp);
    c.input = inp;
    c.ack = inp.seq;
    this.faceInput(c, inp);
    if (shutIn(c)) return;
    const r = stepCharacter(c, { move: inp.move, yaw: c.yaw, run: inp.run, sneak: inp.sneak, jump: inp.jump }, h, c.parchmentOpen);
    if (r.fellOver) {
      this.dropHeld(c, true);
      if (c.role === 'grandma') this.grandmaFell();
    }
  }

  /** Bots drive their characters through exactly the same path as humans. */
  botInput(id: string, msg: InputMsg): void {
    this.handleInput(id, msg);
  }

  handleGrandma(id: string, a: GrandmaAction): void {
    if (id !== this.grandmaId) return;
    const g = this.chars.get(id);
    if (!g) return;
    const willAction = a.a === 'bless' || a.a === 'tut' || a.a === 'set';
    if (this.phase !== 'visit' || this.pause) {
      if (willAction) this.emit(id, { e: 'will-rejected', target: a.target, reason: 'not-now' });
      return;
    }
    if (this.playingDead && a.a !== 'play-dead' && a.a !== 'pin' && !(a.a === 'parchment' && !a.open)) {
      if (willAction) this.emit(id, { e: 'will-rejected', target: a.target, reason: 'not-now' });
      this.emit(id, { e: 'toast', text: `You're dead, dear. Press ${key('playDead')} to get up first.` });
      return;
    }
    switch (a.a) {
      case 'play-dead': this.playDead(g, a.on); break;
      case 'bless': this.quickEdit(a.target, WILL.quickStep); break;
      case 'tut': this.quickEdit(a.target, -WILL.quickStep); break;
      case 'set': {
        if (!this.cousinIds.includes(a.target)) { this.emit(id, { e: 'will-rejected', target: a.target, reason: 'unknown-target' }); break; }
        if (!g.parchmentOpen) { this.emit(id, { e: 'will-rejected', target: a.target, reason: 'needs-parchment' }); break; }
        if (this.willFrozen) { this.emit(id, { e: 'will-rejected', target: a.target, reason: 'frozen' }); break; }
        const r = this.applyWill(a.target, 0, 'parchment', false, a.value);
        if (!r.ok) this.emit(id, { e: 'will-rejected', target: a.target, reason: r.reason ?? 'rejected' });
        else this.quillNow(g);
        break;
      }
      case 'parchment':
        if (a.open) this.openParchment(g);
        else this.closeParchment(g);
        break;
      case 'summon': {
        if (g.summonCd > 0) { this.emit(id, { e: 'toast', text: `Summon is ready in ${Math.ceil(g.summonCd)} s.` }); break; }
        g.summonCd = GRANDMA.summonCooldown;
        this.summon = { pos: { ...g.body.pos }, endsAt: this.time + GRANDMA.summonGrace };
        this.emitAll({ e: 'summon', pos: v3(g.body.pos), endsAt: r3(this.summon.endsAt) });
        break;
      }
      case 'pin': {
        const p = this.props.get(a.item);
        if (!p || p.kind !== 'item' || !p.found) { this.emit(id, { e: 'toast', text: 'Nothing found to pin.' }); break; }
        this.pinned.add(p.id);
        this.emit(id, { e: 'toast', text: `Pinned: ${this.nameOf(p.owner ?? '')}'s ${this.nameOf(p.id)}.` });
        break;
      }
    }
  }

  handleQuick(id: string, line: number): void {
    const c = this.chars.get(id);
    if (!c) return;
    const lines: readonly string[] = c.role === 'grandma' ? QUICKCHAT.grandma : QUICKCHAT.cousin;
    const text = lines[line];
    if (typeof text !== 'string') return;
    const announced = this.bubble(c, text, true, line);
    if (c.role !== 'cousin' || !COMPLIMENT_LINES.includes(line)) return;
    // Over the tannoy she hears it loud and clear from anywhere (thunder permitting).
    if (announced) { if (!this.thunder && this.phase === 'visit') this.log.add({ t: this.time, kind: 'compliment', by: c.id, line: text }); }
    else this.maybeCompliment(c, text);
  }

  handleChat(id: string, text: string): void {
    const c = this.chars.get(id);
    if (!c || typeof text !== 'string' || text.length === 0) return;
    this.bubble(c, text.slice(0, 140), false);
    if (c.role === 'cousin' && COMPLIMENT_RE.test(text) && NANA_RE.test(text)) this.maybeCompliment(c, text);
  }

  /** Start a gesture or dance (validated: a known emote). */
  handleEmote(id: string, emote: EmoteId): void {
    const c = this.chars.get(id);
    const def = EMOTES[emote];
    if (!c || !def || def.who !== c.role) return;
    if ((this.phase !== 'visit' && this.phase !== 'intermission') || this.pause || c.state !== 'normal' || !c.connected || shutIn(c)) return;
    if (this.time < c.emoteCd) return;
    if (c.holding || c.charge > 0 || c.plantT > 0 || c.parchmentOpen) {
      this.emit(id, { e: 'toast', text: c.parchmentOpen ? 'Put the quill down first, dear.' : 'Your hands are full.' });
      return;
    }
    c.emote = { id: emote, at: this.time, until: this.time + def.secs, judged: false };
    c.emoteCd = this.time + EMOTE.cooldown;
  }

  /**
   * Who an emote is aimed at: the nearest person in front of you (within
   * EMOTE.aimRange and EMOTE.aimCone either side of your facing; behind you
   * for a moon) that you can see.
   */
  aimedAt(c: Char, away = false): Char | null {
    let best: Char | null = null, bestScore = Infinity;
    const f = forwardOf(c.yaw + (away ? Math.PI : 0));
    for (const o of this.chars.values()) {
      if (o === c || o.state === 'sleeping' || shutIn(o)) continue;
      const dx = o.body.pos.x - c.body.pos.x, dz = o.body.pos.z - c.body.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > EMOTE.aimRange || d < 1e-3 || Math.abs(o.body.pos.y - c.body.pos.y) > 2) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * f.x + dz * f.z) / d)));
      if (ang > EMOTE.aimCone) continue;
      if (!lineOfSight(eyeOf(c.body.pos), { x: o.body.pos.x, y: o.body.pos.y + CHEST_HEIGHT, z: o.body.pos.z })) continue;
      const score = d * (1 + ang);
      if (score < bestScore) { bestScore = score; best = o; }
    }
    return best;
  }

  /**
   * An emote at its height: whoever it is aimed at is told; Nana is told what
   * she clearly saw. Rude ones go in the log (seen or not: Behind Her Back is a
   * moment); a sweet one she clearly sees aimed at her, close by, is flattery.
   */
  private judgeEmote(c: Char): void {
    if (!c.emote) return;
    const def = EMOTES[c.emote.id];
    const target = this.aimedAt(c, !!def.away);
    const at = target?.id ?? null;
    const g = this.grandma;
    if (def.id === 'our-secret' && c === g && target && this.phase === 'visit' && !this.pause && this.confide(c, target)) return;
    if (target && target !== g) this.emit(target.id, { e: 'gesture', by: c.id, emote: def.id, at });
    if (c.role === 'grandma' || !g) return;
    if (this.phase !== 'visit' || this.pause) return;
    const per = this.perceiveChar(c);
    const atNana = target === g;
    if (per.identifiable) this.emit(g.id, { e: 'gesture', by: c.id, emote: def.id, at });
    if (def.tone === 'rude') {
      this.log.add({ t: this.time, kind: 'rude', by: c.id, emote: def.id, at, atNana, seen: per.identifiable, ...(per.sharp ? { sharp: true } : {}) });
    } else if (def.tone === 'sweet' && atNana && per.identifiable && per.dist <= EMOTE.sweetRange) {
      this.log.add({ t: this.time, kind: 'compliment', by: c.id, line: def.name });
    }
  }

  /**
   * Our Little Secret: Nana tells the cousin in front of her that it is all
   * going to them. They get the words, privately; she gets the running total;
   * everybody else gets only what they could see, a finger to her lips. True if
   * they were close enough to hear it. She has to be able to tell who it is, and
   * is never told a name she could not have put to the shape in front of her.
   */
  private confide(g: Char, to: Char): boolean {
    if (dist(g.body.pos, to.body.pos) > SECRET.range) {
      this.emit(g.id, { e: 'toast', text: 'Closer, dear. Nobody can hear a whisper from there.' });
      return false;
    }
    if (!this.canSeeChar(to)) {
      this.emit(g.id, { e: 'toast', text: 'Who is that? You cannot leave everything to a smudge.' });
      return false;
    }
    const told = new Set(this.log.events.flatMap((e) => (e.kind === 'promise' ? [e.to] : [])));
    const again = told.has(to.id);
    this.emit(to.id, { e: 'promise', again });
    if (again) { this.emit(g.id, { e: 'toast', text: `You promise ${to.name} all over again.` }); return true; }
    if (told.size === 0) this.emit(g.id, { e: 'toast', text: `You promise ${to.name} the lot. One sole heir so far.` });
    this.log.add({ t: this.time, kind: 'promise', to: to.id });
    return true;
  }

  handleTattle(id: string, accused: string): void {
    const c = this.chars.get(id);
    const g = this.grandma;
    if (!c || !g || c.role !== 'cousin' || this.phase !== 'visit' || this.pause) return;
    if (accused === id || !this.cousinIds.includes(accused)) return;
    if (shutIn(c)) {
      this.emit(id, { e: 'toast', text: 'You cannot tattle from in here. She would only ask what you were doing in it.' });
      return;
    }
    if (flatDist(c.body.pos, g.body.pos) > COUSIN.tattleRange || Math.abs(c.body.pos.y - g.body.pos.y) > 1.5) {
      this.emit(id, { e: 'toast', text: `Get within ${COUSIN.tattleRange} m of Nana to tattle.` });
      return;
    }
    if (this.grandmaHears(c.body.pos, c.whispering) === 'silent') {
      this.emit(id, { e: 'toast', text: 'Nana cannot hear a whisper from there.' });
      return;
    }
    this.log.add({ t: this.time, kind: 'tattle', by: id, accused });
    const range = c.whispering ? VOICE.whisperRange : VOICE.cousinRange;
    this.emitAll((to) => {
      if (to === id || to === this.grandmaId) return { e: 'tattle', from: id, accused };
      const o = this.chars.get(to);
      return o && dist(o.body.pos, c.body.pos) <= range ? { e: 'tattle', from: id, accused } : null;
    });
  }

  handleVote(id: string, target: string): void {
    if (this.phase !== 'vote' || !this.chars.has(id)) return;
    if (target === id || !this.cousinIds.includes(target)) return;
    this.votes.set(id, target);
  }

  /** Someone has seen enough of the results. When every player still connected has, it is back to the lobby in a moment. */
  private handleRead(id: string): void {
    if (this.phase !== 'results' || !this.isHuman(id)) return;
    this.readers.add(id);
    this.checkReaders();
  }

  private checkReaders(): void {
    if (this.phase !== 'results' || !this.readers.size || this.phaseEndsAt - this.time <= 1) return;
    if (!this.humans.every((h) => this.readers.has(h) || !this.chars.get(h)?.connected)) return;
    this.phaseEndsAt = Math.min(this.phaseEndsAt, this.time + 1);
    this.broadcastPhase();
  }

  /**
   * A new connection for this player (a reloaded page, or a second tab that
   * replaced the first): its inputs count afresh from its first one.
   */
  restartInputs(id: string): void {
    const c = this.chars.get(id);
    if (!c) return;
    c.lastSeq = 0;
    this.resetInputs(c, 0);
  }

  /** A participant's connection dropped or came back. */
  setConnected(id: string, connected: boolean): void {
    const c = this.chars.get(id);
    if (!c || c.isBot || this.over) return;
    if (c.connected === connected) return;
    c.connected = connected;
    if (!connected) this.checkReaders(); // the last one still reading has left
    const live = this.phase === 'roles' || this.phase === 'visit' || this.phase === 'intermission';
    if (!connected) {
      if (c.role === 'cousin') {
        // Set down what they held: a dropped connection is not a crime (nothing breaks in their name).
        this.dropHeld(c, false);
        c.state = 'sleeping';
        c.ragdollT = 0;
        this.dozedAt.set(c.id, this.time);
        if (live) this.log.add({ t: this.time, kind: 'doze', by: c.id, up: false });
        this.emitAll({ e: 'toast', text: `${c.name} dozed off.` });
        this.checkFewCousins();
      } else if (live && !this.pause) {
        // Grandma's lie-down: she shows as asleep (so cousins get the take-over
        // prompt), the match clock stops, and after GRANDMA_TAKEOVER_GRACE s a
        // willing human cousin may take over; nobody does → the will is read.
        this.closeParchment(c);
        this.dropHeld(c, false);
        c.state = 'sleeping';
        c.ragdollT = 0;
        this.pause = { since: this.time, until: this.time + DISCONNECT.grandmaLieDown };
        this.emitAll({ e: 'toast', text: `Nana is having a lie-down. A willing cousin can take over (press ${key('takeover')}) in a moment.` });
      } else if (!live) {
        c.state = 'sleeping';
      }
    } else {
      // A new connection counts its inputs afresh (a reloaded page starts at 1).
      this.dozedAt.delete(c.id);
      this.restartInputs(id);
      if (c.state === 'sleeping') { c.state = 'normal'; c.ragdollT = 0; }
      if (c.role === 'cousin' && live) this.log.add({ t: this.time, kind: 'doze', by: c.id, up: true });
      if (c.role === 'grandma' && this.pause) {
        this.pause = null;
        this.emitAll({ e: 'toast', text: 'Nana is back on her feet. Everyone looks delighted; some of them mean it.' });
        this.broadcastPhase();
      }
    }
  }

  /**
   * During Grandma's lie-down, a willing human cousin takes over as Grandma.
   * Only while the match is live, and not in the first GRANDMA_TAKEOVER_GRACE
   * seconds (the real Grandma gets a moment to reconnect).
   */
  takeOverGrandma(id: string): boolean {
    if (!this.pause) return false;
    if (!(this.phase === 'roles' || this.phase === 'visit' || this.phase === 'intermission')) return false;
    const c = this.chars.get(id);
    if (!c || c.role !== 'cousin' || c.isBot || !c.connected) return false;
    if (this.time - this.pause.since < GRANDMA_TAKEOVER_GRACE) {
      this.emit(id, { e: 'toast', text: 'Give her a moment, dear. She may yet wake up.' });
      return false;
    }
    // Nana is not going to be found in a coffin, or in the dumbwaiter with the gravy.
    if (c.buriedIn) this.unbury(c, false);
    if (c.riding) this.letOut(c);
    c.gravyUntil = -Infinity;
    const old = this.grandma;
    if (old) {
      this.chars.delete(old.id);
      this.humans = this.humans.filter((h) => h !== old.id);
    }
    // The new Grandma leaves the will. Her share is split equally between all
    // the other cousins (awake or not), any odd points to the lowest shares
    // first, and everybody is told: the game never moves shares in secret.
    const mine = this.will.shares[id] ?? 0;
    const rest = this.cousinIds.filter((x) => x !== id);
    const shares: Record<string, number> = {};
    for (const cid of rest) shares[cid] = this.will.shares[cid] ?? 0;
    const each = rest.length ? Math.floor(mine / rest.length) : 0;
    let odd = mine - each * rest.length;
    const lowestFirst = [...rest].sort((a, b) => shares[a] - shares[b] || rest.indexOf(a) - rest.indexOf(b));
    const gain: Record<string, number> = {};
    for (const cid of lowestFirst) {
      gain[cid] = each + (odd > 0 ? 1 : 0);
      if (odd > 0) odd--;
      shares[cid] += gain[cid];
    }
    this.will.shares = shares;
    for (const cid of rest) if (gain[cid] > 0) this.log.add({ t: this.time, kind: 'will', target: cid, moved: gain[cid], via: 'takeover' });
    this.log.add({ t: this.time, kind: 'takeover', by: id });
    this.cousinIds = rest;
    this.dropHeld(c, false);
    if (c.itemId) {
      const item = this.props.get(c.itemId);
      if (item) {
        const holder = item.heldBy ? this.chars.get(item.heldBy) : undefined;
        if (holder && holder.holding === item.id) { holder.holding = null; holder.sticky = false; }
        this.props.delete(item.id);
      }
      c.itemId = null;
    }
    c.role = 'grandma';
    c.cousinIndex = -1;
    this.grandmaId = id;
    this.log.nana = id;
    this.pause = null;
    for (const h of this.humans) this.cfg.send(h, this.matchMsgFor(h));
    this.broadcastPhase();
    this.emitAll({ e: 'toast', text: `${c.name} is Grandma now! Their ${mine}% of the will is shared out equally between the others.` });
    this.checkFewCousins();
    return true;
  }

  grandmaSense(): GrandmaSenseState | null {
    const g = this.grandma;
    if (!g) return null;
    return {
      pos: g.body.pos, yaw: g.yaw, aidActive: g.aidT > 0, specsActive: g.specsT > 0 && !g.specsOff, specsOff: g.specsOff,
      dark: this.dark, flash: this.flash, thunder: this.thunder, peek: this.playingDead,
    };
  }

  /** Grandma is lying on the floor playing dead (peeking). */
  get playingDead(): boolean {
    const g = this.grandma;
    return !!g && this.time < g.deadUntil;
  }

  /** Thunder is rolling: Grandma hears nothing at all (no voices, no crashes, no footsteps). */
  get thunder(): boolean {
    return this.dark && this.time >= this.thunderFrom && this.time < this.thunderUntil;
  }

  /**
   * What Grandma perceives of a point right now: her vision band, whether she
   * has line of sight to it (`height` above `p`: a chest, an item), whether she
   * could identify who/what is there (soft or sharp), and whether it is inside
   * her sharp vision. Asleep (disconnected) or on her lie-down: nothing.
   */
  perceive(p: Vec3, height = CHEST_HEIGHT): Perception {
    const g = this.grandma;
    if (!g || !g.connected || this.pause || g.state === 'sleeping') return { band: 'none', visible: false, identifiable: false, sharp: false, dist: Infinity };
    const d = dist(g.body.pos, p);
    const s = this.grandmaSense();
    const band = s ? visionBand(s, p) : 'none';
    if (band === 'none' || !lineOfSight(eyeOf(g.body.pos), { x: p.x, y: p.y + height, z: p.z })) {
      return { band: 'none', visible: false, identifiable: false, sharp: false, dist: d };
    }
    return { band, visible: true, identifiable: band === 'sharp' || band === 'soft', sharp: band === 'sharp', dist: d };
  }

  /** What Grandma perceives of a person: nothing at all of somebody shut in the dumbwaiter. */
  perceiveChar(c: Char): Perception {
    if (!c.riding) return this.perceive(c.body.pos);
    const g = this.grandma;
    return { band: 'none', visible: false, identifiable: false, sharp: false, dist: g ? dist(g.body.pos, c.body.pos) : Infinity };
  }

  /** Can Grandma see this person clearly enough to say who they are? */
  canSeeChar(c: Char): boolean {
    return this.perceiveChar(c).identifiable;
  }

  /** Can Grandma see this point clearly enough to recognise who (or what) is there? */
  canSeeNow(p: Vec3, height = CHEST_HEIGHT): boolean {
    return this.perceive(p, height).identifiable;
  }

  /** How Grandma hears a voice from a speaker at `p` (whispering shrinks it to 1.5 m). */
  grandmaHears(p: Vec3, whisper: boolean): HearingBand {
    const g = this.grandma;
    if (!g || !g.connected || this.pause || this.thunder) return 'silent';
    return hearingBand(dist(g.body.pos, p), g.aidT > 0, whisper ? VOICE.whisperRange : Infinity);
  }

  /** Would Grandma hear a loud noise at `p` (a yowl, a knock, a bell)? As a voice twice as loud; never under the thunder. */
  private nanaHearsNoise(p: Vec3): boolean {
    const g = this.grandma?.body.pos;
    return !!g && this.grandmaHears({ x: (p.x + g.x) / 2, y: (p.y + g.y) / 2, z: (p.z + g.z) / 2 }, false) !== 'silent';
  }

  // ───────────── the tick ─────────────

  private tickOnce(h: number): void {
    this.tick++;
    this.time += h;
    if (this.pause) {
      // The match stands still: every deadline moves with the clock, and
      // buttons pressed meanwhile do not all fire at once on resume.
      this.shiftDeadlines(h);
      for (const c of this.chars.values()) { c.pressed = noBtns(); c.released = noBtns(); this.skipInputs(c); }
      this.wasPaused = true;
      if (this.time >= this.pause.until) {
        this.pause = null;
        this.startReading('Nana has gone to bed. The will is read as it stands.');
      }
      this.snapshots(h);
      return;
    }
    if (this.wasPaused) {
      // Play resumes (she is back, or someone took over): the wish's clock moved
      // on during the lie-down, so everyone is told its new deadline.
      this.wasPaused = false;
      if (this.wish && this.phase === 'visit') this.emitAll({ e: 'wish', wish: this.wish.info });
    }
    this.checkFewCousins();
    // The Storm first, so a crash on the very tick the thunder starts is one she never heard.
    if (this.phase === 'visit') this.updateStorm();
    if (!this.cfg.botsIdle) {
      for (const b of this.bots.values()) {
        try { b.update(h); } catch (err) { console.error('[bot] error', b.id, err); }
      }
    }
    for (const c of this.chars.values()) this.updateChar(c, h);
    for (const c of this.chars.values()) this.catchUp(c, h);
    const all = [...this.chars.values()];
    const g = this.grandma;
    // (Two in one coffin are not pushed apart, or the push would put them through the side of it.)
    separateCharacters(all.filter((c) => !shutIn(c)), g && !this.options.pushGrandma ? new Set<PhysChar>([g]) : new Set<PhysChar>());
    const SPAWNS = this.mapDef.spawns;
    for (const c of all) {
      const spawn = c.role === 'grandma' ? SPAWNS.grandma : SPAWNS.cousins[Math.max(0, this.cousinIds.indexOf(c.id)) % SPAWNS.cousins.length];
      const was = c.body.pos;
      const overboard = (this.mapDef.drops ?? []).some((v) => was.x >= v.min.x && was.x <= v.max.x && was.z >= v.min.z && was.z <= v.max.z);
      if (rescueIfLost(c, spawn)) {
        this.dropHeld(c, false);
        const lost = this.mapDef.lostToast;
        if (lost && this.phase === 'visit') this.emitAll(() => ({ e: 'toast', text: lost.replace('{name}', c.name) }));
        if (overboard && this.phase === 'visit') {
          // Who sent them over: whoever knocked them flying in the last few seconds (never themselves).
          const by = c.knockedBy && c.knockedBy !== c.id && this.time - c.knockedAt < 8 ? c.knockedBy : null;
          this.log.add({ t: this.time, kind: 'overboard', by, victim: c.id });
        }
      }
      if (this.phase === 'visit') { this.coffinCheck(c); this.hatchCheck(c); }
    }
    this.updateProps(h);
    if (this.phase === 'visit') {
      this.replay.tick(this.time, () => this.replayFrame());
      const v = this.visits[this.visitIndex];
      if (this.halfMarked !== this.visitIndex && this.phaseEndsAt - this.time <= this.durations.visit(v) / 2) {
        this.halfMarked = this.visitIndex;
        this.leaders.push({ visit: this.visitIndex, at: 'half', id: leader(this.will) });
      }
      if (v === 'dinner') this.updateDinner(h);
      this.updateGrandmaSystems(h);
      this.updateWish();
      this.updatePlayDead();
      this.updatePrints();
      this.updateGravy();
      this.updateFound();
      this.updateSummon();
    }
    this.checkPhase();
    this.snapshots(h);
  }

  /** Push every running deadline back by `h` seconds (the match is paused). */
  private shiftDeadlines(h: number): void {
    this.phaseEndsAt += h;
    // The exact deadline moves; only what is sent is rounded (rounding every paused tick would lose 1/3 ms a tick).
    if (this.wish) { this.wish.until += h; this.wish.info = { ...this.wish.info, endsAt: r3(this.wish.until) }; }
    this.nextWishAt += h;
    if (this.summon) this.summon.endsAt += h;
    this.nextLightning += h;
    this.flashUntil += h;
    this.thunderFrom += h;
    this.thunderUntil += h;
    for (const r of this.will.recent) r.t += h;
    for (const cr of this.crimes) cr.t += h;
    for (const r of this.freeRecent) r.t += h;
    for (const [id, t] of this.dozedAt) this.dozedAt.set(id, t + h);
    for (const [id, t] of this.excusedUntil) this.excusedUntil.set(id, t + h);
    for (const c of this.chars.values()) {
      c.knockedAt += h;
      c.deadFrom += h;
      c.deadUntil += h;
      c.buriedUntil += h;
      c.knockAt += h;
      c.ridingUntil += h;
      c.ringAt += h;
      c.gravyUntil += h;
      c.micUntil += h;
      c.micAgain += h;
      c.yawHold += h;
      c.shoveBufferUntil += h;
      c.emoteCd += h;
      if (c.emote) { c.emote.at += h; c.emote.until += h; }
    }
    for (const p of this.props.values()) {
      p.thrownAt += h;
      if (p.cat) { p.cat.waitUntil += h; p.cat.giveUpAt += h; }
    }
  }

  private updateChar(c: Char, h: number): void {
    const has = this.takeInput(c, h);
    const inp = c.input;
    const live = this.phase === 'visit' || this.phase === 'intermission';
    // Playing dead: on the floor, eyes (nearly) shut; she can only look about and get up.
    const upright = c.state === 'normal' && !(c.role === 'grandma' && this.time < c.deadUntil) && !shutIn(c);
    if (c.emote) {
      // Moving, acting, picking something up, opening the parchment or falling over ends it.
      const p = c.pressed;
      const acted = p.primary || p.secondary || p.shove || p.interact || p.plant || p.jump;
      if (this.time >= c.emote.until || !live || !upright || !c.connected || acted || c.holding || c.parchmentOpen
        || Math.hypot(inp.move.x, inp.move.z) > 0.15) c.emote = null;
      else if (!c.emote.judged && this.time - c.emote.at >= EMOTE.judgeAt) { c.emote.judged = true; this.judgeEmote(c); }
    }
    const canMove = live && upright && c.connected;
    const canAct = this.phase === 'visit' && upright && c.connected;
    if (c.state === 'normal' && c.connected) this.faceInput(c, inp);
    // Shut in a coffin: all you can do is knock.
    if (c.buriedIn && c.pressed.interact && this.time >= c.knockAt) {
      c.knockAt = this.time + COFFIN.knockGap;
      this.knock(c.body.pos);
    }
    // In the dumbwaiter: all you can do is ring.
    if (c.riding && c.pressed.interact && this.time >= c.ringAt) {
      c.ringAt = this.time + DUMBWAITER.ringGap;
      this.ring(c);
    }
    c.shoveCd = Math.max(0, c.shoveCd - h);
    if (c.role === 'grandma') {
      c.aidT = Math.max(0, c.aidT - h);
      c.aidCd = Math.max(0, c.aidCd - h);
      c.specsT = Math.max(0, c.specsT - h);
      c.specsCd = Math.max(0, c.specsCd - h);
      c.caneCd = Math.max(0, c.caneCd - h);
      c.summonCd = Math.max(0, c.summonCd - h);
    }
    if (canAct) {
      if (c.role === 'cousin') this.cousinActions(c, h);
      else this.grandmaActions(c);
      if (this.practice?.who === c.id && c.role === 'grandma') {
        if (c.specsT > 0) this.practiceDone('specs');
        if (c.aidT > 0) this.practiceDone('aid');
      }
    } else {
      c.charge = 0;
      c.plantT = 0;
    }
    c.pressed = noBtns();
    c.released = noBtns();

    // Waiting for a lagging player's inputs: on the ground, stand exactly still
    // (so the backlog carries on from here once it arrives); in the air, fall.
    const waiting = canMove && !has;
    const frozen = (waiting && c.body.onGround) || !!c.riding;
    const cmd = !canMove ? null : !waiting
      ? { move: inp.move, yaw: c.yaw, run: inp.run, sneak: inp.sneak, jump: inp.jump }
      : { move: { x: 0, z: 0 }, yaw: c.yaw, run: false, sneak: false, jump: false };
    const { pos: from, vel: v } = c.body;
    c.headedFor = c.state === 'ragdoll' ? { x: from.x + v.x * h, y: from.y, z: from.z + v.z * h } : null;
    const r = frozen ? null : stepCharacter(c, cmd, h, c.parchmentOpen);
    const moving = !frozen && Math.hypot(c.body.vel.x, c.body.vel.z) > 0.3;
    c.running = !!cmd && !waiting && c.role === 'cousin' && inp.run && !inp.sneak && moving;
    c.sneaking = !!cmd && !waiting && c.role === 'cousin' && inp.sneak && moving;
    c.whispering = c.role === 'cousin' && inp.whisper && c.connected;
    if (r?.fellOver) {
      this.dropHeld(c, true);
      if (c.role === 'grandma') this.grandmaFell();
    }
    if (c.state === 'ragdoll') {
      if (c.holding) this.dropHeld(c, true);
      this.toppleCheck(c);
      this.followTumble(c);
    }
  }

  // ───────────── cousin actions ─────────────

  private cousinActions(c: Char, h: number): void {
    const inp = c.input, pr = c.pressed, rel = c.released;
    if (pr.shove && c.shoveCd > 0 && c.shoveCd <= COUSIN.shoveBuffer) c.shoveBufferUntil = this.time + COUSIN.shoveBuffer;
    if (c.shoveCd <= 0 && (pr.shove || this.time <= c.shoveBufferUntil)) { c.shoveBufferUntil = -Infinity; this.doShove(c); }
    if (pr.primary) {
      if (c.holding && c.sticky) this.setDown(c);
      else if (!c.holding) this.tryGrab(c);
    } else if (c.holding && !c.sticky && !inp.primary) {
      this.setDown(c);
    }
    if (c.holding) {
      if (inp.secondary) c.charge = Math.min(1, c.charge + h / COUSIN.throwChargeTime);
      else if (c.charge > 0 || rel.secondary) this.doThrow(c);
    } else {
      c.charge = 0;
    }
    if (pr.interact) this.doInteract(c);
    const held = c.holding ? this.props.get(c.holding) : undefined;
    if (inp.plant && held && held.kind === 'item' && held.owner !== c.id) {
      c.plantT += h;
      if (c.plantT >= COUSIN.plantHold) this.doPlant(c, held);
    } else {
      c.plantT = 0;
    }
  }

  private inReach(c: Char, p: Vec3, reach: number = COUSIN.reach): boolean {
    const dy = p.y - c.body.pos.y;
    return flatDist(c.body.pos, p) <= reach && dy >= -0.7 && dy <= 2.1;
  }

  private doShove(c: Char): void {
    c.shoveCd = COUSIN.shoveCooldown;
    const f = forwardOf(c.yaw);
    let best: Char | null = null;
    let bestD = Infinity;
    for (const o of this.chars.values()) {
      if (o === c || o.state === 'sleeping' || shutIn(o)) continue;
      if (o.role === 'grandma' && !this.options.pushGrandma) continue;
      const dx = o.body.pos.x - c.body.pos.x, dz = o.body.pos.z - c.body.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > COUSIN.shoveRange + 0.15 || Math.abs(o.body.pos.y - c.body.pos.y) > 1.2) continue;
      if (d > 0.05 && (dx * f.x + dz * f.z) / d < 0.34) continue;
      if (d < bestD) { best = o; bestD = d; }
    }
    if (!best) return;
    const dir = bestD > 0.05 ? { x: best.body.pos.x - c.body.pos.x, z: best.body.pos.z - c.body.pos.z } : f;
    // Knock back first, so whatever the victim drops is blamed on the shover.
    knockback(best, dir, COUSIN.shoveImpulse, 2.5, c.id, this.time);
    this.dropHeld(best, true);
    best.charge = 0;
    best.plantT = 0;
    const pos = { ...best.body.pos };
    const who = this.perceiveChar(c);
    const vic = this.perceive(pos);
    const seen = who.identifiable;
    // Grandma hears a shove (the "oof") within earshot. Her client only learns
    // who shoved, or who was shoved, if she could see them.
    this.emitAll((to) => {
      if (to !== this.grandmaId) return { e: 'shove', by: c.id, victim: best.id, pos: v3(pos) };
      if (vic.dist > SENSES.mumble) return null;
      return { e: 'shove', by: seen ? c.id : '', victim: vic.identifiable ? best.id : '', pos: vic.visible ? v3(pos) : coarse(pos) };
    });
    const idx = this.log.add({ t: this.time, kind: 'shove', by: c.id, victim: best.id, pos, seen, sharp: who.sharp });
    this.addCrime('shove', c.id, pos, idx);
    if (best.role === 'grandma') {
      this.knockSpecsOff(best, c.id, seen, who.sharp);
      this.grandmaFell();
    }
  }

  private tryGrab(c: Char): void {
    let best: Prop | null = null;
    let bestD = Infinity;
    for (const p of this.props.values()) {
      if (p.hidden || p.heldBy) continue;
      if (p.kind === 'heirloom' && p.broken) continue;
      if (!this.inReach(c, p.pos)) continue;
      const d = dist(handPos(c), p.pos);
      if (d < bestD) { best = p; bestD = d; }
    }
    if (!best) return;
    if (best.kind === 'item' && best.owner === c.id) {
      // Your own item goes straight back on you.
      best.heldBy = c.id;
      best.onBody = true;
      best.planted = false;
      best.found = false;
      best.resting = false;
      this.followHolder(best);
      this.log.add({ t: this.time, kind: 'recovered', by: c.id, item: best.id });
      this.emit(c.id, { e: 'toast', text: `You got your ${this.nameOf(best.id)} back.` });
      return;
    }
    if (best.kind === 'item') best.planted = false;
    best.heldBy = c.id;
    best.onBody = false;
    best.resting = false;
    best.spot = null;
    best.lastBy = c.id;
    best.catBy = undefined; // in somebody's hands now: no longer the cat's doing
    best.thrownBy = null;
    c.holding = best.id;
    c.sticky = false;
    this.followHolder(best);
  }

  /** Release what is held: gently set down if possible. */
  private setDown(c: Char): void {
    const p = c.holding ? this.props.get(c.holding) : undefined;
    if (!p) { c.holding = null; c.sticky = false; return; }
    const at = setDownPos(c);
    if (!at) { this.dropHeld(c, true); return; }
    this.release(c, p);
    p.pos = at;
    p.vel = { x: 0, y: 0, z: 0 };
    p.resting = true;
    if (p.kind === 'heirloom') {
      const spot = this.mapDef.heirloomSpots.find((s) => flatDist(s, at) < 0.45 && Math.abs(s.y - at.y) < 0.05);
      p.spot = spot ? { ...spot } : null;
    }
    if (p.kind === 'cat' && p.cat) p.cat.body = createBody(at);
  }

  private release(c: Char, p: Prop): void {
    p.heldBy = null;
    p.onBody = false;
    if (c.holding === p.id) { c.holding = null; c.sticky = false; }
    c.charge = 0;
    c.plantT = 0;
  }

  /** Drop what is held. `physics`: it falls with the holder's velocity (and may break). */
  dropHeld(c: Char, physics: boolean): void {
    if (!c.holding) return;
    const p = this.props.get(c.holding);
    c.holding = null;
    c.sticky = false;
    c.charge = 0;
    c.plantT = 0;
    if (!p || p.heldBy !== c.id) return;
    p.heldBy = null;
    p.onBody = false;
    p.pos = handPos(c);
    if (physics) {
      p.vel = { ...c.body.vel };
      p.resting = false;
      const blame = c.state !== 'normal' && c.knockedBy && this.time - c.knockedAt < 3 ? c.knockedBy : c.id;
      // Grandma's own cane never makes her the culprit of what it knocks over.
      p.lastBy = blame === this.grandmaId ? null : blame;
      p.thrownBy = null;
    } else {
      const g = groundHeight(p.pos.x, p.pos.z, p.pos.y, 0.05);
      p.pos.y = g;
      p.vel = { x: 0, y: 0, z: 0 };
      p.resting = true;
    }
    if (p.kind === 'cat' && p.cat) p.cat.body = createBody(p.pos);
  }

  private doThrow(c: Char): void {
    const p = c.holding ? this.props.get(c.holding) : undefined;
    if (!p) { c.charge = 0; return; }
    const speed = COUSIN.throwSpeedMin + (COUSIN.throwSpeedMax - COUSIN.throwSpeedMin) * c.charge;
    const pitch = Math.max(-0.6, Math.min(1.0, c.pitch + 0.25));
    const f = forwardOf(c.yaw);
    const hp = handPos(c);
    this.release(c, p);
    p.pos = hp;
    p.vel = {
      x: f.x * Math.cos(pitch) * speed + c.body.vel.x * 0.5,
      y: Math.sin(pitch) * speed,
      z: f.z * Math.cos(pitch) * speed + c.body.vel.z * 0.5,
    };
    p.resting = false;
    p.spot = null;
    p.thrownBy = c.id;
    p.thrownAt = this.time;
    p.lastBy = c.id;
    p.planted = false;
    if (p.kind === 'cat') this.yowl(p.pos);
  }

  /** Mittens objects, loudly: everyone in earshot hears it (Grandma by her ears, as a voice twice as loud). */
  private yowl(pos: Vec3): void {
    this.emitAll((to) => {
      const o = this.chars.get(to);
      if (!o) return null;
      if (to === this.grandmaId) return this.nanaHearsNoise(pos) ? { e: 'yowl', pos: v3(pos) } : null;
      return dist(o.body.pos, pos) <= 20 ? { e: 'yowl', pos: v3(pos) } : null;
    });
  }

  /** A flying cat knocks any heirloom she passes through off its pedestal (the thrower's fault). */
  private catSweep(cat: Prop): void {
    const by = cat.thrownBy;
    if (!by) return;
    for (const p of this.props.values()) {
      if (p.kind !== 'heirloom' || p.broken || !p.spot || !p.resting || p.heldBy) continue;
      if (flatDist(p.pos, cat.pos) > 0.55 || cat.pos.y < p.pos.y - 0.3 || cat.pos.y > p.pos.y + 0.8) continue;
      const sp = Math.hypot(cat.vel.x, cat.vel.z) || 1;
      p.vel = { x: (cat.vel.x / sp) * 3, y: 1.6, z: (cat.vel.z / sp) * 3 };
      p.resting = false;
      p.spot = null;
      p.thrownBy = null;
      p.lastBy = by;
      p.catBy = by;
    }
  }

  private doInteract(c: Char): void {
    const g = this.grandma;
    const held = c.holding ? this.props.get(c.holding) : undefined;
    // 1. Deliver the wish.
    if (held) {
      if (this.wish && held.id === this.wish.propId && g && flatDist(c.body.pos, g.body.pos) <= WISH.deliverRange && Math.abs(c.body.pos.y - g.body.pos.y) < 1.5) {
        this.deliverWish(c, held);
      } else {
        // Hands full at the dinner door: a bathroom trip can carry something.
        this.tryExcuse(c);
      }
      return;
    }
    // 2. A signature item lying around: your own goes back on you; anyone else's into your hands.
    let item: Prop | null = null;
    let bestD = Infinity;
    for (const p of this.props.values()) {
      if (p.kind !== 'item' || p.heldBy || p.hidden || !this.inReach(c, p.pos)) continue;
      const d = flatDist(c.body.pos, p.pos);
      if (d < bestD) { item = p; bestD = d; }
    }
    if (item) {
      item.heldBy = c.id;
      item.resting = false;
      item.planted = false;
      if (item.owner === c.id) {
        item.onBody = true;
        item.found = false;
        this.log.add({ t: this.time, kind: 'recovered', by: c.id, item: item.id });
        this.emit(c.id, { e: 'toast', text: `You got your ${this.nameOf(item.id)} back.` });
      } else {
        item.onBody = false;
        c.holding = item.id;
        c.sticky = true;
      }
      this.followHolder(item);
      return;
    }
    // 3. Snatch your own item back from whoever holds it.
    const mine = c.itemId ? this.props.get(c.itemId) : undefined;
    if (mine && mine.heldBy && mine.heldBy !== c.id) {
      const holder = this.chars.get(mine.heldBy);
      if (holder && !shutIn(holder) && this.inReach(c, holder.body.pos, COUSIN.reach) && Math.abs(holder.body.pos.y - c.body.pos.y) < 1.2) {
        holder.holding = null;
        holder.sticky = false;
        holder.plantT = 0;
        mine.heldBy = c.id;
        mine.onBody = true;
        mine.planted = false;
        this.log.add({ t: this.time, kind: 'recovered', by: c.id, item: mine.id });
        this.emit(c.id, { e: 'toast', text: `You snatched your ${this.nameOf(mine.id)} back from ${holder.name}.` });
        return;
      }
    }
    // 4. At Dinner, by the door: excuse yourself from the table (before a
    // steal: everyone leaves by the same door, and E there means "excuse me").
    if (this.tryExcuse(c)) return;
    // 5. Steal another cousin's signature item off their body.
    let victim: Char | null = null;
    let vd = Infinity;
    for (const o of this.chars.values()) {
      if (o === c || o.role !== 'cousin' || !o.itemId || shutIn(o)) continue;
      const it = this.props.get(o.itemId);
      if (!it || it.heldBy !== o.id || !it.onBody) continue;
      if (!this.inReach(c, o.body.pos) || Math.abs(o.body.pos.y - c.body.pos.y) > 1.2) continue;
      const d = flatDist(c.body.pos, o.body.pos);
      if (d < vd) { victim = o; vd = d; }
    }
    if (victim && victim.itemId) {
      const it = this.props.get(victim.itemId)!;
      it.heldBy = c.id;
      it.onBody = false;
      c.holding = it.id;
      c.sticky = true;
      this.followHolder(it);
      const pos = { ...c.body.pos };
      const who = this.perceive(c.body.pos);
      const idx = this.log.add({ t: this.time, kind: 'steal', by: c.id, item: it.id, owner: victim.id, pos, seen: who.identifiable, sharp: who.sharp });
      this.addCrime('steal', c.id, pos, idx);
      this.emit(c.id, { e: 'toast', text: `You pinched ${victim.name}'s ${this.nameOf(it.id).toLowerCase()}! Hold ${key('plant')} to plant it somewhere damning.` });
      return;
    }
    // 6. The tannoy, if this house has one and you are at it.
    if (this.takeMic(c)) return;
    this.hint(c, this.interactHint(c));
  }

  /** Take the tannoy microphone (TANNOY.window s to say your piece). */
  private takeMic(c: Char): boolean {
    const t = this.mapDef.tannoy;
    if (!t || c.role !== 'cousin' || flatDist(c.body.pos, t.at) > TANNOY.range || Math.abs(c.body.pos.y - t.at.y) > 1.2) return false;
    if (this.time < c.micAgain) {
      this.hint(c, `The tannoy is warming up again (${Math.ceil(c.micAgain - this.time)} s).`);
      return true;
    }
    c.micUntil = this.time + TANNOY.window;
    c.micAgain = this.time + TANNOY.cooldown;
    this.emitAll({ e: 'dingdong', pos: v3(t.at) });
    this.emit(c.id, { e: 'toast', text: `Ding-dong! You have ${t.name}: quick chat or type, and the whole building hears it (Nana too).` });
    return true;
  }

  /** Why an Interact press did nothing (shown to that player only, at most once a second). */
  private interactHint(c: Char): string {
    const g = this.grandma;
    const near = (o: Char) => o !== c && o.role === 'cousin' && !shutIn(o) && this.inReach(c, o.body.pos) && Math.abs(o.body.pos.y - c.body.pos.y) <= 1.2;
    const robbed = [...this.chars.values()].find((o) => near(o));
    if (robbed) return `${robbed.name}'s item is already gone.`;
    if (g && flatDist(c.body.pos, g.body.pos) <= WISH.deliverRange + 0.5) return `Bring Nana what she wished for, then press ${key('interact')} next to her.`;
    return 'Nothing to take here. Stand right next to a cousin to pinch their item.';
  }

  private hintAt = new Map<string, number>();
  /** A small private hint toast, rate-limited per player. */
  private hint(c: Char, text: string): void {
    if (c.isBot) return;
    const last = this.hintAt.get(c.id) ?? -Infinity;
    if (this.time - last < 1.5) return;
    this.hintAt.set(c.id, this.time);
    this.emit(c.id, { e: 'toast', text });
  }

  private doPlant(c: Char, item: Prop): void {
    const { x, z } = inFrontClear(c, 0.35, 0.4);
    const y = groundHeight(x, z, c.body.pos.y + 0.4, 0.5);
    this.release(c, item);
    item.pos = { x, y, z };
    item.vel = { x: 0, y: 0, z: 0 };
    item.resting = true;
    item.planted = true;
    item.found = false;
    item.lastBy = c.id;
    const crimeScene = this.crimes.some((cr) => cr.kind === 'break' && this.time - cr.t <= CRIME_SCENE.duration && dist(cr.pos, item.pos) <= CRIME_SCENE.radius);
    const owner = item.owner ?? '';
    const pos = { ...item.pos };
    const who = this.perceive(c.body.pos);
    const idx = this.log.add({ t: this.time, kind: 'plant', by: c.id, item: item.id, owner, pos, seen: who.identifiable, sharp: who.sharp });
    item.plantLog = idx;
    this.addCrime('plant', c.id, pos, idx);
    this.emit(c.id, { e: 'toast', text: crimeScene ? `Planted ${this.nameOf(owner)}'s ${this.nameOf(item.id)} at the scene of the crime.` : `Planted ${this.nameOf(owner)}'s ${this.nameOf(item.id)}.` });
  }

  // ───────────── Grandma actions ─────────────

  private grandmaActions(g: Char): void {
    const pr = g.pressed;
    if (pr.primary && g.caneCd <= 0) this.doCane(g);
    if (pr.secondary && g.aidCd <= 0 && g.aidT <= 0) {
      g.aidT = HEARING_AID.duration;
      // 6 s of clear hearing, then a 25 s recharge.
      g.aidCd = HEARING_AID.duration + HEARING_AID.cooldown;
      g.whistleT = 0;
    }
    if (pr.shove) {
      if (g.specsOff) {
        g.specsOff = false;
        g.specsCd = Math.max(g.specsCd, 2);
        this.emit(g.id, { e: 'toast', text: 'You put your spectacles back on.' });
      } else if (g.specsCd <= 0 && g.specsT <= 0) {
        g.specsT = SPECTACLES.duration;
        g.specsCd = SPECTACLES.cooldown;
      }
    }
  }

  private doCane(g: Char): void {
    g.caneCd = GRANDMA.caneCooldown;
    const f = forwardOf(g.yaw);
    let best: Char | null = null;
    let bestD = Infinity;
    for (const o of this.chars.values()) {
      if (o.role !== 'cousin' || o.state === 'sleeping' || shutIn(o)) continue;
      const dx = o.body.pos.x - g.body.pos.x, dz = o.body.pos.z - g.body.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > GRANDMA.caneRange || Math.abs(o.body.pos.y - g.body.pos.y) > 1.5) continue;
      if (d > 0.05 && (dx * f.x + dz * f.z) / d < 0.64) continue;
      if (d < bestD) { best = o; bestD = d; }
    }
    if (!best) return;
    knockback(best, { x: best.body.pos.x - g.body.pos.x, z: best.body.pos.z - g.body.pos.z }, GRANDMA.caneImpulse, 2, g.id, this.time);
    this.dropHeld(best, true);
    this.log.add({ t: this.time, kind: 'cane', victim: best.id });
    this.emitAll({ e: 'cane', victim: best.id, pos: v3(best.body.pos) });
  }

  private openParchment(g: Char): void {
    if (g.parchmentOpen) return;
    g.parchmentOpen = true;
    g.quillT = 0;
    this.sharesAtOpen = { ...this.will.shares };
  }

  private closeParchment(g: Char): void {
    if (!g.parchmentOpen) return;
    g.parchmentOpen = false;
    const before = this.sharesAtOpen;
    this.sharesAtOpen = null;
    if (!before) return;
    const loss: Record<string, number> = {};
    for (const id of this.cousinIds) loss[id] = (before[id] ?? 0) - (this.will.shares[id] ?? 0);
    this.log.bigCuts(this.time, g.id, loss);
  }

  private quillNow(g: Char): void {
    g.quillT = 0.8;
    for (const c of this.chars.values()) {
      if (c.role === 'cousin' && dist(c.body.pos, g.body.pos) <= WILL.quillRange) this.emit(c.id, { e: 'quill', pos: v3(g.body.pos) });
    }
  }

  private grandmaFell(): void {
    if (!this.options.pushGrandma || this.willFrozen) return;
    this.willFrozen = true;
    this.emitAll({ e: 'toast', text: 'Nana has had a fall! The will is frozen as it stands, and so is everyone.' });
  }

  private quickEdit(target: string, delta: number): void {
    const gid = this.grandmaId;
    if (!this.cousinIds.includes(target)) { this.emit(gid, { e: 'will-rejected', target, reason: 'unknown-target' }); return; }
    if (this.willFrozen) { this.emit(gid, { e: 'will-rejected', target, reason: 'frozen' }); return; }
    const free = delta < 0 && this.freeTuts > 0;
    const r = this.applyWill(target, delta, delta > 0 ? 'bless' : 'tut', free);
    if (!r.ok) { this.emit(gid, { e: 'will-rejected', target, reason: r.reason ?? 'rejected' }); return; }
    if (free) this.freeTuts--;
    // An accusation is a Tut that actually landed.
    if (delta < 0) this.checkAccusation(target);
  }

  /**
   * Change the will through shared/will.ts. Sleeping cousins' shares are frozen
   * (left out of the proportional share-out). `free` bypasses the budget and
   * rolling cap (the favourite-heirloom free Tut).
   */
  private applyWill(target: string, delta: number, via: 'bless' | 'tut' | 'parchment', free: boolean, setValue?: number, silent = false): WillResult {
    const w = this.will;
    const removed: Record<string, number> = {};
    for (const id of this.cousinIds) {
      if (id === target) continue;
      if (this.chars.get(id)?.state === 'sleeping' && id in w.shares) { removed[id] = w.shares[id]; delete w.shares[id]; }
    }
    const savedUsed = w.usedThisVisit, savedRecent = w.recent;
    if (free) { w.usedThisVisit = 0; w.recent = []; }
    let r: WillResult;
    try {
      r = setValue !== undefined ? setShare(w, target, setValue, this.time) : applyChange(w, target, delta, this.time, via === 'parchment');
    } finally {
      if (free) { w.usedThisVisit = savedUsed; w.recent = savedRecent; }
      const shares: Record<string, number> = {};
      for (const id of Object.keys(w.shares).concat(Object.keys(removed))) shares[id] = id in removed ? removed[id] : w.shares[id];
      const ordered: Record<string, number> = {};
      for (const id of this.cousinIds) if (id in shares) ordered[id] = shares[id];
      for (const id of Object.keys(shares)) if (!(id in ordered)) ordered[id] = shares[id];
      w.shares = ordered;
    }
    if (r.ok && free) {
      this.freeThisVisit += Math.abs(r.moved);
      this.freeRecent.push({ t: this.time, points: Math.abs(r.moved) });
    }
    if (r.ok && !silent) {
      if (!free) this.visitUsed[this.visitIndex] = (this.visitUsed[this.visitIndex] ?? 0) + Math.abs(r.moved);
      this.log.add({ t: this.time, kind: 'will', target, moved: r.moved, via });
      // Only Grandma is told a Tut was her free one: it would name the Favourite to cousins.
      this.emitAll((to) => ({ e: 'will', target, moved: r.moved, via, ...(free && to === this.grandmaId ? { reason: 'favourite' } : {}) }));
    }
    return r;
  }

  private checkAccusation(target: string): void {
    const recent = this.crimes.filter((cr) => this.time - cr.t <= WILL.accuseWindow && cr.near.includes(target));
    let crime: number | null = null;
    let accused = false;
    if (recent.length > 0) {
      crime = recent[recent.length - 1].logIndex;
      accused = true;
    } else {
      for (const p of this.props.values()) {
        if (p.kind === 'item' && p.owner === target && p.planted && p.found) { crime = p.plantLog; accused = true; break; }
      }
    }
    if (accused) this.log.add({ t: this.time, kind: 'accuse', target, crime, visit: this.visitIndex });
  }

  private addCrime(kind: Crime['kind'], by: string | null, pos: Vec3, logIndex: number): void {
    // Everyone near the scene, and always the culprit (a thrower can be far from the shards).
    const near = this.cousinIds.filter((id) => {
      const c = this.chars.get(id);
      return !!c && (id === by || (!c.riding && dist(c.body.pos, pos) <= CRIME_SCENE.radius));
    });
    this.crimes.push({ t: this.time, pos: { ...pos }, kind, by, logIndex, near });
  }

  // ───────────── text ─────────────

  /**
   * An announcement over the tannoy: every cousin reads it, wherever they are;
   * Grandma hears every word clearly (thunder permitting) but knows who said
   * it only if she can see them.
   */
  private announce(c: Char, text: string): void {
    c.micUntil = -Infinity;
    const at = this.mapDef.tannoy?.at ?? c.body.pos;
    const seen = this.canSeeChar(c);
    const heard = !this.thunder && !!this.grandma?.connected;
    this.log.add({ t: this.time, kind: 'tannoy', by: c.id, text, seen });
    if (this.phase === 'visit') this.replay.said({ t: r2(this.time), from: c.id, said: text, heard: heard ? text : null });
    this.emitAll((to) => {
      if (to !== this.grandmaId) return { e: 'bubble', from: c.id, text, quick: false, whisper: false, tannoy: true };
      if (!heard) return null;
      return { e: 'bubble', from: seen ? c.id : '', text, quick: false, whisper: false, tannoy: true, ...(seen ? {} : { pos: v3(at) }) };
    });
  }

  /** A compliment counts only if Grandma hears it clearly (within 2 m, 6 m with the hearing aid; whispers 1.5 m). */
  private maybeCompliment(c: Char, line: string): void {
    const g = this.grandma;
    if (!g || this.phase !== 'visit' || this.pause) return;
    if (this.grandmaHears(c.body.pos, c.whispering) !== 'clear') return;
    this.log.add({ t: this.time, kind: 'compliment', by: c.id, line });
  }

  /**
   * A speech bubble. Cousins read it within earshot of the speaker (15 m, or
   * 1.5 m for a whisper). Grandma gets what she would hear: nothing when it is
   * out of her hearing, quick-chat lines misheard and typed lines scrambled
   * when muffled, and the speaker's identity only if she can see them.
   */
  /** Returns true when it went out over the tannoy instead. */
  private bubble(c: Char, text: string, quick: boolean, line = -1): boolean {
    if (c.role === 'cousin' && this.time < c.micUntil && this.phase === 'visit' && !this.pause) { this.announce(c, text); return true; }
    const whisper = c.whispering;
    const g = this.grandma;
    const range = whisper ? VOICE.whisperRange : VOICE.cousinRange;
    const plain: GameEvent = { e: 'bubble', from: c.id, text, quick, whisper };
    // What Grandma heard of it (null: nothing), worked out once for her and for the replay.
    let nanaHeard: string | null = null;
    if (g && c === g) nanaHeard = text;
    else if (g) {
      const band = this.grandmaHears(c.body.pos, whisper);
      if (band !== 'silent') {
        nanaHeard = quick && line >= 0 && c.role === 'cousin' ? mishear(line, band, this.secret, this.tick) : scrambleText(text, band, hashStr(`${this.secret}:${c.id}:${this.tick}`));
      }
    }
    if (this.phase === 'visit') this.replay.said({ t: r2(this.time), from: c.id, said: text, heard: nanaHeard });
    // A quick line she got wrong: it goes in her diary as she heard it.
    if (this.phase === 'visit' && !this.pause && quick && line >= 0 && c.role === 'cousin' && nanaHeard !== null && nanaHeard !== text && nanaHeard !== '…') {
      this.log.add({ t: this.time, kind: 'heard', by: c.id, line, said: text, heard: nanaHeard, seen: this.canSeeChar(c) });
    }
    this.emitAll((to) => {
      if (to === c.id) return plain;
      if (to === this.grandmaId) {
        if (!g || nanaHeard === null) return null;
        const seen = this.canSeeChar(c);
        return { e: 'bubble', from: seen ? c.id : '', text: nanaHeard, quick, whisper: false, ...(seen ? {} : { pos: coarse(c.body.pos) }) };
      }
      const o = this.chars.get(to);
      if (!o || dist(o.body.pos, c.body.pos) > range) return null;
      return plain;
    });
    return false;
  }

  // ───────────── props ─────────────

  private followHolder(p: Prop): void {
    const h = p.heldBy ? this.chars.get(p.heldBy) : undefined;
    if (!h) return;
    p.pos = p.onBody ? bodyItemPos(h) : handPos(h);
    p.vel = { ...h.body.vel };
    p.yaw = h.yaw;
  }

  private updateProps(h: number): void {
    for (const p of this.props.values()) {
      if (p.hidden) continue;
      if (p.heldBy) {
        const holder = this.chars.get(p.heldBy);
        if (!holder) { p.heldBy = null; p.onBody = false; p.resting = false; } else { this.followHolder(p); continue; }
      }
      if (p.kind === 'cat' && p.resting) { this.updateCat(p, h); continue; }
      if (p.resting) continue;
      const speed = Math.hypot(p.vel.x, p.vel.y, p.vel.z);
      const impact = stepProp(p, h);
      if (propOutside(p.pos)) { this.rescueProp(p); continue; }
      if (p.kind === 'cat' && !p.resting) this.catSweep(p);
      if (speed > 3 && !p.resting) {
        const ignore = this.time - p.thrownAt < 0.3 ? p.thrownBy : null;
        const victim = propHitsChar(p, [...this.chars.values()].filter((c) => !shutIn(c)), ignore);
        if (victim) this.propHitChar(p, victim, speed);
      }
      if (p.kind === 'heirloom' && !p.broken && impact > HEIRLOOM.breakSpeed) this.breakHeirloom(p);
      if (p.resting) {
        // It survived the cat: whatever breaks it later is not her doing.
        if (p.kind === 'heirloom' && !p.broken) p.catBy = undefined;
        // Mittens lands (on her feet), says so, and bolts for somewhere else.
        if (p.kind === 'cat' && p.cat && p.thrownBy) {
          this.yowl(p.pos);
          p.cat.goal = null;
          p.cat.waitUntil = this.time;
          p.cat.fleeUntil = this.time + 4;
        }
        p.thrownBy = null;
        if (p.kind === 'cat' && p.cat) p.cat.body = createBody(p.pos);
      }
    }
  }

  /** A prop that somehow left the house comes back somewhere sensible. */
  private rescueProp(p: Prop): void {
    p.vel = { x: 0, y: 0, z: 0 };
    p.resting = true;
    p.thrownBy = null;
    const owner = p.kind === 'item' && p.owner ? this.chars.get(p.owner) : undefined;
    if (owner) {
      p.heldBy = owner.id;
      p.onBody = true;
      p.planted = false;
      p.found = false;
      p.resting = false;
      this.followHolder(p);
      this.log.add({ t: this.time, kind: 'recovered', by: owner.id, item: p.id });
      return;
    }
    const home = p.kind === 'cat' ? this.mapDef.spawns.cat : p.kind === 'teacup' ? this.mapDef.spawns.teacup : p.spot ?? this.mapDef.spawns.cat;
    p.pos = { ...home };
    if (p.kind === 'cat' && p.cat) p.cat.body = createBody(p.pos);
  }

  private propHitChar(p: Prop, victim: Char, speed: number): void {
    if (victim.role === 'grandma' && speed > SPECTACLES.knockOffSpeed && !victim.specsOff && p.thrownBy) {
      const thrower = this.chars.get(p.thrownBy);
      const who = thrower ? this.perceiveChar(thrower) : null;
      this.knockSpecsOff(victim, p.thrownBy, !!who?.identifiable, !!who?.sharp);
    }
    if (victim.state === 'normal' && (victim.role === 'cousin' || this.options.pushGrandma)) {
      victim.body.vel.x += p.vel.x * 0.15;
      victim.body.vel.z += p.vel.z * 0.15;
    }
    const wasFast = speed;
    p.vel.x *= -0.2;
    p.vel.z *= -0.2;
    p.vel.y = Math.min(p.vel.y, 0);
    p.thrownBy = null;
    if (p.kind === 'heirloom' && !p.broken && wasFast > HEIRLOOM.breakSpeed) this.breakHeirloom(p);
  }

  /** Knock Grandma's spectacles off (a thrown object, or a shove when pushing her is allowed). */
  private knockSpecsOff(g: Char, by: string, seen: boolean, sharp: boolean): void {
    if (g.specsOff) return;
    g.specsOff = true;
    g.specsT = 0;
    this.emitAll({ e: 'specs-off', pos: v3(g.body.pos) });
    const pos = { ...g.body.pos };
    const idx = this.log.add({ t: this.time, kind: 'knock-specs', by, seen, sharp });
    this.addCrime('knock-specs', by, pos, idx);
  }

  private toppleCheck(c: Char): void {
    for (const p of this.props.values()) {
      if (p.kind !== 'heirloom' || p.broken || !p.spot || !p.resting || p.heldBy) continue;
      if (!bumpsPedestal(c, p.spot)) continue;
      const dx = p.spot.x - c.body.pos.x, dz = p.spot.z - c.body.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      p.vel = { x: (dx / d) * 2.5 + c.body.vel.x * 0.3, y: 1.5, z: (dz / d) * 2.5 + c.body.vel.z * 0.3 };
      p.resting = false;
      p.spot = null;
      p.thrownBy = null;
      const blame = c.knockedBy && this.time - c.knockedAt < 4 ? c.knockedBy : c.id;
      p.lastBy = blame === this.grandmaId ? null : blame;
    }
  }

  private breakHeirloom(p: Prop): void {
    p.broken = true;
    p.spot = null;
    p.vel = { x: 0, y: 0, z: 0 };
    p.pos.y = groundHeight(p.pos.x, p.pos.z, p.pos.y + 0.1, 0.2);
    p.resting = true;
    const by = p.lastBy && p.lastBy !== this.grandmaId && this.chars.has(p.lastBy) ? p.lastBy : null;
    const culprit = by ? this.chars.get(by) : undefined;
    const who = culprit ? this.perceiveChar(culprit) : this.perceive(p.pos, PROP_MID);
    const pos = { ...p.pos };
    // Everyone hears a crash, except Grandma under the thunder. She gets the exact
    // spot and which heirloom only if she saw it; otherwise a rough direction to
    // turn towards, or (thunder, unseen) nothing at all.
    const sawIt = this.perceive(pos, PROP_MID).visible;
    const unheard = this.thunder && !sawIt;
    const idx = this.log.add({ t: this.time, kind: 'break', by, heirloom: p.id, favourite: p.favourite, pos, seen: who.identifiable, sharp: who.sharp, ...(unheard ? { thunder: true } : {}) });
    if (p.catBy && p.catBy === by) this.log.add({ t: this.time, kind: 'catapult', by, heirloom: p.id });
    this.addCrime('break', by, pos, idx);
    this.emitAll((to) => (to === this.grandmaId
      ? (sawIt ? { e: 'crash', pos: v3(pos), heirloom: p.id, favourite: p.favourite } : unheard ? null : { e: 'crash', pos: coarse(pos), heirloom: '', favourite: p.favourite })
      : { e: 'crash', pos: v3(pos), heirloom: p.id }));
    if (p.variant === 'urn') {
      this.ashPiles.push({ x: pos.x, y: groundHeight(pos.x, pos.z, pos.y + 0.3, 0.2), z: pos.z });
      this.emitAll((to) => (to === this.grandmaId && !sawIt ? null : { e: 'toast', text: "Grandpa's urn! He's all over the floor. Mind where you tread." }));
    }
    if (p.favourite) {
      this.freeTuts++;
      this.emit(this.grandmaId, { e: 'toast', text: 'Your favourite! You get one free Tut, outside the budget.' });
    }
  }

  private updateCat(p: Prop, h: number): void {
    const cat = p.cat;
    if (!cat) return;
    if (this.phase !== 'visit' && this.phase !== 'intermission') return;
    const lv = levelOf(p.pos);
    if (lv === 'ramp') {
      // Mittens never settles on the stairs: she walks off at the nearer end
      // (this map's stair foot or top), whatever she was doing.
      const ends = [this.mapDef.nav.stairFoot, this.mapDef.nav.stairTop].filter((e): e is Vec3 => !!e);
      const end = ends.sort((a, b) => dist(a, p.pos) - dist(b, p.pos))[0];
      if (end && (!cat.goal || flatDist(cat.goal, end) > 0.01)) { cat.goal = { ...end }; cat.giveUpAt = this.time + 12; }
    }
    if (!cat.goal) {
      if (this.time < cat.waitUntil || lv === 'ramp') return;
      const level = lv === 'gallery' ? 'gallery' : 'ground';
      const options = waypoints(this.mapDef.id, level).filter((w) => flatDist(w, p.pos) < 9 && flatDist(w, p.pos) > 1.5 && hasLOS(p.pos, w, level));
      if (options.length === 0) { cat.waitUntil = this.time + 3; return; }
      cat.goal = options[Math.floor(this.rng() * options.length)];
      cat.giveUpAt = this.time + 12;
    }
    const dx = cat.goal.x - cat.body.pos.x, dz = cat.goal.z - cat.body.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.3 || this.time > cat.giveUpAt) {
      cat.goal = null;
      cat.waitUntil = this.time + 2 + this.rng() * 5;
      cat.body.vel.x = 0; cat.body.vel.z = 0;
    }
    const speed = cat.goal ? (this.time < (cat.fleeUntil ?? -Infinity) ? 3.2 : 0.9) : 0;
    const wish = d > 1e-6 ? { x: (dx / d) * speed, z: (dz / d) * speed } : { x: 0, z: 0 };
    integrateBody(cat.body, wish, 0, h, CAT_SHAPE, false);
    p.pos = { ...cat.body.pos };
    if (speed > 0) p.yaw = Math.atan2(-dx, -dz);
  }

  // ───────────── Grandma systems ─────────────

  private updateGrandmaSystems(h: number): void {
    const g = this.grandma;
    if (!g) return;
    if (g.parchmentOpen) {
      g.quillT -= h;
      if (g.quillT <= 0) this.quillNow(g);
    }
    if (g.aidT > 0) {
      g.whistleT -= h;
      if (g.whistleT <= 0) {
        g.whistleT = 2;
        for (const c of this.chars.values()) {
          if (c.role === 'cousin' && dist(c.body.pos, g.body.pos) <= HEARING_AID.whistleRange) this.emit(c.id, { e: 'whistle', pos: v3(g.body.pos) });
        }
      }
    }
    if (g.specsOff && g.specsCd <= 0) g.specsCd = 0;
  }

  private updateFound(): void {
    const g = this.grandma;
    if (!g) return;
    for (const p of this.props.values()) {
      if (p.kind !== 'item' || !p.planted || p.found || p.heldBy || p.hidden) continue;
      if (dist(g.body.pos, p.pos) > GRANDMA.findRange || !this.canSeeNow(p.pos, PROP_MID)) continue;
      p.found = true;
      this.log.add({ t: this.time, kind: 'found', item: p.id, owner: p.owner ?? '', plant: p.plantLog, visit: this.visitIndex });
      this.emit(g.id, { e: 'found', item: p.id, owner: p.owner ?? '', pos: v3(p.pos) });
    }
  }

  private updateSummon(): void {
    const s = this.summon;
    const g = this.grandma;
    if (!s || this.time < s.endsAt) return;
    this.summon = null;
    if (!g) return;
    const ids = this.cousinIds.filter((id) => {
      const c = this.chars.get(id);
      if (!c || c.state === 'sleeping' || c.riding) return false;
      return flatDist(c.body.pos, g.body.pos) > GRANDMA.summonRadius || Math.abs(c.body.pos.y - g.body.pos.y) > 1.5;
    });
    this.emit(g.id, { e: 'summon-ignored', ids });
  }

  private updateStorm(): void {
    if (!this.dark) return;
    if (this.flash && this.time >= this.flashUntil) this.flash = false;
    if (this.time >= this.nextLightning) {
      this.flash = true;
      this.flashUntil = this.time + STORM.flashDuration;
      this.nextLightning = this.time + this.lightningGap();
      this.emitAll({ e: 'lightning' });
      // Its thunder follows a moment later (sooner than the next flash).
      const [lo, hi] = STORM.thunderDelay;
      this.thunderFrom = this.time + lo + this.rng() * (hi - lo);
      this.thunderUntil = this.thunderFrom + STORM.thunderDuration;
      this.thunderSent = false;
    }
    if (!this.thunderSent && this.time >= this.thunderFrom) {
      this.thunderSent = true;
      this.emitAll({ e: 'thunder', duration: r2(this.thunderUntil - this.time) });
    }
  }

  private lightningGap(): number {
    return STORM.lightningEvery + (this.rng() * 2 - 1) * STORM.lightningJitter;
  }

  // ───────────── down the stairs ─────────────

  /**
   * A cousin knocked flying by another: once they are TUMBLE_HEIGHT below where
   * it started, that is a moment (down the stairs if they rolled down a flight,
   * over the banister if they simply dropped). Once per knock.
   */
  private followTumble(c: Char): void {
    if (c.role !== 'cousin' || !c.knockedBy || c.knockedBy === c.id || this.phase !== 'visit') return;
    if (c.tumbleOf !== c.knockedAt) {
      c.tumbleOf = c.knockedAt;
      c.tumbleY = Math.max(c.body.pos.y, c.body.peakY);
      c.tumbleStairs = false;
      if (this.time - c.knockedAt > 0.5) c.tumbleY = Infinity; // a fall that was not this knock's
      return;
    }
    if (!Number.isFinite(c.tumbleY)) return;
    if (levelOf(c.body.pos) === 'ramp') c.tumbleStairs = true;
    const height = c.tumbleY - c.body.pos.y;
    if (height < TUMBLE_HEIGHT || !c.body.onGround) return;
    c.tumbleY = Infinity;
    this.log.add({ t: this.time, kind: 'tumble', by: c.knockedBy, victim: c.id, height: r2(height), stairs: c.tumbleStairs });
  }

  // ───────────── Early Burial ─────────────

  /**
   * A cousin knocked flying who lands on an open coffin (this map's `coffins`)
   * is shut in it; when their time is up they climb out beside it.
   */
  private coffinCheck(c: Char): void {
    if (c.buriedIn) {
      if (this.time >= c.buriedUntil) this.unbury(c, true);
      return;
    }
    const coffins = this.mapDef.coffins;
    if (!coffins || c.role !== 'cousin' || c.state !== 'ragdoll') return;
    const p = c.body.pos;
    for (const cf of coffins) {
      const b = this.mapDef.boxes.find((x) => x.label === cf.label);
      if (!b) continue;
      // Landing on it, or slammed against its side (a body's width out), both count: in you go.
      const m = 0.4;
      if (p.x < b.min.x - m || p.x > b.max.x + m || p.z < b.min.z - m || p.z > b.max.z + m) continue;
      if (p.y < b.min.y - 0.2 || p.y > b.max.y + 1.6) continue;
      const by = c.knockedBy && c.knockedBy !== c.id && this.time - c.knockedAt < 4 ? c.knockedBy : null;
      this.dropHeld(c, false);
      c.state = 'normal';
      c.ragdollT = 0;
      c.body.pos = { x: (b.min.x + b.max.x) / 2, y: b.max.y, z: (b.min.z + b.max.z) / 2 };
      c.body.vel = { x: 0, y: 0, z: 0 };
      c.buriedIn = cf.label;
      c.buriedUntil = this.time + COFFIN.buried;
      c.knockAt = this.time + 1;
      this.log.add({ t: this.time, kind: 'buried', by, victim: c.id, coffin: cf.name });
      this.emitAll({ e: 'buried', id: c.id, pos: v3(c.body.pos) });
      this.emit(c.id, { e: 'toast', text: `The lid slams shut. You are in ${cf.name}. Press ${key('interact')} to knock.` });
      return;
    }
  }

  /** Out of the coffin, onto the floor beside it (`said`: tell them). */
  private unbury(c: Char, said: boolean): void {
    const b = this.mapDef.boxes.find((x) => x.label === c.buriedIn);
    c.buriedIn = null;
    c.buriedUntil = -Infinity;
    if (b) {
      // Beside its long side, whichever side is clear.
      const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
      const alongZ = b.max.z - b.min.z > b.max.x - b.min.x;
      const half = alongZ ? (b.max.x - b.min.x) / 2 + 0.45 : (b.max.z - b.min.z) / 2 + 0.45;
      const opts = alongZ ? [{ x: cx + half, z: cz }, { x: cx - half, z: cz }] : [{ x: cx, z: cz + half }, { x: cx, z: cz - half }];
      const spot = opts.find((o) => !this.mapDef.boxes.some((x) => x.solid && x.max.y > 0.3 && o.x > x.min.x - 0.3 && o.x < x.max.x + 0.3 && o.z > x.min.z - 0.3 && o.z < x.max.z + 0.3)) ?? opts[0];
      const y = groundHeight(spot.x, spot.z, 0.5);
      c.body = createBody({ x: spot.x, y, z: spot.z });
    }
    if (said) {
      this.emitAll({ e: 'knock', pos: v3(c.body.pos) });
      this.emit(c.id, { e: 'toast', text: 'You climb out, a little dustier and much less trusting.' });
    }
  }

  /** Knock knock, from inside a coffin: everyone in earshot hears it (Grandma as a voice twice as loud). */
  private knock(pos: Vec3): void {
    this.emitAll((to) => {
      const o = this.chars.get(to);
      if (!o) return null;
      if (to === this.grandmaId) return this.nanaHearsNoise(pos) ? { e: 'knock', pos: v3(pos) } : null;
      return dist(o.body.pos, pos) <= COFFIN.knockRange ? { e: 'knock', pos: v3(pos) } : null;
    });
  }

  // ───────────── the dumbwaiter ─────────────

  /**
   * A cousin knocked flying into one of the dumbwaiter's hatches goes down in it
   * (one passenger at a time: anybody else bounces off the shut doors) and is
   * tipped out below when the ride is over.
   */
  private hatchCheck(c: Char): void {
    if (c.riding) {
      if (this.time >= c.ridingUntil) this.tipOut(c);
      return;
    }
    const dw = this.mapDef.dumbwaiter;
    if (!dw || c.role !== 'cousin' || c.state !== 'ragdoll') return;
    const p = c.body.pos;
    for (const hatch of dw.hatches) {
      const b = this.mapDef.boxes.find((x) => x.label === hatch.label);
      if (!b) continue;
      // Against the doors or on the ledge, as with the coffins: a body's width out counts. So does a
      // body that hit the doors this tick and is already on its way back off them.
      const m = 0.4;
      const within = (q: Vec3): boolean => q.x >= b.min.x - m && q.x <= b.max.x + m && q.z >= b.min.z - m && q.z <= b.max.z + m;
      if (!within(p) && !(c.headedFor && within(c.headedFor))) continue;
      if (p.y < b.min.y - 0.2 || p.y > b.max.y + 1.6) continue;
      if ([...this.chars.values()].some((o) => o.riding)) return;
      const by = c.knockedBy && c.knockedBy !== c.id && this.time - c.knockedAt < 4 ? c.knockedBy : null;
      // What Nana makes of it depends on where they were as the doors shut, not on the empty hatch after.
      const per = this.perceiveChar(c), heard = this.nanaHearsNoise(p);
      const at = { ...p };
      this.dropHeld(c, false);
      c.state = 'normal';
      c.ragdollT = 0;
      c.charge = 0;
      c.plantT = 0;
      c.emote = null;
      // A new body, so ticks guessed before the doors shut are not replayed inside.
      c.guess = null;
      c.body = createBody({ x: (b.min.x + b.max.x) / 2, y: b.max.y, z: (b.min.z + b.max.z) / 2 });
      c.riding = hatch.label;
      c.ridingUntil = this.time + DUMBWAITER.ride;
      c.ringAt = this.time + 0.8;
      c.rideLog = this.log.add({ t: this.time, kind: 'dumbwaiter', by, victim: c.id, hatch: hatch.name });
      this.emitAll((to) => {
        if (to !== this.grandmaId) return { e: 'dumbwaiter', id: c.id, pos: v3(c.body.pos) };
        if (!per.visible && !heard) return null;
        return { e: 'dumbwaiter', id: per.identifiable ? c.id : '', pos: per.visible ? v3(at) : coarse(at) };
      });
      this.emit(c.id, { e: 'toast', text: `The doors clap shut and down you go, in with the gravy. Press ${key('interact')} to ring for service.` });
      return;
    }
  }

  /** Where the dumbwaiter puts somebody down: in front of it, or the nearest clear floor if somebody is standing there. */
  private outSpot(c: Char): Vec3 {
    const { out, yaw } = this.mapDef.dumbwaiter!;
    const f = forwardOf(yaw);
    const spots = [[0, 0], [0, 0.75], [-0.75, 0], [0.75, 0], [0, 1.5], [-0.75, 0.75], [0.75, 0.75]]
      .map(([side, ahead]) => ({ x: out.x + f.x * ahead - f.z * side, y: out.y, z: out.z + f.z * ahead + f.x * side }));
    const clear = (s: Vec3): boolean =>
      !this.mapDef.boxes.some((b) => b.solid && b.max.y > s.y + 0.3 && b.min.y < s.y + 1.6 && s.x > b.min.x - 0.3 && s.x < b.max.x + 0.3 && s.z > b.min.z - 0.3 && s.z < b.max.z + 0.3)
      && ![...this.chars.values()].some((o) => o !== c && !o.riding && Math.abs(o.body.pos.y - s.y) < 1.5 && flatDist(o.body.pos, s) < 0.7);
    return spots.find(clear) ?? spots[0];
  }

  /** Out of the dumbwaiter and on their feet below, with no fuss and no gravy (the visit is over, or they are Nana now). */
  private letOut(c: Char): void {
    c.riding = null;
    c.ridingUntil = -Infinity;
    c.guess = null;
    c.body = createBody(this.outSpot(c));
  }

  /** The ride is over: out they come on their face, covered in gravy. */
  private tipOut(c: Char): void {
    this.letOut(c);
    // Nobody's shove: whatever they roll into now is the dumbwaiter's doing.
    knockback(c, forwardOf(this.mapDef.dumbwaiter!.yaw), 3, 1, null, this.time);
    c.gravyUntil = this.time + DUMBWAITER.gravy;
    const ride = this.log.events[c.rideLog];
    if (ride?.kind === 'dumbwaiter') ride.out = this.time;
    c.ashFrom = { ...c.body.pos };
    // Family Dinner: Nana counts from now, not from when the doors shut.
    this.dinnerAway.set(c.id, 0);
    const at = { ...c.body.pos };
    const per = this.perceiveChar(c);
    this.emitAll((to) => {
      if (to !== this.grandmaId) return { e: 'delivered', id: c.id, pos: v3(at) };
      if (!per.visible && !this.nanaHearsNoise(at)) return null;
      return { e: 'delivered', id: per.identifiable ? c.id : '', pos: per.visible ? v3(at) : coarse(at) };
    });
    this.emit(c.id, { e: 'toast', text: `Delivered to ${this.mapDef.dumbwaiter!.outName}, covered in gravy. Nobody innocent has ever looked like this.` });
  }

  /** Ding, from inside the dumbwaiter: whoever is in earshot hears it, and so does the passenger. */
  private ring(c: Char): void {
    const pos = c.body.pos;
    this.emitAll((to) => {
      if (to === c.id) return { e: 'ring', pos: v3(pos) };
      const o = this.chars.get(to);
      if (!o) return null;
      if (to === this.grandmaId) return this.nanaHearsNoise(pos) ? { e: 'ring', pos: this.perceive(pos).visible ? v3(pos) : coarse(pos) } : null;
      return dist(o.body.pos, pos) <= DUMBWAITER.ringRange ? { e: 'ring', pos: v3(pos) } : null;
    });
  }

  // ───────────── playing dead ─────────────

  /** Drop and play dead (once a visit), or get up again (not straight away). */
  private playDead(g: Char, on: boolean): void {
    if (!on) {
      if (this.playingDead && this.time - g.deadFrom >= PLAY_DEAD.minDown) this.riseFromDead(g, true);
      return;
    }
    if (this.playingDead || g.state !== 'normal') return;
    if (g.deadVisit === this.visitIndex) {
      this.emit(g.id, { e: 'toast', text: 'You have already died once this visit. Twice would look suspicious.' });
      return;
    }
    if (g.parchmentOpen) this.closeParchment(g);
    this.dropHeld(g, false);
    g.emote = null;
    g.body.vel = { x: 0, y: g.body.vel.y, z: 0 };
    g.deadVisit = this.visitIndex;
    g.deadFrom = this.time;
    g.deadUntil = this.time + PLAY_DEAD.max;
    this.log.nanaDead = true;
    this.log.mourned.clear();
    this.log.add({ t: this.time, kind: 'dead', up: false });
    this.emitAll({ e: 'collapse', pos: v3(g.body.pos) });
    this.emitAll((to) => ({ e: 'toast', text: to === g.id
      ? 'You drop like a stone. Peek at who comes, and what they do. G to get up.'
      : 'Nana has collapsed! Is she... is she breathing?' }));
  }

  /** Up again (`said`: with a word to everyone; not when the visit just ended). */
  private riseFromDead(g: Char, said: boolean): void {
    g.deadUntil = -Infinity;
    this.log.nanaDead = false;
    this.log.add({ t: this.time, kind: 'dead', up: true });
    if (!said) return;
    this.emitAll({ e: 'risen', pos: v3(g.body.pos) });
    this.emitAll({ e: 'toast', text: 'Nana sits bolt upright. "I\'m not dead yet!"' });
  }

  /** She gets up on her own once PLAY_DEAD.max is up. */
  private updatePlayDead(): void {
    const g = this.grandma;
    if (g && g.deadUntil > -Infinity && this.time >= g.deadUntil) this.riseFromDead(g, true);
  }

  // ───────────── Grandpa's ashes, and gravy ─────────────

  /**
   * Whoever stands in the pile gets ash on their shoes and leaves a print every
   * ASH.stride m until it wears off. Whoever is dripping gravy leaves that
   * instead, further apart as it dries, and the ash is still there under it.
   * Every ASH.sendEvery s the new prints go to the cousins, and to Grandma the
   * ones she can now see.
   */
  private updatePrints(): void {
    if (this.ashPiles.length === 0 && this.prints.length === 0 && ![...this.chars.values()].some((c) => this.time < c.gravyUntil)) return;
    for (const c of this.chars.values()) {
      if (c.state === 'sleeping' || c.riding || !c.body.onGround) continue;
      const p = c.body.pos;
      const wet = (c.gravyUntil - this.time) / DUMBWAITER.gravy;
      const gravy = wet > 0;
      if (this.ashPiles.some((a) => flatDist(a, p) < ASH.pileRadius && Math.abs(a.y - p.y) < 0.6)) {
        if (c.ashy === 0 && !gravy) c.ashFrom = { ...p };
        c.ashy = ASH.prints;
        if (!c.ashTrod) this.trodInAsh(c);
      }
      if ((c.ashy <= 0 && !gravy) || !c.ashFrom) continue;
      const dx = p.x - c.ashFrom.x, dz = p.z - c.ashFrom.z;
      if (Math.hypot(dx, dz) < (gravy ? DUMBWAITER.stride * (3 - 2 * wet) : ASH.stride)) continue;
      this.prints.push({ x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: r2(Math.atan2(-dx, -dz)), side: c.ashSide, t: r2(this.time), by: c.id, nanaSaw: false, sent: false, ...(gravy ? { gravy } : {}) });
      if (this.prints.length > ASH.maxPrints) this.prints.shift();
      c.ashSide = c.ashSide ? 0 : 1;
      c.ashFrom = { ...p };
      if (!gravy) c.ashy--;
    }
    if (this.time < this.nextPrintFlush) return;
    this.nextPrintFlush = this.time + ASH.sendEvery;
    const show = ({ x, y, z, yaw, side, t, gravy }: Print): AshPrint => ({ x, y, z, yaw, side, t, ...(gravy ? { gravy } : {}) });
    const fresh = this.prints.filter((pr) => !pr.sent);
    for (const pr of fresh) pr.sent = true;
    const seen: AshPrint[] = [];
    for (const pr of this.prints) {
      if (pr.nanaSaw || !this.perceive({ x: pr.x, y: pr.y, z: pr.z }, 0.05).visible) continue;
      pr.nanaSaw = true;
      seen.push(show(pr));
    }
    this.emitAll((to) => {
      if (to === this.grandmaId) return seen.length ? { e: 'prints', prints: seen } : null;
      return fresh.length ? { e: 'prints', prints: fresh.map(show) } : null;
    });
  }

  /** Note (for the reading) when Nana first catches sight of somebody dripping and can tell who it is. */
  private updateGravy(): void {
    for (const c of this.chars.values()) {
      if (this.time >= c.gravyUntil) continue;
      const ride = this.log.events[c.rideLog];
      if (ride?.kind === 'dumbwaiter' && ride.sawGravy === undefined && this.canSeeChar(c)) ride.sawGravy = this.time;
    }
  }

  /** First time in the ashes this match: a word in their ear, and in the log (a moment if they were shoved in). */
  private trodInAsh(c: Char): void {
    c.ashTrod = true;
    const pushedBy = c.state !== 'normal' && c.knockedBy && c.knockedBy !== c.id && this.time - c.knockedAt < 3 ? c.knockedBy : null;
    if (c.role === 'grandma') {
      this.emit(c.id, { e: 'toast', text: "You've trodden in Grandpa. He'd have laughed." });
      return;
    }
    const seen = this.canSeeChar(c);
    this.log.add({ t: this.time, kind: 'ash', by: c.id, pushedBy, seen });
    this.emit(c.id, { e: 'toast', text: pushedBy ? `${this.nameOf(pushedBy)} shoved you into Grandpa! Your shoes will leave a trail.` : "You've trodden in Grandpa! Your shoes will leave a trail." });
  }

  // ───────────── wishes ─────────────

  private wishGap(): number {
    return WISH.gapMin + this.rng() * (WISH.gapMax - WISH.gapMin);
  }

  private updateWish(): void {
    if (this.wish) {
      if (this.time >= this.wish.until) this.endWish(true);
    } else if (this.time >= this.nextWishAt) {
      this.startWish();
    }
  }

  private startWish(): void {
    const kinds: WishInfo['kind'][] = ['fetch-cat', 'tea', 'pills'];
    const choices = kinds.filter((k) => k !== this.lastWishKind);
    const kind = choices[Math.floor(this.rng() * choices.length)];
    this.lastWishKind = kind;
    const propId = WISH_PROP[kind];
    const p = this.props.get(propId);
    if (!p) return;
    if (kind === 'pills') {
      const pills = this.mapDef.spawns.pills;
      const at = pills[Math.floor(this.rng() * pills.length)];
      p.hidden = false;
      p.heldBy = null;
      p.pos = { ...at };
      p.vel = { x: 0, y: 0, z: 0 };
      p.resting = true;
    }
    const info: WishInfo = { id: `wish-${++this.wishCount}`, kind, text: WISH_TEXT[kind], endsAt: r3(this.time + WISH.duration) };
    this.wish = { info, propId, until: this.time + WISH.duration };
    this.emitAll({ e: 'wish', wish: info });
  }

  /** End the current wish (expired or cleared at the end of a visit). */
  private endWish(announce: boolean): void {
    const w = this.wish;
    if (!w) return;
    this.wish = null;
    this.nextWishAt = this.time + this.wishGap();
    if (w.propId === 'pills') this.hideProp('pills');
    if (announce) this.emitAll({ e: 'wish', wish: null });
  }

  private hideProp(id: string): void {
    const p = this.props.get(id);
    if (!p) return;
    const holder = p.heldBy ? this.chars.get(p.heldBy) : undefined;
    if (holder && holder.holding === p.id) { holder.holding = null; holder.sticky = false; holder.charge = 0; }
    p.heldBy = null;
    p.hidden = true;
    p.resting = true;
  }

  private deliverWish(c: Char, p: Prop): void {
    const w = this.wish;
    const g = this.grandma;
    if (!w || !g) return;
    this.release(c, p);
    if (w.info.kind === 'tea') {
      p.pos = { ...this.mapDef.spawns.teacup };
      p.vel = { x: 0, y: 0, z: 0 };
      p.resting = true;
    } else if (w.info.kind === 'pills') {
      this.hideProp('pills');
    } else {
      const at = inFrontClear(g, 0.7, 0.5);
      p.pos = { x: at.x, y: groundHeight(at.x, at.z, g.body.pos.y + 0.5, 0.6), z: at.z };
      p.vel = { x: 0, y: 0, z: 0 };
      p.resting = true;
      if (p.cat) { p.cat.body = createBody(p.pos); p.cat.waitUntil = this.time + 3; p.cat.goal = null; }
    }
    this.wish = null;
    this.nextWishAt = this.time + this.wishGap();
    this.log.add({ t: this.time, kind: 'wish', by: c.id, wish: w.info.kind });
    this.emitAll({ e: 'wish-done', by: c.id, wish: w.info });
    this.emitAll({ e: 'wish', wish: null });
  }

  // ───────────── phases ─────────────

  private setPhase(phase: Phase, duration: number): void {
    this.phase = phase;
    this.phaseEndsAt = this.time + duration;
    this.broadcastPhase();
  }

  private broadcastPhase(): void {
    const msg = this.phaseMsg();
    for (const id of this.humans) this.cfg.send(id, msg);
  }

  private checkPhase(): void {
    if (this.time + 1e-9 < this.phaseEndsAt) return;
    switch (this.phase) {
      case 'roles': this.startVisit(0); break;
      case 'visit':
        if (this.visitIndex + 1 < this.visits.length) {
          this.endVisit();
          this.petId = leader(this.will);
          this.setPhase('intermission', this.durations.intermission);
        } else {
          this.startReading(); // ends the visit itself
        }
        break;
      case 'intermission': this.startVisit(this.visitIndex + 1); break;
      case 'reading': this.setPhase('vote', this.durations.vote); break;
      case 'vote': this.startResults(); break;
      case 'results': this.finish(); break;
      default: break;
    }
  }

  private startVisit(i: number): void {
    this.visitIndex = i;
    this.dinnerAway.clear();
    this.dinnerNoticed.clear();
    this.excusedUntil.clear();
    this.excuseUsed.clear();
    this.visitUsed[i] = this.visitUsed[i] ?? 0;
    resetVisitBudget(this.will);
    this.freeThisVisit = 0;
    this.spawnAll();
    if (i > 0) this.resetVisitProps();
    const v = this.visits[i];
    this.dark = v === 'storm';
    this.flash = false;
    // The floors have been hoovered (the pile itself is still there).
    if (this.prints.length) this.emitAll({ e: 'prints', prints: [], clear: true });
    this.prints = [];
    for (const c of this.chars.values()) { c.ashy = 0; c.ashFrom = null; c.gravyUntil = -Infinity; }
    this.thunderFrom = Infinity;
    this.thunderUntil = -Infinity;
    this.thunderSent = true;
    this.nextLightning = this.dark ? this.time + this.lightningGap() * (this.fast ? 0.4 : 1) : Infinity;
    this.nextWishAt = this.time + (this.fast ? 2 : 3) + this.rng() * 3;
    this.summon = null;
    this.setPhase('visit', this.durations.visit(v));
    this.emitAll((to) => ({
      e: 'toast',
      text: v !== 'dinner' ? VISIT_OPENING[v]
        : to === this.grandmaId ? 'Family Dinner begins. You will notice anyone who leaves the table.'
          : `Family Dinner begins. Stay near the table: Nana notices an empty chair. (E by ${this.mapDef.dinner.doorName} excuses you, once.)`,
    }));
  }

  /**
   * A new visit is a new day: signature items are back on their owners, the
   * teacup is on the counter and Mittens is by the stairs. Broken heirlooms
   * stay broken (the house remembers); Grandma keeps her pinned evidence list.
   */
  private resetVisitProps(): void {
    for (const p of this.props.values()) {
      if (p.kind === 'item' && p.owner && this.chars.has(p.owner)) {
        const holder = p.heldBy ? this.chars.get(p.heldBy) : undefined;
        if (holder && holder.holding === p.id) { holder.holding = null; holder.sticky = false; }
        if (!(p.heldBy === p.owner && p.onBody)) this.log.add({ t: this.time, kind: 'recovered', by: p.owner, item: p.id });
        p.heldBy = p.owner;
        p.onBody = true;
        p.planted = false;
        p.found = false;
        p.resting = false;
        this.followHolder(p);
      } else if (p.kind === 'teacup' || p.kind === 'cat') {
        const holder = p.heldBy ? this.chars.get(p.heldBy) : undefined;
        if (holder && holder.holding === p.id) { holder.holding = null; holder.sticky = false; }
        p.heldBy = null;
        p.pos = { ...(p.kind === 'cat' ? this.mapDef.spawns.cat : this.mapDef.spawns.teacup) };
        p.vel = { x: 0, y: 0, z: 0 };
        p.resting = true;
        if (p.cat) p.cat = { body: createBody(p.pos), goal: null, waitUntil: this.time + 2, giveUpAt: 0 };
      }
    }
  }

  private endVisit(): void {
    this.leaders.push({ visit: this.visitIndex, at: 'end', id: leader(this.will) });
    this.replay.flush();
    const g = this.grandma;
    if (g) {
      this.closeParchment(g);
      g.aidT = 0;
      g.specsT = 0;
      if (this.playingDead) this.riseFromDead(g, false);
    }
    for (const c of this.chars.values()) { if (c.buriedIn) this.unbury(c, false); if (c.riding) this.letOut(c); }
    if (this.wish) this.endWish(true);
    this.nextWishAt = Infinity;
    this.dark = false;
    this.flash = false;
    this.thunderFrom = Infinity;
    this.thunderUntil = -Infinity;
    this.thunderSent = true;
    this.summon = null;
  }

  private startReading(toast?: string): void {
    if (this.phase === 'reading' || this.phase === 'vote' || this.phase === 'results') return;
    this.pause = null;
    if (this.phase === 'visit') this.endVisit();
    if (toast) {
      this.endedEarly = true;
      this.emitAll({ e: 'toast', text: toast });
    }
    this.reading = {
      shares: { ...this.will.shares }, order: readingOrder(this.will), moments: [...this.log.moments],
      replays: this.replay.replays(this.log.moments, (m) => this.log.momentEvent(m)),
      reasons: this.log.reasons(),
    };
    // The will is read first; What Nana Saw plays after, in the extra time.
    this.setPhase('reading', this.durations.reading + replaysSeconds(this.reading.replays));
    for (const id of this.humans) this.cfg.send(id, { t: 'reading', result: this.reading });
  }

  private startResults(): void {
    for (const b of this.bots.values()) {
      if (this.votes.has(b.id)) continue;
      const v = b.vote();
      if (v) this.handleVoteInternal(b.id, v);
    }
    const votes: Record<string, number> = {};
    for (const id of this.cousinIds) votes[id] = 0;
    for (const t of this.votes.values()) if (t in votes) votes[t]++;
    let votedWorst: string | null = null;
    let top = 0;
    for (const [id, n] of Object.entries(votes)) {
      if (n > top) { top = n; votedWorst = id; } else if (n === top && n > 0) votedWorst = null;
    }
    const sabotage = this.log.sabotageTally(this.cousinIds);
    const shares = { ...this.will.shares };
    this.results = {
      shares, order: readingOrder(this.will), moments: [...this.log.moments], sabotage,
      grandmaScore: grandmaScore(shares, sabotage), votes, votedWorst, metrics: this.log.metrics(),
    };
    // The day as Nana wrote it up, and as the paper did: everything in them is secret until this moment.
    const story: StoryInput = {
      seed: this.storySeed, map: this.mapDef.id, events: this.log.events, moments: this.log.moments, cousins: this.cousinIds, grandma: this.grandmaId,
      name: (id) => this.nameOf(id), shares, sabotage, votes, votedWorst, grandmaScore: this.results.grandmaScore, told: this.reading?.reasons,
    };
    this.results.diary = writeDiary(story);
    this.results.paper = writeFrontPage(story);
    this.setPhase('results', this.durations.results);
    for (const id of this.humans) this.cfg.send(id, { t: 'results', result: this.results });
  }

  private handleVoteInternal(id: string, target: string): void {
    if (target === id || !this.cousinIds.includes(target)) return;
    this.votes.set(id, target);
  }

  private finish(): void {
    if (this.over) return;
    this.over = true;
    this.cfg.onEnd?.(this);
  }

  /**
   * Fewer than 3 cousins left → the will is read as it stands. A cousin who
   * dozed off (disconnected) still counts for DISCONNECT.cousinGrace s, so a
   * reload or a blip never ends the match; checked every tick.
   */
  private checkFewCousins(): void {
    if (!(this.phase === 'roles' || this.phase === 'visit' || this.phase === 'intermission')) return;
    const present = this.cousinIds.filter((id) => {
      const c = this.chars.get(id);
      if (!c) return false;
      if (c.connected && c.state !== 'sleeping') return true;
      const since = this.dozedAt.get(id);
      return since !== undefined && this.time - since < DISCONNECT.cousinGrace;
    }).length;
    if (present < 3) this.startReading('Too few cousins are left awake. The will is read as it stands.');
  }

  /**
   * Family Dinner: everyone is meant to stay at the table. Nana notices an
   * empty chair: after DINNER.notice s away she is told who left (and when
   * they are back). Information for her only; the will never changes on its own.
   */
  private updateDinner(h: number): void {
    const g = this.grandma;
    if (!g || g.state === 'sleeping') return;
    const T = this.mapDef.dinner.table;
    for (const id of this.cousinIds) {
      const c = this.chars.get(id);
      // Going down in the dumbwaiter is nobody's idea of leaving the table: the count stands still.
      if (!c || c.state === 'sleeping' || c.riding) continue;
      const p = c.body.pos;
      const dx = Math.max(T.minX - p.x, 0, p.x - T.maxX), dz = Math.max(T.minZ - p.z, 0, p.z - T.maxZ);
      const away = Math.hypot(dx, dz) > DINNER.away || p.y > 1.5;
      const excused = this.time < (this.excusedUntil.get(id) ?? -Infinity);
      if (away && !excused) {
        const t = (this.dinnerAway.get(id) ?? 0) + h;
        this.dinnerAway.set(id, t);
        if (t >= DINNER.notice && !this.dinnerNoticed.has(id)) {
          this.dinnerNoticed.add(id);
          this.log.add({ t: this.time, kind: 'left-table', by: id });
          this.emit(g.id, { e: 'toast', text: `${c.name} has left the table.` });
          this.emit(id, { e: 'toast', text: 'Nana has noticed your empty chair.' });
        }
      } else if (!away) {
        this.dinnerAway.set(id, 0);
        if (this.dinnerNoticed.delete(id)) this.emit(g.id, { e: 'toast', text: `${c.name} is back at the table.` });
      }
    }
  }

  /** Family Dinner: whether `id` has said "Excuse me, Nana" this visit, and until when it covers them. */
  dinnerExcuse(id: string): { used: boolean; until: number } {
    return { used: this.excuseUsed.has(id), until: this.excusedUntil.get(id) ?? -Infinity };
  }

  /** "Excuse me, Nana": once a Dinner, by the kitchen door, a bathroom trip she does not count. */
  private tryExcuse(c: Char): boolean {
    if (this.visits[this.visitIndex] !== 'dinner' || this.excuseUsed.has(c.id)) return false;
    const door = this.mapDef.dinner.door;
    if (flatDist(c.body.pos, { x: door.x, y: 0, z: door.z }) > DINNER.doorRange) return false;
    this.excuseUsed.add(c.id);
    this.excusedUntil.set(c.id, this.time + DINNER.excuse);
    this.dinnerAway.set(c.id, 0);
    this.emit(c.id, { e: 'toast', text: `"Excuse me, Nana." You have ${DINNER.excuse} seconds before she wonders where you are.` });
    const g = this.grandma;
    if (g) this.emit(g.id, { e: 'toast', text: `${c.name} excuses themself from the table.` });
    return true;
  }

  /** When `id` last sweet-talked Nana, if within the replay's reach before `t`. */
  private lastComplimentAt(id: string, t: number): number | null {
    for (let i = this.log.events.length - 1; i >= 0; i--) {
      const e = this.log.events[i];
      if (t - e.t > 8) break;
      if (e.kind === 'compliment' && e.by === id) return e.t;
    }
    return null;
  }

  /** How far away Grandma hears this character's footsteps (by gait; "Nana's Pet" twice as far). */
  private footstepRange(c: Char): number {
    const gait = c.running ? COUSIN.footstepRangeRun : c.sneaking ? COUSIN.footstepRangeSneak : COUSIN.footstepRangeWalk;
    return gait * (c.id === this.petId ? COUSIN.leaderFootstepFactor : 1);
  }

  /** One frame of What Nana Saw: the truth, and how Grandma perceived each character. */
  private replayFrame(): FullFrame {
    const g = this.grandma;
    // (Somebody inside the dumbwaiter is not there to be drawn.)
    const chars = [...this.chars.values()].filter((c) => !c.riding).map((c) => {
      let seen: ReplaySeen = 'none';
      if (c === g) seen = 'self';
      else if (g && g.state !== 'sleeping') {
        const per = this.perceive(c.body.pos);
        const steps = this.footstepRange(c);
        if (per.visible) seen = per.sharp ? 'sharp' : per.identifiable ? 'soft' : 'shape';
        else if (!this.thunder && per.dist <= Math.max(SENSES.mumble, steps)) seen = 'heard';
      }
      return {
        id: c.id, x: r2(c.body.pos.x), y: r2(c.body.pos.y), z: r2(c.body.pos.z), yaw: r2(c.yaw), state: c.state, holding: c.holding, seen,
        ...(c.emote ? { emote: c.emote.id, emoteT: r2(this.time - c.emote.at) } : {}),
      };
    });
    const props = [...this.props.values()].map((p) => ({
      id: p.id, kind: p.kind, x: r2(p.pos.x), y: r2(p.pos.y), z: r2(p.pos.z), yaw: r2(p.yaw), broken: !!p.broken, heldBy: p.heldBy, hidden: !!p.hidden,
      ...(p.variant ? { variant: p.variant } : {}), ...(p.owner ? { owner: p.owner } : {}),
    }));
    const nana = g ? {
      x: r2(g.body.pos.x), y: r2(g.body.pos.y), z: r2(g.body.pos.z), yaw: r2(g.yaw), pitch: r2(g.pitch),
      specs: g.specsT > 0 && !g.specsOff, aid: g.aidT > 0, dark: this.dark, flash: this.flash, ...(this.thunder ? { thunder: true } : {}), ...(this.playingDead ? { dead: true } : {}),
    } : null;
    return { t: r2(this.time), chars, props, nana };
  }

  /** A human new to the game here (see MatchConfig.newcomers). */
  isNewcomer(id: string): boolean {
    return this.isHuman(id) && (this.cfg.newcomers ? this.cfg.newcomers.includes(id) : true);
  }

  /** A player's role in this match, or null if they are not in it. */
  roleOf(id: string): Role | null {
    return this.isHuman(id) ? (this.chars.get(id)?.role ?? null) : null;
  }

  /**
   * This match as a playtest record (GDD "Playtest metrics"), written as one
   * JSON line when it ends. Anonymous: cousins are numbered, nothing names or
   * locates a player.
   */
  summary(): MatchSummary {
    const order = this.cousinIds;
    const num = (id: string | null): number | null => (id === null ? null : order.indexOf(id));
    const res = this.results;
    const sabotage = res?.sabotage ?? this.log.sabotageTally(order);
    const winner = res ? leader(this.will) : null;
    // The GDD's leader-flip target: the leader after Visit 2 should win at most 55% of matches.
    // One-visit matches use the leader at the halfway mark instead.
    const ref = this.visits.length >= 2
      ? this.leaders.find((l) => l.visit === 1 && l.at === 'end')
      : this.leaders.find((l) => l.visit === 0 && l.at === 'half');
    const moments: Record<string, number> = {};
    for (const m of this.log.moments) moments[m.kind] = (moments[m.kind] ?? 0) + 1;
    const worstSaboteur = order.reduce<string | null>((best, id) => (best === null || (sabotage[id] ?? 0) > (sabotage[best] ?? 0) ? id : best), null);
    return {
      protocol: PROTOCOL_VERSION,
      finished: !!res,
      endedEarly: this.endedEarly,
      seconds: Math.round(this.time),
      visits: [...this.visits],
      visitsPlayed: this.visitIndex + 1,
      options: { fullMatch: this.options.fullMatch, fillBots: this.options.fillBots, pushGrandma: this.options.pushGrandma, map: this.mapDef.id },
      humans: this.humans.length,
      grandma: this.isHuman(this.grandmaId) ? 'human' : 'bot',
      cousins: order.map((id) => ({ human: this.isHuman(id), share: this.will.shares[id] ?? 0, sabotage: sabotage[id] ?? 0 })),
      grandmaScore: res?.grandmaScore ?? null,
      ...this.log.metrics(),
      moments,
      leaders: this.leaders.map((l) => ({ visit: l.visit, at: l.at, leader: num(l.id) })),
      leaderKept: ref && ref.id !== null && winner !== null ? winner === ref.id : null,
      voteFoundWorst: res && res.votedWorst !== null && worstSaboteur !== null && (sabotage[worstSaboteur] ?? 0) > 0 ? res.votedWorst === worstSaboteur : null,
    };
  }

  /** End now (e.g. the room is closing). */
  abort(): void {
    this.over = true;
  }

  // ───────────── messaging ─────────────

  /** Send one event to one player (bots get it as a callback). */
  emit(to: string, ev: GameEvent): void {
    const bot = this.bots.get(to);
    if (bot) { try { bot.onEvent(ev); } catch (err) { console.error('[bot] event error', err); } return; }
    if (this.isHuman(to)) this.cfg.send(to, { t: 'ev', ...ev });
  }

  /** Send an event to everyone in the match; a function can tailor it per recipient. */
  emitAll(ev: GameEvent | ((to: string) => GameEvent | null)): void {
    const ids = new Set<string>([...this.humans, ...this.bots.keys()]);
    for (const id of ids) {
      const e = typeof ev === 'function' ? ev(id) : ev;
      if (e) this.emit(id, e);
    }
  }

  /** One character as `forId` may see it (Grandma-only fields only for her own record). */
  private charSnap(c: Char, petId: string | null, forId: string): CharSnap {
    // While ticks are guessed, a player's own snapshot shows where they were
    // before the guessing (with that ack), which their prediction carries on
    // from with the inputs it knows are real: a wrong guess never shows.
    const g = forId === c.id ? c.guess : null;
    const s: CharSnap = {
      id: c.id, role: c.role, pos: v3(g ? g.from.pos : c.body.pos), yaw: r3(c.yaw), pitch: r3(c.pitch), vel: v3(g ? g.from.vel : c.body.vel), state: c.state,
      ragdollT: r2(c.ragdollT), holding: c.holding, running: c.running, sneaking: c.sneaking, whispering: c.whispering,
      charge: r2(c.charge), plant: r2(Math.min(1, c.plantT / COUSIN.plantHold)), leader: c.id === petId,
    };
    if (c.emote) { s.emote = c.emote.id; s.emoteT = r2(this.time - c.emote.at); }
    if (c.ashy > 0) s.ashy = true;
    if (c.role === 'grandma' && this.time < c.deadUntil) s.dead = true;
    if (c.buriedIn) s.buried = c.buriedIn;
    if (c.riding) s.riding = c.riding;
    if (this.time < c.gravyUntil) s.gravy = true;
    // How far the server has got with your inputs is for your own prediction only.
    if (forId === c.id) s.ack = g ? g.base : c.ack;
    if (c.role === 'grandma') {
      // Everyone can see her writing, her hearing aid whistling and her spectacles.
      s.parchmentOpen = c.parchmentOpen;
      s.aidActive = c.aidT > 0;
      s.specsActive = c.specsT > 0 && !c.specsOff;
      s.specsOff = c.specsOff;
      // A swing is visible (cousins animate it from the cooldown jumping up).
      s.caneCooldown = r2(c.caneCd);
      if (forId === c.id) {
        s.aidCooldown = r2(c.aidCd);
        s.specsCooldown = r2(c.specsCd);
        s.summonCooldown = r2(c.summonCd);
      }
    }
    return s;
  }

  private propSnap(p: Prop, forGrandma: boolean): PropSnap {
    const s: PropSnap = { id: p.id, kind: p.kind, pos: v3(p.pos), yaw: r3(p.yaw), heldBy: p.heldBy };
    if (p.kind === 'heirloom') {
      s.broken = p.broken;
      s.variant = p.variant;
      if (forGrandma && p.favourite) s.favourite = true;
    }
    if (p.kind === 'item') {
      s.owner = p.owner;
      // Grandma learns an item was planted only by finding it; cousins never learn what she found.
      s.planted = forGrandma ? p.planted && p.found : p.planted;
      if (forGrandma) s.found = p.found;
    }
    return s;
  }

  /**
   * Grandma's snapshot holds only what she perceives. People she can identify
   * (soft or sharp, line of sight) come with everything; people she can only
   * make out, or only hear (within 10 m, or a running cousin's footsteps), come
   * as a position with nothing about what they carry, charge, plant or
   * whisper; anyone else is left out. Props: only what she can see, items only
   * when identifiable, things in hands only when she can identify the holder,
   * and planted evidence is not flagged as planted until she finds it.
   */
  private grandmaSnapshot(g: Char): { chars: CharSnap[]; props: PropSnap[] } {
    const chars: CharSnap[] = [];
    const known = new Map<string, Perception>();
    for (const c of this.chars.values()) {
      if (c === g) { chars.push(this.charSnap(c, this.petId, g.id)); continue; }
      // In the dumbwaiter: gone, and whatever is on them with it.
      if (c.riding) continue;
      const per = this.perceive(c.body.pos);
      known.set(c.id, per);
      const steps = this.footstepRange(c);
      // Someone she can only hear is lost to her while the thunder rolls.
      if (!per.visible && (this.thunder || per.dist > Math.max(SENSES.mumble, steps))) continue;
      const s = this.charSnap(c, this.petId, g.id);
      delete s.ack;
      if (!per.identifiable) { s.holding = null; s.charge = 0; s.plant = 0; s.whispering = false; delete s.ashy; delete s.gravy; }
      // A shape she can make out may be seen dancing; someone she only hears may not.
      if (!per.visible) { delete s.emote; delete s.emoteT; }
      chars.push(s);
    }
    const props: PropSnap[] = [];
    for (const p of this.props.values()) {
      if (p.hidden) continue;
      if (p.heldBy) {
        if (p.heldBy !== g.id && !known.get(p.heldBy)?.identifiable) continue;
      } else {
        const per = this.perceive(p.pos, PROP_MID);
        if (!per.visible || (p.kind === 'item' && !per.identifiable)) continue;
      }
      props.push(this.propSnap(p, true));
    }
    return { chars, props };
  }

  /**
   * The will points Grandma can move, as `forId` is shown them. Cousins' bar
   * counts a free Tut like any other Tut: a Tut that cost nothing would tell
   * them her Favourite broke (SECRECY.md).
   */
  willAvailFor(forId: string): { budget: number; rolling: number } {
    const g = this.grandma;
    const w = g && forId === g.id ? this.will
      : { ...this.will, usedThisVisit: this.will.usedThisVisit + this.freeThisVisit, recent: [...this.will.recent, ...this.freeRecent] };
    const av = available(w, this.time);
    return { budget: av.budget, rolling: av.rolling };
  }

  /** Build this tick's snapshot for each recipient (exposed for tests). */
  snapshotFor(id: string): ServerMsg {
    const av = this.willAvailFor(id);
    const g = this.grandma;
    const view = g && id === g.id
      ? this.grandmaSnapshot(g)
      : {
        chars: [...this.chars.values()].map((c) => this.charSnap(c, this.petId, id)),
        props: [...this.props.values()].filter((p) => !p.hidden).map((p) => this.propSnap(p, false)),
      };
    return {
      t: 'snap', time: r3(this.time), tick: this.tick, chars: view.chars, props: view.props,
      shares: { ...this.will.shares }, willAvail: { budget: av.budget, rolling: av.rolling }, dark: this.dark, flash: this.flash,
      ...(this.thunder ? { thunder: true } : {}),
    };
  }

  private snapshots(h: number): void {
    this.snapAcc += h;
    const every = 1 / SNAPSHOT_HZ;
    if (this.snapAcc + 1e-9 < every) return;
    this.snapAcc = Math.min(this.snapAcc - every, every);
    if (this.humans.length === 0) return;
    // Cousins all see the same house; only their own entry differs (their ack,
    // and where their real inputs put them), so it is built once and patched.
    let shared: Extract<ServerMsg, { t: 'snap' }> | null = null;
    for (const id of this.humans) {
      if (id === this.grandmaId) { this.cfg.send(id, this.snapshotFor(id)); continue; }
      shared ??= this.snapshotFor('') as Extract<ServerMsg, { t: 'snap' }>;
      const c = this.chars.get(id);
      const own = c ? this.charSnap(c, this.petId, id) : null;
      this.cfg.send(id, own ? { ...shared, chars: shared.chars.map((s) => (s.id === id ? own : s)) } : shared);
    }
  }
}
