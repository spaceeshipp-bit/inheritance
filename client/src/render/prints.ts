// Footprints on the floor (shoe soles, left and right): grey ones in Grandpa's
// ashes, brown shiny ones in gravy; one instanced mesh for each. The server sends them a few at a time
// (cousins: every one; Grandma: the ones she has seen), never whose they are.
import * as THREE from 'three';
import type { AshPrint } from '../../../shared/protocol.js';
import { gravyMaterial } from './gravy.js';

/** Most prints drawn at once (the server keeps fewer a visit; a little spare). */
export const MAX_PRINTS = 320;
/** Sideways offset of each foot from the line walked (m). */
const FOOT_GAP = 0.11;

/** A shoe sole, toe towards -Z (the yaw convention: 0 looks down -Z). */
function soleGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  // Drawn in XY with the heel at -Y and the toe at +Y: a rounded sole with a waist.
  s.moveTo(0, -0.13);
  s.bezierCurveTo(0.055, -0.13, 0.05, -0.05, 0.04, 0.0);
  s.bezierCurveTo(0.06, 0.06, 0.06, 0.14, 0.0, 0.15);
  s.bezierCurveTo(-0.06, 0.14, -0.065, 0.06, -0.045, 0.0);
  s.bezierCurveTo(-0.05, -0.05, -0.055, -0.13, 0, -0.13);
  const g = new THREE.ShapeGeometry(s, 6);
  g.scale(1.2, 1.2, 1);
  // Lay it on the floor facing up: +Y goes to -Z, so the toe points down -Z.
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Where one print sits: on the floor beside the line walked, turned the way the foot pointed. */
export function printMatrix(p: AshPrint, out = new THREE.Matrix4()): THREE.Matrix4 {
  const side = p.side ? 1 : -1;
  const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw); // the walker's right
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw);
  return out.compose(new THREE.Vector3(p.x + rx * FOOT_GAP * side, p.y + 0.013, p.z + rz * FOOT_GAP * side), q, new THREE.Vector3(1, 1, 1));
}

export class AshPrints {
  /** The ashes' prints, and the gravy's. */
  readonly mesh: THREE.InstancedMesh;
  readonly gravy: THREE.InstancedMesh;
  private shown = -1;

  constructor(scene: THREE.Scene) {
    const flat = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
    const sole = soleGeometry();
    const make = (name: string, m: THREE.Material): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(sole, m, MAX_PRINTS);
      mesh.count = 0;
      mesh.renderOrder = 1;
      mesh.frustumCulled = false;
      mesh.name = name;
      scene.add(mesh);
      return mesh;
    };
    this.mesh = make('ash-prints', new THREE.MeshStandardMaterial({ color: '#8f8b85', roughness: 1, opacity: 0.92, ...flat }));
    const wet = gravyMaterial().clone();
    wet.setValues({ ...flat, opacity: 0.94, roughness: 0.3, envMapIntensity: 0.6 });
    this.gravy = make('gravy-prints', wet);
  }

  /** Show `prints` (the newest MAX_PRINTS); `version` changes whenever the list does. */
  update(prints: readonly AshPrint[], version: number): void {
    if (version === this.shown) return;
    this.shown = version;
    const tmp = new THREE.Matrix4();
    let ash = 0, gravy = 0;
    for (let i = Math.max(0, prints.length - MAX_PRINTS); i < prints.length; i++) {
      printMatrix(prints[i], tmp);
      if (prints[i].gravy) this.gravy.setMatrixAt(gravy++, tmp); else this.mesh.setMatrixAt(ash++, tmp);
    }
    this.mesh.count = ash;
    this.gravy.count = gravy;
    for (const m of [this.mesh, this.gravy]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    for (const m of [this.mesh, this.gravy]) { m.removeFromParent(); (m.material as THREE.Material).dispose(); }
  }
}
