// Every tunable number in the game, taken from the design doc
// ("Inheritance — Game Design Document"). Server and client both import this
// file so the rules can never disagree. Distances are metres, times are seconds
// unless the name says Ms.

export const PROTOCOL_VERSION = 2;

/** Player counts. 1 Grandma + 4–7 cousins. */
export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 8;

/** Simulation. */
export const TICK_HZ = 30;
export const SNAPSHOT_HZ = 20;
/**
 * How the server applies each player's inputs (one per tick, in order; see
 * Match.handleInput). Counts are ticks.
 */
export const INPUT = {
  /** At most this many inputs wait per player (a second's worth); older ones are dropped. */
  queueMax: 30,
  /** A late input is stood in for by repeating the last one for up to this many ticks; then the character waits. */
  repeatMax: 6,
  /** With this many inputs waiting, a player owed ticks takes a second step in a tick. */
  catchUpAt: 2,
  /** Most ticks a player can be owed (ticks spent waiting for input). */
  creditMax: 30,
  /**
   * A client whose clock runs a little fast: if inputs never ran short (always
   * two or more waiting) for this many ticks, one extra step is taken (so at
   * most 1 in 60, under 2% faster, however fast inputs are sent).
   */
  driftWindow: 60,
} as const;
export const GRAVITY = 18;

/** Grandma's senses (one table drives audio, text scramble, HUD and vision). */
export const SENSES = {
  /** 0..clear: hears voices clearly / sees sharp. */
  clear: 2,
  /** clear..muffled: muffled hearing / soft blur. */
  muffled: 6,
  /** muffled..mumble: a mumble that tracks loudness only / heavy blur, silhouettes. */
  mumble: 10,
  /** Half-angle of Grandma's view cone in degrees. Outside it she sees nothing. */
  coneHalfAngleDeg: 55,
  /** Low-pass cutoff at the far edge of the muffled band (Hz), and gain drop (dB). */
  muffledLowpassHz: 800,
  muffledGainDb: -12,
} as const;

export const HEARING_AID = {
  /** Clear hearing range while active. */
  clearRange: 6,
  duration: 6,
  cooldown: 25,
  /** Cousins hear the whistle up to this far. */
  whistleRange: 12,
} as const;

export const SPECTACLES = {
  /** Sharp sight out to this range while active... */
  sharpRange: 8,
  /** ...but in a narrower cone. */
  coneHalfAngleDeg: 30,
  duration: 5,
  cooldown: 15,
  /** A thrown object hitting Grandma faster than this knocks them off. */
  knockOffSpeed: 6,
} as const;

/** Voice ranges for cousins. */
export const VOICE = {
  /** Cousins hear each other with normal falloff out to this range. */
  cousinRange: 15,
  /** Holding Whisper shrinks your voice range to this. */
  whisperRange: 1.5,
} as const;

/** The live will. Shares are integer percentage points that always sum to 100. */
export const WILL = {
  /** Bless / Tut move this many points. */
  quickStep: 5,
  /** Each visit Grandma can move at most this many points in total. */
  budgetPerVisit: 60,
  /** ...and no more than this many points in any rolling window. */
  rollingCap: 20,
  rollingWindow: 30,
  /** Full parchment: 1-point drags, Grandma moves at this fraction of speed. */
  parchmentStep: 1,
  parchmentMoveFactor: 0.3,
  /** The quill scratch is audible this far while the parchment is open. */
  quillRange: 10,
  /** A Tut aimed at a cousin within this many seconds of a crime counts as an accusation. */
  accuseWindow: 10,
  /** "Big Cut" moment threshold, points lost in one opening of the parchment. */
  bigCutPoints: 25,
} as const;

/** Cousin actions. */
export const COUSIN = {
  walkSpeed: 3.6,
  runSpeed: 6.0,
  sneakSpeed: 1.8,
  jumpSpeed: 6.5,
  /** Spoken or wheel compliments count only within this range of Grandma. */
  complimentRange: 2,
  /** Tattle works within this range of Grandma. */
  tattleRange: 3,
  /** Grab / steal / interact reach. */
  reach: 1.4,
  /** Shove reach (+0.15 m slack on the server); a press up to SHOVE_BUFFER s early still lands. */
  shoveRange: 1.45,
  shoveBuffer: 0.25,
  shoveImpulse: 7,
  shoveCooldown: 1.2,
  /** Hold to plant a stolen item. */
  plantHold: 1.5,
  /** Throw speed range (charge 0..1 maps to min..max). */
  throwSpeedMin: 5,
  throwSpeedMax: 13,
  throwChargeTime: 1.0,
  /** Footstep audibility (for Grandma's HUD and bots). */
  footstepRangeRun: 8,
  footstepRangeWalk: 4,
  footstepRangeSneak: 1,
  /** The leader gets "Nana's Pet": footsteps audible this many times as far. */
  leaderFootstepFactor: 2,
} as const;

