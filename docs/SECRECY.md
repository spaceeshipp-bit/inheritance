# Secrecy audit: what each player's client is told

Grandma's ignorance is the game. A cousin who can see the sabotage tally, or a
Grandma whose client knows who is behind her, breaks it, and anything a client
receives can be read from the browser console. So the rule is the one in
`docs/BUILD_PLAN.md`: **before anything goes on the wire to a player, ask
whether they would know it from their own eyes and ears.** If not, it is not
sent. This file lists every message the server sends, who gets it and what is
filtered, and the risks that remain. Audited 2026-11-11 against `server/match.ts`,
`server/room.ts` and `client/src/voice/`; tests are named where they pin a rule.

Players in a match are Grandma and the cousins; everybody else in the room
(joined mid-match, replaced, back too late) is a spectator in the lobby.

## Snapshots (`snap`, 20 a second)

| To | Contents | Filtered |
| --- | --- | --- |
| Cousins | Every character (position, facing, state, what they hold, charge, plant progress, whispering), every prop not hidden, the will, the budget left, darkness and lightning | One snapshot is shared by all cousins, except each cousin's own entry: `ack` (how far the server has got with their inputs) goes only to its owner, and while the server is guessing a late player's ticks, that player's own entry shows where they were before the guess (`Match.snapshots`, inputs.test.ts). Items show `planted` (cousins can see an item lying where it should not), never `found`. Heirlooms never show which is the Favourite. The budget left counts Grandma's free Tut like any Tut (`Match.willAvailFor`), so a Tut that costs her nothing never tells them the Favourite broke; her own snapshot shows what she really has left (server-review.test.ts). |
| Grandma | Built from her senses (`grandmaSnapshot`, perception.test.ts) | A character she can neither see nor hear (footsteps by gait, voices to the mumble range) is left out. One she perceives but cannot identify (out of sharp sight, in the dark, behind her) has `holding`, `charge`, `plant` and `whispering` stripped. A prop is included only if she can see it (an item only if she can identify it); a held prop only if she can identify the holder. `planted` shows only once she has found it. Her own cooldowns are hers alone. Line of sight goes through `shared/sight.ts` (walls, the stair underside; railings do not block). |

## Events (`ev`)

