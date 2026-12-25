// End-to-end: Room Service. The manor's dumbwaiter through two real browsers.
//
// Ann is Grandma, Bob is a cousin, bots sit still.
//   1. Bob shoves a bot into the hatch under the gallery with the shove key:
//      his page is offered it, sees the passenger go, and sees them come out
//      brown; Nana's page is not told where they are meanwhile.
//   2. Somebody does it to Bob: the shaft, the bell, no walking out of it
//      whatever he holds down, then the scullery and the gravy.
//
//   npx tsx tests/e2e/dumbwaiter.e2e.ts
import type { Match } from '../../server/match.js';
import { knockback } from '../../server/physics.js';
import { DUMBWAITER } from '../../shared/constants.js';
import { MANOR } from '../../shared/maps/manor.js';
import { Player, Report, flat, gather, launchBrowser, setWilling, sleep, startGameServer } from './lib.js';

const HATCH = MANOR.boxes.find((b) => b.label === 'Dumbwaiter hatch hall')!;
const X = (HATCH.min.x + HATCH.max.x) / 2, FACE = HATCH.max.z;
const OUT = MANOR.dumbwaiter!.out;

function put(m: Match, id: string, x: number, z: number): void {
  const c = m.chars.get(id)!;
  c.body.pos = { x, y: 0, z };
  c.body.vel = { x: 0, y: 0, z: 0 };
  c.body.onGround = true;
  c.guess = null;
}

const shaftOn = (p: Player): Promise<boolean> => p.page.evaluate(() => !!document.querySelector('.shaft-dark.on'));
const seesOnPage = async (p: Player, id: string): Promise<boolean> => !!(await p.char(id));

