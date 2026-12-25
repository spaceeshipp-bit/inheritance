// The claymation look's lighting and camera: the sun coming through Saint
// Nana and down the stairs, a soft lamp from the front windows, the marble
// giving some of it back, and then a real lens: shade in the corners, dust in
// the beam, a little glow, a little softness off the subject, a warm print.
// Used by the game (scene.ts) and the look-dev page, in the manor only.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { mirror } from './material.js';
import { windowSlide } from './textures.js';

/** How far the house's own lamps are turned down for it: the fill everywhere, and the great chandelier. */
export const STAGE_DIM = { fill: 0.42, hall: 0.5 };
/** What another look (cast/hall.ts) changes about it. */
export interface StageLook {
  dim: { fill: number; hall: number };
  /** What the sun throws on the stairs; how thick the air is; the soft lamp from the front. */
  slide: THREE.Texture; beam: number; sun: number; lamp: number;
  /** How much things take from the room round them; how dark corners get; the print: colour kept, how dark its edges, how hard its contrast. */
  env: number; shade: THREE.Vector3; colour: number; edge: number; punch: number;
  /** Softness off the subject (1 = the clay sample's). */
  lens: number;
}
const CLAY = (): StageLook => ({ dim: STAGE_DIM, slide: windowSlide(), beam: 0.05, sun: 8.5, lamp: 2, env: 0.62, shade: new THREE.Vector3(0.16, 0.075, 0.06), colour: 1, edge: 0.75, punch: 0.28, lens: 1 });
const SUN_AT = new THREE.Vector3(3.3, 8.9, -23.2), SUN_TO = new THREE.Vector3(0, 4.5, -12);

