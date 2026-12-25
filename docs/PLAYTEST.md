# Playing Inheritance with friends: the host's page

Everything you need to run an evening: getting the game onto the internet, inviting people, what to
play, and what to ask afterwards. No programming needed, but you will type a few commands.

There are two ways to host. Start with the first.

| | Way 1: from your own computer | Way 2: on Render |
| --- | --- | --- |
| Cost | Free | Free to try, $7 a month to rely on |
| The link | New every time you start | Always the same |
| Your computer | Must stay on, awake and online all evening | Can be off |
| Setting up | About 5 minutes | About 20 minutes, once, with a Render account |

## Way 1: from your own computer (`npm run share`)

Once only:

1. Install Node (the "LTS" one) from https://nodejs.org.
2. Install Cloudflare's small free tunnel program, `cloudflared`. No Cloudflare account is needed.
   - Mac: `brew install cloudflared` (needs Homebrew, https://brew.sh).
   - Windows: download the 64-bit executable from https://developers.cloudflare.com/tunnel/downloads/
     and move the file into the game's folder (the one with `package.json` in it). Leave its name alone.
   - Anything else: the same page has it.

Each time you play:

1. Open a terminal in the game's folder and type `npm run share`. The first time it sets itself up
   and builds the game, which takes a few minutes.
2. It prints a link ending in `trycloudflare.com`. Open it yourself, type a name, press
   **Create a new room**.
3. In the lobby press **Copy invite link** and send that to your friends. It takes them straight to
   your room.
4. To stop, hold Ctrl and press C in the terminal.

Know this before you rely on it:

- Cloudflare calls this a "quick tunnel" and says it is for testing: there is no promise it stays up.
  If it drops, the terminal says so and prints a **new** link; the match in progress is over and
  everyone needs the new link.
- The link is different every time, and anyone who has it can join. Only send it to your guests.
- Everything goes through your home internet. A full room of 8 was measured sending about
  half a megabit a second **up** from the host for the game itself, which any broadband manages.
- Keep the computer plugged in and stop it going to sleep.

If it says a port is in use, the game is probably already running in another terminal window:
close that one. If the link never arrives, check your internet and run it again.

## Way 2: on Render (a hosting company)

The repository has a file, `render.yaml`, that tells Render how to run the game. This has been
checked as far as it can be without an account; nobody has pressed the buttons yet, so the first
time may need a little patience.

1. The game's code must be on GitHub (it can be private).
2. Make an account at https://render.com and connect it to GitHub.
3. In Render choose **New**, then **Blueprint**, pick the repository and apply. Render builds the
   game (a few minutes) and gives you an address ending in `onrender.com`. That address is your
   link, for good.
4. Open it, create a room, press **Copy invite link**, send it round.

Two settings near the top of `render.yaml` are yours to change before step 3:

- `region`: the one nearest most of your players (oregon, ohio, virginia, frankfurt, singapore).
  It cannot be changed later.
- `plan`: `free`, or `0.5c-512mb` for $7 a month.

**Free or $7?** One full room of 8 was measured using 7 to 9% of one ordinary server processor
and about 100 to 120 MB of memory. Both plans have 512 MB, which is plenty. Render's free plan is
listed as a tenth of a processor, so a full room of 8 is right at its limit and may stutter; a few
people with bots needs about half that. (The measurement was not taken on Render itself.) An evening
of 90 minutes with 8 players sends roughly 0.3 GB. The free plan also has habits:

- It goes to sleep after 15 minutes with nobody on it, and the first person back waits about a
  minute. Open the link yourself five minutes before your guests.
- Render may restart a free server at any time. A restart ends the match being played. Players see
  "The game server is restarting", stay on the page, and land back in the lobby with the same room
  code about a minute later.

So: use `free` to try it out, and switch to `0.5c-512mb` for an evening you care about. That one
should carry a few rooms at once.

Updating the game later: nothing changes on Render until you press **Manual Deploy** on the
service's page. Do it when nobody is playing, because it restarts the server.

## What to tell your friends

Send this with the link:

> Use **Chrome or Edge** on a computer (not a phone). Wear **headphones**, or we will all hear
> ourselves twice. When the page asks for the **microphone**, say yes: you talk to the people near
> you in the house. Press **H** in the game for the controls. If you have five minutes before we
> start, press "Practise as a cousin" on the first screen.

The game needs 5 players for a proper match; with "Fill with bots" on, bots take empty seats up
to 5, so you can start with fewer. 8 is the most.

## A 75-minute session

A short match (one visit) takes about 6 minutes. A "Full match" (Tea, Dinner, The Storm) takes about
a quarter of an hour. You pick the house and tick "Full match" in the lobby. Tick "Rotate Grandma"
so the job moves round, and ask everyone who is willing to tick "Willing to be Grandma".

| When | What |
| --- | --- |
| 0:00 | Everyone arrives. Check each person can hear and be heard in the lobby. Late-comers do the cousin practice. |
| 0:10 | **Harrowgate Manor**, short match. The learning round: nobody knows what they are doing, and that is fine. |
| 0:18 | **Sunny Pines Care Home**, short match. A different Grandma. |
| 0:26 | **Pettigrew & Sons Funeral Parlour**, full match. |
| 0:44 | Five-minute break. Ask the first two questions below while it is fresh. |
| 0:49 | **The Golden Years** (the cruise ship), full match. |
| 1:07 | The rest of the questions. If people want more, let them choose the house. |

If you only have an hour, make the Funeral Parlour a short match too.

## Questions to ask afterwards

1. Did you laugh out loud? When, exactly?
2. Was being Nana fun? Would you volunteer again, or was it a chore?
3. As a cousin, did you always know what you could do next? When were you stuck or bored?
4. Did the will ever feel unfair, or did you understand why your share went up or down?
5. The pages at the end (the diary and the newspaper) stay for up to 55 seconds. Too long, too short, about right?
6. Which house was the best? Which one dragged?
7. Could you hear the right people? Any trouble with the microphone, echo, or voices cutting out?
8. Did anything break, freeze or look wrong? What were you doing at the time?
9. Would you play again next week? What one thing would you change first?

## What to write down

- The date, how many people, and which way you hosted.
- Each match: the house, short or full, who was Nana, and whether it finished.
- The exact moments people laughed, and the moments the room went quiet.
- Anything that broke, with the time it happened.
- Each person's browser and whether their microphone worked first time.
- The answers above, in their words rather than yours.

The game also keeps its own notes: one line for each finished match (the house, how long, the
shares, how much mischief went unseen) and one for each click on the three questions on the last
screen. They hold no names, no room codes and no internet addresses.

- Way 1: they are in the file `data/playtests.jsonl` in the game's folder.
- Way 2: on Render open the service, then **Logs**, and search for `[playtest]`. Render keeps logs
  for 7 days on its basic workspace, so copy those lines out the same week.

## Privacy

- Voices travel directly between the players' computers. That means each player's computer learns
  the others' internet (IP) addresses, as in most online games played between friends. Tell your
  guests. If that is not acceptable, the game can send voices through a relay instead; setting one
  up is a technical job, described under "A voice relay" in the [README](../README.md).
- Nothing is recorded: no voices, no chat. The game's own notes are described above. Separately, the
  server's running log (Render's Logs page, or `data/share-server.log` in Way 1) mentions the names
  people typed and their room codes as they come and go, but not their addresses.
- The link is the only lock. Anyone who has it can open the game, and anyone with a room code can
  join that room.
- Whoever carries the traffic (Cloudflare in Way 1, Render in Way 2) can see who connects, as any
  hosting company can.
