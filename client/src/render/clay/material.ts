// What the clay puppets and their house are made of: a standard material with
// a fine relief laid over it from three sides (so nothing needs unwrapping):
// thumbed clay with fingerprints, knitting, woven cloth, or combed strands; and
// a little light let into the edges, as clay, wool and skin all do.
import * as THREE from 'three';

export type Relief = 'clay' | 'knit' | 'weave' | 'grain';

let reliefs: Record<Relief, { map: THREE.DataTexture; steep: number }> | null = null;
/** The reliefs, tiling: the slope across and up in red and green (`steep` at full scale), the height in blue. */
function reliefTexture(which: Relief): { map: THREE.DataTexture; steep: number } {
  if (reliefs) return reliefs[which];
  const n = 512, TAU = Math.PI * 2;
  const H = { clay: new Float32Array(n * n), knit: new Float32Array(n * n), weave: new Float32Array(n * n), grain: new Float32Array(n * n) };
  let s = 7;
  const r = (): number => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const clayH = new Float32Array(n * n);
  // Slow unevenness: a few whole waves across the tile, so that it repeats.
  const waves = Array.from({ length: 22 }, (_, i) => ({ a: Math.round((r() - 0.5) * (6 + i)), b: Math.round((r() - 0.5) * (6 + i)), p: r() * TAU, k: 1 / (1 + i * 0.16) }));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let h = 0;
    for (const w of waves) h += Math.sin(((w.a * x + w.b * y) / n) * TAU + w.p) * w.k;
    clayH[y * n + x] = h * 0.055;
  }
  // Fingerprints: whorls of ridges, pressed here and there.
  for (let i = 0; i < 16; i++) {
    const cx = r() * n, cy = r() * n, R = 40 + r() * 26, turn = r() * TAU, sq = 0.6 + r() * 0.25, off = r() * 26, amp = 0.07 + r() * 0.09;
    for (let dy = -R; dy < R; dy++) for (let dx = -R; dx < R; dx++) {
      const u = (dx * Math.cos(turn) + dy * Math.sin(turn)) / sq, v = -dx * Math.sin(turn) + dy * Math.cos(turn);
      const q = Math.hypot(u, v) / R;
      if (q >= 1) continue;
      const ridge = Math.sin(Math.hypot(u, (v - off) * 0.8) * 1.25 + Math.sin(v * 0.09 + u * 0.05) * 2.4);
      const at = ((Math.floor(cy + dy) + n) % n) * n + ((Math.floor(cx + dx) + n) % n);
      clayH[at] += (ridge * amp - 0.12) * (1 - q * q) ** 1.2;
    }
  }
  // Tool nicks and specks.
  for (let i = 0; i < 260; i++) { const x = Math.floor(r() * n), y = Math.floor(r() * n), L = r() * 5; for (let q = 0; q < L; q++) clayH[((y + q) % n) * n + ((x + Math.floor(q * 0.6)) % n)] -= 0.22 * r(); }
  const wob = Array.from({ length: 10 }, () => ({ a: Math.round((r() - 0.5) * 60), b: Math.round((r() - 0.5) * 6), p: r() * TAU }));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, u = x / n, v = y / n;
    // Knitting: columns of little Vs.
    const col = u * 16, cu = col - Math.floor(col) - 0.5, row = v * 20 + Math.abs(cu) * 1.3, cv = row - Math.floor(row) - 0.5;
    const knit = Math.max(0, 1 - (Math.abs(cv) * 1.7) ** 2) * Math.max(0, 1 - ((Math.abs(cu) - 0.25) * 3.6) ** 2);
    // Weaving: over, under.
    const wu = Math.sin(u * TAU * 64), wv = Math.sin(v * TAU * 64), over = (Math.floor(u * 64) + Math.floor(v * 64)) % 2 ? wu * wu : wv * wv;
    // Strands along v.
    let g = 0;
    for (const w of wob) g += Math.sin((w.a * u + w.b * v) * TAU + w.p);
    H.clay[i] = 0.55 + clayH[i] * 0.8;
    H.knit[i] = knit;
    H.weave[i] = over * 0.8 + r() * 0.12;
    H.grain[i] = 0.5 + g * 0.1;
  }
  const make = (h: Float32Array): { map: THREE.DataTexture; steep: number } => {
    const data = new Uint8Array(n * n * 4), b8 = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));
    const at = (a: number, b: number): number => h[((b + n) % n) * n + ((a + n) % n)];
    // Use the whole of the eight bits for the slopes there are (all but the steepest hundredth).
    const some: number[] = [];
    for (let i = 0; i < n * n; i += 7) { const x = i % n, y = Math.floor(i / n); some.push(Math.abs(at(x + 1, y) - at(x - 1, y)) / 2, Math.abs(at(x, y + 1) - at(x, y - 1)) / 2); }
    const steep = some.sort((a, b) => a - b)[Math.floor(some.length * 0.99)] || 1;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x;
      data[i * 4] = b8(127.5 + ((at(x + 1, y) - at(x - 1, y)) / 2 / steep) * 127);
      data[i * 4 + 1] = b8(127.5 + ((at(x, y + 1) - at(x, y - 1)) / 2 / steep) * 127);
      data[i * 4 + 2] = b8(h[i] * 255);
      data[i * 4 + 3] = 255;
    }
    const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return { map: t, steep };
  };
  reliefs = { clay: make(H.clay), knit: make(H.knit), weave: make(H.weave), grain: make(H.grain) };
  return reliefs[which];
}

