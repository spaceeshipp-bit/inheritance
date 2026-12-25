// In-match HUD controller: owns the role HUD, top bar, toasts, bubbles,
// wheels, chat, the full parchment, the phase overlays, first-visit coaching,
// captions and the floating feedback words; turns game events into toasts,
// bubbles, pings, captions and effects (the shove gesture and whoosh, a
// crash's shake and "Nana heard that!"). The settings gear lives here too and
// shows on every screen.
import { key } from '../../../shared/controls.js';
import { controlsList, say, saying } from './keycaps.js';
import { EMOTES, emotesFor, type EmoteId } from '../../../shared/emotes.js';
import { QUICKCHAT, VOICE } from '../../../shared/constants.js';
import type { GameEvent } from '../../../shared/protocol.js';
import { dist, flatDist, hearingBand } from '../../../shared/senses.js';
import type { Vec3 } from '../../../shared/types.js';
import { LOUDNESS, RANGE, Sfx } from '../audio/sfx.js';
import type { SfxKind } from '../audio/synth.js';
import { cueShake } from '../render/camera.js';
import { cuePush, setBandPatterns } from '../render/characters.js';
import type { Settings, SettingsData } from '../settings.js';
import type { GameState, View } from '../state.js';
import { el, setText, show } from '../util.js';
import type { BubbleFrame } from './bubbles.js';
import { Bubbles } from './bubbles.js';
import { Captions, whereFrom } from './captions.js';
import { ChatBox } from './chat.js';
import { Coach, type CoachState } from './coach.js';
import { CousinHud } from './cousin.js';
import { Floats } from './floats.js';
import { GrandmaHud } from './grandma.js';
import { cleanText, nameOf } from './ident.js';
import { ShaftView } from './shaft.js';
import { rejectText } from './rejects.js';
import { FullParchment } from './parchment.js';
import { Intermission, RoleReveal, VoteScreen } from './phases.js';
import { EveningScreen } from './evening.js';
import { ReadingScreen } from './reading.js';
import type { ReplayView } from '../render/scene.js';
import type { SurveyAnswer, SurveyQuestion } from '../../../shared/protocol.js';
import { SettingsPanel } from './settings.js';
import { Toasts } from './toasts.js';
import { TopBar } from './topbar.js';
import { panelRects, type HudFrame, type Rect } from './types.js';
import { Wheel, type WheelKind } from './wheel.js';
import { PracticeList, markPractised } from './practicelist.js';

type Overlay = { root: HTMLElement; frame(s: GameState, now: number, t: number): void };

/** Words a cousin sees float up over a smash this close (m). */
const CRASH_FLOAT_RANGE = 16;
/** A smash this close shakes the camera a little (unless reduced motion). */
const CRASH_SHAKE_RANGE = 6;

export class Hud {
  readonly toasts = new Toasts();
  readonly bubbles = new Bubbles();
  readonly wheel = new Wheel();
  readonly chat = new ChatBox();
  private practice: PracticeList | null = null;
  /** Voice was down last frame (said once each time it goes, and once it is back). */
  private voiceWasDown = false;
  /** Said what the thunder is for, once a match. */
  private thunderTold = false;
  readonly captions = new Captions();
  readonly floats = new Floats();
  readonly settingsPanel: SettingsPanel;
  parchment: FullParchment | null = null;
  private top = new TopBar();
  private cousinHud: CousinHud | null = null;
  private grandmaHud: GrandmaHud | null = null;
  private coach: Coach | null = null;
  private roleRoot = el('div', 'role-hud');
  /** Nana playing dead: her eyelids, nearly shut, over the view. */
  private lids = el('div', 'eyelids');
  /** Shut in a coffin (Early Burial). */
  private coffin = el('div', 'coffin-dark');
  /** Going down in the dumbwaiter, and the gravy afterwards. */
  private shaft = new ShaftView();
  private overlay: Overlay | null = null;
  private overlayKey = '';
  private help = el('div', 'help-card');
  private hChip = el('button', 'h-chip hud-panel');
  private lockHint = el('div', 'lock-hint', 'Click to look around');
  private net = el('div', 'net-banner');
  private lastView: View | null = null;
  private lastPhase = '';
  /** Local seconds when the current visit began (for the coach). */
  private visitStart = 0;
  private prevShoveCd = 0;
  private lastShoveShownAt = -Infinity;
  private prevParchment = false;
  private prevStolen = false;
  private rects: Rect[] = [];
  private rectsAt = 0;
  private prefs: SettingsData | null = null;
  private store: Settings | null = null;
  onVote: (id: string) => void = () => {};
  onSurvey: (q: SurveyQuestion, a: SurveyAnswer) => void = () => {};
  onRead: () => void = () => {};
  onParchmentSet: (target: string, value: number) => void = () => {};

