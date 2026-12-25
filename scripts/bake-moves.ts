// Makes the game's light copy of recorded movements from Hyper3D: for each,
// how far every bone of the body is turned from the way it was modelled, 30
// times a second. Because that is measured against the model's own pose, in
// the body's frame, CastBody can mix any of them with hands that reach.
//
//   npx tsx scripts/bake-moves.ts rig.glb out.bin name=clip.glb …
//
// File: a length (uint32), that many bytes of JSON {bones, clips:[{name, frames, drift}]},
// then for each clip and frame: the hips' offset (3 × int16, tenths of a millimetre), a turn per bone (4 × int16).
import fs from 'node:fs';
import * as THREE from 'three';

interface Gltf {
  accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string }[]; bufferViews: { byteOffset?: number }[];
  nodes: { name?: string; children?: number[]; rotation?: number[]; translation?: number[]; scale?: number[] }[]; scenes: { nodes: number[] }[];
  animations?: { channels: { sampler: number; target: { node: number; path: string } }[]; samplers: { input: number; output: number }[] }[];
}
export const MOVED = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['Left', 'Right'].flatMap((s) => ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase'].map((b) => s + b))];

function open(file: string) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n).toString()) as Gltf, bin = b.subarray(28 + n);
  const floats = (i: number): Float32Array => {
    const a = g.accessors[i], size = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type]!;
    if (a.componentType !== 5126) throw new Error('expected floats');
    const at = (g.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0);
    return new Float32Array(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + a.count * size * 4));
  };
  const objs = g.nodes.map((d) => {
    const o = new THREE.Object3D(); o.name = d.name ?? '';
    if (d.translation) o.position.fromArray(d.translation);
    if (d.rotation) o.quaternion.fromArray(d.rotation);
    if (d.scale) o.scale.fromArray(d.scale);
    return o;
  });
  const root = new THREE.Object3D(), kids = new Set<number>();
  g.nodes.forEach((d, i) => d.children?.forEach((c) => { objs[i].add(objs[c]); kids.add(c); }));
  objs.forEach((o, i) => { if (!kids.has(i)) root.add(o); });
  root.updateMatrixWorld(true);
  return { g, floats, objs, root };
}

const [rigFile, out, ...jobs] = process.argv.slice(2), rig = open(rigFile);
const restQ = new Map<string, THREE.Quaternion>(), hips0 = new THREE.Vector3();
for (const o of rig.objs) if (MOVED.includes(o.name)) restQ.set(o.name, o.getWorldQuaternion(new THREE.Quaternion()));
rig.objs.find((o) => o.name === 'Hips')!.getWorldPosition(hips0);
const byName = new Map(rig.objs.map((o) => [o.name, o]));
const bones = MOVED.filter((b) => restQ.has(b)), half = new THREE.Quaternion(0, 1, 0, 0); // (the game faces the other way)
const clips: { name: string; frames: number; drift: number }[] = [], data: number[] = [];
for (const job of jobs) {
  const [name, file] = job.split('='), c = open(file), an = c.g.animations![0], times = c.floats(an.samplers[0].input), frames = times.length;
  // (The clips name their bones but not which hangs from which: play them on the rig itself.)
  const tracks = an.channels.map((ch) => ({ o: byName.get(c.objs[ch.target.node].name)!, path: ch.target.path, v: c.floats(an.samplers[ch.sampler].output) }));
  const q = new THREE.Quaternion(), p = new THREE.Vector3();
  const hip = tracks.find((t) => t.o.name === 'Hips' && t.path === 'translation')!, drift = Math.abs(hip.v[(frames - 1) * 3 + 2] - hip.v[2]) > 0.3 ? hip.v[(frames - 1) * 3 + 2] - hip.v[2] : 0;
  for (let i = 0; i < frames; i++) {
    for (const t of tracks) { if (t.path === 'rotation') t.o.quaternion.fromArray(t.v, i * 4); else if (t.path === 'translation') t.o.position.fromArray(t.v, i * 3); }
    rig.root.updateMatrixWorld(true);
    byName.get('Hips')!.getWorldPosition(p).sub(hips0);
    p.z -= (drift * i) / (frames - 1);
    data.push(-p.x * 1e4, p.y * 1e4, -p.z * 1e4);
    for (const b of bones) {
      byName.get(b)!.getWorldQuaternion(q).multiply(restQ.get(b)!.clone().invert());
      q.premultiply(half).multiply(half.clone().invert());
      if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      data.push(q.x * 32767, q.y * 32767, q.z * 32767, q.w * 32767);
    }
  }
  clips.push({ name, frames, drift: +drift.toFixed(4) });
}
let head = JSON.stringify({ bones, clips }); while (head.length % 2) head += ' ';
const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
fs.writeFileSync(out, Buffer.concat([len, Buffer.from(head), Buffer.from(Int16Array.from(data, Math.round).buffer)]));
console.log(clips, (fs.statSync(out).size / 1024).toFixed(0), 'kB');