export interface ReliefOpts {
  relief?: Relief;
  /** Metres one tile of the relief covers. */
  tile?: number;
  /** How deep the relief looks. */
  depth?: number;
  /** Light let in at the edges (0 = none), and its colour. */
  soft?: number;
  glow?: string;
}

/** Lay a relief over a material (in place). */
export function addRelief<T extends THREE.MeshStandardMaterial>(m: T, o: ReliefOpts): T {
  const rel = reliefTexture(o.relief ?? 'clay');
  const u = {
    tRelief: { value: rel.map }, reliefSteep: { value: rel.steep * 512 },
    reliefScale: { value: 1 / (o.tile ?? 0.3) }, reliefDepth: { value: o.depth ?? 0.004 }, softK: { value: o.soft ?? 0 }, softC: { value: new THREE.Color(o.glow ?? '#ffffff') },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vClayP; varying vec3 vClayN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClayP = position; vClayN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vClayP; varying vec3 vClayN;
uniform sampler2D tRelief; uniform float reliefScale, reliefSteep, reliefDepth, softK; uniform vec3 softC;
// How it slopes (object axes, per metre of the object) and, in w, how high it is.
vec4 clayRelief() {
  vec3 w = pow(abs(normalize(vClayN)), vec3(5.0)); w /= w.x + w.y + w.z;
  vec3 p = vClayP * reliefScale;
  vec3 a = texture2D(tRelief, p.zy).rgb, b = texture2D(tRelief, p.xz).rgb, c = texture2D(tRelief, p.xy).rgb;
  a.rg = a.rg * 2.008 - 1.004; b.rg = b.rg * 2.008 - 1.004; c.rg = c.rg * 2.008 - 1.004;
  vec3 g = vec3(0.0, a.g, a.r) * w.x + vec3(b.r, 0.0, b.g) * w.y + vec3(c.r, c.g, 0.0) * w.z;
  return vec4(g * reliefSteep * reliefScale, a.b * w.x + b.b * w.y + c.b * w.z);
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec4 cr = clayRelief();
  vec2 dh = vec2(dot(cr.xyz, dFdx(vClayP)), dot(cr.xyz, dFdy(vClayP))) * reliefDepth;
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
  diffuseColor.rgb *= 0.86 + 0.28 * cr.w;
}`)
      .replace('#include <opaque_fragment>', `{
  float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.5);
  outgoingLight += softC * diffuseColor.rgb * (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(0.04)) * edge * softK;
}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'clay-relief';
  m.userData.relief = o;
  m.needsUpdate = true;
  return m;
}

/** A material with a relief, whose copies (the camera fade makes them) keep it. */
export class ClayMaterial extends THREE.MeshStandardMaterial {
  private opts: ReliefOpts = {};
  constructor(p: THREE.MeshStandardMaterialParameters = {}, o: ReliefOpts = {}) {
    super({ vertexColors: true, roughness: 0.72, ...p });
    this.opts = o;
    addRelief(this, o);
  }
  override clone(): this {
    return new ClayMaterial({}, this.opts).copy(this) as this;
  }
}

/** What the marble floor shows of the room above it: filled in by the stage (stage.ts) before each frame. */
export const mirror = { tex: { value: null as THREE.Texture | null }, m: { value: new THREE.Matrix4() }, on: { value: 0 }, px: { value: new THREE.Vector2(1, 1) } };

/** Make a floor (at y = 0) polished: it shows the room upside down, softer the further off the thing is, and stronger at a slant. */
export function polishFloor(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (s) => {
    s.uniforms.uMirror = mirror.tex; s.uniforms.uMirrorM = mirror.m; s.uniforms.uMirrorOn = mirror.on; s.uniforms.uMirrorPx = mirror.px;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uMirrorM; varying vec4 vMirror; varying vec3 vMirrorP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMirrorP = (modelMatrix * vec4(transformed, 1.0)).xyz; vMirror = uMirrorM * vec4(vMirrorP, 1.0);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMirror; uniform float uMirrorOn; uniform vec2 uMirrorPx; varying vec4 vMirror; varying vec3 vMirrorP;')
      .replace('#include <opaque_fragment>', `
        if (uMirrorOn > 0.0) {
          vec2 at = vMirror.xy / vMirror.w; vec3 sum = vec3(0.0); float wt = 0.0;
          for (int i = 0; i < 16; i++) {
            float a = float(i) * 2.39996, r = sqrt(float(i) + 0.3);
            vec2 o = vec2(cos(a), sin(a) * 1.8) * r * uMirrorPx * 1.5; float w = 1.0 / (1.0 + r * 0.35);
            vec3 c = min(texture2D(uMirror, at + o).rgb, vec3(4.0)); w /= 1.0 + dot(c, vec3(0.6)); sum += c * w; wt += w;
          }
          float f = 0.07 + 0.55 * pow(1.0 - clamp(dot(normalize(cameraPosition - vMirrorP), vec3(0.0, 1.0, 0.0)), 0.0, 1.0), 3.0);
          outgoingLight = mix(outgoingLight, sum / wt, f * uMirrorOn);
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'clay-floor';
  return m;
}
