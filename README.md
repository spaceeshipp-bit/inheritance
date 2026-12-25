# Inheritance

Rich Grandma is rewriting her will, live. One player is Grandma: half-deaf, short-sighted, holding the
quill. Everyone else is a cousin, sweet as pie to her face and ruthless behind her back: break an
heirloom, steal a cousin's signature item and plant it at the scene, shove someone down the stairs, then
tell Nana you love her. Only Grandma moves the will, and only by what she sees and hears. At the end the
will is read, and the replay shows what really happened.

This repository is the first playable: a browser build (TypeScript, Three.js, a Node game server,
WebRTC proximity voice) of the design in [docs/GDD.md](docs/GDD.md). The path to a Steam release is in
[docs/STEAM.md](docs/STEAM.md).

## Play it

You need Node 20 or newer.

```sh
npm ci
npm run build      # typecheck and build the client into dist/client
npm start          # the game server on http://localhost:3000 (PORT=… to change)
```

To play with friends who are somewhere else, `npm run share` does all of that and gives you a link to
send them: see "Over the internet" below and [docs/PLAYTEST.md](docs/PLAYTEST.md).

Open http://localhost:3000, type a name, and **Create a new room**. Share the 5-character room code;
friends type it and press **Join room**. The host presses **Start** with 1 to 8 players; with "Fill
with bots" on (the default), bots take the empty seats up to 5, so one person can play against bots.
Tick "Willing to be Grandma" to be in the draw: Grandma is picked at random from the willing, and
nobody who did not tick it is ever made Grandma (with nobody willing, a bot plays her). With the
host's "Rotate Grandma" on, the willing player who came off worst in the last will is next.

New to it? **Practise as a cousin** (4 minutes) or **Practise as Grandma** (3 minutes) on the title
screen: a round on your own against bots, with a checklist that ticks itself off as you flatter,
pinch, plant and smash (or, as Nana, peer, listen, Bless and Tut).

The host also picks the house: Harrowgate Manor, Sunny Pines Care Home, Pettigrew & Sons Funeral
Parlour, The Golden Years, or "Surprise me". Settings (gear, top right, or Esc) include graphics,
sensitivity, volumes, push-to-talk, your microphone and speakers, reduced motion and captions.

For development, `npm run dev` runs the server (restarting on changes) and the Vite client with hot
reload on http://localhost:5173.

### With friends on your network

Run `npm start` on one computer and have friends open `http://<that computer's address>:3000`.
Browsers only allow the microphone on secure pages (https, or localhost), so on plain http over the
network friends can play and hear voices but not talk. For voice, put the server behind https:
`npm run share` or a host (next section).

### Over the internet

Hosting an evening for friends? [docs/PLAYTEST.md](docs/PLAYTEST.md) is the page for that, in plain
words: both ways below step by step, what to tell your guests, a session plan and what to ask after.

