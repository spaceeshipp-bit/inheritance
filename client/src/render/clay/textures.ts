// Painted surfaces for the claymation hall: marble with real veins, silk damask,
// polished wood, a carpet, a stained glass window and oil paintings. All drawn
// when the look is on; the ordinary house never calls any of it.
import * as THREE from 'three';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export function rnd(seed: number): () => number { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

function canvas(w: number, h: number): [HTMLCanvasElement, G] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true }) as G];
}
function tex(c: HTMLCanvasElement, colour = true, repeat = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  return t;
}
const made = new Map<string, THREE.CanvasTexture>();
const memo = (k: string, f: () => THREE.CanvasTexture): THREE.CanvasTexture => { let t = made.get(k); if (!t) made.set(k, (t = f())); return t; };
const rgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** Smooth noise that repeats every `p` cells. */
function noise(seed: number): (x: number, y: number, p: number) => number {
  const r = rnd(seed), T = Float32Array.from({ length: 4096 }, r);
  return (x, y, p) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % p) + p) % p, y0 = ((yi % p) + p) % p, x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
    const h = (a: number, b: number): number => T[(a * 157 + b * 311 + p * 53) & 4095];
    return (h(x0, y0) * (1 - u) + h(x1, y0) * u) * (1 - v) + (h(x0, y1) * (1 - u) + h(x1, y1) * u) * v;
  };
}

/** Marble: `base` clouded, with branching veins. Writes a w×w square at (x0, y0), not tiling unless `tile`. */
function marbleInto(g: G, x0: number, y0: number, w: number, base: string, vein: string, seed: number, strength: number): void {
  const N = noise(seed), im = g.createImageData(w, w), B = rgb(base), V = rgb(vein);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const v = (y / w) * 4, u = (x / w) * 4 + v; // (the veins run on a slant)
    const wx = N(u, v, 4) * 1.6 + N(u * 2 + 9, v * 2, 8) * 0.7, wy = N(u + 31, v + 7, 4) * 1.6 + N(u * 2, v * 2 + 5, 8) * 0.7;
    const cloud = N(u + wx, v + wy, 4) * 0.6 + N(u * 4 + wx, v * 4 + wy, 16) * 0.25 + N(u * 16, v * 16, 64) * 0.15;
    const r1 = Math.abs(N(u + wx * 1.5, v + wy * 1.5, 4) - 0.5) * 2, r2 = Math.abs(N(u * 2 + wx * 2.2 + 3, v * 2 + wy * 2.2, 8) - 0.5) * 2;
    const veins = Math.pow(1 - r1, 22) * 1.3 * Math.max(0, cloud * 2.4 - 0.75) + Math.pow(1 - r2, 30) * 0.7 * Math.max(0, cloud * 2 - 0.8) + Math.max(0, cloud - 0.52) * 0.5;
    const k = Math.min(1, veins * strength), l = 0.94 + cloud * 0.1, i = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) im.data[i + c] = (B[c] + (V[c] - B[c]) * k) * l;
    im.data[i + 3] = 255;
  }
  g.putImageData(im, x0, y0);
}
export const clayMarble = (key: string, base: string, vein: string): THREE.CanvasTexture => memo(`m:${key}`, () => { const [c, g] = canvas(512, 512); marbleInto(g, 0, 0, 512, base, vein, key.length * 131 + 17, 0.85); return tex(c); });

/** The hall floor: honed black and white squares with a hair of grout. One repeat = 1.2 m; four different slabs. */
export const clayChequer = (): THREE.CanvasTexture => memo('chequer', () => {
  const [c, g] = canvas(1024, 1024);
  const slab = (x: number, y: number, dark: boolean, s: number): void => marbleInto(g, x, y, 512, dark ? '#1b1a1e' : '#e4e2de', dark ? '#a59d96' : '#8b857f', s, dark ? 0.62 : 0.8);
  slab(0, 0, false, 41); slab(512, 0, true, 97); slab(0, 512, true, 63); slab(512, 512, false, 153);
  for (const p of [0, 512]) for (const [a, w, col] of [[-3, 6, 'rgba(70,58,48,0.9)'], [3, 2, 'rgba(255,255,255,0.16)']] as const) {
    g.fillStyle = col;
    g.fillRect(p + a, 0, w, 1024); g.fillRect(0, p + a, 1024, w);
    if (p === 0) { g.fillRect(1024 + a, 0, w, 1024); g.fillRect(0, 1024 + a, 1024, w); }
  }
  return tex(c);
});