export const GRANDMA = {
  walkSpeed: 2.2,
  caneRange: 1.8,
  caneImpulse: 6,
  caneCooldown: 3,
  summonCooldown: 30,
  /** Cousins summoned must come within this radius... */
  summonRadius: 4,
  /** ...within this many seconds or Grandma is told who ignored her. */
  summonGrace: 8,
  /** Grandma "finds" an evidence item when it is this close and in her view. */
  findRange: 2.5,
} as const;

/** Ragdoll (floppy) time after a shove, cane whack, or fall. */
export const RAGDOLL_TIME = 1.5;
/** Falling more than this many metres ragdolls you. */
export const FALL_RAGDOLL_HEIGHT = 1.2;

export const HEIRLOOM = {
  /** Count placed per match (out of the map's spawn points). */
  perMatch: 6,
  /** An heirloom breaks when it hits something faster than this. */
  breakSpeed: 4,
  /** Shoving a character into an heirloom's pedestal topples it. */
  topplePushRange: 0.8,
} as const;

/** A crash is a crime scene for this long (for planting evidence and accusations). */
export const CRIME_SCENE = { radius: 3, duration: 20 } as const;

/** Match structure. Visit 1 only in the first playable; full match is optional. */
export type VisitId = 'tea' | 'dinner' | 'storm';
export const VISITS: Record<VisitId, { name: string; duration: number }> = {
  tea: { name: 'Afternoon Tea', duration: 180 },
  dinner: { name: 'Family Dinner', duration: 300 },
  storm: { name: 'The Storm', duration: 240 },
};
export const SLICE_VISITS: VisitId[] = ['tea'];
export const FULL_VISITS: VisitId[] = ['tea', 'dinner', 'storm'];
/** Long enough to read the role card's goal line and the key list (playability review P3). */
export const ROLE_REVEAL_TIME = 12;
export const INTERMISSION_TIME = 20;
export const READING_TIME = 20;
/**
 * Family Dinner (GDD: "everyone has to stay near the table; sabotage happens
 * under it and on bathroom trips"). Nana notices an empty chair: whoever is
 * away from the table too long is pointed out to her (never a will change).
 * Each map has its own table and door (MapDef.dinner).
 */
export const DINNER = {
  /** Further than this from the table's edge counts as away from it (m)... */
  away: 2.4,
  /** ...and after this long away, Nana notices the empty chair (s). */
  notice: 8,
  /** "Excuse me, Nana": once a visit, pressing E by the kitchen door buys this long away unnoticed (s). */
  excuse: 25,
  /** How close to the map's dinner door counts as "at the door" (m). */
  doorRange: 2,
} as const;

/** What Nana Saw at the reading: each replay's title card and the pause after it (s). */
export const REPLAY = { title: 1.6, gap: 1.0 } as const;
export const VOTE_TIME = 20;
/** Time to read Nana's diary and the front page out loud to each other. Over sooner once every player has seen enough. */
export const RESULTS_TIME = 55;

/**
 * The Storm: the power is out. Grandma carries a candle (she can identify
 * someone within candleClear m and make out shapes to candleDim m); lightning
 * lights the whole house like daylight for a moment.
 */
/**
 * The Storm. Lightning every `lightningEvery` ± `lightningJitter` s lights the
 * house for `flashDuration`; its thunder follows `thunderDelay` s later (min,
 * max) and for `thunderDuration` s Grandma hears nothing at all: no crash, no
 * voice, no footsteps. A vase timed to the thunder is a vase she never heard.
 */
export const STORM = {
  lightningEvery: 10, lightningJitter: 2, flashDuration: 0.8, candleClear: 2, candleDim: 3.5,
  thunderDelay: [0.5, 1.3] as readonly [number, number], thunderDuration: 1.6,
} as const;

/**
 * The tannoy (maps with one): within `range` m of it, E takes the microphone
 * for `window` s; your next line goes out to the whole building. Then it is
 * yours again after `cooldown` s.
 */
