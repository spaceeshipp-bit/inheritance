# Build plan — handoff to finish the first playable

Read this first, then `docs/ARCHITECTURE.md` (the build spec) and `docs/GDD.md` (the design).
This file says where the build stands, what is left, in what order, and the bar each
piece has to clear. Update the "Status" section as you go; it is the project's memory.

## Resume here (2026-12-25)

**Paused by the owner on 2026-12-25, in the middle of the new graphics.** Everything is committed; nothing is running.
To pick it up:

1. `npm install`, then `npm run typecheck && npm test && npm run build` (633 tests passed at the pause).
2. See where it stands: `npm run dev`, then open the address it gives with `?look=cast` added. Or watch
   `art/gameplay-2026-12-25.mp4`. `art/README.md` lists the originals.
3. **Next job: the schemer (green, briefcase) in the game.** His light model and movements are made and waiting in
   `art/cousins/`; the owner has seen the model.
   a. Faces: photograph his head straight on, unlit, have Higgsfield change only the expression (the seven in `FACES`,
      `cast/poses.ts`), and put them on one sheet like `nana-faces.webp` (`docs/CAST.md`, step 5).
   b. Move `schemer.glb`, `schemer-moves.bin` and the faces to `client/src/render/cast/` and load them in `loadCast`.
   c. `cast/body.ts`: a second `CastKind` with its own `DEFS`, no cane or glasses. `STRIDE` is Nana's own (his walk
      goes 1.94 model units a round, his run 4.02, backwards 5.13); add `run` and `sneak` to the mix, which has only
      `stand`, `walk`, `back` and dances today; `pose()` always calls `nanaPose`, so let each kind have its own.
   d. `cast/poses.ts`: a `cousinPose` for all eight cousins: the eight gestures and six dances in `shared/emotes.ts`,
      and holding, throwing, planting, shoving.
   e. `characters.ts`: `modelled` and `buildCast` know only Nana. His band and sash carry his colour and pattern in
      play today, and his briefcase is on his back and can be stolen: keep both readable.
   f. Secrecy (`docs/SECRECY.md`): where Grandma is only shown a shape, all cousins must still share one outline.
   g. Check the low graphics setting, falls, gravy, ash, the reading, and the other maps. Then film the same scene
      again to compare: `npx tsx tests/e2e/gamefilm.ts <folder> --from 0 --to 30` (split it with `--from`/`--to` and
      run four at once; the takes match), join with ffmpeg at 24 frames a second, and show the owner.
4. Then the other seven the same way, one at a time. Only their fronts are drawn (`art/cousins/`); each needs a back
   and a side first. The weeper's round glasses were left out on purpose and need drawing alone, like Nana's.
5. Then the heirlooms, the cat and the lamp, the other rooms of the manor, and the other three maps.

Known flaws in the new look: the camera comes too close behind you with your back to a wall (seen in the teapot
throw); slight patches under Nana's arms; gravy barely covers her hair; how fast it runs on a real graphics card is
unknown (the hall was about 2 million triangles a frame at high; `?gfx=low` turns the staging off).

The owner's wishes: the game itself should look like `art/concept/`; natural movement; exactly five gestures for
Nana; graphics made with Higgsfield and Hyper3D, not sculpted in code; show pictures or film of the real game.
Both accounts are shared with the owner's other projects: report only what this game spends. Hyper3D is used through
its command line (`npm install --global @hyper3d/cli`, and the owner approves the sign-in); never keep a key here.

- Everything is on `main`, now with hosting, invitations and the manor's dumbwaiter (Status, below).
- Next, when the owner is ready:
  - Testing: a real playtest with friends on all four maps (nobody but bots and test scripts has
    played it yet). `docs/PLAYTEST.md` is the host's page: `npm run share` or Render, what to tell
    friends, a 75-minute evening, what to ask. Neither way of hosting has been tried for real.
  - Graphics: **the new cast** (owner's go-ahead 2026-12-25: make it with Higgsfield and Hyper3D, rig it and
    put it in the game). `docs/CAST.md` has the recipe, the ids and the costs. Seen with `?look=cast` until
    the owner approves it for everyone; the normal look is unchanged. Nana and the manor's front hall are
    done (the owner asked for the game itself to look like the concept pictures); next the eight cousins, one at a
    time, then heirlooms and the other rooms.
    - The owner loved the drawing Nana was made from. They dislike graphics sculpted in code: the claymation
      sample (`?look=clay`, `client/src/render/clay/`) goes no further. Remove it if they ask.
    - Staying in the browser rather than moving to Godot: friends join from a link. The models would carry over.