/** The damask figure, drawn in one colour about (0, 0), about 300 across and 460 high. */
function figure(g: G): void {
  const leaf = (x: number, y: number, a: number, l: number, w: number): void => {
    g.save(); g.translate(x, y); g.rotate(a);
    w *= 1.55; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(w, -l * 0.25, w * 0.9, -l * 0.7, 0, -l); g.bezierCurveTo(-w * 0.9, -l * 0.7, -w, -l * 0.25, 0, 0); g.fill();
    g.restore();
  };
  // A palmette, then scrolling leaves down each side, then a vase and a tassel.
  for (let i = -4; i <= 4; i++) leaf(0, -70, i * 0.33, 120 - Math.abs(i) * 11, 13);
  g.beginPath(); g.ellipse(0, -62, 20, 26, 0, 0, TAU); g.fill();
  for (const s of [-1, 1]) {
    g.save(); g.scale(s, 1);
    g.lineWidth = 15; g.lineCap = 'round';
    g.beginPath(); g.moveTo(8, 150); g.bezierCurveTo(150, 120, 160, -20, 78, -42); g.bezierCurveTo(34, -50, 30, 12, 66, 10); g.stroke();
    g.beginPath(); g.arc(64, -4, 13, 0, TAU); g.fill();
    for (const [x, y, a, l] of [[60, 132, 2.0, 62], [100, 98, 1.55, 66], [122, 52, 1.2, 62], [118, 4, 0.7, 60], [92, -34, 0.25, 54], [84, 98, -0.5, 50], [104, 52, -0.9, 46]] as const) leaf(x, y, a, l, 13);
    leaf(22, 60, 0.45, 80, 12); leaf(14, 96, 1.1, 60, 10);
    g.restore();
  }
  g.beginPath(); g.moveTo(-26, 40); g.bezierCurveTo(-46, 80, -30, 120, -10, 150); g.lineTo(10, 150); g.bezierCurveTo(30, 120, 46, 80, 26, 40); g.closePath(); g.fill();
  for (let i = -2; i <= 2; i++) leaf(0, 150, Math.PI + i * 0.36, 74 - Math.abs(i) * 12, 11);
}
/** Silk damask: the figure in a slightly lighter silk, with threads. One repeat = `paperTile` metres. */
export const clayDamask = (key: string, bg: string, fg: string): THREE.CanvasTexture => memo(`d:${key}`, () => {
  const [c, g] = canvas(1024, 1024);
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 1024);
  g.fillStyle = g.strokeStyle = fg;
  for (const [x, y] of [[256, 256], [768, 768], [768, -256], [-256, 768], [256, 1280], [1280, 256], [768, 1792]]) {
    g.save(); g.translate(x, y); g.scale(1.68, 1.25); g.globalAlpha = 0.9; figure(g); g.restore();
  }
  // An ogee net joining them.
  g.globalAlpha = 0.9;
  for (const [x, y] of [[256, 768], [768, 256], [768, 1280], [1280, 768], [-256, 256]]) for (let i = 0; i < 8; i++) { g.save(); g.translate(x, y); g.rotate((i / 8) * TAU); g.beginPath(); g.ellipse(0, -30, 9, 22, 0, 0, TAU); g.fill(); g.restore(); }
  g.globalAlpha = 0.45; g.lineWidth = 7;
  for (const [ox, oy] of [[0, 0], [512, 512], [-512, 512], [512, -512], [-512, -512], [0, 1024], [1024, 0]]) for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(ox + 256, oy - 256); g.bezierCurveTo(ox + 256 + s * 300, oy - 60, ox + 256 + s * 300, oy + 570, ox + 256, oy + 768); g.stroke();
  }
  g.globalAlpha = 1;
  const r = rnd(9);
  for (let i = 0; i < 1024; i += 2) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,220,200'},${r() * 0.055})`; g.fillRect(i, 0, 1, 1024); g.fillStyle = `rgba(0,0,0,${r() * 0.05})`; g.fillRect(0, i, 1024, 1); }
  return tex(c);
});