  constructor(private hudRoot: HTMLElement, labels: HTMLElement, private overlayRoot: HTMLElement, private s: GameState) {
    this.hChip.type = 'button';
    this.hChip.append(saying('span', '', key('help')), el('span', '', 'Controls'));
    this.hChip.title = 'Show the controls';
    this.hChip.addEventListener('click', () => this.toggleHelp());
    hudRoot.append(this.lids, this.coffin, this.shaft.lens, this.shaft.root, this.roleRoot, this.top.root, this.toasts.root, this.chat.root, this.lockHint, this.hChip, this.captions.root);
    labels.append(this.bubbles.root, this.floats.root);
    // Wheels and the controls card sit above the phase cards (style.css), so the
    // intermission's wheels and "Press H any time" on the role card both show.
    overlayRoot.append(this.wheel.root, this.help);
    document.body.appendChild(this.net);
    show(this.help, false);
    show(this.net, false);
    this.bubbles.itemOf = (id) => s.cousin(id)?.item;
    this.settingsPanel = new SettingsPanel(() => this.store);
    this.settingsPanel.canOpenWithEscape = () => this.s.inMatch && !this.wheel.isOpen && !this.parchment?.isOpen && !this.chat.isOpen;
    // Closing the panel takes the mouse back only where the game still wants it (not over the vote or the lobby).
    this.settingsPanel.canRelock = () => {
      const p = this.s.phase;
      return this.s.inMatch && (p === 'visit' || p === 'intermission') && !this.parchment?.isOpen && !this.chat.isOpen && !this.wheel.isOpen;
    };
  }

  /** Player settings: the settings panel edits them; the HUD applies the ones it owns. */
  get settings(): Settings | null { return this.store; }
  set settings(st: Settings | null) {
    this.store = st;
    if (!st) return;
    st.onChange((d) => this.applySettings(d));
    this.applySettings(st.get());
  }

  private applySettings(d: SettingsData): void {
    this.prefs = d;
    document.body.classList.toggle('reduced-motion', d.reducedMotion);
    this.floats.calm = d.reducedMotion;
    document.body.classList.toggle('band-patterns', d.bandPatterns);
    setBandPatterns(d.bandPatterns);
    this.captions.enabled = d.captions;
    if (!d.captions) this.captions.clear();
  }

  setNet(status: string): void {
    show(this.net, status === 'reconnecting' || status === 'connecting');
    setText(this.net, status === 'reconnecting' ? 'Connection lost - reconnecting...' : 'Connecting...');
  }

