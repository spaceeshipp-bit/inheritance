// End-to-end: playing on a controller, and with changed keys, in two real browsers.
//
// Ann is Grandma and Bob a cousin, each with a pretend controller the game reads
// through the real Gamepad API; the bots stand still, and the server puts people
// where each step needs them. Every step asks the server what happened, and the
// page what it told the player to press:
//   Bob walks and runs on the stick, says a line from the wheel with the right
//   stick, shoves, grabs and throws; Ann looks round, blesses, tuts, opens the
//   will and moves a share with the D-pad, listens, puts her spectacles on;
//   Bob's controller is unplugged with a wheel open; then he changes his keys in
//   the settings, and the prompts, the server's own notices and the game follow,
//   before and after a reload. Last, the pages the match ends on: turned, saved
//   and finished with on both, and with a changed key.
//
//   npx tsx tests/e2e/controls.e2e.ts
import type { ServerHandle } from '../../server/index.js';
import type { Match, PhaseDurations } from '../../server/match.js';
import { freePoint } from '../../server/nav.js';
import { createBody } from '../../shared/movement.js';
import type { Vec3 } from '../../shared/types.js';
import { Player, Report, flat, gather, launchBrowser, setWilling, sleep, startGameServer } from './lib.js';

/** Standard gamepad button numbers, by place. */
const B = { south: 0, east: 1, west: 2, north: 3, lb: 4, rb: 5, lt: 6, rt: 7, menuL: 8, menuR: 9, l3: 10, up: 12, down: 13, left: 14, right: 15 } as const;