/** Polished wood in greys (the material tints it), the grain running up. One repeat = 1 m. */
export const clayWood = (): THREE.CanvasTexture => memo('wood', () => {
  const w = 512, [c, g] = canvas(w, w), N = noise(5), im = g.createImageData(w, w);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / w, bend = N(u * 4, v * 2, 4) * 0.9;
    const ring = Math.sin((u * 5 + bend) * TAU) * 0.5 + 0.5, fine = N(u * 128, v * 4, 128), pore = N(u * 256, v * 16, 256);
    const l = 190 + ring * 16 + fine * 34 - (pore > 0.82 ? 44 : 0), i = (y * w + x) * 4;
    im.data[i] = l; im.data[i + 1] = l * 0.96; im.data[i + 2] = l * 0.92; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return tex(c);
});

/** The hall's great carpet. */
export const clayCarpet = (key: string, c: { field: string; border: string; ground: string; accent: string; light: string }, w: number, h: number): THREE.CanvasTexture => memo(`c:${key}`, () => {
  const [cv, g] = canvas(w, h), r = rnd(key.length * 77), u = Math.min(w, h) / 100;
  const slim = Math.max(w, h) / Math.min(w, h) > 4;
  const flower = (x: number, y: number, R: number, a: string, b: string, n = 8): void => {
    g.save(); g.translate(x, y);
    for (let i = 0; i < n; i++) { g.save(); g.rotate((i / n) * TAU); g.fillStyle = a; g.beginPath(); g.ellipse(R * 0.62, 0, R * 0.42, R * 0.24, 0, 0, TAU); g.fill(); g.restore(); }
    g.fillStyle = b; g.beginPath(); g.arc(0, 0, R * 0.34, 0, TAU); g.fill();
    g.restore();
  };
  const band = (d: number, t: number, col: string): void => { g.fillStyle = col; g.fillRect(d, d, w - 2 * d, h - 2 * d); void t; };
  const S = slim ? 2.2 : 1;
  band(0, 0, c.ground); band(1.5 * u * S, 0, c.accent); band(2.2 * u * S, 0, c.border); band((slim ? 7 : 13) * u * S, 0, c.accent); band((slim ? 7.6 : 13.7) * u * S, 0, c.ground); band((slim ? 8.4 : 16) * u * S, 0, c.field);
  if (!slim) {
    // Border: flowers linked by a running vine.
    const run = (len: number, at: (t: number) => [number, number]): void => {
      const n = Math.max(2, Math.round(len / (6.6 * u)));
      g.strokeStyle = c.accent; g.lineWidth = u * 0.5; g.beginPath();
      for (let i = 0; i <= n * 12; i++) { const t = i / (n * 12), [x, y] = at(t), o = Math.sin(t * n * Math.PI * 2) * 1.5 * u; const [x2, y2] = at(Math.min(1, t + 0.001)); const hx = x2 - x, hy = y2 - y, l = Math.hypot(hx, hy) || 1; g.lineTo(x - (hy / l) * o, y + (hx / l) * o); }
      g.stroke();
      for (let i = 0; i <= n; i++) { const [x, y] = at(i / n); flower(x, y, 1.9 * u, i % 2 ? c.light : c.accent, i % 2 ? c.field : c.ground); }
    };
    const d = 7.6 * u;
    run(w - 2 * d, (t) => [d + t * (w - 2 * d), d]); run(w - 2 * d, (t) => [d + t * (w - 2 * d), h - d]); run(h - 2 * d, (t) => [d, d + t * (h - 2 * d)]); run(h - 2 * d, (t) => [w - d, d + t * (h - 2 * d)]);
    // Field: sprays in rows, then the medallion and its corners.
    for (let y = 19 * u, k = 0; y < h - 17 * u; y += 4.2 * u, k++) for (let x = 19 * u + (k % 2) * 2.7 * u; x < w - 17 * u; x += 5.4 * u) {
      flower(x, y, 0.85 * u, k % 3 ? c.accent : c.light, c.ground, 6);
      g.strokeStyle = c.border; g.lineWidth = u * 0.22; g.beginPath(); g.moveTo(x, y + 0.9 * u); g.quadraticCurveTo(x + 1.1 * u, y + 2 * u, x + 2 * u, y + 1.8 * u); g.stroke();
    }
    const star = (x: number, y: number, R: number, sx: number, col: string): void => { g.fillStyle = col; g.beginPath(); for (let i = 0; i <= 720; i++) { const a = (i / 720) * TAU, q = R * (0.93 + 0.1 * Math.abs(Math.sin(a * 8))) * (1 + 0.1 * Math.cos(a * 2)); g.lineTo(x + Math.cos(a) * q * sx, y + Math.sin(a) * q); } g.fill(); };
    const cx = w / 2, cy = h / 2;
    for (const [R, col] of [[27, c.accent], [26, c.border], [20, c.accent], [19.2, c.ground], [13, c.accent], [12.2, c.field]] as const) star(cx, cy, R * u, 1.22, col);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; flower(cx + Math.cos(a) * 28.4 * u, cy + Math.sin(a) * 22.4 * u, 1.6 * u, i % 2 ? c.light : c.accent, c.field); }
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; flower(cx + Math.cos(a) * 20.2 * u, cy + Math.sin(a) * 15 * u, 1.1 * u, c.light, c.accent, 6); }
    flower(cx, cy, 9 * u, c.border, c.accent, 16); flower(cx, cy, 5 * u, c.accent, c.ground, 12); flower(cx, cy, 2.6 * u, c.light, c.border, 8);
    g.save(); g.beginPath(); g.rect(16 * u, 16 * u, w - 32 * u, h - 32 * u); g.clip();
    for (const [x, y] of [[16 * u, 16 * u], [w - 16 * u, 16 * u], [16 * u, h - 16 * u], [w - 16 * u, h - 16 * u]]) { star(x, y, 18 * u, 1.2, c.accent); star(x, y, 17.2 * u, 1.2, c.border); star(x, y, 9 * u, 1.2, c.accent); star(x, y, 8.4 * u, 1.2, c.ground); }
    g.restore();
  } else {
    for (let x = 30 * u; x < w - 20 * u; x += 60 * u) flower(x, h / 2, 17 * u, c.accent, c.light, 8);
    for (let x = 60 * u; x < w - 20 * u; x += 60 * u) flower(x, h / 2, 8 * u, c.light, c.accent, 6);
  }
  // Pile.
  for (let i = 0; i < (w * h) / 26; i++) { g.fillStyle = `rgba(${r() < 0.55 ? '0,0,0' : '255,230,200'},${r() * 0.13})`; g.fillRect(r() * w, r() * h, 1.5, 2 + r() * 3); }
  return tex(cv, true, false);
});