**From your own computer, free: `npm run share`.** It builds the game if needed, starts the server,
opens a Cloudflare quick tunnel (https, no account; needs
[cloudflared](https://developers.cloudflare.com/tunnel/downloads/) installed) and prints one link to
send round. Ctrl+C stops both. Cloudflare offers quick tunnels for testing, with no uptime guarantee;
the address is new every run, and anyone who has it can reach the game.

**On a host, at an address that stays: [render.yaml](render.yaml)** is a Render Blueprint (one Node
web service; free or $7 a month; see the comments in the file). It never redeploys on a push, runs
one instance (rooms live in memory) and prints playtest records to the service's log.

**Anywhere else:** run `npm ci --include=dev && npm run build`, then `npm start` behind anything that
serves https and passes WebSockets through (Caddy or nginx with a certificate, another tunnel), one
instance only. The server then has to be told how to find a player's real address, or its per-address
limits (8 connections, 6 new rooms a minute) would count everybody as the proxy:

| Variable | |
| --- | --- |
| `TRUST_PROXY` | The number of proxies in front that you control (`1` for a single one). The address is then read from that many places from the right of `X-Forwarded-For`. Only for a known number of hops: too few counts everybody as one proxy, too many believes a header the player wrote. |
| `CLIENT_ADDRESS_HEADER` | For hosts with an unknown number of proxies that pass the address in a header of their own (`cf-connecting-ip` behind Cloudflare; `render.yaml` uses it). The header must hold one address. Where it is missing the connection is simply not counted per address, so a wrong setting never turns a full lobby away; the whole-server limits still apply. Wins over `TRUST_PROXY`. No header is trusted unless one of these is set. |
| `INHERITANCE_HOST`, `PORT` | The interface and port to listen on (default: all interfaces, 3000). |
| `INHERITANCE_METRICS` | Where playtest records go, one JSON line per finished match and per survey click, with no names or addresses: a file (default `data/playtests.jsonl`), `log` to print them in the server's output with `[playtest]` in front (for hosts whose disk does not last), or `off`. |
| `INHERITANCE_SOURCEMAPS` | `1` to serve the client's source maps. They are built, but not served otherwise. |

A local tunnel such as `npm run share` needs neither address setting: the server sees it as a local
connection, which the per-address limits leave alone.

`npm run build` also writes Brotli and gzip copies of the client (about 1.1 MB of script and styles
becomes about 0.3 MB), and the server sends those to browsers that accept them. When the server is
stopped (Ctrl+C, or a host's stop signal) it first tells every player it is restarting; their pages
keep trying and, once it is back, put them in a fresh lobby under the same room code. Rooms and
matches live in memory, so a match in progress does not survive a restart.

`node scripts/measure-server.mjs` (Linux) measures what the server needs: one room of 8 busy players
took 7 to 9% of one 2.1 GHz server core and 100 to 120 MB of memory, and sent about 50 kB a second to
the eight of them together (630 before compression; `INHERITANCE_WS_COMPRESS=0` trades it back for a
little processor time).

Voice connects players directly (WebRTC, with a public STUN server). It works for most home networks;
players behind strict firewalls may not hear each other, and players learn each other's public IP
address. A voice relay fixes both.

### A voice relay (TURN)

Any TURN server that takes the shared-secret ("REST API") kind of credentials will do;
[coturn](https://github.com/coturn/coturn) is the usual one. On a machine with a public address, with
UDP and TCP 3478 and its relay ports (UDP 49152-65535 unless you set others) open, the parts of
`/etc/turnserver.conf` that matter here are:

```
use-auth-secret
static-auth-secret=<a long random string, e.g. from: openssl rand -hex 32>
realm=<your domain>
# Behind NAT (most cloud machines): external-ip=<public address>/<private address>
# Do not let the relay be used to reach your own network:
no-multicast-peers
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
```

Then tell the game server about it, with the same secret:

| Variable | |
| --- | --- |
| `TURN_URLS` | The relay's addresses, separated by commas: `turn:relay.example.com:3478?transport=udp,turn:relay.example.com:3478?transport=tcp`. For the strictest firewalls add a `turns:` address on 443 or 5349 (coturn then needs a certificate). |
| `TURN_SECRET` | The `static-auth-secret`. Better, `TURN_SECRET_FILE`: a file that holds it. Keep it out of the repository; it never leaves the server. |
| `TURN_TTL` | How long each player's credentials last, in seconds (120 to 86400; default 3600). They are renewed at half-time. |
| `VOICE_RELAY_ONLY` | `1`: voice goes through the relay or not at all, so players never learn each other's addresses (whoever runs the relay still sees them). |

Without `VOICE_RELAY_ONLY` the relay is only used where a direct connection fails. With it, a relay that is
down means no voice: players are told, the game carries on, and voice comes back when the relay does. A
half-finished setup stops the server from starting, with the reason, rather than quietly showing addresses.
With none of these set, everything works as described above.

`npm run e2e -- turn` checks all this against a real coturn if `turnserver` is installed on your machine.
That is one machine on one network: try your own relay from two different networks before relying on it.

## Controls

Press **H** in game for the full list. These are the keys the game starts with: change any of them,
mouse buttons and push-to-talk included, under **Settings > Change the keys**. A key does one thing at a
time, so giving it to something else swaps the two, and every prompt in the game follows (named as your
own keyboard layout prints them). Controllers use the design doc's fixed layout; the prompts show each
button by its place on the pad.

| | Cousin | Grandma |
| --- | --- | --- |
| Move / look | WASD, mouse | WASD, mouse |
| Run / sneak / jump | Shift / C / Space | — |
| Main actions | LMB grab, RMB throw (hold to charge), F shove, E interact, G hold to plant a stolen item | E Bless, Q Tut (aimed at who you look at; scroll to lock a name), LMB cane, RMB hearing aid, F spectacles, R summon, G play dead (once a visit), C pin, Tab the parchment (the full will) |
| Talk | Voice (open mic; push-to-talk in settings, default B), Left Alt whisper, Q quick-chat wheel, T tattle wheel, Enter typed chat | Voice, V quick-chat wheel, Enter typed chat |
| Gestures and dances | Z gesture wheel, X dance wheel (hold, pick, release; or the number keys) | Z gesture wheel, X dance wheel |

On the pages a match ends on, for everyone: the left and right arrows turn them (the bumpers on a pad), S saves the
front page (left face button), E says you have seen enough (bottom face button). These have a list of their own in the
settings: they are only live on those pages, so they can share a key with walking or shoving.

If Grandma's connection drops, cousins see a prompt: press **J** (the left menu button on a pad) to take over as Grandma.

## Testing

```sh
npm run typecheck
npm test                     # unit and rule tests (Vitest), including a real server
npm run e2e                  # every end-to-end suite in real Chromium, one client build shared
npm run e2e -- match voice   # only some: match, voice, lobby-voice, fullmatch, controls, reconnect, turn
```

The suites: `match` plays a whole match in two real browsers, `voice` checks the voice mesh and
the hearing rules on real audio, `lobby-voice` puts three players in one real lobby, `fullmatch` plays
Tea, Dinner and the Storm with lively bots, `controls` plays both roles on a pretend controller, pulls its
plug and changes the keys, `reconnect` reloads and loses players mid-visit, and `turn` sends voice through
a real relay (skipped unless coturn is installed). They need
Playwright's Chromium (`npx playwright install chromium`), pick free ports in 40000-49999, and
take a while (software WebGL is slow): run them on an otherwise idle machine. CI runs the unit
tests and build on every push, and the e2e suites on pull requests or on demand.

To feel the game on a bad connection, add `?netsim=150,20,2` to the page address (150 ms round trip,
±20 ms jitter, 2% loss), or start the server with `INHERITANCE_NETSIM=150,20,2` for everyone.
`INHERITANCE_FAST=1` shortens every phase, and `INHERITANCE_VISIT_SECONDS=<n>` sets the visit length.

## What is in, and what is not yet

In: four maps chosen in the lobby (Harrowgate Manor, Sunny Pines Care Home with its reception tannoy, Pettigrew & Sons Funeral
Parlour, whose open coffins you can be shoved into, and The Golden Years, a cruise ship you can be shoved off), Afternoon Tea (and Tea → Dinner →
Storm with "full match"), Grandma's senses (sight bands, hearing bands, hearing aid, spectacles, the
Storm's candle, lightning, and thunder that deafens her for a second and a half), playing dead (once a
visit Grandma drops to the floor and peeks: whoever dances on her grave, or weeps over her, is noted),
Grandpa's ashes (break
the urn and whoever treads in him leaves a trail of grey footprints, so shove a cousin through), the live will with its budget and caps, heirlooms, signature items,
stealing and planting, shoves and ragdolls, wishes, tattling, quick chat, gestures and dances (sweet ones
flatter, rude ones are noted if she catches you), Family Dinner round each map's table, the reading of
the will with What Nana Saw (replays of her view beside the truth) and her reasons in the margin, a
curtain call, the family vote, Nana's Diary (what she believed of each cousin, with the truth pencilled in)
and the front page of the local paper (this match, as reported: save it as a picture), promises Nana makes
to one cousin at a time (Our Little Secret, on her gesture wheel), moments, bots for either role (who use the coffins, the rail, the ashes, the cat and the tannoy), proximity voice with Grandma's hearing,
rejoining, Grandma's lie-down and take-over, settings.

Not yet: changing a controller's buttons, Steam features (see docs/STEAM.md), public quick-play,
block/report/vote-kick, final art and animation (stand-ins until the owner approves a style; the
dev-only page `/lookdev.html` renders candidate art directions on the real scene).

## Known deviations from the design

- **Engine and platform.** The GDD plans Unity on Steam with a player-hosted listen server over Steam
  Networking. This build runs in the browser against a small Node server that is authoritative for
  everything (the GDD's "the host decides what happened").
- **Voice.** The GDD has the host forward each voice only to listeners in range. Here voice is a
  peer-to-peer mesh and each speaker's client sends every listener only what they may hear (Grandma's
  copy already muffled), which keeps the same guarantee: no client receives more than its player may
  hear (docs/SECRECY.md). Peer-to-peer voice shows players each other's
  IP addresses unless a relay is set up ("A voice relay" above).
- **Synced bodies.** Characters are synced as positions with simple local ragdolls, not the GDD's
  pelvis-and-limbs sync.

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (how it is built),
[docs/SECRECY.md](docs/SECRECY.md) (what each client is told), [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md)
(status and what is next).
