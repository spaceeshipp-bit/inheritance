// The manor's front hall for the new look (docs/CAST.md): furniture modelled
// in Hyper3D from Higgsfield drawings, standing exactly where the plain house
// has it, with drawn materials and the ancestors in oils. The mouldings,
// beams, curtains and chandelier are the clay sample's joinery (render/clay/)
// in the new wood and marble; so is the light (render/clay/stage.ts).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ClayHall } from '../clay/hall.js';
import { addRelief } from '../clay/material.js';
import type { StageLook } from '../clay/stage.js';

type Mat = THREE.MeshStandardMaterial;
export const PROPS = ['baluster', 'newel', 'column', 'pedestal', 'frame', 'door', 'chair', 'clock', 'table'] as const;
export type Prop = (typeof PROPS)[number];
export const PICTURES = ['damask', 'wood', 'floor', 'marble', 'carpet', 'rug', 'window', 'portraits'] as const;
type Picture = (typeof PICTURES)[number];

/** Where the hole is in the things that go round something: shares of the model's width and height, from its left and its foot. */
const HOLE = { frame: { x0: 0.165, x1: 0.835, y0: 0.115, y1: 0.795 }, door: { x0: 0.24, x1: 0.76, y0: 0, y1: 0.745 } };

/** The models come out as bright as their drawings; the house is darker. */
const TINT: Partial<Record<Prop, string>> = { baluster: '#bda79e', newel: '#bda79e', door: '#c0aaa0', clock: '#ccb8ae', pedestal: '#c4bcb4', column: '#c4bcb4', chair: '#d0c0bc', table: '#c0b0a8' };

const props = new Map<Prop, { mesh: THREE.Mesh; box: THREE.Box3 }>(), pictures = new Map<Picture, THREE.Texture>();

/** Fetch the hall's models and pictures (with the cast, body.ts). */
export async function loadHall(): Promise<void> {
  const G = new GLTFLoader(), T = new THREE.TextureLoader(), files = import.meta.glob<string>('./hall/*', { query: '?url', import: 'default', eager: true });
  await Promise.all([
    ...PROPS.map(async (k) => {
      const g = await G.loadAsync(files[`./hall/${k}.glb`]);
      let mesh: THREE.Mesh | null = null;
      g.scene.updateMatrixWorld(true);
      g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) mesh ??= o as THREE.Mesh; });
      if (!mesh) throw new Error(`no mesh in ${k}`);
      const m = mesh as THREE.Mesh, s = m.material as Mat;
      s.metalness = 0.55; s.userData.cast = true; s.color.set(TINT[k] ?? '#ffffff');
      for (const t of [s.map, s.normalMap, s.roughnessMap]) if (t) t.anisotropy = 4;
      m.geometry.computeBoundingBox();
      props.set(k, { mesh: m, box: m.geometry.boundingBox! });
    }),
    ...PICTURES.map(async (k) => {
      const t = await T.loadAsync(files[`./hall/${k}.webp`]);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      if (k !== 'window' && k !== 'portraits' && k !== 'rug') t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (k === 'wood') { t.rotation = Math.PI / 2; t.updateMatrix(); } // (drawn with the grain across; the joinery runs it along)
      pictures.set(k, t);
    }),
  ]);
}
export const hallReady = (): boolean => props.size === PROPS.length && pictures.size === PICTURES.length;
const pic = (k: Picture): THREE.Texture => pictures.get(k)!;

/** The ancestors on their sheet, four across. Each cell was drawn 4:5, the last row 5:4. */
export const SITTERS = ['nana', 'ambrose', 'hester', 'cuthbert', 'prudence', 'eric', 'heir', 'youngNana', 'grandpa', 'harold', 'gerald', 'reginald', 'mittens', 'dobbin', 'manor', 'yacht'];
/** The part of the sheet to show in a w × h frame. */
export function sitter(key: string, w: number, h: number): { u0: number; v0: number; u1: number; v1: number } {
  const i = Math.max(0, SITTERS.indexOf(key)), col = i % 4, row = Math.floor(i / 4), drawn = row === 3 ? 1.25 : 0.8, want = w / h, e = 0.004;
  // Cut to the frame's shape about the middle (a little above it for a face).
  const cu = Math.min(1, want / drawn), cv = Math.min(1, drawn / want), u = (1 - cu) / 2, v = (1 - cv) * 0.62;
  return { u0: (col + u) / 4 + e, u1: (col + u + cu) / 4 - e, v0: 1 - (row + 1 - v) / 4 + e, v1: 1 - (row + 1 - v - cv) / 4 - e };
}
export const sitters = (): THREE.Texture => pic('portraits');