export async function run(): Promise<Report> {
  const r = new Report('controls');
  const srv: ServerHandle = await startGameServer({ visitSeconds: 900, seed: 20261222, botsIdle: true });
  const base = `http://127.0.0.1:${srv.port}`;
  const [b1, b2] = [await launchBrowser(), await launchBrowser()];
  try {
    const ann = await Player.open(b1, `${base}/?name=Ann`, 'Ann', 'pad-grandma', { pad: true });
    const bob = await Player.open(b2, `${base}/`, 'Bob', 'pad-cousin', { pad: true });
    const room = await gather(ann, [bob], base);
    await setWilling(ann, true);
    const [annId, bobId] = [await ann.id(), await bob.id()];
    await ann.page.getByText('Start the visit').click();
    r.check('the visit starts', await ann.reached('visit', 20000) && await bob.reached('visit', 20000));
    const match = srv.rooms.rooms.get(room)?.match as Match;
    const bots = match.cousinIds.filter((id) => id !== bobId);
    const C = (id: string) => match.chars.get(id)!;
    /**
     * Stand someone somewhere (the server's say), the bots out of the way unless wanted. A new body, as the game's
     * own respawns make: one only moved is put back when late inputs replay the ticks the server had guessed.
     */
    const put = (id: string, x: number, z: number): void => { C(id).body = createBody({ x, y: 0, z }); };
    bots.forEach((id, i) => put(id, 5.8, -2.5 + i * 1.6));
    const text = (p: Player, sel: string): Promise<string> => p.page.evaluate((s) => [...document.querySelectorAll<HTMLElement>(s)].filter((e) => e.offsetParent !== null).map((e) => e.textContent ?? '').join(' | '), sel);
    const dist = (a: Vec3, b: Vec3): number => flat(a, b);

    // ── Bob on a controller ──
    put(bobId, 3.5, 3);
    r.check('until it is touched, the prompts are for keys', (await text(bob, '.h-chip')).startsWith('H'));
    await bob.plugPad(true);
    await sleep(300);
    await bob.setYaw(Math.PI / 2); // west, over open floor
    await bob.frames(3);
    let from = { ...C(bobId).body.pos };
    await bob.padAxes(0, -1);
    r.check('the left stick walks', await bob.waitFor('a walk', async () => dist(C(bobId).body.pos, from) > 1, 4000, 50));
    await bob.padButton(B.l3, true);
    r.check('pressing it runs', await bob.waitFor('a run', async () => C(bobId).input.run, 3000, 50));
    await bob.padButton(B.l3, false);
    r.check('...and he keeps running until the stick is let go', (await bob.frames(3), C(bobId).input.run));
    await bob.padAxes(0, 0);
    r.check('letting go of the stick stops him', await bob.waitFor('a stop', async () => !C(bobId).input.run && Math.hypot(C(bobId).body.vel.x, C(bobId).body.vel.z) < 0.05, 3000, 50));
    r.check('the prompts are for the controller now, drawn by place', (await text(bob, '.h-chip')).startsWith('right menu button') && (await bob.page.locator('.h-chip kbd.pad svg').count()) === 1);
    r.check('...on the shove ring too', (await text(bob, '.cd-ring .cd-key')) === 'left face button', await text(bob, '.cd-ring .cd-key'));
    const yaw0 = await bob.page.evaluate(() => (window as unknown as { __inh: { input: { yaw: number } } }).__inh.input.yaw);
    await bob.padAxes(0, 0, 1, 0);
    await sleep(300);
    await bob.padAxes(0, 0);
    r.check('the right stick looks round', await bob.page.evaluate((y) => (window as unknown as { __inh: { input: { yaw: number } } }).__inh.input.yaw < y - 0.1, yaw0));

    // A line from the wheel: hold the left bumper, point up with the right stick, let go.
    const g = C(annId).body.pos;
    put(bobId, g.x + 1.4, g.z - 0.4);
    await sleep(300);
    await bob.padButton(B.lb, true);
    r.check('the left bumper opens the wheel', await bob.waitFor('the wheel', async () => bob.page.locator('.wheel').isVisible(), 3000, 50));
    await bob.padAxes(0, 0, 0, -1);
    await bob.frames(3);
    await bob.shot('wheel');
    await bob.padButton(B.lb, false);
    r.check('...and the right stick picks what he says', await bob.waitFor('a compliment', async () => match.log.events.some((e) => e.kind === 'compliment' && e.by === bobId), 3000, 50));
    await bob.padAxes(0, 0);

    // ── Ann on a controller ──
    await ann.plugPad(true);
    await ann.padAxes(0, 0, 0.5, 0);
    await sleep(100);
    await ann.padAxes(0, 0);
    await ann.faceTo(C(bobId).body.pos);
    const aimed = await ann.waitFor('Bob in her sights', async () => (await text(ann, '.gm-target')).includes('in your sights'), 4000, 50);
    r.check('her rings and the will name the controller', /left trigger/.test(await text(ann, '.cd-ring')) && /D-pad left or right/.test(await text(ann, '.will-hint')), await text(ann, '.cd-ring .cd-key'));
    const share = match.will.shares[bobId];
    await ann.padTap(B.rb);
    r.check('the right bumper blesses', await ann.waitFor('a Bless', async () => match.will.shares[bobId] === share + 5, 3000, 50), `aimed ${aimed}, ${share} -> ${match.will.shares[bobId]}`);
    await ann.padTap(B.lb);
    r.check('the left bumper tuts', await ann.waitFor('a Tut', async () => match.will.shares[bobId] === share, 3000, 50));
    await ann.padTap(B.menuL);
    r.check('the left menu button opens the full will', await ann.waitFor('the parchment', async () => ann.page.locator('.full-parchment').isVisible(), 3000, 50));
    const used = match.will.usedThisVisit;
    await ann.padTap(B.down);
    await ann.padTap(B.right);
    r.check('the D-pad moves a share a point', await ann.waitFor('a point', async () => match.will.usedThisVisit === used + 1, 3000, 50), `moved ${match.will.usedThisVisit - used}`);
    await ann.shot('parchment');
    await ann.padTap(B.east);
    r.check('the right face button closes it, and rings for nobody', await ann.waitFor('closed', async () => !(await ann.page.locator('.full-parchment').isVisible()), 3000, 50) && C(annId).summonCd <= 0);
    await ann.padTap(B.lt);
    r.check('the left trigger is her hearing aid', await ann.waitFor('the aid', async () => C(annId).aidT > 0, 3000, 50));
    await ann.padTap(B.north);
    r.check('the top face button puts her spectacles on', await ann.waitFor('the spectacles', async () => C(annId).specsT > 0, 3000, 50));
    await ann.padTap(B.menuR);
    r.check('the right menu button shows the controls, with the buttons on them', await ann.page.locator('.help-card').isVisible() && await ann.page.locator('.help-card kbd.pad').count() > 12);
    await ann.shot('controls');
    await ann.padTap(B.menuR);

    // ── Bob's hands ──
    const mark = bots[0];
    put(mark, 3, 0.8); put(bobId, 4, 0.8);
    await sleep(300);
    await bob.faceTo(C(mark).body.pos);
    await bob.frames(3);
    await bob.padTap(B.west);
    r.check('the left face button shoves', await bob.waitFor('a shove', async () => match.log.events.some((e) => e.kind === 'shove' && e.by === bobId), 3000, 50));
    const heirloom = [...match.props.values()].find((p) => p.kind === 'heirloom' && !p.broken && p.pos.y < 2)!;
    const beside = freePoint(heirloom.pos, 'ground');
    put(bobId, beside.x, beside.z);
    await sleep(300);
    await bob.faceTo(heirloom.pos);
    await bob.padButton(B.rt, true);
    r.check('the right trigger grabs', await bob.waitFor('a grab', async () => C(bobId).holding === heirloom.id, 3000, 50));
    await bob.setYaw(Math.PI / 2);
    await bob.padButton(B.rb, true);
    await sleep(600);
    await bob.padButton(B.rb, false);
    r.check('the right bumper throws', await bob.waitFor('a throw', async () => C(bobId).holding === null && (heirloom.thrownBy === bobId || heirloom.broken), 3000, 50));
    await bob.padButton(B.rt, false);

    // ── The plug comes out with a wheel open and the stick pushed ──
    put(bobId, 4, 0.8);
    const said = match.log.events.length;
    await bob.padAxes(0, -1, 1, 0);
    await bob.padButton(B.left, true);
    await bob.waitFor('the gesture wheel', async () => bob.page.locator('.wheel').isVisible(), 3000, 50);
    await bob.plugPad(false);
    r.check('unplugged: the wheel shuts', await bob.waitFor('the wheel shut', async () => !(await bob.page.locator('.wheel').isVisible()), 3000, 50));
    r.check('...he stops walking', await bob.waitFor('a stop', async () => C(bobId).input.move.z === 0, 3000, 50));
    r.check('...he is told, and the prompts are for keys again', (await text(bob, '.toasts')).includes('Controller disconnected') && (await text(bob, '.h-chip')).startsWith('H'));
    r.check('...and the wheel chose nothing', C(bobId).emote === null && !match.log.events.slice(said).some((e) => e.kind === 'rude' && e.by === bobId));
    await bob.shot('unplugged');

    // ── Changing the keys, in the settings, mid-match ──
    const open = async (): Promise<void> => {
      await bob.page.keyboard.press('Escape');
      await bob.page.locator('.settings-card').getByText('Change the keys').click();
    };
    const keyFor = (id: string) => bob.page.locator(`.keys-cols [data-control=${id}]`);
    await open();
    await keyFor('shove').click();
    await bob.page.keyboard.press('KeyG'); // which is Plant: they swap
    r.check('giving Shove the G of Plant swaps them', (await keyFor('shove').textContent()) === 'G' && (await keyFor('plant').textContent()) === 'F');
    r.check('...and says so', (await bob.page.locator('.settings-foot .key-note').last().textContent())?.includes('Plant evidence moved to F.') ?? false);
    await keyFor('interact').click();
    await bob.page.mouse.down({ button: 'middle' });
    await bob.page.mouse.up({ button: 'middle' });
    r.check('a mouse button can be a key', (await keyFor('interact').textContent()) === 'MMB');
    await keyFor('jump').click();
    await bob.page.keyboard.press('F5');
    r.check('one the browser needs is refused, and it waits for another', (await keyFor('jump').textContent()) === 'Press a key…' && (await bob.phase()) === 'visit');
    await bob.page.keyboard.press('Escape');
    r.check('Escape leaves it as it was', (await keyFor('jump').textContent()) === 'Space');
    await bob.shot('keys');
    await bob.page.locator('.settings-card').getByText('Back', { exact: true }).click();
    await bob.page.locator('.settings-card').getByText('Done', { exact: true }).click();

    const facing = async (id: string): Promise<void> => {
      await bob.waitFor(`${id} upright`, async () => C(id).state === 'normal' && C(bobId).state === 'normal', 6000);
      put(id, 3, 0.8); put(bobId, 3.95, 0.8);
      await sleep(300);
      await bob.faceTo(C(id).body.pos);
      await bob.frames(3);
    };
    const shoves = (): number => match.log.events.filter((e) => e.kind === 'shove' && e.by === bobId).length;
    await facing(mark);
    r.check('the prompts and the ring show the new keys', /G\s*Shove/.test(await text(bob, '.prompt')) && /MMB\s*Pinch/.test(await text(bob, '.prompt')) && (await text(bob, '.cd-ring .cd-key')) === 'G', `${await text(bob, '.prompt')} / ${await text(bob, '.cd-ring .cd-key')}`);
    await bob.lock();
    await bob.page.mouse.down({ button: 'middle' });
    await bob.waitFor('the item', async () => (C(bobId).holding ?? '').startsWith('item-'), 3000, 50);
    await bob.page.mouse.up({ button: 'middle' });
    r.check('the middle button pinches', (C(bobId).holding ?? '').startsWith('item-'), String(C(bobId).holding));
    r.check("the server's own notice names his key", await bob.waitFor('the notice', async () => (await text(bob, '.toast')).includes('Hold F to plant it'), 3000, 50), await text(bob, '.toast'));
    await bob.shot('new-keys');
    const before = shoves();
    await bob.tap('KeyF'); // now Plant, and too short to
    r.check('the old key no longer shoves', (await bob.frames(4), shoves()) === before);
    await bob.tap('KeyG');
    r.check('the new one does', await bob.waitFor('a shove', async () => shoves() === before + 1, 3000, 50));

    await bob.goto(`${base}/?name=Bob&room=${room}`);
    r.check('after a reload he is back in the match', await bob.waitFor('back', async () => (await bob.phase()) === 'visit' && C(bobId).connected, 15000));
    r.check('...with his keys', await bob.waitFor('his keys', async () => (await text(bob, '.cd-ring .cd-key')) === 'G', 5000), await text(bob, '.cd-ring .cd-key'));

    // ── The pages the match ends on ──
    // (Long enough to try everything: the test server's phases are short.)
    (match as unknown as { durations: PhaseDurations }).durations = { ...(match as unknown as { durations: PhaseDurations }).durations, results: 240 };
    await ann.waitFor('the end', async () => { if (match.phase !== 'results') match.phaseEndsAt = match.time; return match.phase === 'results'; }, 30000, 100);
    r.check('the match ends on its pages', await ann.waitPhase('results', 15000) && await bob.waitPhase('results', 15000));
    const page = (p: Player): Promise<string> => text(p, '.evening-tab.on');
    r.check('the diary is up, and says how to turn it on each device', (await page(ann)) === "Nana's diary" && (await text(ann, '.evening-turn')).includes('left or right bumper turns the page') && (await text(bob, '.evening-turn')).startsWith('←→'), `${await text(ann, '.evening-turn')} / ${await text(bob, '.evening-turn')}`);
    await ann.padTap(B.rb);
    r.check('the right bumper turns the page', (await page(ann)) === 'The front page');
    await ann.shot('front-page');
    const [annSaves] = await Promise.all([ann.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), ann.padTap(B.west)]);
    r.check('the left face button saves the front page', /\.png$/.test(annSaves?.suggestedFilename() ?? ''), annSaves?.suggestedFilename());
    await ann.padTap(B.lb);
    r.check('the left bumper turns it back', (await page(ann)) === "Nana's diary");
    await open();
    r.check('the settings have a list for these pages', (await text(bob, '.keys-cols')).includes('The pages at the end'));
    await keyFor('pageNext').click();
    await bob.page.mouse.down({ button: 'middle' });
    await bob.page.mouse.up({ button: 'middle' });
    r.check('a mouse button will not do there', (await keyFor('pageNext').textContent()) === 'Press a key…');
    await bob.page.keyboard.press('KeyG'); // Shove, by now, which is no matter here
    r.check('G may turn the page and still shove', (await keyFor('pageNext').textContent()) === 'G' && (await keyFor('shove').textContent()) === 'G');
    await bob.shot('keys-pages');
    await bob.page.locator('.settings-card').getByText('Back', { exact: true }).click();
    r.check('nothing turned behind the settings', (await page(bob)) === "Nana's diary");
    await bob.page.locator('.settings-card').getByText('Done', { exact: true }).click();
    r.check('the page names the new key', (await text(bob, '.evening-turn')).startsWith('←G'), await text(bob, '.evening-turn'));
    await bob.tap('ArrowRight');
    r.check('the old key turns nothing', (await page(bob)) === "Nana's diary");
    await bob.tap('KeyG');
    r.check('the new one does', (await page(bob)) === 'The front page');
    await bob.tap('KeyH');
    r.check('the controls card lists them, over the page', await bob.page.locator('.help-card').isVisible() && (await text(bob, '.help-card')).includes('Save the front page'));
    await bob.shot('controls-pages');
    await bob.tap('KeyH');
    const [bobSaves] = await Promise.all([bob.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), bob.tap('KeyS')]);
    r.check('S saves the front page', /\.png$/.test(bobSaves?.suggestedFilename() ?? ''), bobSaves?.suggestedFilename());
    await bob.tap('KeyE');
    r.check('one of them has seen enough: it waits for the other', await bob.waitFor('waiting', async () => (await text(bob, '.evening-right')).includes('Waiting for the others'), 3000, 50) && (await sleep(1500), match.phase === 'results'));
    await ann.padTap(B.south);
    r.check('both have: back to the lobby early', await ann.waitPhase('lobby', 6000) && await bob.waitPhase('lobby', 6000));

    for (const p of [ann, bob]) {
      r.check(`no page errors (${p.name})`, p.errors.length === 0, p.errors.slice(0, 3).join(' | '));
      r.check(`no console errors (${p.name})`, p.consoleErrors.length === 0, p.consoleErrors.slice(0, 3).join(' | '));
    }
    await ann.close();
    await bob.close();
    return r;
  } catch (err) {
    r.check('suite ran to the end', false, err instanceof Error ? `${err.message}\n${err.stack}` : String(err));
    return r;
  } finally {
    await b1.close();
    await b2.close();
    await srv.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().then((r) => { console.log(`\n${r.checks.length - r.failed.length}/${r.checks.length} checks passed`); process.exit(r.failed.length ? 1 : 0); }, (e) => { console.error(e); process.exit(1); });
}
