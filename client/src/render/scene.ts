// The Three.js scene: manor, lights, characters, props, cameras, and Grandma's
// degraded-vision pipeline. One instance lives for the whole session.
import * as THREE from 'three';
import { COUSINS, type ItemKey } from '../../../shared/constants.js';
import { canIdentify, visionBand, type GrandmaSenseState, type VisionBand } from '../../../shared/senses.js';
import type { CharSnap, PropSnap, ReplayNana, ReplaySeen, Role, Vec3, WishInfo } from '../../../shared/types.js';
import type { AshPrint } from '../../../shared/protocol.js';
import type { Quality } from '../settings.js';
import type { View } from '../state.js';
import { damp, hashStr } from '../util.js';
import { CameraRig } from './camera.js';
import { CharacterModel, type Degrade } from './characters.js';
import { castStage, hallReady } from './cast/hall.js';
import { cast } from './cast/look.js';
import { clay } from './clay/look.js';
import { ClayStage } from './clay/stage.js';
import { applyBakedLight } from './baked.js';
import { buildMap, type MapView } from './map.js';
import { mapById, type MapId } from '../../../shared/map.js';
import { GravyFx, setGravyLight } from './gravy.js';
import { AshPrints } from './prints.js';
import { PropViews } from './props.js';
import { GrandmaVision, visionParams } from './vision.js';

export interface MatchLook {
  /** The map the match is played on. */
  map: MapId;
  grandmaId: string;
  cousins: { id: string; color: string; item: ItemKey }[];
}

export interface RenderFrame {
  view: View;
  selfId: string;
  role: Role | null;
  yaw: number;
  pitch: number;
  dt: number;
  time: number;
  dark: boolean;
  flash: boolean;
  wishKind: WishInfo['kind'] | null;
  found: Map<string, boolean>;
  level: (id: string) => number;
  /** Hide Grandma's cane view-model (parchment open, or not in a visit). */
  parchment: boolean;
  /** Reading / vote / results: a slow establishing shot, no Grandma filter. */
  cinematic?: boolean;
  /** Footprints in Grandpa's ashes this visit, and a number that changes whenever the list does. */
  prints?: { list: readonly AshPrint[]; version: number };
}

export interface ScreenPoint { x: number; y: number; onScreen: boolean; behind: boolean }

/** One frame of What Nana Saw, ready to draw (hud/replay.ts builds it from a recorded clip). */
export interface ReplayView {
  /** The truth: everyone as they really were. */
  chars: CharSnap[];
  props: Map<string, PropSnap>;
  /** How Grandma perceived each character, by id. */
  seen: Map<string, ReplaySeen>;
  /** Her view; null if she was not there. */
  nana: ReplayNana | null;
  /** Where the truth camera looks (the moment's actor). */
  focus: Vec3;
  /** Seconds into the clip (the truth camera drifts slowly round the focus). */
  clock: number;
}

/** Map a vision band to how a character/prop is drawn for Grandma. */
export function degradeFor(b: VisionBand): Degrade {
  return b === 'sharp' || b === 'soft' ? 'none' : b === 'heavy' ? 'heavy' : 'shapes';
}

/** Heights on a cousin (feet, waist, head) Grandma's aim assist measures to. */
const AIM_HEIGHTS = [0.35, 0.95, 1.5] as const;

/** Reduced motion: the lightning peaks at this much of its full brightness... */
export const CALM_FLASH_PEAK = 0.6;
/** ...above this much it counts as lit (her daylight sight, the flash fog). */
const CALM_FLASH_LIT = 0.3;

/**
 * The lightning shown this frame, 0..1, from the last value: all or nothing
 * normally; with reduced motion it eases in and out and peaks lower, still
 * enough to see by (the Storm's flash is the setting's "no flashing effects").
 */
export function easeFlash(prev: number, flash: boolean, calm: boolean, dt: number): number {
  if (!calm) return flash ? 1 : 0;
  const target = flash ? CALM_FLASH_PEAK : 0;
  return prev + (target - prev) * damp(flash ? 7 : 4, dt);
}

/** Lit by the lightning right now (normally: the flash is on; calm: the eased flash is bright enough). */
function litBy(flash: boolean, k: number, calm: boolean): boolean {
  return calm ? k > CALM_FLASH_LIT : flash;
}