/** Late sun through plain panes, with only a blush of colour from the saint in the middle. */
function sunSlide(): THREE.Texture {
  const W = 1024, c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = W;
  const x = W * 0.11, w = W * 0.78, h = w * 0.8125, r = w / 2;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, W);
  g.save(); g.filter = 'blur(3px)';
  g.beginPath(); g.moveTo(x, x + h); g.lineTo(x, x + r); g.arc(x + r, x + r, r, Math.PI, 0); g.lineTo(x + w, x + h); g.closePath(); g.clip();
  g.fillStyle = '#ffcf86'; g.fillRect(0, 0, W, W);
  g.globalAlpha = 0.3; g.drawImage(pic('window').image as CanvasImageSource, x, x, w, h); g.globalAlpha = 1;
  g.fillStyle = '#000'; for (const f of [0.25, 0.75]) g.fillRect(x + w * f - 6, 0, 12, W);
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  return t;
}
/** The hall's light, as in the owner's picture: a warm shaft over the stairs, soft shade, quiet colours. */
export const castStage = (): StageLook => ({
  dim: { fill: 0.8, hall: 0.5 }, slide: sunSlide(), beam: 0.085, sun: 9, lamp: 1.7, env: 0.8,
  shade: new THREE.Vector3(0.2, 0.14, 0.13), colour: 0.94, edge: 0.6, punch: 0.16, lens: 0.4,
});

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

export class CastHall extends ClayHall {
  private stamps = new Map<Prop, THREE.Matrix4[]>();
  /** Stands in for a model where the camera must not go through it. */
  private ghost = new THREE.MeshBasicMaterial({ visible: false });

  protected override finishes(): void {
    super.finishes();
    const { M } = this.k, wood = pic('wood');
    const polish = (m: Mat, color: string, rough: number): void => { m.map = wood; m.color.set(color); m.roughness = rough; };
    polish(M.mahogany, '#9c8478', 0.42); polish(M.darkWood, '#7c675e', 0.46); polish(M.walnut, '#93796a', 0.46); polish(M.oak, '#a08474', 0.42);
    M.marble.map = pic('marble'); M.marble.color.set('#bdb6ae'); M.marble.roughness = 0.2;
  }

  /** The hall's wallpaper; `tint` turns it to another room's colour. */
  paper(tint = '#c9bcb8'): Mat { return addRelief(new THREE.MeshStandardMaterial({ map: pic('damask'), color: tint, roughness: 0.78, bumpMap: pic('damask'), bumpScale: -0.6 }), { relief: 'weave', depth: 0.0004, tile: 0.2 }); }
  /** Between the beams: old plaster, brown with pipe smoke. */
  plaster(): Mat { return addRelief(new THREE.MeshStandardMaterial({ color: '#8f7c66', roughness: 0.92 }), { depth: 0.002, tile: 0.8 }); }
  floor(): Mat { return new THREE.MeshStandardMaterial({ map: pic('floor'), color: '#aaa39d', roughness: 0.2 }); }
  pile(): Mat { return addRelief(new THREE.MeshStandardMaterial({ map: pic('carpet'), color: '#c4b2ae', roughness: 0.95, side: THREE.DoubleSide }), { relief: 'weave', depth: 0.0016, tile: 0.35, soft: 0.5, glow: '#ff9a8a' }); }
  rug(): Mat { return addRelief(new THREE.MeshStandardMaterial({ map: pic('rug'), color: '#e4d8cc', roughness: 0.96 }), { relief: 'weave', depth: 0.0016, tile: 0.3, soft: 0.4, glow: '#ffb090' }); }
  protected override saint(): THREE.Texture { return pic('window'); }