- The look book (maps, eight path-traced renders, gestures, four art directions, asset sources) is a
  private Claude artifact: https://claude.ai/artifact/3ycngUjbZvn1eEdQHQWiWt. The owner's verdict:
  a good base, with the graphics level-up to come later, so lightmap baking is paused
  (`tools/render/` has the pipeline; `client/public/lightmaps/index.json` lists no bakes yet).

## Status (2026-12-25)

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `npm run typecheck` | passes |
| Unit and rule tests | `npm test` | 633 pass in 59 files |
| Build | `npm run build` | passes |
| E2E | `npm run e2e` | all 9 suites pass (match 81, voice 65, invite 58, controls 59, dumbwaiter 19, fullmatch 17, turn 16, reconnect 16, lobby-voice) |
| CI | GitHub Actions | typecheck, build and unit tests on every push; e2e on pull requests and on demand |

Done since 2026-12-22:

- **The dumbwaiter** (the manor): shove a cousin into a hatch and they ride down in the dark and come
  out in the scullery covered in gravy (section 5a; dumbwaiter.test.ts, e2e `dumbwaiter`).
- **Invitations:** a friend who opens a link gets a card, not the title screen; no name stays in the
  address bar; the lobby says who arrived and whether the link reaches beyond this computer
  (`client/src/invite.ts`, e2e `invite`). A host who reloads gets the room back.
- **Hosting:** `render.yaml`, `npm run share` (a Cloudflare quick tunnel), a clean stop that tells
  players, compressed files, and compressed snapshots (a full room sends about 50 kB/s, was 630;
  `scripts/measure-server.mjs`).

Known and left: a link to a room that has closed opens a new empty room under that code (the lobby
says so); Nana does not hear the live voice of somebody inside the dumbwaiter (typed lines reach her).

Done from the 2026-11-23 save point to 2026-12-22:

- **Bots and paths:** a body touching furniture had no line of sight, so its path went straight through
  walls; one manor waypoint was inside a pedestal and two were cut off. Fixed in `server/nav.ts` and
  `shared/maps/manor.ts` (nav.test.ts covers all four maps).
- **The match e2e** steers in the page, frame by frame, and no longer retries walks, shoves or steals.
- **Every keyboard and mouse control can be remapped** (Settings > Change the keys). Sentences name a
  control with `key('...')`, never a letter (docs/ARCHITECTURE.md, "Naming keys"). Controller prompts
  are drawn by button position; controller buttons are fixed.
- **Voice relay (TURN)** with short-lived credentials and a relay-only mode (README; `server/turn.ts`).
- **Nana's Diary and the front page** end every match, and the page saves as a PNG (`shared/story/*`,
  `client/src/hud/paper/*`). Results last 55 s, or until everybody has seen enough.
- **Our Little Secret:** Nana can privately promise the lot to one cousin at a time (secret.test.ts).
- **Bots use the house:** coffins, the ship's rail, the tannoy, Mittens, Grandpa's ashes
  (`server/housetricks.ts`).

## Status at the save point (2026-11-23)

Everything below was run in this container on this date. The browser suites must run on an
otherwise idle machine: software WebGL makes them sensitive to load.

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `npm run typecheck` | passes |
| Unit and rule tests | `npm test` | 390 pass in 45 files (rules, perception and secrecy, will, inputs and prediction, netcode limits, bots, HUD logic, metrics, replays, reasons, Dinner, maps, emotes, lightmaps, the review fixes, a real server) |
| Build | `npm run build` | passes |
| E2E | `npm run e2e` | all 9 suites pass (match 81, voice 65, invite 58, controls 59, dumbwaiter 19, fullmatch 17, turn 16, reconnect 16, lobby-voice) |
| CI | GitHub Actions | typecheck, build and unit tests on every push; e2e on pull requests and on demand |

Done since 2026-11-11 (each with tests; see `git log`):