  startMatch(): void {
    this.endMatch();
    const m = this.s.match;
    if (!m) return;
    this.thunderTold = false;
    // A practice round: its checklist, for whoever is practising (the host, in their practised role).
    if (m.options.practice && m.options.practice === m.role) {
      this.practice = new PracticeList(m.options.practice);
      this.roleRoot.appendChild(this.practice.root);
    }
    if (m.role === 'grandma') {
      this.grandmaHud = new GrandmaHud(m.cousins, m.prefCards ?? []);
      this.roleRoot.appendChild(this.grandmaHud.root);
      this.parchment = new FullParchment(m.cousins, this.s.name(m.grandmaId), m.options.map);
      this.parchment.onSet = (t, v) => this.onParchmentSet(t, v);
      this.overlayRoot.appendChild(this.parchment.root);
    } else {
      const me = m.cousins.find((c) => c.id === this.s.selfId) ?? m.cousins[0];
      this.cousinHud = new CousinHud(me, m.cousins);
      this.roleRoot.appendChild(this.cousinHud.root);
    }
    this.coach = new Coach(m.role);
    (this.cousinHud ?? this.grandmaHud)?.leftCol.appendChild(this.coach.root);
    this.help.innerHTML = '';
    this.help.append(saying('div', 'pref-title', `Controls (${key('help')} to close)`), controlsList(m.role, true),
      el('div', 'help-keys muted', 'Esc: settings (press it twice while the mouse is captured). Change the keys there.'));
    this.prevShoveCd = 0;
    this.prevParchment = false;
    this.prevStolen = false;
    this.lastPhase = '';
  }

  endMatch(): void {
    this.practice?.root.remove();
    this.practice = null;
    this.cousinHud?.root.remove();
    this.grandmaHud?.root.remove();
    this.parchment?.root.remove();
    this.cousinHud = this.grandmaHud = null;
    this.parchment = null;
    this.coach = null;
    this.setOverlay(null, '');
    this.toasts.clear();
    this.bubbles.clear();
    this.floats.clear();
    this.captions.clear();
    if (this.wheel.isOpen) this.wheel.close();
    this.chat.close();
    show(this.help, false);
  }

  /** Hide every in-match element (title/lobby screens). */
  setVisible(on: boolean): void { show(this.hudRoot, on); show(this.overlayRoot, on); }

  /** A key or button on the pages a match ends on. */
  evening(a: 'pagePrev' | 'pageNext' | 'savePaper' | 'enough'): void { if (this.overlay instanceof EveningScreen) this.overlay.act(a); }

  toggleHelp(): void { show(this.help, this.help.style.display === 'none'); }

  openWheel(kind: WheelKind): void {
    const s = this.s;
    if (kind === 'gesture' || kind === 'dance') {
      const list = emotesFor(s.role === 'grandma' ? 'grandma' : 'cousin', kind);
      const note = (t: string) => (s.role === 'grandma' ? undefined : t === 'sweet' ? 'flattery' : t === 'rude' ? 'rude' : undefined);
      this.wheel.open(kind, kind === 'gesture' ? 'Gesture...' : 'Dance...', list.map((d) => ({ label: d.name, note: d.id === 'our-secret' ? 'promise it all' : note(d.tone) })));
      return;
    }
    if (kind === 'quick') {
      const lines = s.role === 'grandma' ? QUICKCHAT.grandma : QUICKCHAT.cousin;
      this.wheel.open('quick', 'Say...', lines.map((l) => ({ label: l })));
    } else {
      const others = (s.match?.cousins ?? []).filter((c) => c.id !== s.selfId);
      this.wheel.open('tattle', 'Tattle on...', others.map((c) => ({ label: nameOf(s, c.id), color: c.color })));
    }
  }

  /** Close the wheel; returns what was picked. */
  closeWheel(): { kind: WheelKind; line?: number; accused?: string; emote?: EmoteId } | null {
    const kind = this.wheel.kind;
    const i = this.wheel.close();
    if (i < 0) return null;
    // The first-visit tip counts a line actually said, not a wheel opened and shut.
    if (kind === 'quick') { this.coach?.note('quick'); return { kind, line: i }; }
    if (kind === 'gesture' || kind === 'dance') {
      const d = emotesFor(this.s.role === 'grandma' ? 'grandma' : 'cousin', kind)[i];
      return d ? { kind, emote: d.id } : null;
    }
    const others = (this.s.match?.cousins ?? []).filter((c) => c.id !== this.s.selfId);
    return others[i] ? { kind, accused: others[i].id } : null;
  }

