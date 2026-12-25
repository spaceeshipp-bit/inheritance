// The heirlooms for the claymation look: blue-and-white porcelain, a gilt urn
// (Grandpa is inside), a marble Nana, a carriage clock, a portrait on an easel
// and the good teapot. The same sizes as the plain ones (items.ts), front at -z.
import * as THREE from 'three';
import { acanthus, frameRing, softBox, turned } from './hall.js';
import { addRelief } from './material.js';
import { drawSitter } from './portraits.js';
import { clayMarble, clayWood, porcelain } from './textures.js';

type P2 = readonly [number, number];
const made = new Map<string, THREE.MeshStandardMaterial>();
const mat = (k: string, f: () => THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => { let m = made.get(k); if (!m) made.set(k, (m = f())); return m; };
const gilt = () => mat('gilt', () => addRelief(new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 0.75, roughness: 0.32 }), { depth: 0.0025, tile: 0.18 }));
const silver = () => mat('silver', () => addRelief(new THREE.MeshStandardMaterial({ color: '#d6d8dc', metalness: 0.9, roughness: 0.24 }), { depth: 0.0008, tile: 0.2 }));
const wood = () => mat('wood', () => addRelief(new THREE.MeshStandardMaterial({ color: '#6a2f1c', map: clayWood(), roughness: 0.35 }), { depth: 0.001, tile: 0.4 }));
const stone = () => mat('stone', () => addRelief(new THREE.MeshStandardMaterial({ color: '#ffffff', map: clayMarble('bust', '#eee7db', '#a59a8c'), roughness: 0.4 }), { depth: 0.002, tile: 0.25 }));
const tube = (pts: number[][], r: number, n = 24): THREE.BufferGeometry => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))), n, r, 9);

