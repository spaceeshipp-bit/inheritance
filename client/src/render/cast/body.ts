// A character from the new cast: a skinned body from Hyper3D on the game's own
// movement. CharacterModel keeps its springs, falls and gestures; each frame
// this turns them into a pose for a full human skeleton. Hands reach for a
// point (two-bone arms with a shoulder that follows), fingers curl one by one,
// and the face is swapped for another drawn one, as a stop-motion puppet's is.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { EmoteId } from '../../../../shared/emotes.js';
import type { CharSnap } from '../../../../shared/types.js';
import { FACES, HAND, nanaPose, type Curl, type FaceName, type HandPose } from './poses.js';

export type CastKind = 'nana';
type V3 = readonly [number, number, number];
interface Def {
  /** Standing height, before the character's scale. */
  tall: number;
  /** How far off the floor the hips lie when flat out. */
  lie: number;
  /** The picture faces are drawn over: centre and half its size, in the model's own units (its front, seen straight on). */
  face: { x: number; y: number; half: number; split: number };
  specs?: { at: V3; wide: number; tip: number };
  cane?: number;
}
const DEFS: Record<CastKind, Def> = {
  nana: { tall: 1.66, lie: 0.36, face: { x: 0, y: 0.565, half: 0.28, split: 0.44 }, specs: { at: [0, 0.205, -0.35], wide: 0.4, tip: 0.1 }, cane: 0.7 },
};

// ───────────────────────── loading ─────────────────────────

interface Loaded { scene: THREE.Object3D; faces: THREE.Texture }
const bodies = new Map<CastKind, Loaded>();
const things = new Map<'cane' | 'specs', THREE.Mesh>();
let loading: Promise<void> | null = null;

/** Fetch the cast (once). If it cannot be had, everyone keeps the ordinary look. */
export function loadCast(): Promise<void> {
  return (loading ??= (async () => {
    const L = new GLTFLoader();
    try {
      const [nana, cane, specs, faces] = await Promise.all([
        L.loadAsync(new URL('./nana.glb', import.meta.url).href), L.loadAsync(new URL('./cane.glb', import.meta.url).href),
        L.loadAsync(new URL('./specs.glb', import.meta.url).href), new THREE.TextureLoader().loadAsync(new URL('./nana-faces.webp', import.meta.url).href),
      ]);
      faces.colorSpace = THREE.SRGBColorSpace;
      faces.anisotropy = 4;
      for (const [k, g] of [['cane', cane], ['specs', specs]] as const) {
        const m = firstMesh(g.scene);
        matte(m.material as THREE.MeshStandardMaterial);
        if (k === 'specs') { const s = m.material as THREE.MeshStandardMaterial; s.map = null; s.color.set('#c8922c'); s.roughness = 0.32; s.roughnessMap = null; s.emissive.set('#4a2c04'); }
        m.geometry.computeBoundingBox();
        things.set(k, m);
      }
      bodies.set('nana', { scene: nana.scene, faces });
    } catch (e) { console.warn('[cast] could not load, keeping the ordinary look:', e); }
  })());
}
export const castReady = (k: CastKind): boolean => bodies.has(k);

function firstMesh(o: THREE.Object3D): THREE.Mesh {
  let m: THREE.Mesh | null = null;
  o.traverse((x) => { if (!m && (x as THREE.Mesh).isMesh) m = x as THREE.Mesh; });
  if (!m) throw new Error('no mesh in the model');
  return m;
}
/** Nothing in the houses has reflections, so metal would be black: paint it instead. */
function matte(m: THREE.MeshStandardMaterial): void { m.metalness = 0; m.metalnessMap = null; }

// ───────────────────────── faces ─────────────────────────

/** Cells across and down the sheet of faces. */
const SHEET = [4, 2] as const;
interface FaceUniforms { castFaces: { value: THREE.Texture }; castRect: { value: THREE.Vector4 }; castEyes: { value: THREE.Vector3 }; castMouth: { value: THREE.Vector3 } }

