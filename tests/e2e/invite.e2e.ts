// End-to-end: joining a friend's room by link, through real browsers.
//
//   1. Ann creates a room. Alone in the lobby, the invite link is on show; she
//      copies it (the real clipboard). Her address bar holds the room, no name.
//   2. Bob opens exactly that link in another browser: the invitation, his name
//      field focused. He types a name, presses Enter, and is in. Ann is told.
//   3. Cy opens what Ann's ADDRESS BAR holds: the invitation again, never Ann's name.
//   4. Bob reloads: straight back to his own seat, nothing to type.
//   5. An explicit ?name=X&room=Y link still joins at once, and is cleaned.
//   6. A link with a bad code: the ordinary title screen, saying so.
//   7. A browser that blocks storage: joins, and a reload shows the invitation.
//   8. An out-of-date page and a full room: refused on the invitation, in words
//      that say what to do.
//
//   npx tsx tests/e2e/invite.e2e.ts
import NodeSocket from 'ws';
import { startServer, type ServerHandle } from '../../server/index.js';
import { MAX_PLAYERS, PROTOCOL_VERSION } from '../../shared/constants.js';
import { Player, Report, buildClient, launchBrowser, sleep } from './lib.js';

/** The server, with room for this suite's many connections from one address. */
async function startInviteServer(): Promise<ServerHandle> {
  const staticDir = await buildClient();
  for (let i = 0; i < 10; i++) {
    const port = 40000 + Math.floor(Math.random() * 10000);
    try { return await startServer({ port, staticDir, quiet: true, fast: true, limits: { socketsPerIp: 40 } }); } catch { /* port in use: try another */ }
  }
  throw new Error('could not bind a port for the game server');
}

/** What the title card shows right now. */
interface Card { invited: boolean; code: string; name: string; focused: boolean; button: string; err: string; text: string; visible: boolean }
async function card(p: Player): Promise<Card> {
  return p.page.evaluate(() => {
    const c = document.querySelector('.title-card') as HTMLElement | null;
    const screen = document.querySelector('.title-screen') as HTMLElement | null;
    const seen = (e: Element | null): boolean => !!e && getComputedStyle(e).display !== 'none';
    const name = c?.querySelector('label.field input') as HTMLInputElement | null;
    return {
      invited: !!c?.classList.contains('invited'),
      code: seen(c?.querySelector('.invitation') ?? null) ? (c?.querySelector('.invitation-code')?.textContent ?? '') : '',
      name: name?.value ?? '',
      focused: !!name && document.activeElement === name,
      button: (c?.querySelector('.btn.primary:not(.elsewhere .btn)') as HTMLElement | null)?.innerText ?? '',
      err: (c?.querySelector('.err') as HTMLElement | null)?.innerText ?? '',
      text: c?.innerText ?? '',
      visible: seen(screen) && seen(document.getElementById('screens')),
    };
  });
}
const search = (p: Player): URLSearchParams => new URL(p.page.url()).searchParams;
/** Is this element on show (itself and the lobby around it)? */
const shown = (p: Player, sel: string): Promise<boolean> => p.page.evaluate((s) => {
  const e = document.querySelector(s) as HTMLElement | null;
  return !!e && e.getClientRects().length > 0;
}, sel);
const textOf = (p: Player, sel: string): Promise<string> => p.page.evaluate((s) => (document.querySelector(s) as HTMLElement | null)?.innerText ?? '', sel);

/** A seat filler: a bare socket that says hello and stays. */
function sit(base: string, room: string, name: string): Promise<NodeSocket> {
  return new Promise((resolve, reject) => {
    const ws = new NodeSocket(`${base.replace('http', 'ws')}/ws`);
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', name, room, protocol: PROTOCOL_VERSION })));
    ws.on('message', (d) => {
      const m = JSON.parse(String(d)) as { t: string; message?: string };
      if (m.t === 'welcome') resolve(ws);
      if (m.t === 'error') reject(new Error(m.message));
    });
    ws.on('error', reject);
  });
}