function clockFace(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#f6eed8'; g.fillRect(0, 0, 256, 256); g.fillStyle = g.strokeStyle = '#1c1410'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 27px Georgia, "DejaVu Serif", serif';
  ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => { const a = (i / 12) * Math.PI * 2 - Math.PI / 2; g.save(); g.translate(128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96); g.rotate(a + Math.PI / 2); g.fillText(n, 0, 0); g.restore(); });
  g.lineCap = 'round'; g.lineWidth = 8; g.beginPath(); g.moveTo(128, 128); g.lineTo(96, 78); g.stroke(); g.lineWidth = 5; g.beginPath(); g.moveTo(128, 128); g.lineTo(158, 50); g.stroke(); g.beginPath(); g.arc(128, 128, 9, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function sitter(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 300; c.height = 372;
  const g = c.getContext('2d') as CanvasRenderingContext2D; g.fillStyle = '#3a2430'; g.fillRect(0, 0, 300, 372);
  drawSitter(g, 'youngNana', -28, 0, 357, 372);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function clayHeirloom(variant: string): THREE.Group {
  const g = new THREE.Group();
  g.name = `heirloom-${variant}`;
  const put = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.Mesh => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
  switch (variant) {
    case 'vase': {
      const pts: P2[] = [[0, 0], [0.1, 0], [0.112, 0.012], [0.108, 0.04], [0.15, 0.13], [0.198, 0.25], [0.19, 0.33], [0.13, 0.4], [0.082, 0.45], [0.078, 0.5], [0.105, 0.55], [0.118, 0.572], [0.108, 0.582], [0.08, 0.55], [0.066, 0.48], [0, 0.46]];
      put(turned(pts, 56), mat('china', () => new THREE.MeshPhysicalMaterial({ map: porcelain(), roughness: 0.16, clearcoat: 0.8, clearcoatRoughness: 0.08 })));
      break;
    }
    case 'urn': {
      put(turned([[0, 0], [0.098, 0], [0.105, 0.016], [0.085, 0.032], [0.04, 0.06], [0.034, 0.08], [0.05, 0.095], [0.04, 0.108], [0.11, 0.17], [0.162, 0.25], [0.166, 0.3], [0.13, 0.36], [0.078, 0.392], [0.074, 0.415], [0.108, 0.44], [0.112, 0.452], [0, 0.455]], 48), gilt());
      put(turned([[0.1, 0.445], [0.085, 0.462], [0.05, 0.485], [0.02, 0.497], [0.026, 0.512], [0.012, 0.535], [0, 0.545]], 32), gilt());
      for (const s of [-1, 1]) put(tube([[s * 0.155, 0.24, 0], [s * 0.215, 0.26, 0], [s * 0.225, 0.34, 0], [s * 0.18, 0.4, 0], [s * 0.125, 0.385, 0], [s * 0.115, 0.36, 0]], 0.0115), gilt());
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; put(acanthus(0.062, 0.12, 0.004), gilt(), Math.sin(a) * 0.072, 0.128, Math.cos(a) * 0.072, 0.72, a, 0).rotation.order = 'YXZ'; }
      const tag = put(new THREE.PlaneGeometry(0.075, 0.03), mat('tag', () => new THREE.MeshStandardMaterial({ color: '#efe3c2', roughness: 0.9 })), 0, 0.27, -0.172, 0, Math.PI, -0.08); tag.name = 'tag';
      break;
    }
    case 'bust': {
      const m = stone();
      put(turned([[0, 0], [0.12, 0], [0.128, 0.02], [0.1, 0.04], [0.07, 0.06], [0.066, 0.085], [0.09, 0.1], [0, 0.105]], 36), m);
      const ell = (x: number, y: number, z: number, a: number, b: number, c: number): void => { put(new THREE.SphereGeometry(1, 32, 24), m, x, y, z).scale.set(a, b, c); };
      ell(0, 0.165, 0, 0.165, 0.085, 0.1); ell(0, 0.25, 0, 0.05, 0.07, 0.05);
      ell(0, 0.385, -0.005, 0.1, 0.11, 0.1); ell(0, 0.43, 0.025, 0.115, 0.088, 0.11); ell(0, 0.535, 0.025, 0.052, 0.04, 0.05);
      ell(0, 0.373, -0.108, 0.02, 0.024, 0.024); for (const s of [-1, 1]) { ell(s * 0.052, 0.352, -0.075, 0.034, 0.03, 0.03); ell(s * 0.037, 0.4, -0.09, 0.018, 0.013, 0.012); ell(s * 0.1, 0.38, 0, 0.014, 0.026, 0.018); put(new THREE.TorusGeometry(0.026, 0.0032, 8, 28), m, s * 0.037, 0.398, -0.106); put(tube([[s * 0.012, 0.425, -0.102], [s * 0.035, 0.436, -0.102], [s * 0.062, 0.426, -0.086]], 0.0055, 10), m); }
      put(tube([[-0.026, 0.331, -0.096], [0, 0.337, -0.104], [0.026, 0.331, -0.096]], 0.006, 10), m);
      for (let i = 0; i < 15; i++) { const a = (i / 14 - 0.5) * 2.4; ell(Math.sin(a) * 0.09, 0.232 - Math.cos(a) * 0.018, -Math.cos(a) * 0.088, 0.011, 0.011, 0.011); }
      break;
    }
    case 'clock': {
      const w = wood();
      put(softBox(0.36, 0.045, 0.2), w, 0, 0.034, 0); put(softBox(0.31, 0.03, 0.17), gilt(), 0, 0.068, 0); put(softBox(0.27, 0.2, 0.145), w, 0, 0.18, 0);
      put(new THREE.CylinderGeometry(0.135, 0.135, 0.145, 40).rotateX(Math.PI / 2), w, 0, 0.28, 0);
      const face = put(new THREE.CircleGeometry(0.095, 40), mat('face', () => new THREE.MeshStandardMaterial({ map: clockFace(), roughness: 0.4 })), 0, 0.275, -0.0745); face.rotation.y = Math.PI;
      put(new THREE.TorusGeometry(0.1, 0.0095, 12, 44), gilt(), 0, 0.275, -0.075);
      for (const s of [-1, 1]) { put(turned([[0.016, 0], [0.018, 0.01], [0.011, 0.02], [0.0115, 0.16], [0.018, 0.172], [0.018, 0.185], [0, 0.186]], 16), gilt(), s * 0.125, 0.082, -0.075); for (const z of [-0.075, 0.075]) put(new THREE.SphereGeometry(0.017, 14, 10), gilt(), s * 0.15, 0.012, z); }
      put(turned([[0.028, 0], [0.012, 0.02], [0.02, 0.035], [0.008, 0.055], [0, 0.06]], 18), gilt(), 0, 0.412, 0);
      put(acanthus(0.09, 0.075, 0.01), gilt(), 0, 0.095, -0.074, 0, Math.PI, 0);
      break;
    }
    case 'portrait': {
      const w = wood();
      for (const s of [-1, 1]) put(softBox(0.026, 0.66, 0.026), w, s * 0.13, 0.32, 0.03, 0.1, 0, s * 0.13);
      put(softBox(0.026, 0.62, 0.026), w, 0, 0.3, 0.12, -0.32, 0, 0); put(softBox(0.42, 0.024, 0.055), w, 0, 0.165, -0.02);
      const f = new THREE.Group(); f.position.set(0, 0.425, -0.012); f.rotation.set(0.12, Math.PI, 0);
      f.add(new THREE.Mesh(frameRing(0.42, 0.5, [[0, 0], [0, 0.02], [0.008, 0.03], [0.02, 0.027], [0.034, 0.036], [0.046, 0.026], [0.054, 0.02], [0.06, 0.012]]), gilt()));
      const back = new THREE.Mesh(softBox(0.41, 0.49, 0.012), w); back.position.z = -0.004;
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.39), mat('sitter', () => new THREE.MeshStandardMaterial({ map: sitter(), roughness: 0.5 }))); pic.position.z = 0.013;
      f.add(back, pic);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const o = new THREE.Mesh(acanthus(0.05, 0.095, 0.012), gilt()); o.position.set(sx * 0.205, sy * 0.245, 0.034); o.rotation.z = Math.atan2(sx, -sy); f.add(o); }
      g.add(f);
      break;
    }
    default: { // teapot
      const m = silver();
      put(turned([[0, 0], [0.075, 0], [0.08, 0.012], [0.055, 0.03], [0.11, 0.07], [0.148, 0.13], [0.142, 0.18], [0.095, 0.232], [0.07, 0.244], [0.07, 0.25], [0.045, 0.272], [0.014, 0.284], [0.012, 0.292], [0.024, 0.305], [0.018, 0.322], [0, 0.328]], 44), m);
      put(tube([[0, 0.1, -0.12], [0, 0.115, -0.185], [0, 0.17, -0.215], [0, 0.225, -0.265]], 0.0165), m);
      put(tube([[0, 0.205, 0.115], [0, 0.235, 0.18], [0, 0.19, 0.235], [0, 0.115, 0.205], [0, 0.09, 0.13]], 0.0105), wood());
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, o = put(acanthus(0.05, 0.085, 0.002), m, Math.sin(a) * 0.082, 0.055, Math.cos(a) * 0.082, 0.62, a, 0); o.rotation.order = 'YXZ'; }
    }
  }
  // They face the front door, where the company comes in.
  for (const o of [...g.children]) { const turn = new THREE.Group(); turn.rotation.y = Math.PI; turn.add(o); g.add(turn); }
  return g;
}