- **Four maps**, picked by the host in the lobby (or "Surprise me"): Harrowgate Manor redesigned as a
  ten-room mansion (library stacks, drawing room and conservatory, a dining room laid for the wake,
  study, billiard room, scullery, portrait gallery), Sunny Pines Care Home, Pettigrew & Sons Funeral
  Parlour, and The Golden Years (a cruise ship: a shove through the Lifeboat 4 gate sends a cousin
  overboard). Maps live in `shared/maps/*` (MapDef) and `client/src/render/maps/*`; every map must pass
  `tests/unit/maps.test.ts` (spawns, heirlooms, the dinner table, bot paths, a bots-only full match).
- **Gestures and dances** (Z and X): eight gestures and six dances for cousins, five and three for Nana (the owner wants few, each unique), each a
  spring-driven pose with props and a synthesised sound. Sweet ones she sees count as flattery; rude
  ones are logged; unseen rudeness aimed at her is "Behind Her Back" (replayed at the reading), seen up
  close is "The Cheek of It". Bots use them. `shared/emotes.ts`.
- **The curtain call:** after the reading the family lines up and reacts (the heir shimmies, the
  disinherited weep, Nana dances Still Alive!).
- **Two reviews** (server/rules, client/UX): 32 of 33 findings fixed with tests, the take-over
  reworked; the 33rd (decodable mishearings) is accepted and documented in SECRECY.md.
- **Graphics:** a look-dev page (`/lookdev.html`) renders the real scene in candidate styles; scenes
  export to Blender for path-traced renders (`tools/render/`); a baked-lighting pipeline lays out
  lightmap atlases in the game and bakes them in Blender (`client/src/render/lightmap.ts`,
  `tools/render/bake_lightmap.py`). Final art direction still waits for the owner's approval.

### Earlier (2026-11-11)

Everything below was run in this container on this date. The browser suites were run on an
otherwise idle machine: software WebGL makes them sensitive to load, and an earlier run alongside
other browser work failed for that reason alone.

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `npm run typecheck` | passes |
| Unit and rule tests | `npm test` | 264 pass in 30 files (rules, perception and secrecy, will, inputs and prediction, netcode limits, bots, HUD logic, metrics, replays, reasons, Dinner, a real server) |
| Build | `npm run build` | passes; game code 202 kB (72 kB gzipped), three.js its own 497 kB chunk |
| E2E | `npm run e2e` | all 9 suites pass (match 81, voice 65, invite 58, controls 59, dumbwaiter 19, fullmatch 17, turn 16, reconnect 16, lobby-voice) |
| CI | GitHub Actions | typecheck, build and unit tests green on every push; e2e on pull requests and on demand |

Done since the handoff (each with tests; see `git log` and `docs/reviews/2026-11-11.md`):

- **Reviews:** every high and medium finding is fixed with a test, and all but two lows (S21 needs a
  TURN relay and is documented; P15, the Dinner table rule, is below).
- **Secrecy:** Grandma's snapshot is built from her senses; speech, shoves and crashes reach her only
  as she perceived them; voice is shaped by each speaker for each listener (measured on real audio:
  silence reaches her client at 12 m). Audit in `docs/SECRECY.md`.
- **Netcode:** inputs queue by seq and count once, late ones are guessed and replayed; GDD Gate 3
  measured: at 150 and 300 ms round trip with 2% loss the largest correction in 90 s of play is
  1 mm (`prediction.test.ts`). `?netsim=` and `INHERITANCE_NETSIM` simulate a bad link.
- **Hardening:** flood and size limits, per-address caps, hello timeout, abandoned matches stop,
  one tab per seat, a "match in progress" lobby with the live will for latecomers.
- **Bots:** ~4 incidents per bot per visit (was ~15), mostly unseen, a bot Grandma with only her own
  senses; framing accuracy over 50 seeded matches 43% (GDD target 30-50%). Bots go easy on players
  new to the room.
- **Playability:** onboarding (role goals, coach tips, controls chip), ranked prompts, shove and smash
  feedback, the paced reading, settings (quality, sensitivity, volumes, push-to-talk key, reduced
  motion, captions, colour-band patterns), a boot splash with a no-WebGL message.
- **Playtest metrics:** one anonymous JSON line per match (framing accuracy, leader-flip, moments...)
  and per survey answer, in `data/playtests.jsonl`.
- **What Nana Saw:** the server records around every act of sabotage; the reading ends with the best
  moments replayed split-screen, her blurred view above the truth, with what was said beside what she
  heard.