export const TANNOY = { range: 1.6, window: 10, cooldown: 25 } as const;

/**
 * Early Burial (maps with open coffins): a cousin knocked flying onto one is
 * shut in for `buried` s, then climbs out beside it. They may knock (E) every
 * `knockGap` s; anyone within `knockRange` m hears it.
 */
export const COFFIN = { buried: 6, knockGap: 0.6, knockRange: 12 } as const;

/**
 * The dumbwaiter (the manor): whoever is knocked into a hatch rides it for
 * `ride` s (they may ring its bell, E, every `ringGap` s; anyone within
 * `ringRange` m hears), then is tipped out covered in gravy for `gravy` s,
 * leaving brown footprints as the ashes leave grey ones, `stride` m apart. One
 * passenger at a time.
 */
export const DUMBWAITER = { ride: 5, ringGap: 0.6, ringRange: 12, gravy: 25, stride: 0.6 } as const;

/**
 * Grandma plays dead (once a visit, G): she drops where she stands for up to
 * `max` s (she can get up after `minDown`), peeking through her lashes: all
 * round her, everything within `peek` m (`peekDark` by candlelight) is sharp,
 * nothing beyond. Whoever dances on her grave, or mourns her, is noted.
 */
export const PLAY_DEAD = { max: 12, minDown: 1.5, peek: 5, peekDark: 2.5 } as const;

/**
 * Our Little Secret: Nana, finger to her lips, tells a cousin within `range` m
 * that it is all going to them. Only they get the words; anybody looking sees
 * the whisper. She may tell as many of them as she likes.
 */
export const SECRET = { range: 2.5 } as const;

/**
 * Grandpa's ashes. The urn, broken, leaves a pile `pileRadius` m across; whoever
 * walks (or is shoved) through it leaves `prints` grey footprints, one every
 * `stride` m. Cousins see every print; Grandma only the ones she has laid eyes on.
 * New prints go out every `sendEvery` s; at most `maxPrints` a visit (the oldest go).
 */
export const ASH = { pileRadius: 0.75, prints: 16, stride: 0.6, sendEvery: 0.25, maxPrints: 240 } as const;

/** Wishes (errands). One active at a time, a new one when it is fulfilled or expires. */
export const WISH = { duration: 45, deliverRange: 1.6, gapMin: 4, gapMax: 10 } as const;

/**
 * Disconnects. A cousin who drops sleeps where they stood and may rejoin for
 * `cousinRejoin` s. Only after `cousinGrace` s asleep do they count as gone
 * for the "too few cousins awake: read the will" rule, so a page reload or a
 * network blip never ends the match.
 */
export const DISCONNECT = { cousinRejoin: 90, cousinGrace: 20, grandmaLieDown: 15 } as const;

/** Moments (auto-tagged for replays, achievements, Steam Timeline later). */
export const MOMENT = {
  /** Love You, Nana: compliment, then a shove within this many seconds while unseen. */
  loveYouNanaWindow: 5,
} as const;

/** Sabotage points per act, for Grandma's score (server-logged, never shown in-match). */
export const SABOTAGE_POINTS = {
  shove: 1,
  break: 1,
  breakFavourite: 2,
  plant: 2,
  steal: 1,
  knockSpectacles: 1,
} as const;

/** Cousin identities: colour band + signature item. Order = join order. */
export const COUSINS = [
  { key: 'trophy', item: 'Trophy', color: '#e0b100' },
  { key: 'phone', item: 'Phone', color: '#d23c3c' },
  { key: 'sneakers', item: 'Sneakers', color: '#2f80ed' },
  { key: 'briefcase', item: 'Briefcase', color: '#27ae60' },
  { key: 'jacket', item: 'Leather jacket', color: '#8e44ad' },
  { key: 'ring', item: 'Wedding ring', color: '#e67e22' },
  { key: 'trowel', item: 'Trowel', color: '#16a085' },
  { key: 'scarf', item: 'Scarf', color: '#e84393' },
] as const;
export type ItemKey = (typeof COUSINS)[number]['key'];

/** Grandma's secret preference cards (2 drawn per match, only she sees them). */
export const PREFERENCE_CARDS = [
  'Hates whistling',
  'Loves Mittens more than her family',
  'Cannot abide a liar who repeats himself',
  'Thinks anyone who runs indoors is up to something',
  'Adores a cousin who brings tea unasked',
  'Suspects whoever is closest to a crash',
  'Remembers every broken vase',
  'Has a soft spot for the quiet one',
  'Distrusts phones at the table',
  'Never forgives a shove on the stairs',
] as const;