export async function run(): Promise<Report> {
  const r = new Report('dumbwaiter');
  const srv = await startGameServer({ visitSeconds: 900, seed: 4242, botsIdle: true });
  const base = `http://127.0.0.1:${srv.port}`;
  const browser = await launchBrowser();
  const browser2 = await launchBrowser();
  let ann: Player | null = null;
  let bob: Player | null = null;
  try {
    ann = await Player.open(browser, `${base}/?name=Ann`, 'Ann', 'dw-grandma');
    bob = await Player.open(browser2, `${base}/`, 'Bob', 'dw-cousin');
    const room = await gather(ann, [bob], base);
    await setWilling(ann, true);
    const bobId = await bob.id();
    await ann.page.getByText('Start the visit').click();
    r.check('the visit begins', await ann.reached('visit', 30000) && await bob.reached('visit', 30000));
    const m = srv.rooms.rooms.get(room)?.match as Match | undefined;
    if (!m) { r.check('server created the match', false); return r; }
    r.check('it is the manor', m.mapDef.id === 'manor', m.mapDef.id);
    const [bot, other] = m.cousinIds.filter((id) => id !== bobId);
    put(m, other, -6, 2);
    await sleep(800);
    await bob.lock();

    // ── 1. Bob sends a bot down ──
    put(m, m.grandmaId!, X - 2.6, FACE + 4.5);
    await ann.faceTo({ x: X, z: FACE });
    put(m, bot, X, FACE + 1.3);
    put(m, bobId, X, FACE + 2.3);
    await bob.setYaw(0);
    await sleep(600);
    const offered = await bob.waitFor('prompt', async () => /dumbwaiter/i.test(await bob!.page.evaluate(() => document.body.innerText)), 5000);
    r.check('his page offers to shove them into the dumbwaiter', offered);
    r.check('Nana can see the victim beforehand', await seesOnPage(ann, bot));
    await bob.shot('about-to');
    await bob.tap('KeyF');
    r.check('down they go', await bob.waitFor('ride', async () => !!(await bob!.char(bot))?.riding, 4000, 50));
    await sleep(400);
    r.check('Nana\'s page is not told where the passenger is', !(await seesOnPage(ann, bot)));
    r.check('it is in the log as his doing', m.log.events.some((e) => e.kind === 'dumbwaiter' && e.by === bobId && e.victim === bot));
    await bob.shot('doors-shut');
    r.check('they come out brown', await bob.waitFor('gravy', async () => { const c = await bob!.char(bot); return !!c && !c.riding && !!c.gravy; }, (DUMBWAITER.ride + 4) * 1000));
    const outAt = m.chars.get(bot)!.body.pos;
    r.check('…in the scullery', flat(outAt, OUT) < 3.5, `${flat(outAt, OUT).toFixed(1)} m from the way out`);

    // ── 2. Bob goes down himself ──
    const before = (await bob.rx()).events.ring ?? 0;
    put(m, bot, 18.2, -4.5);
    put(m, bobId, X, FACE + 1.3);
    await sleep(500);
    knockback(m.chars.get(bobId)!, { x: 0, z: -1 }, 6, 2, other, m.time);
    r.check('his screen goes dark: he is in the shaft', await bob.waitFor('shaft', () => shaftOn(bob!), 4000, 50));
    await bob.page.keyboard.down('KeyW');
    await sleep(1200);
    await bob.tap('KeyE', 150);
    r.check('E rings the bell', await bob.waitFor('ding', async () => ((await bob!.rx()).events.ring ?? 0) > before, 2500, 50));
    const shown = await bob.page.evaluate(() => {
      const s = (window as unknown as { __inh: { state: { selfDisplay?: { x: number; z: number } | null } } }).__inh.state;
      return s.selfDisplay ? { x: s.selfDisplay.x, z: s.selfDisplay.z } : null;
    });
    const real = m.chars.get(bobId)!;
    r.check('holding W does not walk his own screen out of the hatch', !!real.riding && !!shown && Math.hypot(shown.x - real.body.pos.x, shown.z - real.body.pos.z) < 0.3,
      shown ? `${Math.hypot(shown.x - real.body.pos.x, shown.z - real.body.pos.z).toFixed(2)} m off` : 'no position');
    r.check('Nana\'s page has lost him', !(await seesOnPage(ann, bobId)));
    await bob.shot('in-the-shaft');
    await bob.page.keyboard.up('KeyW');
    r.check('the lights come back in the scullery', await bob.waitFor('out', async () => !(await shaftOn(bob!)), (DUMBWAITER.ride + 3) * 1000, 50));
    await sleep(500);
    await bob.shot('delivered');
    const me = await bob.me();
    r.check('…and he is covered in gravy', !!me?.gravy && flat(me.pos, OUT) < 3.5, me ? `${flat(me.pos, OUT).toFixed(1)} m from the way out` : 'no snapshot');
    await bob.waitFor('up', async () => m.chars.get(bobId)!.state === 'normal', 5000);
    const from = { ...m.chars.get(bobId)!.body.pos };
    await bob.setYaw(0);
    await bob.page.keyboard.down('KeyW');
    r.check('he can walk again', await bob.waitFor('walk', async () => flat(m.chars.get(bobId)!.body.pos, from) > 0.8, 8000));
    await bob.page.keyboard.up('KeyW');
    r.check('the gravy dries', await bob.waitFor('dry', async () => !(await bob!.me())?.gravy, (DUMBWAITER.gravy + 5) * 1000, 500));
    for (const p of [ann, bob]) r.check(`no page errors (${p.name})`, p.errors.length === 0 && p.consoleErrors.length === 0, [...p.errors, ...p.consoleErrors].slice(0, 3).join(' | '));
    return r;
  } catch (err) {
    r.check('suite ran to the end', false, err instanceof Error ? `${err.message}\n${err.stack}` : String(err));
    return r;
  } finally {
    await ann?.close();
    await bob?.close();
    await browser.close();
    await browser2.close();
    await srv.close();
  }
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  run().then((r) => { console.log(`\n${r.checks.length - r.failed.length}/${r.checks.length} checks passed`); process.exit(r.failed.length ? 1 : 0); }, (e) => { console.error(e); process.exit(1); });
}