- **Nana's reasons in the margin:** at the reading her biggest decisions carry her reason and the
  truth ("She tutted: found Barnaby's phone where it shouldn't be. Really: Agatha planted it there.").
- **Family Dinner** round the kitchen table: Nana is told who leaves it; one "excuse me" a visit.
- **Survey:** three one-click questions on the results screen, recorded anonymously.
- **Docs:** README (run, play with friends, controls, deviations), SECRECY, STEAM (the path to Steam,
  researched with sources).

### Last e2e run

`npm run e2e` on an idle machine (each suite in real Chromium, software WebGL):

| Suite | What it plays | Result |
| --- | --- | --- |
| match | a whole match in two browsers: walk, compliment, chat, tattle, Bless/Tut, hearing aid, spectacles, summon, parchment, cane, throw, shove, steal, plant, find, frame, reading, vote, results | 76/76 before the manor redesign; since it, 70-71 of 72-79 on an idle machine (2026-11-23): the scripted walks through the redesigned hall (to an heirloom, to a bot, to Nana to plant) miss their targets and different steps fail from run to run. Fix next: walk the nav graph's path and set the scene up in open floor. |
| fullmatch | Tea, Dinner and the Storm with lively bots: budgets reset, the Storm dark with lightning, reading, results, lobby | 17/17 (re-run 2026-11-23 with thunder, ashes, playing dead, coffins and the Cat-apult in: 17/17) |
| reconnect | a cousin reloads mid-visit and walks on; Grandma's tab closes, a cousin takes over with J | 16/16 |
| voice | the voice mesh and hearing rules on real audio (4 pages, fake mics) | 65/65 |
| lobby-voice | three players in one real lobby | pass |

### Still to do, in order

1. A real playtest with friends on all four maps: whether the jokes land, whether 55 s of results is
   right, and which house is dull (the manor sees the fewest shoves between bots).
2. Never tried for real: a physical controller (only a simulated one), a relay across the internet or
   over `turns:`, a real non-QWERTY keyboard, Safari and Firefox, a screen reader.
3. Controller buttons cannot be remapped. `npm audit` still lists vitest 3 (tests only): the fix is vitest 4.
4. The art track (the owner, 2026-11-23: today's look is a good base; the graphics level-up comes
   later; lightmap baking is paused until then): the owner chooses a direction; then one finished
   sample in the game for approval; then every map's lightmap (`tools/render/bake_lightmap.py`) and
   modelled characters and props (CC0 sources and licences are in the look book), keeping the
   spring-driven ragdolls and gestures.

## Decisions from the owner

- **Final graphics need the owner's approval.** Grey-box and stand-in art (CC0 packs
  such as Quaternius, Poly Haven, ambientCG; licences checked and listed in an
  attributions file) are fine for building and playtesting. Before any final art
  direction, character style, environment kit or animation set is locked in,
  present options (screenshots or short clips) and get an explicit yes.
- Art track order (agreed 2026-11-11): finish and verify the current build work
  first; then the code side of animation (skeleton-based characters with the
  primitive models as fallback, an asset pipeline, browser-side physics
  ragdolls); stand-in art for the Gate 1 playtest; the final style only after
  Gate 1 and the owner's approval.

## How to work

- **Commit after every milestone** with a clear message. The last session lost nothing only by
  luck. Never leave more than an hour of work uncommitted.
- **Run everything you claim.** Every milestone ends with: typecheck, `npm test`, `npx vite build`,
  the e2e suites, and looking at fresh screenshots (Read the PNGs). Paste real results in Status.
  If something fails, say so; do not skip, loosen or delete a test to get green.
- **Tests come with the change.** Every bug fix gets a test that fails without it. Every rule in
  the GDD's "Core rules" has at least one unit test naming the rule.
- **The GDD is the judge.** Where code and `docs/GDD.md` disagree, the GDD wins unless you record
  a reasoned deviation in the README's "Known deviations". `shared/constants.ts` is the only
  place numbers live.
- **Grandma's ignorance is the game.** Before sending anything to Grandma's client, ask: would
  she know this from her own eyes and ears? If not, it does not go on the wire. Same for cousins
  and her preference cards, the Favourite heirloom and the sabotage tally.
