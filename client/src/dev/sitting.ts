// Sittings for the manor's portraits (dev only): the clay cast in wigs,
// whiskers and bonnets, lit like an old master, photographed one by one and
// gone over in oils. scripts/paint-portraits.ts saves the sheet the game uses.
import * as THREE from 'three';
import type { CharacterModel } from '../render/characters.js';
import { Sculpt, type V3 } from '../render/clay/sculpt.js';
import { ClayMaterial } from '../render/clay/material.js';
import { sculpted } from '../render/clay/puppet.js';
import { PORTRAIT_KEYS, PORTRAIT_H, PORTRAIT_W, portraitCell, PORTRAIT_SHEET } from '../render/clay/portraits.js';
import { paintOver } from '../render/clay/textures.js';

type Key = (typeof PORTRAIT_KEYS)[number];
export interface Sitting { who: 'nana' | 'schemer'; hair: string | null; bg: string; coat: string; turn: number; emote?: string; t?: number; mouth?: number; hide?: RegExp }
export const SITTINGS: Record<Key, Sitting> = {
  ambrose: { who: 'schemer', hair: null, bg: '#4a3a26', coat: '#7c1a1e', turn: 0.42 },
  hester: { who: 'nana', hair: null, bg: '#2e3b46', coat: '#2f5684', turn: -0.38, hide: /specs/ },
  cuthbert: { who: 'schemer', hair: null, bg: '#40301e', coat: '#8e2420', turn: -0.4 },
  prudence: { who: 'nana', hair: '#6a6460', bg: '#34322e', coat: '#1d1a1c', turn: 0.3, emote: 'watching-you', t: 0.05 },
  eric: { who: 'schemer', hair: '#6b3a1c', bg: '#36422f', coat: '#2c2f5c', turn: 0.35, mouth: 0.6 },
  heir: { who: 'schemer', hair: null, bg: '#4c5266', coat: '#e4dcec', turn: -0.25 },
  youngNana: { who: 'nana', hair: '#2a1712', bg: '#5a2430', coat: '#8a1f30', turn: 0.45, hide: /specs/, emote: 'blow-kiss', t: 0.05 },
  grandpa: { who: 'schemer', hair: null, bg: '#54452e', coat: '#6d5c3a', turn: 0.3, mouth: 0.5 },
};

const lump = (f: (s: Sculpt) => void, color: string, o: { rough?: number; relief?: 'clay' | 'knit' | 'weave' | 'grain'; cell?: number } = {}): THREE.Mesh => {
  const s = new Sculpt(); f(s);
  return new THREE.Mesh(s.mesh(o.cell ?? 0.006, { crease: 0.7 }), new ClayMaterial({ color, roughness: o.rough ?? 0.75 }, { relief: o.relief ?? 'clay', depth: 0.003, tile: 0.25 }));
};
const metal = (color: string): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, metalness: 0.8, roughness: 0.3 });
/** Whiskers: tapering strands swept out from the middle. */
const tache = (s: Sculpt, y: number, z: number, w: number, r: number, curl: number): void => { for (const e of [-1, 1]) s.worm([[e * 0.008, y, z], [e * w * 0.4, y - 0.012, z + 0.004], [e * w * 0.8, y + curl * 0.3, z + 0.03], [e * w, y + curl, z + 0.045]], [r, r * 1.15, r * 0.6, r * 0.2], { k: 0.01 }); };

