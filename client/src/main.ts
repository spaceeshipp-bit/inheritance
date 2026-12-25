// Boot: title (name + room) -> lobby -> match -> results -> lobby.
// A link with ?room=CODE is an invitation (src/invite.ts): it asks for a name,
// or goes straight back to the seat this tab already holds (a reload). An
// explicit ?room=CODE&name=NAME joins at once. Once joined the address bar
// holds the room and never the name. In dev, ?mock=grandma or ?mock=cousin
// runs against an offline fake server (src/dev/mock.ts).
import type { MatchOptions } from '../../shared/types.js';
import './style.css';
import type { ServerMsg, RtcSignal } from '../../shared/protocol.js';
import { Sfx } from './audio/sfx.js';
import { Game } from './game.js';
import { Hud } from './hud/hud.js';
import { Screens } from './hud/screens.js';
import { labels } from './controls.js';
import { Input } from './input.js';
import { addressFor, badRoomNote, readLink, startPlan } from './invite.js';
import { BoundedQueue, Net, lobbyEndsOurMatch, savedSeat, simulatedLink, webSocketLink, type LinkFactory } from './net.js';
import { parseNetSim } from '../../shared/netsim.js';
import { clay } from './render/clay/look.js';
import { loadClayCast } from './render/clay/pack.js';
import { loadCast } from './render/cast/body.js';
import { cast } from './render/cast/look.js';
import { GameRenderer } from './render/scene.js';
import { Settings } from './settings.js';
import { GameState } from './state.js';
import { createVoice } from './voice/index.js';