/** Saint Nana of the Will, in stained glass, with the family kneeling. 1024 × 832, arched. */
export const saintNana = (): THREE.CanvasTexture => memo('saint', () => {
  const W = 1024, H = 832, [c, g] = canvas(W, H), r = rnd(21), lead = '#120c08';
  g.fillStyle = '#ffd98a'; g.fillRect(0, 0, W, H);
  // Quarries: little diamonds of honey-coloured glass.
  const q = 46;
  for (let j = -1; j < H / q + 1; j++) for (let i = -1; i < W / q + 1; i++) {
    const x = (i + (j % 2 ? 0.5 : 0)) * q, y = j * q, l = r();
    g.fillStyle = `hsl(${36 + l * 12} ${78 + r() * 18}% ${68 + r() * 18}%)`;
    g.beginPath(); g.moveTo(x, y - q); g.lineTo(x + q / 2, y); g.lineTo(x, y + q); g.lineTo(x - q / 2, y); g.closePath(); g.fill();
    g.strokeStyle = lead; g.lineWidth = 2.5; g.stroke();
  }
  const piece = (col: string, path: () => void, lw = 6): void => {
    g.beginPath(); path(); g.fillStyle = col; g.fill();
    g.save(); g.clip(); for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '40,0,20'},${r() * 0.13})`; g.beginPath(); g.arc(r() * W, r() * H, 20 + r() * 70, 0, TAU); g.fill(); } g.restore();
    g.beginPath(); path(); g.strokeStyle = lead; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke();
  };
  const cx = W / 2, E = (x: number, y: number, a: number, b: number, t = 0): (() => void) => () => g.ellipse(x, y, a, b, t, 0, TAU);
  // Rays and halo.
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, b = a + TAU / 48; piece(i % 2 ? '#ff9f3a' : '#ffe9a8', () => { g.moveTo(cx, 270); g.lineTo(cx + Math.cos(a - 0.065) * 262, 270 + Math.sin(a - 0.065) * 262); g.lineTo(cx + Math.cos(b) * 236, 270 + Math.sin(b) * 236); g.closePath(); }, 4); }
  piece('#f6b21e', E(cx, 270, 158, 158)); piece('#fff1b8', E(cx, 270, 136, 136), 4);
  // Robe, shawl.
  piece('#7a2560', () => { g.moveTo(cx - 90, 400); g.bezierCurveTo(cx - 230, 480, cx - 250, 700, cx - 270, H); g.lineTo(cx + 270, H); g.bezierCurveTo(cx + 250, 700, cx + 230, 480, cx + 90, 400); g.closePath(); });
  for (const s of [-1, 1]) piece('#e96a94', () => { g.moveTo(cx + s * 20, 400); g.bezierCurveTo(cx + s * 170, 390, cx + s * 235, 500, cx + s * 236, 640); g.lineTo(cx + s * 150, 600); g.bezierCurveTo(cx + s * 120, 500, cx + s * 60, 470, cx + s * 20, 400); g.closePath(); });
  for (let i = 0; i < 5; i++) { g.strokeStyle = lead; g.lineWidth = 4; g.beginPath(); g.moveTo(cx + (i - 2) * 26, 600); g.lineTo(cx + (i - 2) * 66, H); g.stroke(); }
  // Her head: bun, hair, face, spectacles, that look.
  piece('#e8edf5', E(cx, 140, 48, 40)); piece('#cfd8e6', E(cx, 240, 108, 92));
  piece('#ffcfae', () => { g.moveTo(cx - 76, 250); g.bezierCurveTo(cx - 84, 340, cx - 50, 384, cx, 386); g.bezierCurveTo(cx + 50, 384, cx + 84, 340, cx + 76, 250); g.bezierCurveTo(cx + 40, 214, cx - 40, 214, cx - 76, 250); }, 5);
  g.fillStyle = 'rgba(240,90,90,0.5)'; for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * 48, 318, 18, 0, TAU); g.fill(); }
  g.strokeStyle = '#7a4a10'; g.lineWidth = 6; for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * 32, 284, 22, 0, TAU); g.stroke(); }
  g.fillStyle = lead; for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * 32, 290, 6, 0, TAU); g.fill(); }
  g.strokeStyle = lead; g.lineWidth = 6; g.lineCap = 'round';
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 56, 248); g.lineTo(cx + s * 14, 260); g.stroke(); g.beginPath(); g.moveTo(cx + s * 2, 300); g.lineTo(cx - 5, 316); g.stroke(); }
  g.strokeStyle = '#b81e34'; g.beginPath(); g.moveTo(cx - 20, 348); g.quadraticCurveTo(cx, 338, cx + 20, 346); g.stroke();
  // The Will, held up out of reach.
  piece('#fff3d0', () => { g.moveTo(cx - 62, 470); g.lineTo(cx + 62, 470); g.lineTo(cx + 62, 604); g.lineTo(cx - 62, 604); g.closePath(); });
  g.fillStyle = lead; g.textAlign = 'center'; g.font = 'bold 44px Georgia, "DejaVu Serif", serif'; g.fillText('WILL', cx, 524);
  g.lineWidth = 4; g.strokeStyle = lead; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(cx - 42, 548 + i * 16); g.lineTo(cx + 42, 548 + i * 16); g.stroke(); }
  for (const s of [-1, 1]) piece('#ffcfae', E(cx + s * 66, 540, 22, 28), 5);
  // The faithful, kneeling, hands out.
  ['#e8423a', '#2f7be0', '#27b060', '#9a4fd0', '#f08a24', '#1fb0a8'].forEach((col, i) => {
    const s = i < 3 ? -1 : 1, k = i % 3, x = cx + s * (300 + k * 74), y = 700 + k * 6;
    piece('#3a4a78', () => { g.moveTo(x - 40, H); g.bezierCurveTo(x - 40, y + 30, x - 10, y + 6, x, y + 10); g.bezierCurveTo(x + 20, y + 6, x + 40, y + 30, x + 40, H); g.closePath(); }, 5);
    piece('#ffcfae', E(x, y - 20, 27, 31), 5); piece(col, () => g.rect(x - 29, y - 42, 58, 14), 4);
    piece('#ffcfae', () => { g.moveTo(x - s * 14, y + 46); g.lineTo(x - s * 56, y + 4); g.lineTo(x - s * 44, y - 6); g.lineTo(x, y + 34); g.closePath(); }, 4);
  });
  // The motto.
  piece('#a81e30', () => { g.moveTo(130, H - 58); g.lineTo(W - 130, H - 58); g.lineTo(W - 104, H - 32); g.lineTo(W - 130, H - 6); g.lineTo(130, H - 6); g.lineTo(104, H - 32); g.closePath(); });
  g.fillStyle = '#ffeebb'; g.font = 'bold 34px Georgia, "DejaVu Serif", serif'; g.fillText('BLESSED ARE THE PATIENT', cx, H - 20);
  return tex(c, true, false);
});

/** The same window as a slide for the sun to shine through: arched, leaded, and dark round the edge. */
export const windowSlide = (): THREE.CanvasTexture => memo('slide', () => {
  const W = 1024, [c, g] = canvas(W, W), src = saintNana().image as HTMLCanvasElement;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, W);
  g.save(); archPath(g, W * 0.11, W * 0.11 + W * 0.0, W * 0.78, W * 0.78 * (832 / 1024) * 1.0); g.clip();
  g.fillStyle = '#ffdf9e'; g.fillRect(0, 0, W, W);
  g.globalAlpha = 0.62; g.drawImage(src, W * 0.11, W * 0.11, W * 0.78, W * 0.78 * (832 / 1024));
  g.globalAlpha = 1; g.fillStyle = '#000';
  for (const f of [0.25, 0.5, 0.75]) g.fillRect(W * (0.11 + 0.78 * f) - 6, 0, 12, W);
  g.fillRect(0, W * 0.42, W, 12);
  g.restore();
  // The projector looks from behind.
  const [d, h] = canvas(W, W); h.filter = 'blur(3px)'; h.drawImage(c, 0, 0);
  const t = tex(d, true, false); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
});
/** A round-headed window's outline (as an ellipse-topped arch filling the box). */
function archPath(g: G, x: number, y: number, w: number, h: number): void {
  const r = w / 2; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + r); g.arc(x + r, y + r, r, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath();
}

/** Go over a picture in oils: strokes that follow its shapes, varnish, and fine cracks. */
export function paintOver(c: HTMLCanvasElement, seed = 3, brush = 1): void {
  const W = c.width, H = c.height, g = c.getContext('2d') as G, r = rnd(seed), D = g.getImageData(0, 0, W, H).data;
  const lum = (x: number, y: number): number => { const i = (Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))) * 4; return D[i] * 0.3 + D[i + 1] * 0.6 + D[i + 2] * 0.1; };
  g.lineCap = 'round';
  for (const [n, len, wd, al] of [[(W * H) / 90 / brush ** 2, 15 * brush, 5.5 * brush, 0.8], [(W * H) / 60 / brush ** 2, 8 * brush, 2.4 * brush, 0.75]] as const) for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * W), y = Math.floor(r() * H), k = (y * W + x) * 4;
    const gx = lum(x + 3, y) - lum(x - 3, y), gy = lum(x, y + 3) - lum(x, y - 3), m = Math.hypot(gx, gy);
    const a = m > 6 ? Math.atan2(gx, -gy) : 0.8 + Math.sin(x * 0.01) * 0.7 + (r() - 0.5) * 0.8, j = (r() - 0.5) * 30, l = m > 6 ? len * 0.6 : len;
    g.strokeStyle = `rgba(${Math.max(0, D[k] + j)},${Math.max(0, D[k + 1] + j * 0.9)},${Math.max(0, D[k + 2] + j * 0.7)},${al})`;
    g.lineWidth = wd * (0.6 + r() * 0.8);
    g.beginPath(); g.moveTo(x - Math.cos(a) * l * 0.5, y - Math.sin(a) * l * 0.5); g.lineTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5); g.stroke();
  }
  g.fillStyle = 'rgba(70,38,8,0.2)'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(20,10,0,0.2)'; g.lineWidth = 0.7;
  for (let i = 0; i < (W * H) / 2600; i++) { let x = r() * W, y = r() * H; g.beginPath(); g.moveTo(x, y); for (let q = 0; q < 4; q++) { x += (r() - 0.5) * 22; y += (r() - 0.5) * 22; g.lineTo(x, y); } g.stroke(); }
}

/** Blue-and-white porcelain, for going round a vase (u) and up it (v). */
export const porcelain = (): THREE.CanvasTexture => memo('porcelain', () => {
  const [c, g] = canvas(1024, 512), r = rnd(4);
  g.fillStyle = '#eef2f6'; g.fillRect(0, 0, 1024, 512);
  const ink = (a: number): string => `rgba(24,58,142,${a})`;
  const bl = (x: number, y: number, R: number): void => { for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; g.fillStyle = ink(0.55 + r() * 0.3); g.beginPath(); g.ellipse(x + Math.cos(a) * R * 0.6, y + Math.sin(a) * R * 0.6, R * 0.42, R * 0.26, a, 0, TAU); g.fill(); } g.fillStyle = '#eef2f6'; g.beginPath(); g.arc(x, y, R * 0.26, 0, TAU); g.fill(); g.fillStyle = ink(0.95); g.beginPath(); g.arc(x, y, R * 0.14, 0, TAU); g.fill(); };
  for (let i = 0; i < 4; i++) {
    const x = i * 256 + 128; g.strokeStyle = ink(0.8); g.lineWidth = 5;
    g.beginPath(); g.moveTo(x - 110, 330); g.bezierCurveTo(x - 60, 180, x + 30, 380, x + 118, 200); g.stroke();
    bl(x, 250, 56); bl(x - 82, 205, 28); bl(x + 88, 305, 32);
    for (let k = 0; k < 12; k++) { g.fillStyle = ink(0.45 + r() * 0.4); g.save(); g.translate(x - 110 + r() * 220, 180 + r() * 160); g.rotate(r() * 6); g.beginPath(); g.ellipse(0, 0, 17, 6, 0, 0, TAU); g.fill(); g.restore(); }
  }
  for (const [y, h] of [[20, 9], [120, 6], [134, 3], [384, 6], [398, 3], [486, 12]]) { g.fillStyle = ink(0.9); g.fillRect(0, y, 1024, h); }
  for (let i = 0; i < 32; i++) for (const y of [76, 442]) { g.fillStyle = ink(0.75); g.beginPath(); g.moveTo(i * 32, y + 30); g.quadraticCurveTo(i * 32 + 16, y - 52, i * 32 + 32, y + 30); g.fill(); g.fillStyle = '#eef2f6'; g.beginPath(); g.arc(i * 32 + 16, y + 14, 5, 0, TAU); g.fill(); }
  return tex(c);
});