const QUAD = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** Reads the depth buffer back into places in view space. */
const VIEW = `
  uniform sampler2D tDepth; uniform mat4 invP; varying vec2 vUv;
  vec3 viewAt(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 p = invP * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
  float noise1(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

/** Shade in the corners (alpha), and the sun on the dust in the air (colour). */
const AIR = `
  #include <packing>
  ${VIEW}
  uniform mat4 proj, invV, sunM; uniform sampler2D sunShadow, slide; uniform vec2 px; uniform float beam, time; uniform vec3 eye;
  void main(){
    vec3 p = viewAt(vUv);
    float ao = 1.0;
    float n = noise1(gl_FragCoord.xy);
    if (-p.z < 40.0) {
      vec3 a = viewAt(vUv + vec2(px.x, 0.0)) - p, b = p - viewAt(vUv - vec2(px.x, 0.0)), c = viewAt(vUv + vec2(0.0, px.y)) - p, d = p - viewAt(vUv - vec2(0.0, px.y));
      vec3 N = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
      float occ = 0.0;
      for (int i = 0; i < 18; i++) {
        float t = (float(i) + n) / 18.0, ang = float(i) * 2.39996 + n * 6.2832;
        float R = i % 3 == 0 ? 0.75 : 0.24;
        vec2 o = vec2(cos(ang), sin(ang)) * sqrt(t) * R * vec2(proj[0][0], proj[1][1]) * 0.5 / max(-p.z, 0.3);
        vec3 q = viewAt(vUv + o) - p; float l = length(q);
        occ += max(0.0, dot(N, q) / max(l, 1e-4) - 0.12) * smoothstep(R * 1.6, R * 0.4, l);
      }
      ao = pow(clamp(1.0 - occ / 18.0 * 1.9, 0.0, 1.0), 1.5);
    }
    vec3 light = vec3(0.0);
    if (beam > 0.0) {
      vec3 w = (invV * vec4(p, 1.0)).xyz, dir = w - eye; float L = min(length(dir), 22.0); dir = normalize(dir);
      const int STEPS = 26;
      for (int i = 0; i < STEPS; i++) {
        vec3 q = eye + dir * L * (float(i) + n) / float(STEPS);
        if (q.z < -11.9 || q.y < 0.0) continue;
        vec4 s = sunM * vec4(q, 1.0); s.xyz /= s.w;
        if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0 || s.z > 1.0) continue;
        if (unpackRGBAToDepth(texture2D(sunShadow, s.xy)) < s.z - 0.0006) continue;
        float puff = smoothstep(-11.9, -7.5, q.z) * 0.75 + 0.25 * sin(q.x * 2.1 + time * 0.13) * sin(q.y * 1.7 - time * 0.09) * sin(q.z * 1.3);
        light += texture2D(slide, s.xy).rgb * puff;
      }
      light *= beam * L / float(STEPS);
    }
    gl_FragColor = vec4(light, ao);
  }`;
/** Smooth the noise out of that without crossing edges. */
const SOFTEN = `
  ${VIEW}
  uniform sampler2D tAir; uniform vec2 px, way;
  void main(){
    float z = viewAt(vUv).z; vec4 sum = vec4(0.0); float wt = 0.0;
    for (int i = -4; i <= 4; i++) {
      vec2 at = vUv + way * px * float(i) * 1.5; float w = exp(-float(i * i) / 9.0) * exp(-abs(viewAt(at).z - z) * 6.0 / max(0.4, -z * 0.25));
      sum += texture2D(tAir, at) * w; wt += w;
    }
    gl_FragColor = sum / max(wt, 1e-4);
  }`;
const LIT = `
  uniform sampler2D tScene, tAir; uniform vec3 shade; varying vec2 vUv;
  void main(){ vec4 a = texture2D(tAir, vUv); vec3 c = min(texture2D(tScene, vUv).rgb, vec3(24.0)); gl_FragColor = vec4(c * mix(shade, vec3(1.0), a.a) + a.rgb, 1.0); }`;
const PRINT = `
  ${VIEW}
  uniform sampler2D tLit; uniform vec2 px; uniform float focus, blur, time, aspect, colour, edge, punch;
  float coc(float z){ return clamp(abs(1.0 / max(-z, 0.2) - 1.0 / focus) * blur, 0.0, 1.0); }
  void main(){
    float z = viewAt(vUv).z, r = coc(z);
    vec3 c = texture2D(tLit, vUv).rgb;
    if (blur > 0.0) {
      float n = noise1(gl_FragCoord.xy) * 6.2832, wt = 1.0 / (1.0 + dot(c, vec3(0.6))); c *= wt; // (one bright speck must not become a disc of them)
      for (int i = 1; i < 30; i++) {
        float a = float(i) * 2.39996 + n, q = sqrt(float(i) / 30.0); vec2 at = vUv + vec2(cos(a), sin(a) * aspect) * q * 0.0075;
        float zz = viewAt(at).z, k = coc(zz); if (zz < z) k = min(k, r);
        float w = smoothstep(q - 0.12, q + 0.02, k) * step(0.03, k); vec3 s = texture2D(tLit, at).rgb; w /= 1.0 + dot(s, vec3(0.6)); c += s * w; wt += w;
      }
      c /= wt;
    }
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    c = gl_FragColor.rgb;
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    // A warm print: umber in the shadows, cream in the lights, colour kept up.
    c = mix(vec3(l), c, colour);
    c = mix(c, c * c * (3.0 - 2.0 * c), punch);
    c += vec3(0.012, 0.004, 0.010) * (1.0 - l); c *= mix(vec3(0.985, 0.985, 1.02), vec3(1.0, 0.995, 0.965), l);
    vec2 d = (vUv - 0.5) * vec2(1.0, 0.9); c *= 1.0 - smoothstep(0.12, 0.62, dot(d, d) * 1.6) * edge;
    gl_FragColor = vec4(max(c, 0.0), 1.0);
    #include <colorspace_fragment>
    gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + time) * 43758.5453) - 0.5) * 0.018;
  }`;

function pass(fragmentShader: string, uniforms: Record<string, THREE.IUniform>, toneMapped = false): FullScreenQuad {
  return new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped }));
}

export class ClayStage {
  /** The sun and the window lamp: the game dims them with its own in the Storm. */
  readonly lights: THREE.SpotLight[];
  private rt: THREE.WebGLRenderTarget;
  private air: THREE.WebGLRenderTarget;
  private air2: THREE.WebGLRenderTarget;
  private lit: THREE.WebGLRenderTarget;
  private glass: THREE.WebGLRenderTarget;
  private bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.17, 0.55, 1.1);
  private u: Record<string, THREE.IUniform>;
  private passes: { air: FullScreenQuad; soften: FullScreenQuad; lit: FullScreenQuad; print: FullScreenQuad };
  private under = new THREE.PerspectiveCamera();
  private dust: THREE.Points;
  private size = new THREE.Vector2();
  private env: THREE.WebGLRenderTarget | null = null;
  private map: THREE.Group | null = null;
  private seen = new WeakSet<THREE.Object3D>();
  private focus = 5;
  private live = true;
  private tick = 0;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, readonly look: StageLook = CLAY()) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const dir = SUN_TO.clone().sub(SUN_AT), sun = new THREE.SpotLight('#ffdca6', look.sun, 0, 0.158, 0.02, 0);
    sun.position.copy(SUN_AT);
    sun.target.position.copy(SUN_AT).addScaledVector(dir, 2);
    sun.map = look.slide;
    // From the front windows, over the family's shoulders: broad and soft.
    const lamp = new THREE.SpotLight('#ffeedb', look.lamp, 0, 0.5, 0.9, 0);
    lamp.position.set(5.5, 7.6, 15);
    lamp.target.position.set(-1.4, 0.6, 0);
    for (const [l, near, far, r] of [[sun, 9, 34, 3.2], [lamp, 13, 30, 8]] as const) {
      l.castShadow = true;
      l.shadow.mapSize.set(2048, 2048);
      l.shadow.camera.near = near; l.shadow.camera.far = far;
      l.shadow.bias = -0.00025; l.shadow.normalBias = 0.02; l.shadow.radius = r;
      scene.add(l, l.target);
    }
    this.lights = [sun, lamp];

    const half = { type: THREE.HalfFloatType } as const;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { ...half, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.air = new THREE.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false });
    this.air2 = this.air.clone(); this.lit = this.air.clone();
    this.glass = new THREE.WebGLRenderTarget(4, 4, half);
    const u = (this.u = {
      tDepth: { value: this.rt.depthTexture }, invP: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, invV: { value: new THREE.Matrix4() },
      sunM: { value: sun.shadow.matrix }, sunShadow: { value: null }, slide: { value: sun.map }, px: { value: new THREE.Vector2() }, beam: { value: 0 }, time: { value: 0 }, eye: { value: new THREE.Vector3() },
      tAir: { value: null }, way: { value: new THREE.Vector2() }, tScene: { value: this.rt.texture }, tLit: { value: this.lit.texture }, shade: { value: look.shade }, colour: { value: look.colour }, edge: { value: look.edge }, punch: { value: look.punch }, focus: { value: 5 }, blur: { value: 1 }, aspect: { value: 1 },
    });
    this.passes = { air: pass(AIR, u), soften: pass(SOFTEN, u), lit: pass(LIT, u), print: pass(PRINT, u, true) };

    // Dust, turning over in the beam.
    const n = 420, pos = new Float32Array(n * 3), at = new THREE.Vector3(), side = new THREE.Vector3();
    let s = 11; const r = (): number => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < n; i++) { const t = 1.03 + r() * 0.95, w = 1.25 * t; at.copy(SUN_AT).addScaledVector(dir, t).add(side.set((r() - 0.5) * 2 * w, (r() - 0.5) * 1.7 * w, 0)); if (at.y < 0.1) at.y = 0.1 + r() * 2; at.toArray(pos, i * 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: u.time, k: { value: 1 }, h: { value: 1 } },
      vertexShader: 'uniform float time, h; varying float a; void main(){ vec3 p = position; float s = dot(position, vec3(12.9, 7.1, 3.7)); p += vec3(sin(time * 0.17 + s), sin(time * 0.11 + s * 1.7), cos(time * 0.14 + s * 2.3)) * 0.22; vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; a = 0.35 + 0.65 * fract(s * 1.31); gl_PointSize = clamp(h * 0.0065 * (0.5 + fract(s * 0.77)) / max(-v.z, 0.6), 1.0, 9.0); }',
      fragmentShader: 'uniform float k; varying float a; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.78, 0.48) * (1.0 - smoothstep(0.2, 1.0, d)) * a * k * 0.85, 1.0); }',
    }));
    this.dust.frustumCulled = false;
    scene.add(this.dust);
  }

  /** What casts a shadow: the family and what they carry, and the joinery. Not walls: the sun is let in through them. */
  private cast(): void {
    for (const root of this.scene.children) {
      if (this.seen.has(root) || root === this.dust) continue;
      this.seen.add(root);
      const isMap = !!root.userData.stage;
      if (isMap) this.map = root as THREE.Group;
      root.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const m = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.Material;
        o.receiveShadow = true;
        o.castShadow = isMap ? !!m.userData.cast : !m.transparent;
      });
    }
  }

  /** The room as it looks from the middle of it, for the gilt, the marble and the eyes to reflect. */
  private reflections(): void {
    if (this.env || !this.map) return;
    const pm = new THREE.PMREMGenerator(this.renderer), v = this.dust.visible;
    this.dust.visible = false;
    this.env = pm.fromScene(this.scene, 0.015, 0.1, 60, { position: new THREE.Vector3(0, 2.6, 1), size: 256 });
    this.dust.visible = v;
    pm.dispose();
    this.scene.environment = this.env.texture;
  }

  /** On or off (another map, or the plain renderer): nothing of it is left in the scene. */
  set on(on: boolean) {
    if (on === this.live) return;
    this.live = on;
    for (const l of this.lights) l.visible = on;
    this.dust.visible = on;
    this.renderer.shadowMap.enabled = on;
    this.scene.environment = on ? this.env?.texture ?? null : null;
    mirror.on.value = 0;
  }

  /** The floor's reflection (the dearest part): off on the medium preset. */
  shine = true;
  get on(): boolean { return this.live; }

  /** Before drawing the scene by any route (Grandma's eyes draw it their own way): shadows, reflections in things, the light level. */
  ready(level: number): void {
    this.cast();
    this.reflections();
    // One lamp's shadows a frame, turn about: nobody moves far in a sixtieth of a second.
    const t = this.tick++;
    this.lights.forEach((l, i) => { l.shadow.autoUpdate = false; if (t < 2 || t % 2 === i) l.shadow.needsUpdate = true; });
    this.scene.environmentIntensity = this.look.env * level;
  }

  /** The room upside down, as the polished floor sees it. */
  private reflect(cam: THREE.PerspectiveCamera): void {
    mirror.on.value = 0;
    // Only from somewhere the hall's floor can be seen.
    if (!this.shine || cam.position.y < 0.05 || cam.position.y > 6 || Math.abs(cam.position.x) > 10 || cam.position.z < -14 || cam.position.z > 7) return;
    mirror.tex.value = null;
    const u = this.under, dir = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    cam.getWorldDirection(dir);
    u.position.copy(cam.position).setY(-cam.position.y);
    u.up.set(up.x, -up.y, up.z).negate().multiplyScalar(-1);
    u.lookAt(cam.position.x + dir.x, -cam.position.y - dir.y, cam.position.z + dir.z);
    u.projectionMatrix.copy(cam.projectionMatrix);
    u.near = cam.near; u.far = cam.far;
    u.updateMatrixWorld();
    mirror.m.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(u.projectionMatrix).multiply(u.matrixWorldInverse);
    // Nothing below the floor gets in (an oblique near plane).
    const p = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.02).applyMatrix4(u.matrixWorldInverse), c = new THREE.Vector4(p.normal.x, p.normal.y, p.normal.z, p.constant), e = u.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    c.multiplyScalar(2 / c.dot(q));
    e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
    this.renderer.setRenderTarget(this.glass);
    this.renderer.clear();
    this.renderer.render(this.scene, u);
    mirror.tex.value = this.glass.texture;
    mirror.on.value = 1;
  }

  private fit(): void {
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (s.equals(this.size)) return;
    this.size.copy(s);
    const w = s.x, h = s.y, a = Math.max(1, w >> 1), b = Math.max(1, h >> 1);
    this.rt.setSize(w, h); this.lit.setSize(w, h); this.air.setSize(a, b); this.air2.setSize(a, b); this.glass.setSize(a, b);
    this.bloom.setSize(w, h);
    mirror.px.value.set(1 / a, 1 / b);
    this.u.px.value.set(1 / a, 1 / b);
    this.u.aspect.value = w / h;
  }

  /** Draw the scene through all of it. `focus`: how far off the subject is; `lens`: how shallow (0: all sharp); `level`: the lights, in the Storm. */
  render(cam: THREE.PerspectiveCamera, o: { time: number; focus?: number; lens?: number; level?: number }): void {
    const r = this.renderer, u = this.u, level = o.level ?? 1;
    this.fit();
    this.ready(level);
    cam.updateMatrixWorld();
    u.time.value = o.time;
    const d = this.dust.material as THREE.ShaderMaterial;
    d.uniforms.k.value = level > 0.5 ? 1 : 0.1; d.uniforms.h.value = this.size.y;
    this.dust.visible = false;
    this.reflect(cam);
    this.dust.visible = true;
    const auto = r.shadowMap.autoUpdate;
    if (mirror.on.value) r.shadowMap.autoUpdate = false; // (just drawn)
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(this.scene, cam);
    r.shadowMap.autoUpdate = auto;
    mirror.on.value = 0;

    u.invP.value.copy(cam.projectionMatrixInverse); u.proj.value.copy(cam.projectionMatrix); u.invV.value.copy(cam.matrixWorld); u.eye.value.copy(cam.position);
    u.sunShadow.value = this.lights[0].shadow.map?.texture ?? null;
    u.beam.value = this.look.beam * level;
    this.focus += ((o.focus ?? 5) - this.focus) * 0.15;
    if (o.time === 0) this.focus = o.focus ?? 5;
    u.focus.value = Math.max(0.8, this.focus);
    u.blur.value = (o.lens ?? 0.5) * 3 * this.look.lens;
    const run = (q: FullScreenQuad, to: THREE.WebGLRenderTarget | null): void => { r.setRenderTarget(to); q.render(r); };
    run(this.passes.air, this.air);
    u.tAir.value = this.air.texture; u.way.value.set(1, 0); run(this.passes.soften, this.air2);
    u.tAir.value = this.air2.texture; u.way.value.set(0, 1); run(this.passes.soften, this.air);
    u.tAir.value = this.air.texture; run(this.passes.lit, this.lit);
    const ac = r.autoClear;
    this.bloom.renderToScreen = false;
    this.bloom.render(r, this.air2, this.lit, 0, false);
    r.autoClear = ac;
    run(this.passes.print, null);
  }
}
