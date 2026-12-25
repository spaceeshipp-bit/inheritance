// The clay puppets (?look=clay) or the new cast (?look=cast) on a turntable (dev only, /claystudio.html):
//   &who=nana|schemer  &emote=blow-kiss  &t=1.1  &mouth=0..1  &walk=1
//   &down=1 &gravy=1 &ash=1 &dead=1 &sneak=1 &hold=1 &degrade=shapes|heavy
//   &views=body,face,side,back (side by side)  &tone=…
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { COUSINS } from '../../../shared/constants.js';
import type { EmoteId } from '../../../shared/emotes.js';
import type { CharSnap } from '../../../shared/types.js';
import { CharacterModel } from '../render/characters.js';
import { loadCast } from '../render/cast/body.js';
import { cast } from '../render/cast/look.js';
import { loadClayCast } from '../render/clay/pack.js';
import { sculpted } from '../render/clay/puppet.js';

const q = new URLSearchParams(location.search);
const nana = (q.get('who') ?? 'nana') === 'nana';
const r = new THREE.WebGLRenderer({ antialias: true, alpha: q.has('portraits'), preserveDrawingBuffer: true });
r.setSize(innerWidth, innerHeight);
r.toneMapping = THREE.ACESFilmicToneMapping;
r.shadowMap.enabled = true;
r.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(r.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#5a4a48');
scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;
const key = new THREE.SpotLight('#ffe0b8', 60, 20, 0.5, 0.7, 1.6);
key.position.set(-2.2, 3.6, -3.4); key.target.position.set(0, 1, 0); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 5;
const rim = new THREE.SpotLight('#ffb27a', 60, 20, 0.6, 0.8, 1.6);
rim.position.set(2.6, 3.0, 2.6); rim.target.position.set(0, 1, 0);
scene.add(key, key.target, rim, rim.target);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6a5650', roughness: 0.9 }));
floor.receiveShadow = true;
scene.add(floor);
const cz = COUSINS.find((c) => c.key === 'briefcase')!;
// ?sculpt=1: make every shape afresh instead of loading the pack.
if (cast()) await loadCast(); else if (q.get('sculpt') !== '1') await loadClayCast();
// ?portraits=1 (or one sitter's name): the ancestors, in oils (dev/sitting.ts).
if (q.has('portraits')) {
  const { paintAll } = await import('./sitting.js');
  floor.visible = false; key.intensity = 85; key.position.set(-2.4, 3.3, -2.6); key.target.position.y = 1.3; rim.intensity = 26; scene.environmentIntensity = 0.16;
  (window as unknown as { __sheet: unknown }).__sheet = paintAll(r, scene, (s) => {
    const gran = s.who === 'nana', c = COUSINS.find((x) => x.key === 'briefcase')!;
    const p = new CharacterModel({ role: gran ? 'grandma' : 'cousin', color: c.color, item: gran ? null : 'briefcase', seed: 7 });
    scene.add(p.root);
    for (let k = 0; k < 60; k++) p.update({ id: 'x', role: gran ? 'grandma' : 'cousin', pos: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, vel: { x: 0, y: 0, z: 0 }, state: 'normal', ragdollT: 0, holding: null, running: false, sneaking: false, whispering: false, charge: 0, plant: 0, leader: false } as CharSnap, 1 / 60, { degrade: 'none', itemOnBody: false, mouth: s.mouth ?? 0, holding: false });
    return p;
  }, q.get('portraits'));
  throw new Error('sat'); // (nothing else to do on this page)
}
const t0 = performance.now();
const m = new CharacterModel({ role: nana ? 'grandma' : 'cousin', color: cz.color, item: nana ? null : 'briefcase', seed: 7 });
const built = performance.now() - t0;
let tris = 0;
m.root.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = o.name !== 'specs'; /* (it draws a moustache on her) */ o.receiveShadow = true; if (o.visible) tris += (o.geometry.index?.count ?? 0) / 3; } });
scene.add(m.root);
const emote = q.get('emote') as EmoteId | null, T = Number(q.get('t') ?? 1), walk = Number(q.get('walk') ?? 0);
const mouth = Number(q.get('mouth') ?? 0);
const snap = (t: number): CharSnap => ({ id: 'x', role: nana ? 'grandma' : 'cousin', pos: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: Number(q.get('pitch') ?? 0), vel: { x: 0, y: 0, z: -walk }, state: q.get('down') ? 'ragdoll' : 'normal', ragdollT: q.get('down') ? 1 : 0, holding: null, running: walk > 3, sneaking: q.get('sneak') === '1', whispering: false, charge: 0, plant: 0, leader: false, ...(q.get('gravy') ? { gravy: true } : {}), ...(q.get('ash') ? { ashy: true } : {}), ...(q.get('dead') ? { dead: true } : {}), ...(q.get('specsoff') ? { specsOff: true } : {}), ...(q.get('read') ? { parchmentOpen: true } : {}), ...(emote ? { emote, emoteT: t } : {}) });
const settle = Number(q.get('settle') ?? 90);
for (let k = 0; k < settle; k++) m.update(snap(Math.max(0, T - (settle - k) / 60)), 1 / 60, { degrade: (q.get('degrade') ?? 'none') as 'none', itemOnBody: q.get('item') === '1', mouth, holding: q.get('hold') === '1' });
const V: Record<string, [number, number, number, number, number]> = { // angle, eye height, look height, distance, fov
  body: [-0.35, 1.25, 0.95, 4.4, 28], face: [-0.25, 1.55, nana ? 1.62 : 1.56, 1.55, 28], side: [-1.5, 1.3, 0.95, 4.4, 28], back: [2.7, 1.5, 0.95, 4.4, 28], facefront: [0, 1.6, nana ? 1.62 : 1.56, 1.4, 28], hands: [-0.5, 1.2, 1.1, 1.8, 28], front: [0.12, 1.15, 0.95, 4.2, 28], torso: [-0.2, 1.35, 1.25, 2.5, 28],
};
const views = (q.get('views') ?? 'body,face,side,back').split(',');
r.setScissorTest(true);
r.autoClear = true;
const w = innerWidth / views.length;
views.forEach((v, i) => {
  const [a, y, ly, d, fov] = V[v];
  const cam = new THREE.PerspectiveCamera(fov, w / innerHeight, 0.05, 50);
  cam.position.set(Math.sin(a) * d, y, -Math.cos(a) * d);
  cam.lookAt(0, ly, 0);
  r.setViewport(i * w, 0, w, innerHeight);
  r.setScissor(i * w, 0, w, innerHeight);
  r.render(scene, cam);
});
/** Every shape, for scripts/bake-clay.ts. */
(window as unknown as { __export: unknown }).__export = () => [...sculpted()].map(([k, g]) => {
  const b64 = (a: ArrayBufferView): string => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const n = g.attributes.position.count, index = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i);
  return { k, position: b64(g.attributes.position.array), normal: b64(g.attributes.normal.array), color: g.attributes.color ? b64(g.attributes.color.array) : null, uv: b64(g.attributes.uv.array), index: b64(index) };
});
(window as unknown as { __done: unknown }).__done = { built: Math.round(built), tris };
/** One more moment of a film: step to it and draw the first view (tests/e2e/castfilm.ts). */
(window as unknown as { __film: unknown }).__film = (e: EmoteId | null, t: number, dt: number, speed: number, a = -0.12) => {
  const c = { ...snap(t), vel: { x: 0, y: 0, z: -speed } } as CharSnap;
  delete c.emote; delete c.emoteT;
  if (e) { c.emote = e; c.emoteT = t; }
  m.update(c, dt, { degrade: 'none', itemOnBody: false, mouth: 0, holding: false });
  const cam = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.05, 50);
  cam.position.set(Math.sin(a) * 4.6, 1.3, -Math.cos(a) * 4.6); cam.lookAt(0, 1.02, 0);
  r.setScissorTest(false); r.setViewport(0, 0, innerWidth, innerHeight);
  r.render(scene, cam);
};