export async function run(): Promise<Report> {
  const r = new Report('invite');
  const srv = await startInviteServer();
  const base = `http://127.0.0.1:${srv.port}`;
  const browser = await launchBrowser();
  const browser2 = await launchBrowser();
  const players: Player[] = [];
  const sockets: NodeSocket[] = [];
  const open = async (b: typeof browser, url: string, name: string, tag: string, opts: Parameters<typeof Player.open>[4] = {}): Promise<Player> => {
    const p = await Player.open(b, url, name, tag, opts);
    players.push(p);
    return p;
  };
  try {
    // ── 1. Ann creates a room and copies the link ──
    const ann = await open(browser, `${base}/`, 'Ann', 'inv-host');
    await ann.ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
    await ann.page.getByLabel('Your name').fill('Ann');
    await ann.page.getByText('Create a new room').click();
    r.check('the host is in a lobby', await ann.waitFor('room', async () => (await ann.room()) !== '', 10000));
    const room = await ann.room();
    const link = `${base}/?room=${room}`;
    r.check('alone, the invite is on show: the link itself and its button', await ann.waitFor('invite box', async () => (await shown(ann, '.invite-box')) && (await shown(ann, '.invite-copy')), 5000));
    r.check('…the link shown is the room and nothing else', (await ann.page.locator('.invite-in').inputValue()) === link, await ann.page.locator('.invite-in').inputValue());
    r.check('…with a line that says what to do', /send the family this link/i.test(await textOf(ann, '.invite-lead')), await textOf(ann, '.invite-lead'));
    r.check('…and, on this computer\'s own address, a warning that it will not travel', /only opens here/i.test(await textOf(ann, '.invite-reach')), await textOf(ann, '.invite-reach'));
    await ann.shot('lobby-alone');
    await ann.page.locator('.invite-copy').click();
    r.check('copying says it copied', await ann.waitFor('copied', async () => /^Copied/.test(await textOf(ann, '.invite-said')), 5000), await textOf(ann, '.invite-said'));
    const copied = await ann.page.evaluate(() => navigator.clipboard.readText());
    r.check('the clipboard holds exactly the invite link', copied === link, copied);
    r.check('the host\'s address bar holds the room', search(ann).get('room') === room, ann.page.url());
    r.check('…and no name', !search(ann).has('name') && !/ann/i.test(ann.page.url()), ann.page.url());
    r.check('…and keeps the other parameters', search(ann).get('gfx') === 'low', ann.page.url());

    // ── 2. Bob opens exactly that link elsewhere and joins with a name and Enter ──
    const bob = await open(browser2, copied, 'Bob', 'inv-friend');
    r.check('the friend gets the invitation', await bob.waitFor('invitation', async () => (await card(bob)).invited, 15000));
    let c = await card(bob);
    r.check('…showing the room', c.code === room, c.code);
    r.check('…in the game\'s voice', /cordially invited to the reading of the will/i.test(c.text));
    r.check('…with one button', c.button === 'Take your seat' && !(await shown(bob, '.practice-row')) && !(await bob.page.getByText('Create a new room').isVisible()), c.button);
    r.check('…the name field empty and focused', c.name === '' && c.focused, JSON.stringify({ name: c.name, focused: c.focused }));
    r.check('…saying the browser will ask for the microphone, and that no is fine', /will ask to use your microphone/i.test(c.text) && /saying no is fine/i.test(c.text));
    r.check('…and no word about phones on a computer', !/phone or tablet/i.test(c.text));
    r.check('…with a labelled field for a screen reader', await bob.page.getByLabel('Your name').isVisible() && (await bob.page.getByRole('button', { name: 'Take your seat' }).count()) === 1);
    r.check('the friend has not joined anything yet', (await bob.room()) === '' && (await bob.rx()).types.welcome === undefined);
    await bob.shot('invitation');
    await bob.page.keyboard.press('Enter');
    c = await card(bob);
    r.check('Enter with no name asks for one, and joins nothing', /name/i.test(c.err) && (await bob.room()) === '', c.err);
    await bob.page.keyboard.type('Bob');
    await bob.page.keyboard.press('Enter');
    r.check('a name and Enter: the friend is in the host\'s room', await bob.waitFor('lobby', async () => (await bob.room()) === room, 10000));
    r.check('…and the lobby is on screen', await bob.waitFor('lobby shown', async () => shown(bob, '.lobby-card'), 5000));
    r.check('the friend\'s address bar holds the room and no name', search(bob).get('room') === room && !search(bob).has('name') && !/bob/i.test(bob.page.url()), bob.page.url());
    r.check('the host is told who arrived', await ann.waitFor('news', async () => (await textOf(ann, '.lobby-news')) === 'Bob has arrived.', 5000), await textOf(ann, '.lobby-news'));
    r.check('with company the invite folds away to its small button', await ann.waitFor('folded', async () => !(await shown(ann, '.invite-box')) && (await ann.page.getByText('Copy invite link').isVisible()), 5000));
    r.check('the host sees both in the family', await ann.page.evaluate(() => document.querySelectorAll('.players .player').length) === 2);
    const bobId = await bob.id();
    await ann.shot('lobby-with-friend');

    // ── 3. Cy opens what the host's address bar holds ──
    const cy = await open(browser2, ann.page.url(), 'Cy', 'inv-addressbar');
    r.check('the host\'s address-bar URL is an invitation too', await cy.waitFor('invitation', async () => (await card(cy)).invited, 15000));
    c = await card(cy);
    r.check('…with no name on it, least of all the host\'s', c.name === '' && !/\bann\b/i.test(c.text), c.name);
    await sleep(600);
    r.check('…and it joins nothing by itself', (await cy.room()) === '' && srv.rooms.rooms.get(room)?.humanCount() === 2, `humans ${srv.rooms.rooms.get(room)?.humanCount()}`);
    // The quiet way out: the ordinary title screen, code kept.
    await cy.page.getByText('Not your family?').click();
    c = await card(cy);
    r.check('the quiet way out leads to the ordinary title screen', !c.invited && await cy.page.getByText('Create a new room').isVisible() && await shown(cy, '.practice-row'));
    r.check('…with the code still filled in', (await cy.page.getByLabel('Room code').inputValue()) === room);

    // ── 4. Bob reloads: his seat, nothing to type ──
    await bob.page.reload();
    r.check('a reload brings the friend straight back', await bob.waitFor('lobby again', async () => (await bob.room()) === room, 15000));
    r.check('…to the same seat', (await bob.id()) === bobId, `${await bob.id()} vs ${bobId}`);
    r.check('…with no second Bob in the room', srv.rooms.rooms.get(room)?.humanCount() === 2, `humans ${srv.rooms.rooms.get(room)?.humanCount()}`);
    r.check('…and still no name in the address', !search(bob).has('name'), bob.page.url());
    const annId = await ann.id();
    await ann.page.reload();
    r.check('the host reloads and has her seat too', await ann.waitFor('back', async () => (await ann.room()) === room && (await ann.id()) === annId, 15000));
    r.check('…and is still the host', srv.rooms.rooms.get(room)?.hostId === annId);

    // ── 5. An explicit name-and-room link still joins at once ──
    await cy.goto(`${base}/?name=Cy&room=${room}`);
    r.check('?name=X&room=Y joins without a click', await cy.waitFor('lobby', async () => (await cy.room()) === room, 15000));
    r.check('…and the name is cleaned out of the address', await cy.waitFor('clean', async () => !search(cy).has('name') && search(cy).get('room') === room, 3000), cy.page.url());
    await cy.page.getByText('Leave').click();
    r.check('leaving clears the room from the address', await cy.waitFor('left', async () => !search(cy).has('room') && !search(cy).has('name'), 3000), cy.page.url());
    r.check('…and shows the ordinary title screen', !(await card(cy)).invited && (await card(cy)).visible);

    // ── 6. A bad code ──
    await cy.goto(`${base}/?room=NOPE1`);
    r.check('a bad code in the link: the ordinary title screen', await cy.waitFor('title', async () => (await card(cy)).visible, 15000) && !(await card(cy)).invited);
    c = await card(cy);
    r.check('…saying which code and what to do', /NOPE1/.test(c.err) && /ask for the link again/i.test(c.err), c.err);
    r.check('…joining nothing', (await cy.room()) === '');
    await cy.shot('bad-code');

    // ── 7. Storage blocked ──
    const dee = await open(browser2, link, 'Dee', 'inv-nostorage', {
      init: () => {
        for (const k of ['localStorage', 'sessionStorage']) {
          Object.defineProperty(window, k, { configurable: true, get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } });
        }
      },
    });
    r.check('with storage blocked the invitation still shows', await dee.waitFor('invitation', async () => (await card(dee)).invited, 15000));
    await dee.page.keyboard.type('Dee');
    await dee.page.keyboard.press('Enter');
    r.check('…and joins', await dee.waitFor('lobby', async () => (await dee.room()) === room, 10000));
    await dee.page.reload();
    r.check('…a reload falls back to the invitation for the same room', await dee.waitFor('invitation again', async () => (await card(dee)).invited && (await card(dee)).code === room, 15000));
    await dee.page.keyboard.type('Dee');
    await dee.page.keyboard.press('Enter');
    r.check('…from which the friend joins again', await dee.waitFor('lobby again', async () => (await dee.room()) === room, 10000));
    r.check('…with no page errors', dee.errors.length === 0, dee.errors.slice(0, 3).join(' | '));
    await dee.close();

    // ── 8. Refusals land on the invitation ──
    const old = await open(browser2, link, 'Old', 'inv-oldpage', {
      init: () => {
        const send = WebSocket.prototype.send;
        WebSocket.prototype.send = function (this: WebSocket, d: string | ArrayBufferLike | Blob | ArrayBufferView): void {
          send.call(this, typeof d === 'string' ? d.replace(/"protocol":\d+/, '"protocol":1') : d);
        };
      },
    });
    await old.waitFor('invitation', async () => (await card(old)).invited, 15000);
    await old.page.keyboard.type('Old');
    await old.page.keyboard.press('Enter');
    r.check('an out-of-date page is told to reload, on the invitation', await old.waitFor('refusal', async () => /Reload the page/.test((await card(old)).err), 8000) && (await card(old)).invited, (await card(old)).err);
    await old.close();

    // Fill every seat (the suite's own leavers still hold theirs for a while).
    const have = srv.rooms.rooms.get(room)?.humanCount() ?? 0;
    for (let i = have; i < MAX_PLAYERS; i++) sockets.push(await sit(base, room, `Seat${i}`));
    r.check(`the room is full (${MAX_PLAYERS})`, srv.rooms.rooms.get(room)?.humanCount() === MAX_PLAYERS, `humans ${srv.rooms.rooms.get(room)?.humanCount()}`);
    const eve = await open(browser2, link, 'Eve', 'inv-full');
    await eve.waitFor('invitation', async () => (await card(eve)).invited, 15000);
    await eve.page.keyboard.type('Eve');
    await eve.page.keyboard.press('Enter');
    r.check('a full room is refused in words that say what to do', await eve.waitFor('refusal', async () => /Every seat in this room is taken/.test((await card(eve)).err), 8000), (await card(eve)).err);
    c = await card(eve);
    r.check('…on the invitation, with the name kept and the button ready again', c.invited && c.visible && c.name === 'Eve' && await eve.page.getByRole('button', { name: 'Take your seat' }).isEnabled());
    r.check('…and the address still the invite link', search(eve).get('room') === room && !search(eve).has('name'), eve.page.url());
    await eve.shot('room-full');

    for (const p of [ann, bob, cy, eve]) r.check(`no page errors (${p.name})`, p.errors.length === 0, p.errors.slice(0, 3).join(' | '));
    return r;
  } catch (err) {
    r.check('suite ran to the end', false, err instanceof Error ? `${err.message}\n${err.stack}` : String(err));
    return r;
  } finally {
    for (const ws of sockets) ws.close();
    for (const p of players) await p.close();
    await browser.close();
    await browser2.close();
    await srv.close();
  }
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  run().then((r) => { console.log(`\n${r.checks.length - r.failed.length}/${r.checks.length} checks passed`); process.exit(r.failed.length ? 1 : 0); }, (e) => { console.error(e); process.exit(1); });
}