  onEvent(ev: GameEvent): void {
    const s = this.s;
    const me = s.selfId;
    const g = s.role === 'grandma';
    const t = this.toasts;
    const nm = (id: string) => nameOf(s, id);
    switch (ev.e) {
      case 'bubble':
        if (ev.tannoy) {
          // Over the tannoy: an announcement everyone gets as a banner (Grandma: whoever it was, if she saw them).
          const who = ev.from ? nm(ev.from) : null;
          t.push(`TANNOY${who ? ` (${who})` : ''}: “${cleanText(ev.text)}”`, 'moment', 5);
          break;
        }
        // Grandma: an unseen speaker comes as from '' with a rough `pos` (the bubble floats
        // there). With neither, there is nowhere to float it: an unattributed line instead.
        if (ev.from || ev.pos) this.bubbles.add(ev.from, ev.text, ev.quick, ev.whisper, ev.pos);
        else if (!this.captions.enabled) t.push(`Someone says: “${ev.text}”`, 'info', 3);
        this.captionSpeech(ev);
        break;
      case 'will': {
        if (g && (ev.via === 'bless' || ev.via === 'tut')) this.coach?.note(ev.via);
        // Parchment edits show on the will itself; a takeover has its own server notice.
        if (ev.via !== 'bless' && ev.via !== 'tut') break;
        const n = Math.abs(ev.moved);
        const name = ev.target === me ? 'you' : nm(ev.target);
        const why = ev.reason ? ` (${ev.reason})` : '';
        if (g) t.push(ev.via === 'bless' ? `Blessed ${name} +${n}${why}` : `Tutted at ${name} -${n}${why}`, ev.via === 'bless' ? 'good' : 'bad', 2.5);
        else t.push(ev.via === 'bless' ? `Nana blesses ${name} (+${n})${why}` : `Nana tuts at ${name} (-${n})${why}`, ev.target === me ? (ev.via === 'bless' ? 'good' : 'bad') : 'info', 3);
        break;
      }
      case 'will-rejected':
        // With the full parchment open, the sheet says it in one line instead (review P7).
        if (this.parchment?.isOpen) this.parchment.rejected(ev.reason);
        else t.push(rejectText(ev.reason), 'warn', 3);
        break;
      case 'wish': if (ev.wish) t.push(g ? `You fancy: ${ev.wish.text}` : `Nana wishes: ${ev.wish.text}`, 'info', 4); break;
      case 'wish-done':
        t.push(ev.by === me ? 'You granted Nana\'s wish!' : `${nm(ev.by)} granted Nana's wish!`, ev.by === me ? 'good' : 'info', 4);
        this.captions.sound('Ding! A wish granted', 3);
        break;
      case 'found': {
        const c = s.cousin(ev.owner);
        t.push(`You found ${c ? `${nm(c.id)}'s ${c.itemName}` : 'something'}! What is THAT doing here?`, 'warn', 5);
        break;
      }
      case 'tattle':
        if (g) t.push(`${nm(ev.from)} tattles: it was ${nm(ev.accused)}!`, 'warn', 4);
        else if (ev.accused === me) t.push(`${nm(ev.from)} tattled on you!`, 'bad', 4);
        break;
      case 'practice':
        this.practice?.update(ev.done, ev.all);
        if (ev.all && s.match?.options.practice) markPractised(s.match.options.practice);
        break;
      case 'promise':
        t.push(ev.again ? 'Nana whispers: “Still you, dear. Still not a word.”' : 'Nana whispers: “It is all going to you, dear. Not a word to the others.”', 'good', 6);
        break;
      case 'gesture': {
        // Aimed at you, or (Grandma) something she clearly saw a cousin do.
        const d = EMOTES[ev.emote];
        const who = ev.by === s.grandmaId ? 'Nana' : nm(ev.by);
        if (ev.at === me) t.push(`${who} ${d.atYou}`, d.tone === 'rude' ? 'bad' : d.tone === 'sweet' ? 'good' : 'warn', 3.5);
        else if (g) t.push(`${who} ${d.does}${ev.at ? ` at ${nm(ev.at)}` : ''}.`, 'info', 3);
        break;
      }
      case 'summon':
        t.push(g ? 'You ring for the family. Who comes running?' : 'Nana summons everyone to her side!', 'warn', 4);
        this.soundCaption('summon', ev.pos, "Nana's bell");
        break;
      case 'summon-ignored': if (ev.ids.length) t.push(`Ignored your summons: ${ev.ids.map(nm).join(', ')}`, 'bad', 5); break;
      case 'shove':
        // Everyone sees the shover's arms go out when a shove lands (Grandma only if she saw who).
        if (ev.by && ev.by !== me) cuePush(ev.by);
        // Our own shove that the server held over from a press near the end of the cooldown
        // (COUSIN.shoveBuffer): the press itself showed nothing, so show it as it lands.
        if (ev.by === me && performance.now() - this.lastShoveShownAt > 600) this.showOwnShove();
        if (ev.victim === me) t.push(ev.by ? `Shoved by ${nm(ev.by)}!` : 'Shoved!', 'bad', 2.5);
        if (ev.by === me && ev.victim) this.floats.add('SHOVED!', 'hit', this.headOf(ev.victim, ev.pos), 1.2, 30);
        this.soundCaption('oof', ev.pos, 'Oof!');
        break;
      case 'cane':
        if (ev.victim === me) t.push("Nana's cane! Ouch.", 'bad', 2.5);
        this.soundCaption('cane', ev.pos, 'Cane whack!');
        break;
      case 'specs-off':
        t.push(g ? 'Your spectacles! Knocked clean off!' : "Nana's spectacles went flying!", g ? 'bad' : 'info', 3);
        this.soundCaption('clink', ev.pos, 'Clink: spectacles');
        break;
      case 'whistle': this.soundCaption('whistle', ev.pos, 'Hearing-aid whistle'); break;
      case 'quill': this.soundCaption('quill', ev.pos, 'Quill scratching'); break;
      case 'collapse': this.soundCaption('thud', ev.pos, g ? 'Thud (you, hitting the carpet)' : 'Thud! Nana collapsed'); break;
      case 'risen': this.soundCaption('gasp', ev.pos, 'Gasp! Nana is up again'); break;
      case 'yowl': this.soundCaption('yowl', ev.pos, 'YOWL! (the cat)'); break;
      case 'buried':
        this.soundCaption('slam', ev.pos, ev.id === this.s.selfId ? 'SLAM. (The lid. You are inside.)' : ev.id ? `SLAM! ${nm(ev.id)} is in a coffin` : 'SLAM! (a coffin lid)');
        break;
      case 'knock': this.soundCaption('knock', ev.pos, 'Knock knock (from inside a coffin)'); break;
      case 'dumbwaiter':
        if (ev.id === me) this.captions.sound('CLAP! (The doors. You have been sent down.)', 3);
        else this.soundCaption('hatch', ev.pos, ev.id ? `CLAP! ${nm(ev.id)} has been sent down` : 'CLAP! (the dumbwaiter has somebody)');
        this.soundCaption('hoist', ev.pos, 'Squeak... squeak... (the dumbwaiter)');
        break;
      case 'ring':
        if (this.lastView?.self?.riding) this.captions.sound('Ding-a-ling! (You. Nobody is coming.)', 2);
        else this.soundCaption('jingle', ev.pos, 'Ding-a-ling! (from inside the dumbwaiter)');
        break;
      case 'delivered':
        if (ev.id === me) this.captions.sound('Ding! SPLAT. (You are served.)', 4);
        else this.soundCaption('splat', ev.pos, ev.id ? `Ding! SPLAT. ${nm(ev.id)} is served, in gravy` : 'Ding! SPLAT. (something has been served)');
        break;
      case 'dingdong': this.captions.sound('Ding-dong (the tannoy)', 3); break;
      case 'thunder':
        this.captions.sound(g ? 'THUNDER (you hear nothing)' : 'THUNDER (Nana hears nothing)', 3);
        // The first time in a match, say what it is for.
        if (!this.thunderTold) {
          this.thunderTold = true;
          t.push(g ? 'Thunder! While it rolls you cannot hear a thing. Keep your eyes open.' : 'Thunder! While it rolls Nana hears nothing at all. Time your crashes to it.', 'info', 5);
        }
        break;
      case 'crash':
        this.grandmaHud?.crash(ev.pos, !!ev.favourite);
        if (ev.favourite) t.push('MY FAVOURITE! Who did that?!', 'bad', 4);
        this.crashFeedback(ev.pos);
        break;
      case 'moment': t.push(cleanText(ev.moment.text), 'moment', 5); break;
      case 'toast': t.push(cleanText(ev.text), 'info', 4); break;
      default: break;
    }
  }

  /** Where to float a word over someone: their head if we have it, else the event position. */
  private headOf(id: string, fallback: Vec3): Vec3 {
    const c = this.lastView?.chars.get(id);
    const p = c?.pos ?? fallback;
    return { x: p.x, y: p.y + 2.1, z: p.z };
  }

  /** A smash: the thrower and anyone near get a "CRASH!", a jolt, and know whether Nana heard (review P9). */
  private crashFeedback(pos: Vec3): void {
    const view = this.lastView;
    const me = view?.self;
    if (!me) return;
    if (me.riding) { this.captions.sound('Crash! (somewhere up there)', 4); return; }
    const d = dist(me.pos, pos);
    this.captions.sound(`Crash! ${whereFrom(me.pos, me.yaw, pos)}`, 4);
    if (this.s.role === 'grandma') return;
    // Above the dust cloud, not on it.
    if (d < CRASH_FLOAT_RANGE) this.floats.add('CRASH!', d < CRASH_SHAKE_RANGE ? 'crash big' : 'crash', { x: pos.x, y: pos.y + 1.6, z: pos.z }, 1.6, 40);
    if (d < CRASH_SHAKE_RANGE && !this.prefs?.reducedMotion) cueShake(0.05 + 0.17 * (1 - d / CRASH_SHAKE_RANGE));
    const g = view?.grandma;
    const sense = this.s.senseOf(g ?? null);
    if (g && sense) {
      const band = hearingBand(dist(g.pos, pos) / (LOUDNESS.crash ?? 1), sense.aidActive);
      if (sense.thunder) { if (band !== 'silent') this.cousinHud?.nanaHeard('Under the thunder: Nana heard nothing', true); }
      else if (band !== 'silent') this.cousinHud?.nanaHeard(band === 'clear' ? 'Nana heard that!' : 'Nana heard that (muffled)');
    }
  }

  /** Caption a sound if this player could hear it (cousins: the effect's range; Grandma: her ears). */
  private soundCaption(kind: SfxKind, pos: Vec3, text: string): void {
    const me = this.lastView?.self;
    if (!me) { this.captions.sound(text); return; }
    // Going down in the dumbwaiter: nothing gets through the brickwork.
    if (me.riding) return;
    const d = dist(me.pos, pos);
    if (this.s.role === 'grandma') {
      if (hearingBand(d / (LOUDNESS[kind] ?? 1), !!me.aidActive) === 'silent') return;
    } else {
      const range = RANGE[kind];
      if (range !== undefined && d > range) return;
    }
    this.captions.sound(`${text} ${d < 2.5 ? '' : `(${whereFrom(me.pos, me.yaw, pos)})`}`.trim());
  }

  /** Caption a line of speech as this player heard it. */
  private captionSpeech(ev: Extract<GameEvent, { e: 'bubble' }>): void {
    const s = this.s;
    const me = this.lastView?.self;
    if (!ev.from) {
      // Grandma could not see who spoke: say only where it came from.
      const where = me && ev.pos ? whereFrom(me.pos, me.yaw, ev.pos) : '';
      if (ev.text === '…' || ev.text === '...') this.captions.sound(`Mumbling${where ? `, ${where}` : ''}`);
      else this.captions.speech(`Someone${where ? `, ${where}` : ''}`, ev.text, { whisper: ev.whisper });
      return;
    }
    const speaker = this.lastView?.chars.get(ev.from);
    if (ev.whisper && ev.from !== s.selfId && me && speaker && dist(me.pos, speaker.pos) > VOICE.whisperRange + 0.5) return;
    if (ev.text === '…' || ev.text === '...') { this.captions.sound(`${nameOf(s, ev.from)} mumbles`); return; }
    const who = ev.from === s.selfId ? 'You' : ev.from === s.grandmaId ? 'Nana' : nameOf(s, ev.from);
    this.captions.speech(who, ev.text, { whisper: ev.whisper, color: s.cousin(ev.from)?.color });
  }

  /** While What Nana Saw plays at the reading: the frame to draw instead of the usual shot. */
  replayView(): ReplayView | null {
    return this.overlay instanceof ReadingScreen ? this.overlay.replayView() : null;
  }

  private setOverlay(o: Overlay | null, key: string): void {
    if (key === this.overlayKey) return;
    if (o) this.toasts.clear();
    this.overlay?.root.remove();
    this.overlay = o;
    this.overlayKey = key;
    if (o) this.overlayRoot.appendChild(o.root);
  }

  /** Show the card for `key`, building it only when it is not the one already up. */
  private wantOverlay(key: string, make: () => Overlay): void {
    if (key !== this.overlayKey) this.setOverlay(make(), key);
  }

  /** Pick the phase overlay for the current phase (runs every frame: cards are built once, not per frame). */
  private syncOverlay(): void {
    const s = this.s;
    const reading = s.reading, results = s.results;
    switch (s.phase) {
      case 'roles': this.wantOverlay('roles', () => new RoleReveal(s)); break;
      case 'intermission': this.wantOverlay(`int-${s.visit}`, () => new Intermission(s)); break;
      case 'reading': if (reading) this.wantOverlay('reading', () => new ReadingScreen(s, reading)); break;
      case 'vote': this.wantOverlay('vote', () => new VoteScreen(s, (id) => this.onVote(id))); break;
      case 'results': if (results) this.wantOverlay('results', () => new EveningScreen(s, results, (q, a) => this.onSurvey(q, a), () => this.onRead())); break;
      default: this.setOverlay(null, ''); break;
    }
  }

  /** What the coach looks at this frame. */
  private coachState(f: HudFrame): CoachState {
    const s = this.s;
    const me = f.view.self;
    const g = f.view.grandma;
    let markNear = false, cousinNear = false, holdingStolen = false;
    if (me && s.role === 'cousin') {
      const props = [...f.view.props.values()];
      for (const o of f.view.chars.values()) {
        if (o.id === me.id || o.role !== 'cousin' || o.state === 'sleeping' || Math.abs(o.pos.y - me.pos.y) > 1.2) continue;
        const d = flatDist(me.pos, o.pos);
        if (d < 3) cousinNear = true;
        const it = props.find((p) => p.kind === 'item' && p.owner === o.id);
        if (d < 4 && it && it.heldBy === o.id && o.holding !== it.id) markNear = true;
      }
      const held = me.holding ? f.view.props.get(me.holding) : undefined;
      holdingStolen = held?.kind === 'item' && !!held.owner && held.owner !== s.selfId;
    }
    return {
      role: s.role ?? 'cousin', visitT: f.t - this.visitStart,
      nanaDist: me && g ? flatDist(me.pos, g.pos) : Infinity, markNear, cousinNear, holdingStolen,
      aidOrSpecs: !!me?.aidActive || !!me?.specsActive,
    };
  }

  /** Our own shove: the arms go out and the air whooshes, whether or not it hits. */
  private showOwnShove(): void {
    this.lastShoveShownAt = performance.now();
    cuePush(this.s.selfId);
    Sfx.main?.play('whoosh', undefined, 0.8);
  }

  /** Feedback for the player's own actions this frame (review P12) and notes for the coach. */
  private actionFeedback(f: HudFrame): void {
    const s = this.s;
    const me = f.view.self;
    if (s.role === 'cousin') {
      // The shove cooldown jumps up the moment a shove goes out: show it, hit or miss.
      if (f.shoveCd > this.prevShoveCd + 0.3) {
        this.showOwnShove();
        this.coach?.note('shove');
        if (!this.cousinHud?.shoveTargetId) this.floats.add('whiff', 'whiff', null, 0.9, 24);
      }
      const held = me?.holding ? f.view.props.get(me.holding) : undefined;
      const stolen = held?.kind === 'item' && !!held.owner && held.owner !== s.selfId;
      if (stolen && !this.prevStolen) this.coach?.note('pinch');
      this.prevStolen = stolen;
      if ((me?.plant ?? 0) > 0) this.coach?.note('plant');
    }
    this.prevShoveCd = f.shoveCd;
    const open = !!this.parchment?.isOpen;
    if (open && !this.prevParchment) this.coach?.note('parchment');
    this.prevParchment = open;
  }

  frame(f: HudFrame, bubbles: BubbleFrame): void {
    const s = this.s;
    this.lastView = f.view;
    this.syncOverlay();
    if (s.phase !== this.lastPhase) {
      if (s.phase === 'visit') this.visitStart = f.t;
      this.lastPhase = s.phase;
    }
    const live = s.phase === 'visit' || s.phase === 'roles' || s.phase === 'intermission';
    const visit = s.phase === 'visit';
    if (f.voiceDown !== this.voiceWasDown) {
      this.voiceWasDown = f.voiceDown;
      this.toasts.push(f.voiceDown ? `Voice is down: nobody can hear anybody. ${key(s.role === 'grandma' ? 'quick' : 'compliment')} still says a line.` : 'Voice is back.', f.voiceDown ? 'warn' : 'good', 6);
    }
    this.lids.classList.toggle('on', visit && s.role === 'grandma' && !!f.view.self?.dead);
    // Shut in a coffin: dark, a sliver of light round the lid, and how to pass the time.
    const buried = visit && !!f.view.self?.buried;
    this.coffin.classList.toggle('on', buried);
    if (buried) say(this.coffin, `It is very dark in here. ${key('interact')} to knock.`);
    // In the dumbwaiter there is nothing else to see or do.
    const riding = visit && !!f.view.self?.riding;
    this.shaft.frame(riding, f.t);
    show(this.roleRoot, visit && !riding);
    show(this.top.root, live);
    show(this.hChip, live);
    const nowMs = performance.now();
    if (nowMs - this.rectsAt > 300) {
      this.rectsAt = nowMs;
      this.rects = [...panelRects(this.hudRoot, '.hud-panel', 30), ...panelRects(document.body, '.gear-btn', 30)];
    }
    if (visit) {
      this.cousinHud?.frame(f, bubbles.headPos, this.rects);
      this.grandmaHud?.frame(f, this.rects);
      this.parchment?.frame(s.shares, s.willAvail);
      this.actionFeedback(f);
      this.coach?.frame(this.coachState(f), f.dt);
    }
    this.top.frame(s, f.now);
    this.overlay?.frame(s, f.now, f.t);
    // A phase card owns the screen: no toasts, bubbles or floating words bleeding through it.
    // In the intermission (people still chat and dance) the captions stay, clear of the card.
    show(this.toasts.root, !this.overlay);
    show(this.bubbles.root, !this.overlay);
    show(this.floats.root, !this.overlay);
    show(this.captions.root, !this.overlay || this.overlay instanceof Intermission);
    // With the full parchment open, notices move to the right, clear of the sheet.
    this.toasts.root.classList.toggle('side', !!this.parchment?.isOpen);
    this.toasts.frame();
    if (!this.overlay) this.bubbles.frame(bubbles);
    this.floats.frame(f.project, window.innerWidth, window.innerHeight);
    this.captions.frame();
    const needLock = visit && !f.pointerLocked && f.device === 'kbm' && !this.parchment?.isOpen && !this.chat.isOpen && !this.settingsPanel.isOpen && s.role === 'grandma';
    show(this.lockHint, needLock);
  }
}