- **No corner-cutting patterns:** no `any` to silence types, no `// @ts-ignore`, no swallowed
  errors, no `setTimeout` to paper over races, no tests that assert only "does not throw".
- **Subagents:** use them for independent work (reviews by lens, parallel features in disjoint
  folders). Give each the files to read, the area it owns, and how to verify. Verify their claims
  yourself before recording them here.
- Ports: random 40000–49999 for anything you start; kill it after. Never leave processes running.
- Do not touch `/home/user/alien-empire`; that is a different project.

## Work remaining, in order

The original handoff plan, kept as written. What is done and what is left is tracked in Status above.

### 1. Integration (finish what the workflow never ran)

- `tests/e2e/run.mjs` (`npm run e2e`): build, start the real server (`INHERITANCE_FAST=1`, free
  port), page A = Grandma, page B = cousin, bots fill. Drive **real inputs**: the cousin walks to
  Grandma, compliments on the wheel, grabs and throws an heirloom, shoves a bot, steals and plants
  an item; Grandma Blesses and Tuts, opens the Tab parchment and drags a share, uses hearing aid,
  spectacles, cane, summon. Assert: no console/page errors, phases reach results and return to
  lobby, shares sum to 100 in every snapshot, the A–B voice connection is `connected`
  (`window.__voiceDebug`), Grandma's client never received a `moment` she should not have.
  Save screenshots and look at them.
- A second e2e for the full match (`fullMatch: true`): Tea → Dinner → Storm, lightning seen.
- A reconnect e2e: cousin page reloads mid-visit and gets its character back; Grandma page closes
  and a willing human takes over within 15 s.
- Fold `tests/e2e/lobby-voice.ts` and `tests/e2e/voice/run.mjs` into `npm run e2e` (or `e2e:all`).

### 2. Three independent reviews, then fix everything real

Run these as separate reviewers who do not see each other's findings; each must reproduce or
quote code for every finding. Then fix high and medium, and cheap lows.

- **Rules vs GDD**, rule by rule: sense bands and every use of them; the will (only Grandma edits,
  5-point quick steps, quick Tut never reaches 0, parchment can, 60/visit, 20 per 30 s, Favourite
  free Tut, Big Cut per parchment opening); framing (own item always on you, steal then plant,
  crime scenes); accusation window; wishes give no automatic share; scoring; disconnect rules;
  nobody forced to be Grandma; push-Grandma off by default.
- **Bugs, netcode, security**: hostile WebSocket clients (wrong role, wrong phase, NaN, huge
  payloads, floods), room/timer leaks when rooms empty, host leaving, rejoin edge cases, physics
  tunnelling or leaving the map, voice connection leaks, and a full audit of **every** server →
  client message for information Grandma or cousins should not have (snapshots included: does
  Grandma's snapshot carry cousins who are behind her or out of range? It should not carry more
  than she could perceive, or at minimum must not carry `holding`, `plant`, `charge` for them).
- **Playability**: play a whole match as each role against bots through Playwright at 1280×720
  and 1280×800, reading many screenshots. Can a new player tell what to do in the first 30 s?

### 3. Known issues to resolve (from the build reports)

- **Bots are too rowdy:** about 25 shoves a minute with 7 bot cousins, and all 6 heirlooms usually
  break inside one 3-minute visit. Tune so a visit has a few memorable crimes, not constant noise;
  bots should mostly sabotage when Grandma cannot see them, and sometimes get caught.
- **Bot Grandma framing accuracy** swings 0–50% between matches. The GDD target for humans is
  30–50%; make the bot plausible and stable across 50 seeded matches (write that as a test).
- **Input handling:** the server applies only the latest input per tick. Queue inputs by `seq`
  (bounded) so prediction reconciles cleanly under jitter.
- **Prediction:** `client/src/predict.ts` exists; prove it. Add a network simulator (delay, jitter,
  loss; a dev URL flag and a server env var) and test at 150 ms and 2% loss, the GDD's Gate 3.
  Shoves must still feel immediate: play the wind-up locally at once.
- `shove` events now carry `by: ''` for an unseen shove on Grandma's client; make sure no HUD
  path prints an empty name (`pushGrandma` case).
- Players who join mid-match only see the lobby. Give them Grandma's-eye spectating or a clear
  "match in progress" screen with the live will.