function dress(key: Key, head: THREE.Group, face: (y: number) => number): void {
  const add = (...o: THREE.Object3D[]): void => { head.add(...o); };
  const curls = (color: string, up: number): THREE.Mesh => lump((s) => {
    for (let i = 0; i < 9; i++) { const a = -1.5 + (i / 8) * 3; s.ball([Math.sin(a) * 0.12, 0.37 + Math.cos(a) * 0.05, -0.05], [0.05, 0.052, 0.07], { k: 0.02 }); }
    s.ball([0, 0.37 + up * 0.5, 0.05], [0.165, 0.1 + up, 0.165], { k: 0.03 });
    s.ball([0, 0.22, 0.12], [0.16, 0.19, 0.1], { k: 0.04 });
    for (const e of [-1, 1]) for (let j = 0; j < 4; j++) s.roll([e * 0.165, 0.29 - j * 0.066, 0.02], [e * 0.2, 0.285 - j * 0.066, 0.1], 0.036, 0.036, { k: 0.012 });
    s.comb((x, y, z) => Math.sin((y + x * 0.4) * 190 + z * 40) * 0.0022);
  }, color, { relief: 'grain', rough: 0.85 });
  if (key === 'ambrose') { add(curls('#d9d3c6', 0.02)); add(lump((s) => tache(s, 0.105, face(0.12) - 0.012, 0.075, 0.012, 0.03), '#cfc8ba', { relief: 'grain', cell: 0.004 })); }
  if (key === 'hester') {
    add(curls('#7a4a24', 0.17));
    add(lump((s) => { for (let i = 0; i < 9; i++) { const a = (i / 8) * 2.6 - 1.3; s.ball([Math.sin(a) * 0.16, 0.5 + Math.sin(i * 2) * 0.01, 0.05 - Math.cos(a) * 0.17], 0.017, { k: 0.002 }); } }, '#efe6da', { rough: 0.3, cell: 0.004 }));
    const plume = lump((s) => { s.worm([[0.05, 0.6, 0.0], [0.08, 0.72, 0.02], [0.14, 0.78, 0.04], [0.2, 0.74, 0.05]], [0.02, 0.04, 0.036, 0.012], { k: 0.02 }); s.comb((x, y) => Math.sin((x - y) * 220) * 0.003); }, '#b8485a', { relief: 'grain' }); add(plume);
  }
  if (key === 'cuthbert') {
    add(lump((s) => { for (const e of [-1, 1]) s.ball([e * 0.165, 0.27, 0.05], [0.032, 0.075, 0.075], { k: 0.02 }); s.ball([0, 0.24, 0.13], [0.15, 0.1, 0.075], { k: 0.03 }); s.comb((x, y, z) => Math.sin(y * 260 + z * 60) * 0.002); }, '#8a5a34', { relief: 'grain' }));
    add(lump((s) => tache(s, 0.108, face(0.12) - 0.014, 0.13, 0.021, 0.052), '#8a5a34', { relief: 'grain', cell: 0.0045 }));
    const g = metal('#d9a441'), m = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.0055, 10, 40), g); m.position.set(-0.062, 0.247, face(0.2) - 0.006); add(m);
    const pts = [0, 1, 2, 3, 4, 5, 6].map((i) => new THREE.Vector3(-0.11 - Math.sin(i * 0.5) * 0.05, 0.24 - i * 0.05, face(0.2) + 0.01 + i * 0.01)); add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.0025, 6), g));
  }
  if (key === 'prudence') add(lump((s) => { s.ball([0, 0.35, 0.06], [0.2, 0.15, 0.2], { k: 0.02 }); s.ball([0, 0.2, 0.13], [0.185, 0.2, 0.13], { k: 0.03 }); for (let i = 0; i < 17; i++) { const a = -1.9 + (i / 16) * 3.8; s.ball([Math.sin(a) * 0.196, 0.29 + Math.cos(a) * 0.15, -0.075], [0.026, 0.026, 0.03], { k: 0.01, c: [9, 9, 9] }); } }, '#1f1b1d', { relief: 'weave' }));
  if (key === 'heir') {
    add(lump((s) => { s.ball([0, 0.28, 0.07], [0.21, 0.21, 0.19], { k: 0.02 }); for (let i = 0; i < 27; i++) { const a = (i / 27) * 6.283; s.ball([Math.sin(a) * 0.198, 0.25 + Math.cos(a) * 0.195, -0.09 + (i % 2) * 0.016], [0.028, 0.028, 0.026], { k: 0.012 }); } s.cut((x, y, z) => Math.max(Math.hypot(x, (y - 0.235) * 1.02) - 0.166, z - 0.02), { k: 0.012 }); }, '#efe9f2', { relief: 'weave' }));
    add(lump((s) => { for (const e of [-1, 1]) { s.ball([e * 0.055, 0.015, face(0.06) + 0.02], [0.05, 0.03, 0.02], { rot: [0, 0, e * 0.35] }); s.roll([e * 0.02, 0.0, face(0.06) + 0.02], [e * 0.07, -0.11, face(0.06)], 0.016, 0.022); } s.ball([0, 0.012, face(0.06) + 0.008], 0.022); }, '#7fb4d8', { rough: 0.5, cell: 0.004 }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 10, 28), new THREE.MeshStandardMaterial({ color: '#e8c25a', roughness: 0.4 })), teat = new THREE.Mesh(new THREE.SphereGeometry(0.032, 20, 14).scale(1.2, 0.75, 0.4), new THREE.MeshStandardMaterial({ color: '#d8506a', roughness: 0.4 }));
    teat.position.set(0, 0.098, face(0.1) - 0.02); ring.position.set(0, 0.086, face(0.1) - 0.036); add(teat, ring);
  }
  if (key === 'youngNana') add(lump((s) => { for (const e of [-1, 1]) for (let j = 0; j < 4; j++) s.ball([e * (0.17 + (j % 2) * 0.016), 0.27 - j * 0.07, 0.03 + j * 0.008], [0.05, 0.05, 0.075], { k: 0.022 }); s.comb((x, y, z) => Math.sin(y * 170 + z * 90) * 0.0026); }, '#2a1712', { relief: 'grain', rough: 0.45 }), lump((s) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; s.ball([0.155 + Math.cos(a) * 0.026, 0.39 + Math.sin(a) * 0.026, -0.07], [0.02, 0.02, 0.012], { k: 0.004 }); } s.ball([0.155, 0.39, -0.08], 0.013, { c: [1, 2.6, 1] }); }, '#c83a4c', { cell: 0.004 }));
  if (key === 'grandpa') {
    add(lump((s) => { for (const e of [-1, 1]) s.ball([e * 0.17, 0.27, 0.06], [0.046, 0.07, 0.085], { k: 0.03 }); s.ball([0, 0.2, 0.14], [0.15, 0.1, 0.07], { k: 0.03 }); s.comb((x, y, z) => Math.sin(x * 160 + y * 140) * 0.004 + Math.sin(z * 130) * 0.003); }, '#efece4', { relief: 'grain' }));
    add(lump((s) => tache(s, 0.108, face(0.12) - 0.014, 0.11, 0.026, -0.02), '#efece4', { relief: 'grain', cell: 0.0045 }));
  }
}