/**
 * What Grandma hears when a cousin's quick-chat line reaches her muffled
 * (2-6 m): a plausible mishearing, picked per line. Same order as QUICKCHAT.cousin.
 */
export const MISHEARD: readonly (readonly string[])[] = [
  ['Shove you, Nana?', 'Glove shoe, banana!', 'Love stew, Nana?'],
  ['It was HYMN!', 'Is it ham?', 'It was tin?'],
  ["I'll pinch your pills!", "I'll stretch your bills!", 'Aisle, fetch the hills!'],
  ['Was it me?', "Wasn't tea!", 'Was then he!'],
  ['You look lumpy today, Nana.', 'Ooh, look, lovely tray, Nana.', 'You cook lovely toast, Nana.'],
  ["Nana, look, I'm a bear!", 'Banana, cook over there!', 'Nana, hook over chair!'],
  ['Starry!', 'Saury?', 'Sari!'],
  ['Kelp!', 'Yelp!', 'Help?'],
];

/** Quick-chat wheel lines (8 per role). Passed through Grandma's hearing like speech. */
export const QUICKCHAT = {
  cousin: [
    'Love you, Nana!',
    'It was HIM!',
    "I'll fetch your pills!",
    'Wasn\'t me!',
    'You look lovely today, Nana.',
    'Nana, look over there!',
    'Sorry!',
    'Help!',
  ],
  grandma: [
    'Speak up!',
    'WHO BROKE THAT?',
    'Come here, dear.',
    'I saw that!',
    'Liar!',
    'Good child.',
    'Where are my pills?',
    'Out of my sight!',
  ],
} as const;

/**
 * Bots (server/bots.ts): how often bot cousins misbehave, their manners around
 * Nana, and how the bot Grandma reacts. Times are for real visits (Afternoon
 * Tea and longer); shorter test visits compress them in proportion.
 */