export class GameRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly rig = new CameraRig();
  private map: MapView;
  private props: PropViews;
  private ash: AshPrints;
  /** Gravy in the air and on the floor, and when each cousin wearing some next drips. */
  private gravy: GravyFx;
  private nextDrip = new Map<string, number>();
  private vision: GrandmaVision;
  private models = new Map<string, CharacterModel>();
  private look: MatchLook | null = null;
  private lights: { light: THREE.Light; base: number; minor: boolean; map?: boolean }[] = [];
  private maps = new Map<MapId, MapView>();
  /** Photo mode: when set, matches render from this camera (screenshots and map building; never in play). */
  photoCam: { pos: Vec3; look: Vec3; fov?: number } | null = null;
  private lightning: THREE.DirectionalLight;
  private candle: THREE.PointLight;
  /** Reduced motion (settings): lightning eases in and out, dimmer, instead of a hard flash. */
  calm = false;
  /** The lightning shown now (easeFlash). */
  private flashK = 0;
  private ray = new THREE.Raycaster();
  /** Scratch vectors for the per-frame maths (project, pickCousin, the replay camera). */
  private tmpA = new THREE.Vector3();
  private tmpB = new THREE.Vector3();
  private tmpC = new THREE.Vector3();
  private w = 1;
  private h = 1;
  /** The claymation sample's lighting and lens (?look=clay, in the manor; null in the ordinary look). */
  private stage: ClayStage | null = null;
  private lastSense: GrandmaSenseState | null = null;
  private quality: Quality;
  /** Dynamic resolution ('auto'): fraction of the device pixel ratio actually rendered. */
  private resScale = 1;
  private frameMs = 16;
  private slowFor = 0;
  private fastFor = 0;

  constructor(private container: HTMLElement, quality: Quality = 'auto') {
    this.quality = quality;
    // MSAA is a creation-time choice: on for auto/high, off for the cheaper presets.
    this.renderer = new THREE.WebGLRenderer({ antialias: quality === 'auto' || quality === 'high', powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.id = 'game-canvas';
    container.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color('#120d0a');
    this.scene.add(this.rig.camera);
    this.props = new PropViews(this.scene);
    this.ash = new AshPrints(this.scene);
    this.gravy = new GravyFx(this.scene);
    this.vision = new GrandmaVision(this.renderer);

    // Lights marked minor are switched off on the low preset (every point light
    // costs every lit pixel); the ambient fill is raised to make up for them.
    const add = (l: THREE.Light, minor = false) => { this.scene.add(l); this.lights.push({ light: l, base: l.intensity, minor }); };
    add(new THREE.HemisphereLight('#ffe9cc', '#4a3020', 1.1));
    add(new THREE.AmbientLight('#ffdcb0', 0.25));
    this.lightning = new THREE.DirectionalLight('#cfe0ff', 0);
    this.scene.add(this.lightning);
    this.scene.add(this.lightning.target);
    this.candle = new THREE.PointLight('#ffb070', 0, 6, 1.6);
    this.scene.add(this.candle);

    if (clay() || (cast() && hallReady())) {
      this.stage = new ClayStage(this.renderer, this.scene, clay() ? undefined : castStage());
      for (const l of this.stage.lights) this.lights.push({ light: l, base: l.intensity, minor: false });
    }
    this.map = this.mapView('manor');
    this.showMap(this.map);
    this.applyLightPreset();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  /** The map shown (built on first use, then kept). */
  private mapView(id: MapId): MapView {
    let v = this.maps.get(id);
    if (!v) { v = buildMap(id); this.maps.set(id, v); }
    return v;
  }

  private showMap(v: MapView): void {
    this.scene.add(v.group);
    // Baked light, if this map has a bake that matches it (loads in the background).
    void applyBakedLight(v);
    for (const { light, minor } of v.lights) {
      this.scene.add(light);
      this.lights.push({ light, base: light.intensity, minor, map: true });
    }
    this.scene.background = new THREE.Color(v.background);
    this.lightning.position.set(v.lightningFrom.x, v.lightningFrom.y, v.lightningFrom.z);
    this.lightning.target.position.set(v.idle.center.x, 0, v.idle.center.z);
  }

  /** Switch the world to another map (match start; the lobby backdrop follows the host's pick). */
  setMap(id: MapId): void {
    if (this.map.id === id) return;
    const old = this.map;
    this.scene.remove(old.group);
    for (const { light } of old.lights) this.scene.remove(light);
    // Put the old map's lights back to full before they go (they are reused if it comes back).
    for (const l of this.lights) if (l.map) l.light.intensity = l.base;
    this.lights = this.lights.filter((l) => !l.map);
    this.map = this.mapView(id);
    this.showMap(this.map);
    this.applyLightPreset();
  }

  get mapId(): MapId { return this.map.id; }

  /** Early Burial: a shut lid over each open coffin with someone in it, jumping when they knock. */
  private coffinLids(chars: Iterable<CharSnap>, time: number): void {
    const shut = new Set<string>();
    for (const c of chars) if (c.buried) shut.add(c.buried);
    for (const [label, lid] of this.lids) lid.visible = shut.has(label);
    for (const label of shut) {
      let lid = this.lids.get(label);
      if (!lid) {
        const b = mapById(this.map.id).boxes.find((x) => x.label === label);
        if (!b) continue;
        lid = new THREE.Mesh(new THREE.BoxGeometry(b.max.x - b.min.x + 0.04, 0.08, b.max.z - b.min.z + 0.04), new THREE.MeshStandardMaterial({ color: '#4a2516', roughness: 0.45 }));
        lid.position.set((b.min.x + b.max.x) / 2, b.max.y + 0.04, (b.min.z + b.max.z) / 2);
        lid.userData.y = lid.position.y;
        this.scene.add(lid);
        this.lids.set(label, lid);
      }
      // A knock lifts it a fraction (and drops it), most of the time just a rattle.
      const k = time - (this.knockAt.get(label) ?? -10);
      lid.position.y = lid.userData.y + (k < 0.25 ? Math.sin(k * Math.PI * 4) * 0.03 : 0);
      lid.visible = true;
    }
  }

  /** Someone in a coffin at `pos` knocked: rattle its lid. */
  knockAt = new Map<string, number>();
  private lids = new Map<string, THREE.Mesh>();
  knock(pos: Vec3, time: number): void {
    const b = mapById(this.map.id).boxes.find((x) => this.lids.has(x.label ?? '') && pos.x > x.min.x - 1 && pos.x < x.max.x + 1 && pos.z > x.min.z - 1 && pos.z < x.max.z + 1);
    if (b?.label) this.knockAt.set(b.label, time);
  }

  /** The hatch somebody went in by (the floor in front of it): where they are, for eyes and ears, until they come out. */
  hatchAt(label: string): Vec3 | null { return this.map.dumbwaiter?.waitingAt(label) ?? null; }
  /** The dumbwaiter's bell, rung from inside. */
  ringBell(time: number): void { this.map.dumbwaiter?.ring(time); }
  /** Ding: the dumbwaiter tips somebody out in the scullery. */
  delivered(time: number): void { this.map.dumbwaiter?.deliver(time, this.gravy); }

  /** The dumbwaiter's doors, rope and bells, from whoever is going down in it; and everybody's gravy. */
  private dumbwaiter(chars: Iterable<CharSnap>, time: number, dt: number): void {
    const riding = new Set<string>();
    for (const c of chars) {
      if (c.riding) riding.add(c.riding);
      const m = c.gravy ? this.models.get(c.id) : undefined;
      if (!m?.root.visible || time < (this.nextDrip.get(c.id) ?? 0)) continue;
      const wet = m.drip(this.tmpA);
      if (wet > 0) this.gravy.drip(this.tmpA, c.pos.y, 0.012 + 0.008 * wet);
      this.nextDrip.set(c.id, time + (0.16 + 0.5 * (1 - wet)) * (this.gravy.low || this.calm ? 2.5 : 1));
    }
    this.map.dumbwaiter?.update(riding, time, dt, this.calm, this.gravy);
    this.gravy.update(dt);
  }

  /** Where the cinematic camera drifts (round `center`, looking at `look`). */
  get idleSpot(): { center: Vec3; look: Vec3 } { return this.map.idle; }

  /** Low preset: minor point lights off, ambient fill up. */
  private applyLightPreset(): void {
    const low = this.quality === 'low';
    this.gravy.low = low;
    if (this.stage) {
      this.stage.on = this.staged;
      this.stage.shine = this.quality !== 'medium';
      const hall = this.lights.find((l) => l.map);
      if (hall && this.map.id === 'manor') { this.hallLamp ??= hall.base; hall.base = this.hallLamp * (this.staged ? this.stage.look.dim.hall : 1); hall.light.intensity = hall.base; }
    }
    for (const l of this.lights) {
      if (l.minor) l.light.visible = !low;
      if (l.light instanceof THREE.HemisphereLight || l.light instanceof THREE.AmbientLight) {
        l.base = (l.light instanceof THREE.HemisphereLight ? 1.1 : 0.25) * (low ? 1.45 : 1) * (this.staged ? this.stage!.look.dim.fill : 1);
        l.light.intensity = l.base;
      }
    }
  }

  /** Is the claymation lighting in use: that look, the manor, and not the low preset. */
  private get staged(): boolean { return !!this.stage && this.map.id === 'manor' && this.quality !== 'low'; }
  private hallLamp: number | null = null;

  /** Draw the plain truth (no Grandma filter) from `cam` to the whole canvas. `focus`: how far off the subject is. */
  private draw(cam: THREE.PerspectiveCamera, time: number, focus: number, lens: number): void {
    if (this.stage && this.staged) { this.stage.render(cam, { time, focus, lens, level: this.level }); return; }
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, cam);
  }
  /** How bright the house's lights are now (the Storm), 0..1. */
  private level = 1;

  get canvas(): HTMLCanvasElement { return this.renderer.domElement; }
  get camera(): THREE.PerspectiveCamera { return this.rig.camera; }

  resize(): void {
    this.w = this.container.clientWidth || window.innerWidth;
    this.h = this.container.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(this.w, this.h);
    this.rig.setAspect(this.w / this.h);
  }

  private pixelRatio(): number {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    switch (this.quality) {
      case 'high': return dpr;
      case 'medium': return 1;
      case 'low': return 0.5;
      default: return Math.max(0.5, dpr * this.resScale);
    }
  }

  /** Change quality live (MSAA only changes after a reload). */
  setQuality(q: Quality): void {
    if (q === this.quality) return;
    this.quality = q;
    this.resScale = 1;
    this.applyLightPreset();
    this.resize();
  }

  /** The render resolution currently used, as a fraction of the CSS size (for the HUD/debug). */
  get renderScale(): number { return this.pixelRatio(); }

  /**
   * Dynamic resolution for 'auto': feed the real time between frames. Holds
   * about 40+ fps by stepping the render resolution down when frames are slow
   * for ~1.5 s, and back up when there is headroom for ~4 s.
   */
  adapt(frameMs: number): void {
    if (this.quality !== 'auto' || !(frameMs > 0) || frameMs > 1000) return;
    this.frameMs += (frameMs - this.frameMs) * 0.1;
    const dt = frameMs / 1000;
    if (this.frameMs > 25) { this.slowFor += dt; this.fastFor = 0; }
    else if (this.frameMs < 14) { this.fastFor += dt; this.slowFor = 0; }
    else { this.slowFor = 0; this.fastFor = 0; }
    const minScale = 0.5 / Math.min(window.devicePixelRatio || 1, 2);
    if (this.slowFor > 1.5 && this.resScale > minScale + 1e-3) {
      this.resScale = Math.max(minScale, this.resScale - 0.15);
      this.slowFor = 0;
      this.resize();
    } else if (this.fastFor > 4 && this.resScale < 1) {
      this.resScale = Math.min(1, this.resScale + 0.1);
      this.fastFor = 0;
      this.resize();
    }
  }

  setMatch(look: MatchLook | null): void {
    this.look = look;
    if (look) this.setMap(look.map);
    for (const m of this.models.values()) m.dispose();
    this.models.clear();
    this.props.clear();
    this.gravy.clear();
    this.nextDrip.clear();
    // Grandma's target ring belongs to the match: never left on the lobby's floor.
    if (this.targetRing) this.targetRing.visible = false;
  }

  model(id: string): CharacterModel | undefined { return this.models.get(id); }

  private ensureModel(c: CharSnap): CharacterModel {
    let m = this.models.get(c.id);
    if (!m) {
      const info = this.look?.cousins.find((x) => x.id === c.id);
      const idx = this.look?.cousins.findIndex((x) => x.id === c.id) ?? -1;
      const fallback = COUSINS[Math.max(0, idx) % COUSINS.length];
      m = new CharacterModel({
        role: c.role,
        color: info?.color ?? fallback.color,
        item: c.role === 'cousin' ? (info?.item ?? fallback.key) : null,
        seed: hashStr(c.id),
      });
      m.root.userData.charId = c.id;
      m.root.traverse((o) => { o.userData.charId = c.id; });
      this.models.set(c.id, m);
      this.scene.add(m.root);
    }
    return m;
  }

  /** Grandma's cane swing (her own view-model or her body). */
  caneSwing(grandmaId: string, selfId: string): void {
    if (grandmaId === selfId) this.rig.swing();
    this.models.get(grandmaId)?.swing();
  }

  frame(f: RenderFrame): void {
    const { view, selfId, dt } = f;
    const isGrandma = f.role === 'grandma' && !f.cinematic;
    const g = view.grandma;
    const sense: GrandmaSenseState | null = g ? {
      pos: g.pos, yaw: g.yaw, aidActive: !!g.aidActive, specsActive: !!g.specsActive, specsOff: !!g.specsOff,
      dark: f.dark && !f.flash, flash: f.flash, peek: !!g.dead,
    } : null;
    if (isGrandma && sense && view.self) { sense.pos = view.self.pos; sense.yaw = f.yaw; }
    this.lastSense = sense;

    // Lights: Storm darkness and lightning (eased in and out with reduced motion).
    this.flashK = easeFlash(this.flashK, f.flash, this.calm, dt);
    const fl = this.flashK;
    const stormy = f.dark || f.flash;
    const lit = litBy(f.flash, fl, this.calm);
    const level = (this.level = stormy ? 0.12 + 0.88 * fl : 1);
    for (const l of this.lights) l.light.intensity = l.base * level;
    this.map.lightLevel?.(level);
    if (this.staged) this.stage?.ready(level);
    setGravyLight(level);
    this.lightning.intensity = 4.5 * fl;
    // In the dark the tall windows still read as pale silhouettes.
    this.map.windows.emissiveIntensity = stormy ? 0.3 + 2.7 * fl : 0.9;
    this.candle.intensity = stormy ? (isGrandma ? 7 : 6) * (1 - fl) : 0;
    this.map.tick?.(f.time, dt, { dark: f.dark && !f.flash, flash: f.flash });

    // Characters.
    for (const [id, m] of this.models) if (!view.chars.has(id)) { m.dispose(); this.models.delete(id); }
    const itemProps = new Map<string, { heldBy: string | null; id: string }>();
    for (const p of view.props.values()) if (p.kind === 'item' && p.owner) itemProps.set(p.owner, { heldBy: p.heldBy, id: p.id });
    for (const c of view.chars.values()) {
      const m = this.ensureModel(c);
      const mine = c.id === selfId;
      // Hide yourself in first person, or when a wall pulls the orbit camera right up to your head.
      // Shut in a coffin: under the lid (drawn below), not on top of it. In the dumbwaiter: nowhere to be seen.
      m.root.visible = !c.buried && !c.riding && !(mine && !this.photoCam && (isGrandma || (!f.cinematic && this.rig.boom < 1.1)));
      const ip = itemProps.get(c.id);
      const itemOnBody = !ip || (ip.heldBy === c.id && c.holding !== ip.id);
      const degrade: Degrade = isGrandma && sense && !mine ? degradeFor(visionBand(sense, c.pos)) : 'none';
      m.update(c, dt, { degrade, itemOnBody, mouth: f.level(mine ? 'self' : c.id), holding: !!c.holding, cam: mine ? undefined : this.rig.camera.position });
    }

    // Props.
    this.props.update({
      props: view.props,
      chars: view.chars,
      models: this.models,
      itemKeyOf: (owner) => this.look?.cousins.find((c) => c.id === owner)?.item ?? null,
      degradeAt: (p: Vec3) => (isGrandma && sense ? degradeFor(visionBand(sense, p)) : 'none'),
      wishKind: f.wishKind,
      showWishMarker: !isGrandma,
      isGrandma,
      found: f.found,
      time: f.time,
      dt,
    });

    this.ash.update(f.prints?.list ?? [], f.prints?.version ?? 0);
    this.coffinLids(view.chars.values(), f.time);
    this.dumbwaiter(view.chars.values(), f.time, dt);

    // Camera + render.
    const self = view.self;
    if (this.photoCam) {
      // Photo mode (tests, screenshots): a fixed camera, the plain truth, no HUD view-model.
      this.rig.hideViewModel();
      const cam = this.rig.camera, p = this.photoCam;
      const fov = p.fov ?? 60;
      if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
      cam.position.set(p.pos.x, p.pos.y, p.pos.z);
      cam.lookAt(p.look.x, p.look.y, p.look.z);
      this.scene.fog = null;
      this.draw(cam, f.time, cam.position.distanceTo(this.tmpA.set(p.look.x, p.look.y, p.look.z)), 0.3);
    } else if (f.cinematic) {
      this.frameIdle(f.time, true);
    } else if (isGrandma) {
      const pos = self?.pos ?? g?.pos ?? { x: 0, y: 0, z: 0 };
      this.rig.updateGrandma(pos, f.yaw, f.pitch, dt, {
        specs: !!self?.specsActive && !self?.specsOff, down: self?.state === 'ragdoll', dead: !!self?.dead, parchment: f.parchment,
      });
      this.candle.position.copy(this.rig.camera.position);
      this.scene.fog = this.grandmaFog({ flash: lit, dark: stormy, specsOff: !!self?.specsOff, specsActive: !!self?.specsActive });
      const vp = visionParams({ specsActive: !!self?.specsActive, specsOff: !!self?.specsOff, dark: stormy && !lit, flash: lit, peek: !!self?.dead });
      if (this.calm) vp.flash = Math.min(vp.flash, fl);
      this.vision.render(this.scene, this.rig.camera, vp, dt);
    } else {
      // Going down in the dumbwaiter: the camera stays at the hatch, watching its doors (behind the HUD's dark).
      const pos = (self?.riding && this.hatchAt(self.riding)) || (self?.pos ?? this.map.idle.center);
      this.rig.updateCousin(pos, f.yaw, f.pitch, dt, this.map.blockers);
      this.candle.position.copy(this.rig.camera.position);
      this.scene.fog = stormy && !lit ? this.cousinDarkFog : null;
      // In play everything near enough to matter stays sharp.
      this.draw(this.rig.camera, f.time, Math.max(2.5, this.rig.boom + 1), 0.16);
    }
  }

  private replayNanaCam = new THREE.PerspectiveCamera(70, 1, 0.05, 80);
  private replayTruthCam = new THREE.PerspectiveCamera(55, 1, 0.05, 80);

  /**
   * What Nana Saw: the top half through Grandma's own eyes at the time (her
   * blur, her darkness, only who she perceived: shapes as shapes, anyone she
   * only heard or missed left out), the bottom half the truth, from a camera
   * drifting round whoever the moment is about.
   */
  frameReplay(v: ReplayView, dt: number, time: number): void {
    const n = v.nana;
    this.flashK = easeFlash(this.flashK, !!n?.flash, this.calm, dt);
    const fl = this.flashK;
    const stormy = !!n?.dark || !!n?.flash;
    const lit = litBy(!!n?.flash, fl, this.calm);
    const dark = stormy && !lit;
    const level = (this.level = stormy ? 0.12 + 0.88 * fl : 1);
    for (const l of this.lights) l.light.intensity = l.base * level;
    this.map.lightLevel?.(level);
    if (this.staged) this.stage?.ready(level);
    setGravyLight(level);
    this.lightning.intensity = 4.5 * fl;
    this.map.windows.emissiveIntensity = stormy ? 0.3 + 2.7 * fl : 0.9;
    this.map.tick?.(time, dt, { dark: stormy && !lit, flash: !!n?.flash });

    this.rig.hideViewModel();
    if (this.targetRing) this.targetRing.visible = false;
    // Everyone as they really were (animated once a frame).
    const ids = new Set(v.chars.map((c) => c.id));
    for (const [id, m] of this.models) if (!ids.has(id)) { m.dispose(); this.models.delete(id); }
    const chars = new Map(v.chars.map((c) => [c.id, c]));
    const itemProps = new Map<string, PropSnap>();
    for (const p of v.props.values()) if (p.kind === 'item' && p.owner) itemProps.set(p.owner, p);
    for (const c of v.chars) {
      const m = this.ensureModel(c);
      const ip = itemProps.get(c.id);
      m.update(c, dt, { degrade: 'none', itemOnBody: !ip || (ip.heldBy === c.id && c.holding !== ip.id), mouth: 0, holding: !!c.holding });
    }
    this.dumbwaiter(v.chars, time, dt);
    this.props.update({
      props: v.props, chars, models: this.models,
      itemKeyOf: (owner) => this.look?.cousins.find((c) => c.id === owner)?.item ?? null,
      degradeAt: () => 'none', wishKind: null, showWishMarker: false, isGrandma: false, found: new Map(), time, dt,
    });

    const W = this.w, H = this.h, half = Math.floor(H / 2);
    // Top: what Nana saw.
    if (n) {
      for (const c of v.chars) {
        const m = this.models.get(c.id);
        if (!m) continue;
        const s = v.seen.get(c.id) ?? 'none';
        m.root.visible = !c.buried && !c.riding && (s === 'sharp' || s === 'soft' || s === 'shape');
        m.setDegrade(s === 'shape' ? 'shapes' : 'none');
      }
      const cam = this.replayNanaCam;
      cam.aspect = W / Math.max(1, half);
      cam.fov = n.specs ? 60 : 70;
      cam.updateProjectionMatrix();
      cam.position.set(n.x, n.y + 1.75, n.z);
      cam.rotation.set(n.pitch, n.yaw, 0, 'YXZ');
      this.candle.intensity = stormy ? 7 * (1 - fl) : 0;
      this.candle.position.copy(cam.position);
      this.scene.fog = this.grandmaFog({ flash: lit, dark: stormy, specsOff: false, specsActive: n.specs });
      const vp = visionParams({ specsActive: n.specs, specsOff: false, dark, flash: lit });
      if (this.calm) vp.flash = Math.min(vp.flash, fl);
      this.vision.render(this.scene, cam, vp, dt, { x: 0, y: H - half, w: W, h: half });
    }

    // Bottom: what really happened.
    for (const [id, m] of this.models) { const c = chars.get(id); m.root.visible = !c?.buried && !c?.riding; m.setDegrade('none'); }
    const cam = this.replayTruthCam;
    cam.aspect = W / Math.max(1, H - half);
    cam.updateProjectionMatrix();
    const target = this.tmpA.set(v.focus.x, v.focus.y + 1.0, v.focus.z);
    // Drift round the focus; start from the side facing into the hall, and stay inside the walls.
    const a = 0.6 + v.clock * 0.1;
    const dir = this.tmpB.set(Math.sin(a), 0.55, Math.cos(a)).normalize();
    this.ray.set(target, dir);
    this.ray.far = 5;
    const hit = this.ray.intersectObjects(this.map.blockers, false)[0];
    const dist = hit ? Math.max(1.2, hit.distance - 0.3) : 4.6;
    cam.position.copy(target).addScaledVector(dir, dist);
    cam.lookAt(target);
    this.candle.intensity = stormy ? 6 * (1 - fl) : 0;
    this.candle.position.copy(cam.position);
    this.scene.fog = dark ? this.cousinDarkFog : null;
    this.renderer.setRenderTarget(null);
    this.renderer.setViewport(0, 0, W, H - half);
    this.renderer.setScissor(0, 0, W, H - half);
    this.renderer.setScissorTest(true);
    this.renderer.render(this.scene, cam);
    this.renderer.setViewport(0, 0, W, H);
    this.renderer.setScissor(0, 0, W, H);
    this.renderer.setScissorTest(false);
  }

  /** Title/lobby backdrop: a slow drift around the empty hall. */
  frameIdle(t: number, keepLights = false): void {
    this.rig.hideViewModel();
    if (!keepLights) {
      this.level = 1;
      for (const l of this.lights) l.light.intensity = l.base;
      this.map.lightLevel?.(1);
      setGravyLight(1);
      this.dumbwaiter([], t, 1 / 60);
      this.lightning.intensity = 0;
      this.flashK = 0;
      this.candle.intensity = 0;
      this.map.windows.emissiveIntensity = 0.9;
      if (this.targetRing) this.targetRing.visible = false;
    }
    this.scene.fog = null;
    const a = t * 0.05;
    const cam = this.rig.camera;
    if (Math.abs(cam.fov - 60) > 0.01) { cam.fov = 60; cam.updateProjectionMatrix(); }
    const { center: c, rx, rz, look } = this.map.idle;
    cam.position.set(c.x + Math.sin(a) * rx, c.y + Math.sin(t * 0.13) * 0.4, c.z + Math.cos(a) * rz);
    cam.lookAt(look.x, look.y, look.z);
    this.map.tick?.(t, 1 / 60, { dark: false, flash: false });
    this.draw(cam, t, 7, 0.3);
  }

  private cousinDarkFog = new THREE.Fog('#05040a', 2, 16);
  private fogCache = new Map<string, THREE.Fog>();
  private grandmaFog(o: { flash: boolean; dark: boolean; specsOff: boolean; specsActive: boolean }): THREE.Fog {
    let key = 'normal';
    if (o.flash) key = 'flash';
    else if (o.dark) key = 'dark';
    else if (o.specsOff) key = 'off';
    else if (o.specsActive) key = 'specs';
    let fog = this.fogCache.get(key);
    if (!fog) {
      const p: Record<string, [string, number, number]> = {
        normal: ['#2a2119', 6, 22], specs: ['#2a2119', 10, 28], off: ['#2a2119', 2.5, 15], dark: ['#030305', 1.2, 8], flash: ['#9aa8c0', 9, 30],
      };
      const [c, n, fa] = p[key];
      fog = new THREE.Fog(c, n, fa);
      this.fogCache.set(key, fog);
    }
    return fog;
  }

  /** Project a world point to CSS pixels. */
  project(p: Vec3): ScreenPoint {
    // Called many times a frame (tags, bubbles, markers): scratch vectors, no garbage.
    const cam = this.rig.camera;
    const fwd = cam.getWorldDirection(this.tmpC);
    const behind = (p.x - cam.position.x) * fwd.x + (p.y - cam.position.y) * fwd.y + (p.z - cam.position.z) * fwd.z < 0;
    const v = this.tmpA.set(p.x, p.y, p.z);
    v.project(cam);
    const x = ((v.x + 1) / 2) * this.w;
    const y = ((1 - v.y) / 2) * this.h;
    const onScreen = !behind && v.x > -1 && v.x < 1 && v.y > -1 && v.y < 1;
    return { x, y, onScreen, behind };
  }

  /** World point above a character's head (for bubbles and tags). */
  headPos(id: string): Vec3 | null {
    const m = this.models.get(id);
    if (!m || !m.root.visible) return null;
    const v = m.headWorld(this.tmpB);
    return { x: v.x, y: v.y, z: v.z };
  }

  /** Camera yaw (radians) for screen-edge arrows. */
  cameraYaw(): number { return this.rig.camera.rotation.y; }

  private aimTarget: string | null = null;
  private aimKeepUntil = 0;
  private targetRing: THREE.Mesh | null = null;

  /**
   * Grandma's Bless/Tut target, with aim assist: the cousin whose body (feet
   * to head) is closest in angle to the view direction, within 6 degrees or
   * their own width up close, within `maxDist` m, in line of sight and
   * identifiable (she can read their colour band). The current target is kept
   * for a moment while it stays near the crosshair, so it does not flicker.
   */
  pickCousin(selfId: string, grandmaId: string, maxDist = 10): string | null {
    const cam = this.rig.camera;
    const origin = cam.position;
    const dir = cam.getWorldDirection(this.tmpB);
    const now = performance.now();
    let best: string | null = null;
    let bestScore = Infinity;
    const to = this.tmpA;
    for (const [id, m] of this.models) {
      if (id === selfId || id === grandmaId || !m.root.visible || !this.lastSense) continue;
      const feet = m.root.position;
      if (!canIdentify(this.lastSense, { x: feet.x, y: feet.y, z: feet.z })) continue;
      let angle = Infinity, dist = Infinity;
      for (const h of AIM_HEIGHTS) {
        to.set(feet.x - origin.x, feet.y + h - origin.y, feet.z - origin.z);
        const d = to.length();
        if (d < 0.2 || d > maxDist) continue;
        const a = to.angleTo(dir);
        if (a < angle) { angle = a; dist = d; }
      }
      if (!Number.isFinite(angle)) continue;
      const keep = id === this.aimTarget && now < this.aimKeepUntil;
      const limit = Math.max((6 * Math.PI) / 180, Math.atan(0.45 / dist)) + (keep ? (4 * Math.PI) / 180 : 0);
      if (angle > limit) continue;
      // Line of sight to their chest.
      to.set(feet.x - origin.x, feet.y + 1.1 - origin.y, feet.z - origin.z);
      const len = to.length();
      this.ray.set(origin, to.normalize());
      this.ray.far = len;
      if (this.ray.intersectObjects(this.map.blockers, false).length > 0) continue;
      const score = angle - (keep ? 0.05 : 0);
      if (score < bestScore) { bestScore = score; best = id; }
    }
    if (best) { this.aimTarget = best; this.aimKeepUntil = now + 300; }
    else if (now >= this.aimKeepUntil) this.aimTarget = null;
    return best;
  }

  /** A ring on the floor under Grandma's Bless/Tut target (bright when aimed, dim when only locked). */
  setTargetMarker(id: string | null, aimed: boolean): void {
    if (!this.targetRing && !id) return;
    if (!this.targetRing) {
      const mat = new THREE.MeshBasicMaterial({ color: '#ffd75a', transparent: true, opacity: 0.85, depthWrite: false });
      this.targetRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 40), mat);
      this.targetRing.rotation.x = -Math.PI / 2;
      this.targetRing.renderOrder = 2;
      this.scene.add(this.targetRing);
    }
    const m = id ? this.models.get(id) : undefined;
    this.targetRing.visible = !!m && m.root.visible;
    if (!m) return;
    this.targetRing.position.set(m.root.position.x, m.root.position.y + 0.03, m.root.position.z);
    (this.targetRing.material as THREE.MeshBasicMaterial).opacity = aimed ? 0.9 : 0.4;
  }
}