  /**
   * Stand a model in `g` (once `g` is in the house), its foot at (x, y, z), filling w × h × d (0: in proportion to the
   * others). `back`: z is where its back goes, not its middle. `solid`: the camera stops at it.
   */
  stamp(k: Prop, g: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, o: { yaw?: number; back?: boolean; solid?: boolean } = {}): void {
    const { box } = props.get(k)!, s = box.getSize(V(0, 0, 0)), c = box.getCenter(V(0, 0, 0)), turned = Math.abs(Math.sin(o.yaw ?? 0)) > 0.7, sx = turned ? s.z : s.x, sz = turned ? s.x : s.z;
    const known = [w && w / sx, h && h / s.y, d && d / sz].filter((q) => q > 0), mean = known.reduce((a, b) => a + b, 0) / known.length;
    const kx = w ? w / sx : mean, ky = h ? h / s.y : mean, kz = d ? d / sz : mean;
    g.updateWorldMatrix(true, false);
    const m = new THREE.Matrix4().makeTranslation(x, y, o.back ? z + (sz * kz) / 2 : z).multiply(new THREE.Matrix4().makeScale(kx, ky, kz)).multiply(new THREE.Matrix4().makeRotationY(o.yaw ?? 0)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z)).premultiply(g.matrixWorld);
    const list = this.stamps.get(k); if (list) list.push(m); else this.stamps.set(k, [m]);
    if (!o.solid) return;
    const b = new THREE.Mesh(new THREE.BoxGeometry(sx * kx, s.y * ky, sz * kz), this.ghost);
    b.position.set(x, y + (s.y * ky) / 2, o.back ? z + (sz * kz) / 2 : z);
    b.applyMatrix4(g.matrixWorld);
    this.k.add(b, true);
  }

  /** All the models, once the rest of the house has been put together (each kind is one draw). */
  furnish(group: THREE.Group): void {
    for (const [k, at] of this.stamps) {
      const { mesh } = props.get(k)!, i = new THREE.InstancedMesh(mesh.geometry, mesh.material, at.length);
      at.forEach((m, n) => i.setMatrixAt(n, m));
      i.name = `hall-${k}`;
      i.computeBoundingSphere();
      group.add(i);
    }
  }

  override column(g: THREE.Object3D, top: number): void { this.stamp('column', g, 0, 0, 0, 0.62, top, 0.62, { solid: true }); }
  override pedestal(x: number, z: number, y0: number, w: number, d: number, h: number, _m: Mat): void {
    const g = new THREE.Group(); g.position.set(x, y0, z);
    this.stamp('pedestal', g, 0, 0, 0, w + 0.04, h, d + 0.04, { solid: true });
  }
  protected override baluster(g: THREE.Object3D, x: number, y: number, z: number, h: number): void { this.stamp('baluster', g, x, y, z, 0.075, h, 0.075); }
  protected override newel(g: THREE.Object3D, x: number, y: number, z: number, h: number): void { this.stamp('newel', g, x, y, z, 0.27, h + 0.3, 0.27); }
  override wingChair(g: THREE.Object3D, w: number): void { this.stamp('chair', g, 0, 0, 0, w, 0, 0, { solid: true }); }
  clock(g: THREE.Object3D, w: number, h: number): void { this.stamp('clock', g, 0, 0, -0.275, w, h, 0.55, { solid: true }); }
  sideTable(g: THREE.Object3D, w: number, h: number): void { this.stamp('table', g, 0, 0, 0, w, h, w, { solid: true }); }

  override pictureFrame(g: THREE.Object3D, w: number, h: number): void {
    // Lying-down pictures would pull the carving out of shape: they keep the moulded frame.
    if (w > h) { super.pictureFrame(g, w, h); return; }
    const o = HOLE.frame, W = (w + 0.03) / (o.x1 - o.x0), H = (h + 0.03) / (o.y1 - o.y0);
    this.stamp('frame', g, 0, -(h + 0.03) / 2 - o.y0 * H, 0.0, W, H, 0.12, { back: true });
  }

  override doorHead(axis: 'x' | 'z', at: number, dir: 1 | -1, a0: number, a1: number, top: number, grand = true): void {
    if (!grand) { super.doorHead(axis, at, dir, a0, a1, top, false); return; }
    const g = new THREE.Group(), o = HOLE.door, w = a1 - a0;
    g.position.copy(axis === 'x' ? V(at, 0, (a0 + a1) / 2) : V((a0 + a1) / 2, 0, at)); g.rotation.y = axis === 'x' ? (dir * Math.PI) / 2 : dir > 0 ? 0 : Math.PI;
    this.stamp('door', g, 0, 0, 0, w / (o.x1 - o.x0), top / (o.y1 - o.y0), 0.24, { back: true });
  }

  protected override runner(cx: number, cw: number, top: number, z0: number, D: number, rise: number, e: number, step: number, carpet: Mat): void {
    const line: [number, number][] = [[-D, 0.014], [0, 0.014], [0.02, 0.012], [0.034, 0.002], [0.038, -0.02], [0.032, -0.045], [0.014, -0.055], [0.012, -rise + 0.014]];
    // One strip from the top of the stairs to the bottom: the pattern carries on from step to step.
    const long = line.map(([o, u], i) => (i ? Math.hypot(o - line[i - 1][0], u - line[i - 1][1]) : 0)), all = long.reduce((a, b) => a + b, 0);
    const pos: number[] = [], uv: number[] = []; let run = -step * all;
    for (let i = 0; i < line.length - 1; i++) {
      const [o0, u0] = line[i], [o1, u1] = line[i + 1], a = run, b = (run += long[i + 1]), l = cx - cw / 2, r = cx + cw / 2;
      const q: number[][] = [[l, top + u0, z0 + e * o0, 0, a], [r, top + u0, z0 + e * o0, 1, a], [r, top + u1, z0 + e * o1, 1, b], [l, top + u1, z0 + e * o1, 0, b]];
      for (const k of e > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { pos.push(q[k][0], q[k][1], q[k][2]); uv.push(q[k][3], q[k][4] / cw); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    this.k.add(new THREE.Mesh(g, carpet));
  }

  /** The same carpet on over the floor, from the foot of the stairs towards the front door. */
  carpetOn(cx: number, cw: number, z0: number, z1: number, carpet: Mat): void {
    const g = new THREE.PlaneGeometry(cw, z1 - z0, 1, 8).rotateX(-Math.PI / 2), uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / cw + 0.5, -p.getZ(i) / cw);
    const m = new THREE.Mesh(g, carpet); m.position.set(cx, 0.012, (z0 + z1) / 2);
    this.k.add(m);
  }
}