export const BOTS = {
  /** A bot cousin waits this long (random in between) after each act of sabotage. */
  sabotageGapMin: 20,
  sabotageGapMax: 30,
  /** No sabotage in a visit's opening: this many seconds, or this fraction of a short visit. */
  openingMax: 20,
  openingFrac: 0.15,
  /** The bots' first acts are spread over this long after the opening. */
  openingStagger: 10,
  /** Visits shorter than this compress the bots' timers in proportion, but never below paceFloor. */
  paceVisit: 180,
  paceFloor: 0.25,
  /** No bot picks on the same human again within this long. */
  humanCooldown: 30,
  /** While a human is in their first visit, a bot choosing a victim considers them only this often. */
  newHumanChance: 0.15,
  /** A bot tattles at most once in this long... */
  tattleGap: 30,
  /** ...and compliments Nana at most once in this long (up to half as long again). */
  complimentGap: 15,
  /** A bot free to misbehave follows its compliment with a shove behind her back ("Love You, Nana") this often, times its mischief. */
  loveYouNana: 0.6,
  /** About one plan in six is careless: the bot does not check whether Nana can see it. */
  carelessChance: 1 / 6,
  /** House-wide: bots set out to break at most this many heirlooms a visit, this many seconds apart. */
  breaksPerVisit: 2,
  breakGap: 35,
  /** Bots leave a victim alone while they stand this close to Nana. */
  victimClearOfNana: 2.5,
  /** A bot looking for its stolen item spots it in someone's hands this far away, lying on the floor only this close. */
  spotCarried: 12,
  spotLying: 5,
  /** Once a bot notices its item is gone, the chance it goes looking each time it picks something to do. */
  retrieveChance: 0.35,
  /** Bots do not plant evidence with less than this many seconds of the visit left (Nana would never find it). */
  plantMinLeft: 12,
  /** Evidence left beside Nana goes at least this far round from her facing (radians): out of her view cone... */
  plantBesideMin: 1.75,
  /** ...planted from about this far from her (up to 0.3 m more): outside her sharp sight, within her find range once dropped. */
  plantBesideDist: 2.4,
  /** A careful framer carrying stolen goods keeps this far off while Nana is facing its way (circling to her flank)... */
  holdBack: 7,
  /** ...and if she will not look away for this long, leaves it somewhere else. */
  holdBackPatience: 10,
  /** Nana's personal space: bots never come closer. */
  personalSpace: 1.2,
  /**
   * ...except at Family Dinner, where she sits at the head of the table and
   * everyone is at her elbow: bots squeeze past her this close (just clear of
   * her chair), or they could never get round the table or back from the door.
   */
  dinnerPersonalSpace: 0.8,
  /** Family Dinner: a bot's one unexcused wander from the table lasts at most this long (s). */
  dinnerWander: 15,
  /** Compliments are paid from between these distances (she hears clearly within SENSES.clear). */
  complimentMin: 1.3,
  complimentMax: 1.6,
  /** Wishes are handed over from about this far (WISH.deliverRange is the limit). */
  deliverAt: 1.4,
  /**
   * House tricks (server/housetricks.ts): shoving a relative into an open
   * coffin, overboard or through Grandpa's ashes, throwing Mittens at an
   * heirloom, and the tannoy. They count as sabotage like any other act (same
   * gaps, same manners about being seen); these keep them a treat.
   */
  tricks: {
    /** A bot free to misbehave looks round for somebody well placed this often (s), and goes for it with this chance times its mischief. */
    lookEvery: 0.8,
    disposeChance: 0.5,
    /** Only somebody this close (m), and it gives up on them after this long (s). */
    disposeRange: 9,
    disposePatience: 16,
    /** Having decided to do somebody down, how often it takes the chance when there is one, or follows somebody about near one (within stalkRange m of it, for stalkFor s). */
    keenPlaced: 0.8,
    keenStalk: 0.5,
    stalkRange: 8,
    stalkFor: 12,
    /** Somebody who wanders out of line is followed about for this long (s), in case. */
    disposeLinger: 3.5,
    /** Wandering near a dumbwaiter's hatch (within this many m), a bot goes and looks in it this often. */
    peek: 0.3,
    peekRange: 12,
    /** House-wide, this long between disposals (s) (they are news; six in a visit are a queue). */
    disposeGap: 32,
    /** With Mittens about and a clear shot: how often a bot uses her instead of its hands, or (each look round) just because; and how far it will go for her (m). */
    catInstead: 0.5,
    catIdle: 0.08,
    catRange: 9,
    /** Tannoy announcements, house-wide: at least this long apart (s), up to as much again; and how far a bot will walk to make one (m). */
    tannoyGap: 45,
    tannoyRange: 16,
    /** The bot Grandma makes this much of being told a name by the ceiling, and Tuts them this often. */
    tannoySuspicion: 0.5,
    tannoyTut: 0.2,
  },
  /**
   * Our Little Secret. A bot Nana makes a promise in this many of her visits; a
   * bot cousin who has been promised it all is good for `loyal` s, and one who
   * sees the whisper go to somebody else (within `sees` m) holds it against them.
   */
  secret: { chance: 0.75, loyal: 40, sees: 9 },
  /** The bot Grandma: chances she reacts to what she perceives. */
  grandma: {
    blessWish: 0.9,
    blessCompliment: 0.7,
    /** She thanks the same flatterer at most once in this long. */
    complimentMemory: 15,
    /** Tut someone she saw misbehave (or saw carrying what then broke or turned up planted). */
    tutSeen: 0.85,
    tutTattle: 0.25,
    tutNearCrash: 0.4,
    tutNearShove: 0.15,
    /** Tut someone she sees carrying another cousin's signature item. */
    tutThief: 0.3,
    /** Somebody she can identify comes past dripping gravy: that much more suspicious, and a Tut this often. One chance a dunking, and only on a hunch's budget. */
    gravySuspicion: 0.8,
    tutGravy: 0.4,
    /**
     * Whose signature item someone is carrying: each glance, up close (sharp sight) she notices
     * this often; through the blur only when looking right at them (within noticeCone degrees),
     * and this seldom...
     */
    noticeItemSharp: 0.7,
    noticeCone: 30,
    noticeItemSoft: 0.2,
    /** ...and remembers who had it for this long. */
    itemMemory: 15,
    /** Blame the owner of planted evidence she finds, when she has no better suspect. */
    accuseFound: 0.82,
    /** Walk over to look at a crash she heard. */
    investigate: 0.85,
    /**
     * Quick edits she keeps in hand: none for what she saw or found herself,
     * this many for fair grounds (an errand, a thief caught carrying), more for a hunch or a compliment.
     */
    keepInHand: { fair: 1, weak: 2 },
    /** ...and points of the visit's budget she keeps back for what she sees or finds herself. */
    budgetReserve: { fair: 15, weak: 25 },
  },
} as const;