/** Paint the chosen eyes and mouth over the front of the head, straight on from the front of the model as it was made. */
function withFaces(m: THREE.MeshStandardMaterial, u: FaceUniforms): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vCastAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCastAt = vec4(position, normal.z);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vCastAt;
uniform sampler2D castFaces; uniform vec4 castRect; uniform vec3 castEyes; uniform vec3 castMouth;
float castPainted = 0.0;`).replace('#include <map_fragment>', `#include <map_fragment>
{
  vec2 q = (vCastAt.xy - castRect.xy) / castRect.z; // -1..1 over the picture
  vec2 cell = vec2(${(1 / SHEET[0]).toFixed(4)}, ${(1 / SHEET[1]).toFixed(4)}), at = clamp(q * 0.5 + 0.5, 0.004, 0.996) * cell;
  vec3 e = texture2D(castFaces, castEyes.xy + at).rgb, o = texture2D(castFaces, castMouth.xy + at).rgb;
  float up = smoothstep(castRect.w - 0.05, castRect.w + 0.05, q.y);
  float front = smoothstep(0.05, 0.35, vCastAt.w) * step(0.0, vCastAt.z);
  float ke = castEyes.z * up * (1.0 - smoothstep(0.82, 1.0, length((q - vec2(0.0, 0.3)) / vec2(0.74, 0.55))));
  float ko = castMouth.z * (1.0 - up) * (1.0 - smoothstep(0.8, 1.0, length((q - vec2(0.0, -0.4)) / vec2(0.44, 0.42))));
  diffuseColor.rgb = mix(diffuseColor.rgb, e, ke * front);
  diffuseColor.rgb = mix(diffuseColor.rgb, o, ko * front);
  castPainted = max(ke, ko) * front;
}`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.62, castPainted);')
      // (and none of the old face's creases under the new one)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, castPainted * 0.85));');
  };
  m.customProgramCacheKey = () => 'cast-face';
  // (A copy, for fading out near the camera, wears the same face.)
  m.clone = () => withFaces(new THREE.MeshStandardMaterial().copy(m) as THREE.MeshStandardMaterial, u);
  return m;
}

// ───────────────────────── the body ─────────────────────────

const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const;
/** Bones moved by hand, parents first. */
const CORE = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] as const;
interface Bone { o: THREE.Object3D; up: Bone | null; rest: THREE.Quaternion; at: THREE.Vector3; d: THREE.Quaternion; now: THREE.Vector3; q: THREE.Quaternion }
interface Finger { bones: Bone[]; axis: THREE.Vector3; curl: number }
interface Arm {
  side: 1 | -1; clav: Bone; up: Bone; fore: Bone; hand: Bone; fingers: Finger[]; a: number; b: number;
  /** As modelled: which way the arm runs and its elbow points, the fingers and the palm. */
  restUp: THREE.Quaternion; restFore: THREE.Quaternion; restHand: THREE.Quaternion;
  p: THREE.Vector3; f: THREE.Vector3; n: THREE.Vector3; mark: THREE.Object3D; pour: THREE.Object3D;
}
interface Leg { side: 1 | -1; up: Bone; low: Bone; foot: Bone }
interface JointNow { rx: number; rz: number }
export interface CastFrame {
  c: CharSnap; dt: number; emote: EmoteId | null; emoteT: number; mouth: number; holding: boolean; limp: boolean;
  joints: Record<'armL' | 'armR' | 'legL' | 'legR' | 'head', JointNow>;
}

export class CastBody {
  /** Hip and neck heights and the like, for CharacterModel's own joints. */
  static dims(kind: CastKind): { hip: number; neck: number; shoulder: readonly [number, number]; hipX: number; lie: number } {
    const D = DEFS[kind], b = measure(kind), k = D.tall / (b.max.y - b.min.y), at = (n: string): THREE.Vector3 => b.bones.get(n)!;
    const hip = (at('Hips').y - b.min.y) * k;
    return { hip, neck: (at('Neck').y - at('Hips').y) * k, shoulder: [Math.abs(at('LeftArm').x) * k, (at('LeftArm').y - at('Hips').y) * k], hipX: Math.abs(at('LeftUpLeg').x) * k, lie: D.lie };
  }
  readonly headFit = new THREE.Group();
  readonly hands: THREE.Object3D[] = [];
  readonly ash: THREE.Mesh[] = [];
  readonly bands: THREE.Mesh[] = [];
  readonly specs: THREE.Object3D | null = null;
  readonly pour: { head: THREE.Object3D; body: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D };
  private bones = new Map<string, Bone>();
  private arms: Arm[] = [];
  private legs: Leg[] = [];
  private cane: THREE.Group | null = null;
  private caneDir = new THREE.Vector3(0, -1, 0);
  private uniforms: FaceUniforms;
  private clock = 0;
  private blink = 2;
  private turn = 0;
  private twist = 0;
  private stoop = 0;
  private skeletons: THREE.Skeleton[] = [];
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private e = new THREE.Vector3();
  private pole = new THREE.Vector3();
  private hinge = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private q1 = new THREE.Quaternion();
  private q2 = new THREE.Quaternion();
  private q3 = new THREE.Quaternion();
  private eul = new THREE.Euler();

  constructor(readonly kind: CastKind, private body: THREE.Object3D, private neck: THREE.Object3D) {
    const D = DEFS[kind], src = bodies.get(kind)!, b = measure(kind), k = D.tall / (b.max.y - b.min.y), hipY = b.bones.get('Hips')!.y;
    // The model faces +Z; the game faces -Z. Hips at the origin.
    const wrap = new THREE.Group(), model = cloneSkinned(src.scene);
    wrap.rotation.y = Math.PI;
    wrap.scale.setScalar(k);
    wrap.position.y = -hipY * k;
    wrap.add(model);
    wrap.updateMatrixWorld(true);
    const F = D.face;
    this.uniforms = { castFaces: { value: src.faces }, castRect: { value: new THREE.Vector4(F.x, F.y, F.half, F.split * 2 - 1) }, castEyes: { value: new THREE.Vector3() }, castMouth: { value: new THREE.Vector3() } };
    const skins: THREE.SkinnedMesh[] = [];
    model.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) skins.push(o);
      if (o instanceof THREE.Bone) {
        const parent = o.parent instanceof THREE.Bone ? this.bones.get(o.parent.name) ?? null : null;
        const B: Bone = { o, up: parent, rest: o.getWorldQuaternion(new THREE.Quaternion()), at: o.getWorldPosition(new THREE.Vector3()), d: new THREE.Quaternion(), now: new THREE.Vector3(), q: new THREE.Quaternion() };
        B.now.copy(B.at);
        this.bones.set(o.name, B);
      }
    });
    // Whatever holds the hips stays put: remember how it is turned.
    this.base = this.bones.get('Hips')!.o.parent!.getWorldQuaternion(new THREE.Quaternion());
    for (const s of skins) {
      const m = (s.material as THREE.MeshStandardMaterial).clone();
      matte(m);
      s.material = withFaces(m, this.uniforms);
      s.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.6);
      this.skeletons.push(s.skeleton);
      const shoes = new THREE.SkinnedMesh(shoesOf(s.geometry, s.skeleton), ASH);
      shoes.bind(s.skeleton, s.bindMatrix);
      shoes.boundingSphere = s.boundingSphere;
      shoes.visible = false;
      s.parent!.add(shoes);
      this.ash.push(shoes);
    }
    this.body.add(wrap);

    const B = (n: string): Bone => { const x = this.bones.get(n); if (!x) throw new Error(`no bone ${n}`); return x; };
    for (const side of [-1, 1] as const) {
      const S = side < 0 ? 'Left' : 'Right';
      const up = B(`${S}Arm`), fore = B(`${S}ForeArm`), hand = B(`${S}Hand`);
      const f = B(`${S}HandMiddle1`).at.clone().sub(hand.at).normalize();
      const n = f.clone().cross(B(`${S}HandIndex1`).at.clone().sub(B(`${S}HandPinky1`).at)).multiplyScalar(side < 0 ? 1 : -1).normalize();
      const fingers = FINGERS.map((name): Finger => {
        const bones = [1, 2, 3].map((i) => B(`${S}Hand${name}${i}`)), dir = bones[2].at.clone().sub(bones[0].at).normalize();
        return { bones, axis: dir.cross(name === 'Thumb' ? n.clone().addScaledVector(f, 0.6).normalize() : n).normalize(), curl: 0.2 };
      });
      const back = new THREE.Vector3(0, 0, 1), mark = new THREE.Object3D(), pour = new THREE.Object3D();
      this.body.add(mark, pour);
      this.hands.push(mark);
      this.arms.push({
        side, clav: B(`${S}Shoulder`), up, fore, hand, fingers, a: up.at.distanceTo(fore.at), b: fore.at.distanceTo(hand.at),
        restUp: this.frame(this.a.subVectors(fore.at, up.at), back, new THREE.Quaternion()), restFore: this.frame(this.a.subVectors(hand.at, fore.at), back, new THREE.Quaternion()), restHand: this.frame(f, n, new THREE.Quaternion()),
        p: hand.at.clone(), f: f.clone(), n: n.clone(), mark, pour,
      });
      this.legs.push({ side, up: B(`${S}UpLeg`), low: B(`${S}Leg`), foot: B(`${S}Foot`) });
    }
    this.neck.add(this.headFit);
    const pourHead = new THREE.Group(), pourBody = new THREE.Group();
    pourHead.scale.set(1.55, 1.5, 1.6); pourHead.position.set(0, -0.067, 0.045);
    pourBody.scale.set(1.5, 1, 1.9); pourBody.position.set(0, -0.2, 0);
    this.headFit.add(pourHead);
    this.body.add(pourBody);
    for (const A of this.arms) A.pour.scale.set(1.35, 0.8, 1.35);
    this.pour = { head: pourHead, body: pourBody, armL: this.arms[0].pour, armR: this.arms[1].pour };
    if (D.specs) {
      const g = new THREE.Group(), s = things.get('specs')!.clone(), box = s.geometry.boundingBox!, size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), z = D.specs.wide / size.x;
      s.position.set(mid.x * z, -mid.y * z, box.max.z * z);
      s.name = 'specs';
      s.rotation.set(0, Math.PI, 0);
      s.scale.setScalar(z);
      g.add(s);
      g.position.set(...D.specs.at);
      g.rotation.x = D.specs.tip;
      this.headFit.add(g);
      this.specs = g;
    }
    if (D.cane) {
      // Origin where the palm goes, inside the top of the crook; the foot is down -Y.
      const c = things.get('cane')!.clone(), box = c.geometry.boundingBox!, z = D.cane / (box.max.y - box.min.y);
      c.scale.setScalar(z);
      c.position.set(-(box.min.x + box.max.x) / 2 * z, -box.max.y * z + 0.02, -(box.min.z + box.max.z) / 2 * z);
      const turn = new THREE.Group();
      turn.rotation.y = -Math.PI / 2;
      turn.add(c);
      this.cane = new THREE.Group();
      this.cane.add(turn);
      this.body.add(this.cane);
    }
  }
  private base: THREE.Quaternion;

  /** The turn that takes -Y to `dir` with +Z as near as may be to `side`. */
  private frame(dir: THREE.Vector3, side: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
    const y = this.e.copy(dir).normalize().negate(), z = this.hinge.copy(side).addScaledVector(y, -side.dot(y));
    if (z.lengthSq() < 1e-5) z.set(0.3, 0.2, 1).addScaledVector(y, -(0.3 * y.x + 0.2 * y.y + y.z));
    z.normalize();
    const x = this.pole2.crossVectors(y, z);
    return out.setFromRotationMatrix(this.m.makeBasis(x, y, z));
  }
  private pole2 = new THREE.Vector3();

  /** Turn a bone by `d` from how it was modelled (in the body's frame), and find where that leaves it. */
  private set(b: Bone, d: THREE.Quaternion): void {
    b.d.copy(d);
    b.q.copy(d).multiply(b.rest);
    const pq = b.up ? b.up.q : this.base;
    b.o.quaternion.copy(pq).invert().multiply(b.q);
    this.place(b);
  }
  private place(b: Bone): void {
    if (b.up) b.now.copy(b.at).sub(b.up.at).applyQuaternion(b.up.d).add(b.up.now);
  }

  pose(f: CastFrame): void {
    const { c, dt } = f, k = 1 - Math.exp(-dt * 12);
    this.clock += dt;
    const speed = Math.hypot(c.vel.x, c.vel.z), walk = Math.min(1, speed / 2.2), still = speed < 0.3 && !f.limp && !f.holding && c.charge <= 0 && c.plant <= 0;
    const want = f.limp ? {} : nanaPose(f.emote, f.emoteT + 0.07, /* the hands ease in, a little late */ this.clock, c, still);
    this.turn += ((want.turn ?? 0) - this.turn) * k;
    this.twist += ((want.twist ?? 0) - this.twist) * k;
    this.stoop += ((want.stoop ?? 0.05) - this.stoop) * k;
    const J = f.joints, sway = f.limp ? 0 : J.legL.rx;
    // Hips to head: a waddle, a breath, the stoop and the twist shared out along the spine.
    const breath = Math.sin(this.clock * 1.6) * 0.012;
    this.set(this.bone('Hips'), this.q1.setFromEuler(this.eul.set(0, sway * 0.18, sway * 0.12)));
    for (const [n, s] of [['Spine', 0.34], ['Spine1', 0.67], ['Spine2', 1]] as const) this.set(this.bone(n), this.q1.setFromEuler(this.eul.set(-this.stoop * s - breath * s, this.twist * s - sway * 0.12 * s, -sway * 0.05 * s)));
    const head = this.bone('Head');
    for (const [n, s] of [['Neck', 0.5], ['Head', 1]] as const) this.set(this.bone(n), this.q1.setFromEuler(this.eul.set(J.head.rx * s - this.stoop * 0.4 * (1 - s), this.turn * s, (J.head.rz + sway * 0.05) * s)));
    // CharacterModel's own head joint goes where the real one is, for the halo, tags, glasses and gravy.
    this.neck.position.copy(this.bone('Neck').now);
    this.neck.quaternion.copy(head.d);

    for (const A of this.arms) this.poseArm(A, f, A.side < 0 ? want.L : want.R, walk, k);
    for (const L of this.legs) {
      const j = L.side < 0 ? J.legL : J.legR, r = Math.max(-0.5, Math.min(0.6, j.rx)) * 0.75;
      this.set(L.up, this.q1.setFromEuler(this.eul.set(r, 0, j.rz * 0.5)));
      const bend = f.limp ? 0.25 : Math.max(0, r) * 0.9 + 0.02;
      this.set(L.low, this.q1.setFromEuler(this.eul.set(r - bend, 0, j.rz * 0.4)));
      this.set(L.foot, this.q1.setFromEuler(this.eul.set(f.limp ? r - 0.4 : (r - bend) * 0.4, 0, 0)));
    }
    if (this.cane) this.poseCane(f, want.cane, k, !!want.hook);
    this.act(f, want.eyes ?? 'plain', want.mouth ?? 'plain');
  }
  private bone(n: (typeof CORE)[number]): Bone { return this.bones.get(n)!; }

  private poseArm(A: Arm, f: CastFrame, h: HandPose | undefined, walk: number, k: number): void {
    const { c } = f, s = A.side, j = s < 0 ? f.joints.armL : f.joints.armR, chest = this.bone('Spine2');
    this.set(A.clav, chest.d);
    this.place(A.up);
    const reach = (A.a + A.b) * 0.985;
    // Without anything better to do, the hand goes where the game's straight arm points, clear of her skirts.
    const cz = Math.cos(j.rz), to = this.a.set(Math.sin(j.rz), -cz * Math.cos(j.rx), -cz * Math.sin(j.rx)).multiplyScalar(reach * (f.limp ? 0.97 : 0.93));
    to.add(A.up.now);
    if (!f.limp && to.y < 0.35) to.x += s * 0.15;
    let shape: Curl = f.limp ? HAND.soft : HAND.rest;
    let nx = -s, ny = 0, nz = 0.15, fx = to.x - A.up.now.x, fy = to.y - A.up.now.y, fz = to.z - A.up.now.z;
    if (!f.limp && f.holding && c.charge <= 0) { to.set(s * 0.2, 0.3, -0.4); shape = HAND.claw; fx = -s * 0.15; fy = 0.1; fz = -1; }
    else if (!f.limp && (c.charge > 0 || c.plant > 0)) shape = HAND.grip;
    else if (h) {
      to.set(h.p[0], h.p[1], h.p[2]);
      [fx, fy, fz] = h.f; [nx, ny, nz] = h.n; shape = h.curl;
      if (!f.emote && s > 0 && walk > 0) { const g = f.joints.legL.rx; to.z -= g * 0.22; to.y += Math.max(0, g) * 0.07; } // the cane goes with the far foot
    }
    if (f.limp) A.p.copy(to); else A.p.lerp(to, k);
    // The shoulder follows a hand that goes far, forward and up.
    const d0 = this.b.subVectors(A.p, A.up.now), far = Math.max(0, Math.min(1, (d0.length() / reach - 0.72) / 0.4));
    if (far > 0 && !f.limp) {
      const from = this.e.subVectors(A.up.now, A.clav.now).normalize(), axis = this.hinge.crossVectors(from, d0.normalize());
      const sin = axis.length();
      if (sin > 0.05) { this.q2.setFromAxisAngle(axis.divideScalar(sin), Math.min(0.6, Math.asin(Math.min(1, sin))) * far); this.set(A.clav, this.q3.copy(this.q2).multiply(chest.d)); this.place(A.up); }
    }
    // Two bones to the wrist, the elbow out and down (back, if the hand hangs).
    const S = A.up.now, dir = this.b.subVectors(A.p, S), len = Math.max(Math.abs(A.a - A.b) + 0.02, Math.min(reach, dir.length()));
    dir.normalize();
    this.pole.set(s * 0.55, A.p.y > 0.3 ? -0.9 : -0.3, A.p.y > 0.3 ? 0.25 : 0.8);
    this.pole.addScaledVector(dir, -this.pole.dot(dir)).normalize();
    const cosA = Math.max(-1, Math.min(1, (A.a * A.a + len * len - A.b * A.b) / (2 * A.a * len))), sinA = Math.sqrt(1 - cosA * cosA);
    const elbow = this.elbow.copy(S).addScaledVector(dir, A.a * cosA).addScaledVector(this.pole, A.a * sinA), wrist = this.wrist.copy(S).addScaledVector(dir, len);
    const poleNow = this.pole3.copy(this.pole);
    this.set(A.up, this.frame(this.a.subVectors(elbow, S), poleNow, this.q1).multiply(this.q2.copy(A.restUp).invert()));
    const fore = this.frame(this.a.subVectors(wrist, elbow), poleNow, this.q1).multiply(this.q2.copy(A.restFore).invert());
    // The hand, eased round to where it should point.
    A.f.lerp(this.b.set(fx, fy, fz).normalize(), f.limp ? 1 : k);
    if (A.f.lengthSq() < 0.01) A.f.set(0, 0, -1);
    A.n.lerp(this.b.set(nx, ny, nz).normalize(), f.limp ? 1 : k);
    const hand = this.frame(this.b.copy(A.f).normalize(), this.d2.copy(A.n), this.q3).multiply(this.q2.copy(A.restHand).invert());
    // Half the turn of the wrist is really the forearm's.
    const along = this.a.subVectors(wrist, elbow).normalize(), rel = this.q2.copy(hand).multiply(this.q4.copy(fore).invert());
    let half = Math.atan2(rel.x * along.x + rel.y * along.y + rel.z * along.z, rel.w);
    if (half > Math.PI / 2) half -= Math.PI; else if (half < -Math.PI / 2) half += Math.PI;
    this.set(A.fore, this.q4.setFromAxisAngle(along, half * 1.1).multiply(fore));
    this.set(A.hand, hand);
    A.fingers.forEach((F, i) => {
      F.curl += (shape[i] - F.curl) * Math.min(1, k * 1.3);
      let sum = 0;
      F.bones.forEach((b, n) => { sum += F.curl * (i === 0 ? [0.35, 0.55, 0.7][n] : [1.45, 1.6, 1.0][n]); this.set(b, this.q1.copy(hand).multiply(this.q2.setFromAxisAngle(F.axis, sum))); });
    });
    // In the palm, for things held; and down the upper arm, for gravy.
    A.mark.quaternion.copy(this.frame(this.b.copy(A.f).normalize(), this.d2.copy(A.n), this.q1));
    A.mark.position.copy(A.hand.now).addScaledVector(this.b.copy(A.f).normalize(), 0.085).addScaledVector(this.d2.copy(A.n).normalize(), 0.03);
    A.pour.position.copy(S);
    A.pour.quaternion.copy(this.frame(this.a.subVectors(elbow, S), poleNow, this.q1));
  }
  private elbow = new THREE.Vector3();
  private wrist = new THREE.Vector3();
  private pole3 = new THREE.Vector3();
  private d2 = new THREE.Vector3();
  private q4 = new THREE.Quaternion();

  private hook = 0;
  private poseCane(f: CastFrame, dir: V3 | undefined, k: number, hook: boolean): void {
    const A = this.arms[1], c = f.c, swung = !f.limp && !f.emote && f.joints.armR.rx > 0.9;
    const d = this.a;
    if (dir) d.set(...dir);
    else if (f.limp || c.charge > 0 || swung) d.copy(A.f);
    else d.set(0.03, -1, -0.02);
    this.caneDir.lerp(d.normalize(), f.limp ? 1 : k).normalize();
    // The crook runs along the palm: across the fingers.
    this.cane!.quaternion.copy(this.frame(this.caneDir, this.d2.copy(A.f).negate(), this.q1));
    this.hook += ((hook ? 1 : 0) - this.hook) * k;
    this.cane!.position.copy(A.mark.position);
    if (this.hook > 0.01) this.cane!.position.lerp(this.b.lerpVectors(A.fore.now, A.hand.now, 0.55).add(this.d2.set(0, 0.055, 0)), this.hook);
  }

  /** Choose the face: the one the pose wants, a blink now and then, a mouth that moves with the voice. */
  private act(f: CastFrame, eyes: FaceName, mouth: FaceName): void {
    this.blink -= f.dt;
    if (this.blink < -0.12) this.blink = 1.8 + ((Math.sin(this.clock * 91.7) + 1) / 2) * 3.4;
    if (f.limp) { eyes = f.c.state === 'sleeping' || f.c.dead ? 'blink' : 'shock'; mouth = f.c.state === 'sleeping' || f.c.dead ? 'plain' : 'shock'; }
    if (this.blink < 0 && eyes !== 'grin') eyes = 'blink';
    if (f.mouth > 0.08 && mouth !== 'kiss') mouth = f.mouth > 0.55 ? 'shock' : f.mouth > 0.2 || Math.sin(this.clock * 23) > 0 ? 'talk' : 'plain';
    this.show(this.uniforms.castEyes.value, eyes);
    this.show(this.uniforms.castMouth.value, mouth);
  }
  private show(u: THREE.Vector3, n: FaceName): void {
    if (n === 'plain') { u.z = 0; return; }
    const i = FACES.indexOf(n);
    u.set((i % SHEET[0]) / SHEET[0], 1 - (Math.floor(i / SHEET[0]) + 1) / SHEET[1], 1);
  }

  dispose(): void { for (const s of this.skeletons) s.dispose(); }
}

/** Grandpa, on her shoes. */
const ASH = new THREE.MeshStandardMaterial({ color: '#aaa59d', roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const shoes = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** The part of a body that its feet move. */
function shoesOf(g: THREE.BufferGeometry, sk: THREE.Skeleton): THREE.BufferGeometry {
  const had = shoes.get(g);
  if (had) return had;
  const feet = new Set(sk.bones.map((b, i) => (/Foot|ToeBase/.test(b.name) ? i : -1))), idx = g.index!, bone = g.attributes.skinIndex, wt = g.attributes.skinWeight, out: number[] = [];
  const on = (i: number): boolean => { let s = 0; for (let k = 0; k < 4; k++) if (feet.has(bone.getComponent(i, k))) s += wt.getComponent(i, k); return s > 0.6; };
  for (let i = 0; i < idx.count; i += 3) { const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]; if (t.every(on)) out.push(...t); }
  const s = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) s.setAttribute(k, a);
  s.setIndex(out);
  shoes.set(g, s);
  return s;
}

interface Measure { min: THREE.Vector3; max: THREE.Vector3; bones: Map<string, THREE.Vector3> }
const measured = new Map<CastKind, Measure>();
/** A model's size and where its joints are, as it was made. */
function measure(kind: CastKind): Measure {
  const had = measured.get(kind);
  if (had) return had;
  const { scene } = bodies.get(kind)!, bones = new Map<string, THREE.Vector3>();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => { if (o instanceof THREE.Bone) bones.set(o.name, o.getWorldPosition(new THREE.Vector3())); });
  const g = firstMesh(scene).geometry;
  g.computeBoundingBox();
  const m = { min: g.boundingBox!.min, max: g.boundingBox!.max, bones };
  measured.set(kind, m);
  return m;
}