- three.js bundle is one 500 kB+ chunk; split it and add a loading screen.

### 4. Finish the slice properly

- **README.md**: what this is, run locally, play with friends on a LAN and over the internet,
  controls for both roles, what is in and out versus the GDD, known deviations, test commands.
- **docs/STEAM.md**: the path from this web build to Steam (desktop wrapper + Steamworks for
  lobbies, invites, achievements, overlay, Timeline markers; hosting model; what changes versus the
  GDD's Unity plan). Mark every uncertain claim as uncertain and check facts against current docs.
- **Onboarding**: the GDD's 4-minute cousin practice and 3-minute Grandma tutorial, against bots,
  skippable. At minimum a first-match overlay per role and contextual key prompts.
- **Gamepad**: the GDD layout is coded; test it (Playwright can inject a gamepad) and add glyphs.
- **Accessibility**: captions for quick-chat lines, colour-blind-safe signature bands (shape or
  pattern as well as colour), a reduced-motion option for ragdoll camera, remappable keys.
- **Settings**: mouse sensitivity, volumes, push-to-talk key, mic and output device pickers.
- **Playtest metrics** from the GDD, written per match to a JSON line on the server: Grandma
  replay intent (one-click survey on the results screen), framing accuracy, leader-flip rate,
  moments per match.
- **CI**: a GitHub Actions workflow running typecheck, unit tests, build and the e2e suites.

### 5. Make it a game people retell (creative brief)

The slice works; now make each match produce a story. The test for any idea: does it make the
gap between what Grandma perceives and what really happened wider, funnier, or more visible at
the reading? Keep the GDD's hard rules (only Grandma moves the will; no hidden values).

- **"What Nana Saw" at the reading:** the GDD's signature feature. Record 10 Hz snapshots around
  each moment and replay the top three split-screen: her blurred, muffled view above, the truth
  below. This is the trailer and the reason people will clip the game. Highest-value item here.
- **Slapstick quality:** floppier, readable ragdolls; stair tumbles that take every step; the cat
  as a throwable chaos agent that yowls where it lands; heirlooms with distinct breaks (the clock
  chimes as it dies, the urn leaves ash footprints that lead to whoever walked through).
- **Grandma's character:** her view should feel like *being* her — spectacles sliding down, a
  hearing-aid whine, knitting in her lap that she drops when startled, muttered reactions.
  Voice-acted-feeling quick-chat via pitch-shifted synthesis until real audio exists.
- **Evidence that tells lies:** footprints, a dropped signature item, a cousin standing closest to
  the crash. Each should be forgeable, so framing has more than one tool.
- **Sound as information:** Grandma should be able to play half the game by ear — distinct
  footsteps for run/walk/sneak, direction of a crash, the whistle making cousins freeze.
- **The Storm** should be the peak: thunder masking crashes, lightning frames auto-offered for
  pinning, candles cousins can blow out.
- **The reading as theatre:** the lawyer's delivery, a pause before the top share, cousins'
  characters reacting (collapse at 0%, smug dance at the top), then the reveal of who really did
  what next to who Grandma blamed.
- Propose further ideas of your own in this file before building them, with the one-line reason
  each widens that gap; then build the best three.

### 5a. Proposals (2026-11-11), with why each widens the gap

The best three are marked ★ and are next once the core work above is done.

- ★ **What Nana Saw** (the brief's first item): the server keeps 10 Hz frames of every
  character plus what Grandma perceived of each at that instant (band, identified or not, what she
  heard); at the reading the top three moments replay split-screen, her blurred, muffled view above
  the truth. *It shows the gap itself, on screen, at the moment everyone is paying attention.*
- ★ **Nana's reasons in the margin:** each will change records what she had just perceived (a crash
  heard to her left, Barnaby seen holding the vase); the reading prints her reason beside what really
  happened ("Tutted Barnaby: heard a crash near him." / "Clementine threw it."). *Her mistakes become
  readable jokes instead of silent numbers.*
- ★ **The reading as theatre:** the lawyer reads lowest share first with a pause before the top
  share; the cousins' characters react (collapse at 0%, a smug dance at the top); each line then
  reveals who really did what beside who she blamed, ending on the replays. *The reveal lands as a
  scene, not a table.*
- **Thunder masks crashes** in the Storm: during a thunderclap her hearing drops to silent for a
  second, so a vase timed to the thunder is unheard. *Cousins learn to use her senses against her.*
  **Built 2026-11-23:** the server times each thunderclap (0.5–1.3 s after the flash, 1.6 s long);
  no crash she did not see, no voice, no tattle, no footsteps; the Under Cover of Thunder moment;
  bot cousins wait for it; HUD, captions and replays show it (thunder.test.ts).
- **Footsteps she can read:** distinct run, walk and sneak sounds with direction, so she can play
  half the game by ear. *Gives her real evidence that cousins can learn to fool (sneak past).*
- **Forgeable evidence:** ash footprints from the urn lead to whoever walked through; a cousin can
  walk a victim through them. *A second framing tool that she sees with her own eyes.*
  **Built 2026-11-23:** the broken urn leaves a pile; treading in it gives grey shoes and 16 prints
  (one every 0.6 m, alternating feet); cousins see every print, Grandma only those she has looked
  at, nobody is told whose; shoving someone in earns the Grandpa's Ashes moment (ash.test.ts).
- **Slapstick (part, 2026-11-23):** Mittens yowls when thrown and when she lands, knocks any
  heirloom she flies through off its pedestal (the thrower's fault: The Cat-apult), then bolts;
  each heirloom dies in character (the clock chimes, the teapot whistles, the portrait tears,
  the urn goes poof, the bust cracks) for anyone who knows which one it was.
- **The tannoy** (new, 2026-11-23): at the care home's reception desk, E takes the microphone and
  your next line goes out to the whole building; Nana hears every word but knows who only if she
  can see them. Compliments count from anywhere; accusations become anonymous framing (tannoy.test.ts).
- **Mind the Stairs** (new, 2026-11-23): a cousin knocked flying who ends up 2.2 m lower names
  whoever did it: all the way down the stairs, or over the banister (tumble.test.ts).
- **Early Burial** (new, 2026-11-23): the funeral parlour's open coffins (the Deluxe on special,
  and Nana's own) shut on any cousin knocked flying into them for 6 s; they can only knock till
  they climb out. *Each map gets its own way to dispose of a relative* (coffin.test.ts).
- **Playing dead** (new, 2026-11-23): once a visit Grandma drops to the floor and peeks (sharp all
  round to 5 m, nothing beyond); she cannot move or touch the will till she gets up. Rude gestures or
  sabotage she sees meanwhile are Dancing on Her Grave, a compliment Gone Too Soon; bot cousins go to
  weep or dance, the bot Grandma tries it now and then. *The darkest joke in the game, and a trap that
  works because the cousins can never be sure she is not really peeking* (playdead.test.ts).
- **Nana's diary:** after the vote, Grandma's private suspicions (who she watched, who she trusted)
  are shown next to the truth. *Lets her enjoy her own wrongness with everyone else.*
  **Built 2026-12-22**, with a newspaper front page beside it (story.test.ts, evening.test.ts).
- **Our Little Secret** (new, 2026-12-22): Nana, a finger to her lips, tells a cousin beside her that
  it is all going to them; everybody else sees the whisper, never the words. *For once the lie goes the
  other way: she can buy a quiet afternoon or paint a target on a back, and only the front page reveals
  how many sole heirs she made* (secret.test.ts).
- **Room Service** (new, 2026-12-25): the manor's own way to dispose of a relative. A cousin knocked
  into a hatch (hall or dining room) rides five seconds in the dark, able only to ring the bell, and is
  tipped out in the scullery dripping gravy for 25 s, leaving brown footprints. *Nana never sees the
  shove, only the gravy: the victim looks guilty, and the truth waits for the reading.*

## Definition of done for the first playable

- A stranger can open the link, read the README, and get five friends into a match in under five
  minutes; with one friend, bots fill the rest and it is still fun.
- Every check in the Status table plus the new e2e suites passes from a clean clone
  (`npm ci && npm run build && npm test && npm run e2e`), and CI runs them.
- The three reviews have run, every high and medium finding is fixed with a test, and the
  secrecy audit of every message type is written down in `docs/SECRECY.md`.
- The GDD's three gates are measurable in the build: Grandma replay intent, framing accuracy,
  and shoves under 150 ms / 2% loss.
- Pushed to `spaceeshipp-bit/inheritance`, with the Status section here current.