| Event | To | Filtered |
| --- | --- | --- |
| `shove` | Cousins: all of it. Grandma: only within earshot (mumble range) | `by` only if she could see the shover, `victim` only if she can identify them, the position rounded to the metre when she did not see it (perception.test.ts). |
| `crash` | Everyone | Grandma gets the heirloom and exact position only if she saw it; otherwise a rough position and no heirloom. She always learns when her Favourite broke (she owns it; it also earns her a free Tut). |
| `bubble` (quick chat, typed chat) | The speaker; cousins within earshot (whisper range when whispering); Grandma by her hearing | Grandma gets what she heard: clear, misheard into a real phrase (quick chat, `MISHEARD`), or scrambled with a per-match secret (typed); nothing when silent. `from` is `''` unless she can see the speaker, then a rough position (perception.test.ts). |
| `tattle` | The tattler, Grandma, cousins within earshot | Only possible within `COUSIN.tattleRange` of her and when she can hear it (a whisper from too far is refused). |
| `will` | Everyone (the will is public) | The free Tut's `reason: 'favourite'` only to Grandma (match.test.ts). The take-over split is a public will change. |
| `will-rejected`, `found`, `summon-ignored` | Grandma only | `found` reveals an item's owner only when she finds it in front of her. |
| `moment` | The cousin who earned it; Grandma only Caught Red-Handed, The Cheek of It, Dancing on Her Grave and Gone Too Soon (she saw or heard it), and Big Cut and Our Little Secret (she did them) | Favourite Broken and Framed are held back to the reading (match.test.ts). No moment text sent mid-match says which heirloom was the Favourite: Caught Red-Handed for breaking it reads "a broken heirloom" (server-review.test.ts). |
| What Grandma misheard (`heard` in the log), a cousin's nap, a take-over (`doze`, `takeover`) | Nobody | Log entries only, for her diary and the paper at the results; she already got the misheard line itself as a `bubble`, and never what was really said (story.test.ts). |
| `quill`, `whistle` | Cousins within `WILL.quillRange` / `HEARING_AID.whistleRange` of her | — |
| `promise` | Only the cousin Grandma whispers to (within `SECRET.range`) | Everybody who can see her sees the gesture in the snapshot (a finger to her lips), and nothing sent to them says what it was about. That she has promised it to more than one is a `moment` of hers alone until the reading (secret.test.ts). |
| `dingdong`; `bubble` with `tannoy` | Everyone | An announcement over the care home's tannoy goes to every cousin by name; Grandma gets every word clearly (nothing under the thunder) but `from` is `''` unless she can see the speaker, with the tannoy's position (tannoy.test.ts). |
| `buried`, `knock` | `buried`: everyone (the lid slams in front of the room); `knock`: cousins within 12 m, Grandma when she can hear it | `buried` is on the cousin's entry in every snapshot (coffin.test.ts). |
| `dumbwaiter`, `delivered` | Every cousin; Grandma only if she saw it, or could hear it (as a voice at half the distance; not under the thunder) | `id` is `''` unless she could identify who it was as the doors shut (or as they came out), and the position is rough if she did not see it (dumbwaiter.test.ts). |
| `ring` | The passenger, cousins within `DUMBWAITER.ringRange`, Grandma when she can hear it | A position (rough unless the hatch is in her view) and nothing else: never who is ringing (dumbwaiter.test.ts). |
| `yowl` | Cousins within 20 m; Grandma when she can hear it (as a voice at half the distance; not under the thunder) | The cat thrown, and landing (catapult.test.ts). |
| `collapse`, `risen` | Everyone | She drops (and gets up) in front of everyone; `dead` is on her entry in every snapshot. While she lies there she sees by `PLAY_DEAD.peek` (sharp all round, nothing beyond), which the cousins' Nana Senses show as "Peeking at you?" (playdead.test.ts). |
| `cane`, `specs-off`, `summon`, `lightning`, `thunder`, `wish`, `wish-done` | Everyone | Public slapstick and public weather; a wish is handed over in front of her. While the thunder rolls (`thunder` in every snapshot) she hears nothing: no `crash` she did not see, no `bubble`, no tattle, nobody she could only hear in her snapshot, and cousins' clients send her no voice (thunder.test.ts). |
| `prints` | Cousins: every new footprint, in ash or in gravy; Grandma: only footprints she has seen (vision band and line of sight) | Position, facing, foot and whether it is gravy, never whose (ash.test.ts, dumbwaiter.test.ts). Grey shoes (`ashy` in a character's snapshot) reach her only on someone she can identify. |
| Riding in the dumbwaiter (`riding`), covered in gravy (`gravy`): both in snapshots | Cousins: on the cousin's entry. Grandma: `gravy` only on someone she can identify; `riding` never | Somebody in the dumbwaiter is left out of her snapshot altogether, with everything on them, and counts as unseen for everything else (who said that, who was near a crime). When she first saw the gravy (`sawGravy`) is in the log only, for the reading (dumbwaiter.test.ts). |
| `toast` | Mostly one player | The broadcasts (a cousin dozed off, Nana's lie-down and return, a take-over, a visit begins, Nana fell over, the will is read) are things everyone sees. |

## Everything else

| Message | To | Notes |
| --- | --- | --- |
| `match` | Each player | Grandma's preference cards only to Grandma. Cousin names and signature items are public. |
| `phase`, `reading`, `results` | Players | The reading and results reveal everything, by design, after the match. |
| Nana's Diary and the newspaper (`diary`, `paper` in `results`) | Every player, the same | Written from the secret log the moment the votes are in, so neither can colour the vote: nothing of either is in `reading` or any earlier message (story.test.ts). The diary's beliefs start only from what she perceived; the truth beside them, and everything in the paper, is the server's. Names and typed lines are cleaned, capped and sent as plain text, and drawn as text (never markup). |
| `lobby` | Everyone in the room | Spectators also get `inProgress`: the phase, its clock and the live will (public facts only; room-limits.test.ts). |
| `ice` | Each player | Only when a voice relay is configured: its address, and credentials of the player's own that run out (a random name, signed; never the secret, never anyone's name) (turn.test.ts). |
| `peers`, `rtc` | Voice groups | While a match runs, its players pair only with each other and spectators only with each other; the signalling relay enforces it (room-limits.test.ts). With `VOICE_RELAY_ONLY=1` every address but the relay's is taken out of `rtc` on the way through, whatever the sender's page does (turn.test.ts). |
| `welcome`, `error`, `pong` | That connection | Rejoin token only to its owner. |

## Voice

Each speaker's own client sends every listener only what that listener may hear
(`client/src/voice/rules.ts` `sendTarget`; voice-rules.test.ts and
`tests/e2e/voice/run.mjs` in real browsers). Grandma's copy of a cousin's voice
is already muffled, mumbled or silent by distance and her hearing aid; whispers
are cut past `VOICE.whisperRange` for everyone; a cousin's copy is cut past
`VOICE.cousinRange` plus 1 m. So no client receives more than its player may
hear, and mouth flaps and speaking icons, which use the received level, show
only that. Each speaker can only reveal more of themselves, never of others.

## Residual risks (accepted, or open)

- **Identity of a blur.** A character Grandma perceives but cannot identify
  keeps its id in her snapshot, so it can be drawn and interpolated smoothly. A
  modified client could label the blur. Pseudonyms per unidentified stretch
  would make that harder, though position continuity still links them. Open, low.
- **IP addresses.** Voice is peer-to-peer, so unless the server has a voice relay
  and `VOICE_RELAY_ONLY=1` (README, "A voice relay"), players learn each other's
  public IP addresses from ICE candidates (review S21). Whoever runs the relay
  always sees them.
- **A cousin's own client** decides what it sends of its own voice; a modified
  one could send Grandma more (only of itself, which hurts that cousin).
- **Misheard quick-chat lines can be decoded.** Each `MISHEARD` phrase belongs
  to exactly one quick-chat line, and the table ships in the client, so a
  modified Grandma client can tell which line a cousin said at 2–6 m (the
  per-match secret only picks which of its three mishearings she gets). It
  gains her nothing a sharper ear would not, and muffled compliments never
  count anyway. Accepted for now.
- **A free Tut at the very end of the budget.** Cousins' bar counts the free Tut
  as spent, so if Grandma then uses the last 5 points of her visit budget, or
  of the rolling cap within 30 s of it, their bar reads 0 while she still edits:
  that tells them a free Tut happened (not which heirloom). Accepted, low.
- **The seed on the front page.** The paper's issue number comes from the seed that chooses its wording. That
  seed is derived from the match's own, one way, with a different constant from the one that picks what she
  mishears, and is sent only when the match is over. Nothing to be gained.
- **Debug hooks** stay in the build on purpose: `window.__inh` (this client's
  state, net, input, renderer, settings) and `window.__voiceDebug` (this
  client's voice graph). They expose only what this client already received.
  The bot Grandma reads the server's secret log (review S19); it runs on the
  server, not on anyone's client.