/** Sit everyone, one after another; resolves to the finished sheet as a webp data URL. */
export function paintAll(r: THREE.WebGLRenderer, scene: THREE.Scene, sit: (s: Sitting) => CharacterModel, only: string | null): HTMLCanvasElement {
  const SS = 2, sheet = document.createElement('canvas');
  [sheet.width, sheet.height] = PORTRAIT_SHEET;
  const out = sheet.getContext('2d') as CanvasRenderingContext2D;
  const cam = new THREE.PerspectiveCamera(20, PORTRAIT_W / PORTRAIT_H, 0.05, 50);
  r.setPixelRatio(1); r.setSize(PORTRAIT_W * SS, PORTRAIT_H * SS); r.setScissorTest(false); r.setViewport(0, 0, PORTRAIT_W * SS, PORTRAIT_H * SS);
  for (const key of PORTRAIT_KEYS) {
    if (only && only !== '1' && only !== key) continue;
    const S = SITTINGS[key], m = sit(S), names = new Map([...sculpted()].map(([k, g]) => [g, k]));
    let head: THREE.Group | null = null, skin: THREE.Mesh | null = null;
    const coat = new THREE.Color(S.coat);
    m.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const n = names.get(o.geometry) ?? '';
      if (/head-skin/.test(n)) { head = o.parent as THREE.Group; skin = o; }
      if (S.hide?.test(n) || /band|sash|hanky|cane/.test(n) || (S.who === 'schemer' && S.hair === null && /schemer-hair/.test(n)) || (S.hair === null && S.who === 'nana' && /nana-(hair|bun)/.test(n))) o.visible = false;
      if (/bodice|jacket|sleeve|skirt|shawl|fringe/.test(n)) { const c = (o.material as THREE.MeshStandardMaterial).clone(); c.map = null; c.color.copy(coat).multiplyScalar(/shawl|fringe/.test(n) ? 1.6 : 1); o.material = c; }
      if (S.hair && /nana-(hair|bun)|schemer-hair/.test(n)) { const c = (o.material as THREE.MeshStandardMaterial).clone(); c.color.set(S.hair); o.material = c; }
      o.castShadow = o.receiveShadow = true;
    });
    const h = head as THREE.Group | null, sk = skin as THREE.Mesh | null;
    if (!h || !sk) throw new Error('no head');
    // How far out the face is at a height (its foremost point off the nose).
    const P = sk.geometry.attributes.position;
    const face = (y: number): number => { let z = 0; for (let i = 0; i < P.count; i++) if (Math.abs(P.getY(i) - y) < 0.012 && Math.abs(Math.abs(P.getX(i)) - 0.045) < 0.012) z = Math.min(z, P.getZ(i)); return z; };
    dress(key, h, face);
    h.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    m.root.rotation.y = S.turn; m.root.updateMatrixWorld(true);
    const at = new THREE.Vector3(0, 0.13, 0).applyMatrix4(h.matrixWorld), up = key === 'hester' ? 0.17 : S.who === 'nana' ? 0.05 : 0.02;
    cam.position.set(at.x, at.y + up + 0.08, at.z - (key === 'hester' ? 4.1 : S.who === 'nana' ? 3.7 : 3.1)); cam.lookAt(at.x, at.y + up, at.z);
    scene.background = null;
    r.setClearColor('#000000', 0);
    r.render(scene, cam);
    const [x, y] = portraitCell(key), c = document.createElement('canvas');
    c.width = PORTRAIT_W; c.height = PORTRAIT_H;
    const g = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    const gr = g.createRadialGradient(PORTRAIT_W * 0.42, PORTRAIT_H * 0.38, 20, PORTRAIT_W * 0.5, PORTRAIT_H * 0.5, PORTRAIT_H * 0.72);
    gr.addColorStop(0, S.bg); gr.addColorStop(1, '#0d0906');
    g.fillStyle = gr; g.fillRect(0, 0, PORTRAIT_W, PORTRAIT_H);
    g.imageSmoothingQuality = 'high';
    g.drawImage(r.domElement, 0, 0, PORTRAIT_W, PORTRAIT_H);
    paintOver(c, key.length + 3, 0.62);
    if (key === 'eric') {
      // Somebody has been at Cousin Eric with a pot of brown and no talent.
      g.lineCap = 'round';
      for (let i = 0; i < 46; i++) { g.strokeStyle = `hsl(${24 + (i % 5) * 3} 45% ${17 + (i % 7) * 2}%)`; g.lineWidth = 30 + (i % 4) * 9; const a = i * 1.7; g.beginPath(); g.moveTo(262 + Math.cos(a) * 95, 235 + Math.sin(a) * 110); g.lineTo(262 + Math.cos(a + 0.6) * 90, 235 + Math.sin(a + 0.6) * 112); g.stroke(); }
      g.fillStyle = '#e8b98c'; g.beginPath(); g.ellipse(268, 238, 78, 90, 0.08, 0, 7); g.fill();
      g.strokeStyle = g.fillStyle = '#24140c'; g.lineWidth = 7;
      for (const e of [-1, 1]) { g.beginPath(); g.arc(266 + e * 31, 218 + e * 5, 8, 0, 7); g.fill(); g.beginPath(); g.moveTo(266 + e * 18, 192); g.lineTo(266 + e * 46, 186 + e * 6); g.stroke(); }
      g.beginPath(); g.moveTo(266, 226); g.lineTo(259, 252); g.lineTo(272, 254); g.stroke();
      g.strokeStyle = '#b3202c'; g.beginPath(); g.arc(266, 262, 36, 0.35, 2.7); g.stroke();
      g.strokeStyle = '#e8b98c'; g.lineWidth = 9; for (const x of [212, 316]) { g.beginPath(); g.moveTo(x, 318); g.lineTo(x + 3, 372 + (x % 7) * 6); g.stroke(); }
    }
    out.drawImage(c, x, y);
    m.root.removeFromParent();
  }
  return sheet;
}