const $ = (id: string) => document.getElementById(id) as HTMLElement;

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const mockRole = import.meta.env.DEV ? params.get('mock') : null;
  let factory: LinkFactory = webSocketLink();
  if (mockRole) {
    const { mockLink } = await import('./dev/mock.js');
    factory = mockLink({ role: mockRole === 'grandma' ? 'grandma' : 'cousin', phase: params.get('phase') ?? 'visit', params });
  }
  // ?netsim=150,20,2: play through a simulated slow, lossy connection (round trip ms, jitter ms, loss %).
  const netsim = parseNetSim(params.get('netsim'));
  if (netsim) {
    factory = simulatedLink(factory, netsim);
    console.info(`[netsim] ${netsim.rtt * 1000} ms round trip, ±${netsim.jitter * 1000} ms, ${netsim.loss * 100}% loss`);
  }

  const state = new GameState();
  const net = new Net(factory);
  const sfx = new Sfx();
  const voice = createVoice();
  const settings = new Settings();
  void labels.readLayout();
  if (clay()) await loadClayCast(); // ?look=clay: the claymation sample
  if (cast()) await loadCast(); // ?look=cast: the new characters
  const renderer = new GameRenderer($('stage'), settings.get().quality);
  const input = new Input(renderer.canvas);
  const hud = new Hud($('hud'), $('labels'), $('overlay'), state);
  // Settings: applied now and whenever they change (the HUD's settings panel writes them).
  hud.settings = settings;
  const applySettings = () => {
    const s = settings.get();
    renderer.setQuality(s.quality);
    renderer.calm = s.reducedMotion;
    input.applySettings(s);
    labels.set({ keys: s.keys });
    sfx.applySettings(s);
    voice.setPushToTalk(s.pushToTalk);
    voice.setVolume(s.masterVolume * s.voiceVolume);
    voice.setDevices(s.micDevice, s.outputDevice);
    screens.setPushToTalk(s.pushToTalk);
  };

  // Voice: started once we know our id (after the Join click); signals that
  // arrive before it is ready are queued (a bounded queue, emptied on leave).
  let voiceSelf = '';
  let voiceReady = false;
  let micOk: boolean | null = null;
  let peers: string[] = [];
  const pending = new BoundedQueue<{ from: string; data: RtcSignal }>(200);
  const startVoice = (selfId: string) => {
    if (voiceSelf === selfId) return;
    if (voiceSelf) { voice.stop(); voiceReady = false; }
    voiceSelf = selfId;
    voice.start({ selfId, send: (to, data) => net.send({ t: 'rtc', to, data }) })
      .then((r) => { micOk = r.micOk; }, () => { micOk = false; })
      .finally(() => {
        if (voiceSelf !== selfId) return;
        voiceReady = true;
        voice.setPeers(peers);
        for (const p of pending.drain()) voice.handleSignal(p.from, p.data);
      });
  };

  const game = new Game({
    state, send: (m) => net.send(m), serverNow: () => net.serverNow(), renderer, hud, input, sfx, voice,
    micOk: () => micOk === true,
  });

  /**
   * Drop a match this client still shows but is no longer in: it ended while we
   * were away, it went on without us (we were replaced or back too late), or
   * this tab lost its seat to another tab.
   */
  const endStaleMatch = () => {
    if (!state.match) return;
    game.end();
    state.match = null;
    state.buf = [];
    state.phase = 'lobby';
  };
  const stopVoice = () => {
    voice.stop();
    voiceSelf = '';
    voiceReady = false;
    pending.clear();
    peers = [];
  };
  /** Back to the title: no match, no voice, nothing queued. */
  const toTitle = () => {
    endStaleMatch();
    stopVoice();
    state.lobby = null;
    screens.showTitle();
  };

  let myName = '';
  /** A practice round asked for on the title screen, waiting for its room. */
  let pendingPractice: 'cousin' | 'grandma' | null = null;
  const join = (name: string, room: string, gesture = true) => {
    if (gesture) sfx.unlock();
    myName = name;
    screens.error('');
    net.connect(name, room);
  };
  const screens = new Screens($('screens'), {
    join: (name, room) => join(name, room),
    create: (name) => { pendingPractice = null; join(name, ''); },
    // A practice round: make a room, ask for practice in that role, start at once.
    practice: (name, role) => { pendingPractice = role; join(name, ''); },
    willing: (on) => net.send({ t: 'lobby', willingGrandma: on }),
    options: (o) => net.send({ t: 'lobby', options: o }),
    start: () => { sfx.unlock(); net.send({ t: 'start' }); },
    pushToTalk: (on) => settings.set({ pushToTalk: on }),
    leave: () => {
      net.leave();
      screens.setInvite(null);
      toTitle();
      history.replaceState(null, '', addressFor(location.pathname, location.search, null));
    },
    arrived: () => sfx.play('dingdong', undefined, 0.35),
    // Take the seat back from the other tab (that tab is told it is open elsewhere).
    reclaim: () => { if (myName && net.room) join(myName, net.room); },
  });
  // Settings apply now and whenever they change (renderer, input, sound, voice, the lobby's push-to-talk box).
  applySettings();
  settings.onChange(applySettings);

  net.onStatus = (s) => {
    hud.setNet(s);
    screens.setNetStatus(s);
    if (s === 'replaced') {
      // Another tab joined with our rejoin token and holds the seat now.
      toTitle();
      screens.showReplaced();
    } else if (s === 'closed' && (state.lobby || state.match)) {
      // The server turned us away (its error is on screen) or we left.
      toTitle();
    }
  };
  net.onMessage = (m: ServerMsg) => {
    if (m.t === 'rtc') {
      if (voiceReady) voice.handleSignal(m.from, m.data);
      else pending.push({ from: m.from, data: m.data });
      return;
    }
    if (m.t === 'ice') { voice.setIce(m); return; }
    if (m.t === 'peers') {
      peers = m.ids;
      if (voiceReady) voice.setPeers(m.ids);
      return;
    }
    state.ingest(m);
  };

  state.on('welcome', ({ you, room }) => {
    screens.setSelf(you);
    startVoice(you);
    // The room only: a host who copies the address must not hand out their own name.
    history.replaceState(null, '', addressFor(location.pathname, location.search, room));
  });
  state.on('error', (msg) => {
    screens.error(msg);
    if (state.inMatch) hud.toasts.push(msg, 'bad');
  });
  state.on('lobby', (m) => {
    // No match running, or one we are not in, while we still show a match: it
    // ended or went on without us (e.g. we rejoined after it finished).
    if (state.match && lobbyEndsOurMatch(m)) endStaleMatch();
    screens.updateLobby(m);
    if (pendingPractice && m.hostId === state.selfId && m.phase === 'lobby') {
      const role = pendingPractice;
      pendingPractice = null;
      net.send({ t: 'lobby', willingGrandma: role === 'grandma', options: { practice: role, fillBots: true } });
      net.send({ t: 'start' });
    } else if (!pendingPractice && m.options.practice && m.hostId === state.selfId && !state.inMatch && m.phase === 'lobby') {
      // Back in the lobby after a practice: the next match is a real one unless asked again.
      net.send({ t: 'lobby', options: { practice: null } as unknown as Partial<MatchOptions> });
    }
    if (!state.inMatch) {
      screens.showLobby();
      // The backdrop behind the lobby is where the host says the family gathers.
      const where = m.inProgress?.map ?? m.options.map;
      if (where !== 'random') renderer.setMap(where);
    }
  });
  state.on('match', () => {
    screens.hide();
    game.begin();
  });
  state.on('phase', (p) => {
    if (p.phase === 'lobby') {
      game.end();
      if (state.lobby) screens.updateLobby(state.lobby);
      screens.showLobby();
    } else {
      if (state.match) screens.hide();
      game.onPhase(p);
    }
  });
  state.on('ev', (ev) => game.onEvent(ev));
  state.on('results', () => { /* overlay picks it up */ });

  // Unlock audio on the first interaction even when auto-joined from the URL.
  const unlock = () => sfx.unlock();
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  // Mid-match, closing or reloading the tab by accident (Ctrl+W while sneaking, a
  // stray Ctrl+R) asks first. Not under automation: the e2e suites reload on purpose.
  window.addEventListener('beforeunload', (e) => {
    if (!state.inMatch || navigator.webdriver) return;
    e.preventDefault();
    e.returnValue = '';
  });

  let last = performance.now();
  const loop = (ts: number) => {
    const dt = Math.min(0.1, Math.max(0, (ts - last) / 1000));
    renderer.adapt(ts - last);
    last = ts;
    const inMatch = !!state.match && state.phase !== 'lobby';
    hud.setVisible(inMatch);
    if (inMatch) {
      game.frame(dt);
    } else {
      renderer.frameIdle(ts / 1000);
      screens.frame();
      screens.mic(voice.level('self'), voiceSelf ? micOk : null, voice.relayDown());
      voice.update({ selfRole: 'lobby', listenerPos: { x: 0, y: 0, z: 0 }, listenerYaw: 0, aidActive: false, speakers: [] });
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  // What the link asks for: straight in (an explicit name, or this tab's saved
  // seat after a reload), the invitation, or the title. Or straight into the mock.
  const link = readLink(location.search);
  screens.prefill(link.name, link.room);
  if (mockRole) join(link.name || (mockRole === 'grandma' ? 'Agatha' : 'You'), (params.get('room') ?? '').toUpperCase() || 'MOCK1', false);
  else {
    const plan = startPlan(link, (room) => savedSeat(room)?.name ?? null);
    if (plan.do === 'title') {
      if (plan.badRoom) screens.error(badRoomNote(plan.badRoom));
    } else {
      // Either way the invitation is the screen behind it: a refusal lands there.
      screens.setInvite(plan.room);
      if (plan.do === 'join') { screens.prefill(plan.name, plan.room); join(plan.name, plan.room, false); }
    }
  }

  (window as unknown as { __inh: unknown }).__inh = { state, net, input, renderer, settings };
  // The game is up: fade out the boot splash (index.html).
  const splash = document.getElementById('boot');
  if (splash) {
    splash.classList.add('gone');
    setTimeout(() => splash.remove(), 450);
  }
}

boot().catch((err: unknown) => {
  // Say so on the splash instead of leaving a blank page (most often: no WebGL).
  console.error('[boot]', err);
  const splash = document.getElementById('boot');
  if (!splash) return;
  splash.querySelector('.dots')?.remove();
  const msg = document.createElement('div');
  msg.className = 'err';
  const webgl = /webgl/i.test(String(err));
  msg.textContent = webgl
    ? 'Inheritance needs WebGL, and this browser could not start it. Try an up-to-date Chrome, Edge or Firefox, with hardware acceleration on.'
    : `Inheritance could not start: ${err instanceof Error ? err.message : String(err)}. Reloading the page usually helps.`;
  splash.appendChild(msg);
});
