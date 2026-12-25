// The newspaper's pictures: small engravings drawn in code, in one ink, the
// way a jobbing printer would have cut them. Shapes are paper with an ink
// outline and hatching on the side away from the light; people are cut out
// solid black, as silhouettes.
import type { Woodcut } from '../../../../shared/types.js';

type C = CanvasRenderingContext2D;
type Pt = readonly [number, number];
interface Pen { c: C; ink: string; paper: string }

const path = (d: string): Path2D => new Path2D(d);
const poly = (pts: readonly Pt[], close = true): Path2D => {
  const p = new Path2D();
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  if (close) p.closePath();
  return p;
};
const circle = (x: number, y: number, r: number, ry = r): Path2D => { const p = new Path2D(); p.ellipse(x, y, r, ry, 0, 0, Math.PI * 2); return p; };

/** Parallel lines across everything clipped, `gap` apart, at `deg` degrees. */
function lines(k: Pen, x: number, y: number, w: number, h: number, deg: number, gap: number, width: number): void {
  const { c } = k;
  const R = Math.hypot(w, h) / 2;
  c.save();
  c.translate(x + w / 2, y + h / 2);
  c.rotate((deg * Math.PI) / 180);
  c.strokeStyle = k.ink;
  c.lineWidth = width;
  c.beginPath();
  for (let t = -R; t <= R; t += gap) { c.moveTo(-R, t); c.lineTo(R, t); }
  c.stroke();
  c.restore();
}

/** Hatch inside a shape: the part to the right of `from` (0..1 across its box), finer or coarser. */
function hatch(k: Pen, p: Path2D, box: readonly [number, number, number, number], from = 0.55, deg = -45, gap = 3.2, width = 0.9): void {
  const { c } = k;
  const [x, y, w, h] = box;
  c.save();
  c.clip(p);
  c.beginPath(); c.rect(x + w * from, y, w * (1 - from) + 1, h); c.clip();
  lines(k, x, y, w, h, deg, gap, width);
  c.restore();
}

/** Paper inside, ink round the edge, hatched on its shady side. */
function solid(k: Pen, p: Path2D, box?: readonly [number, number, number, number], from = 0.55, line = 2): void {
  const { c } = k;
  c.fillStyle = k.paper;
  c.fill(p);
  if (box) hatch(k, p, box, from);
  c.strokeStyle = k.ink;
  c.lineWidth = line;
  c.lineJoin = 'round';
  c.stroke(p);
}
const ink = (k: Pen, p: Path2D): void => { k.c.fillStyle = k.ink; k.c.fill(p); };
function stroke(k: Pen, p: Path2D, w: number, colour = k.ink): void {
  k.c.strokeStyle = colour; k.c.lineWidth = w; k.c.lineCap = 'round'; k.c.lineJoin = 'round'; k.c.stroke(p); k.c.lineCap = 'butt';
}

/** Rays round a point, for a smash or a revelation. */
function burst(k: Pen, x: number, y: number, r0: number, r1: number, n: number, w = 1.4, from = 0, to = Math.PI * 2): void {
  const p = new Path2D();
  for (let i = 0; i < n; i++) {
    const a = from + ((to - from) * i) / n, r = i % 2 ? r1 : r0 + (r1 - r0) * 0.6;
    p.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
    p.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  stroke(k, p, w);
}

/** A crack through something, and the bits that have already left. */
function shatter(k: Pen, cracks: readonly (readonly Pt[])[], bits: readonly (readonly [number, number, number])[]): void {
  for (const cr of cracks) { stroke(k, poly(cr, false), 5, k.paper); stroke(k, poly(cr, false), 1.6); }
  bits.forEach(([x, y, r], i) => {
    const a = i * 1.7;
    const p = poly([[x + Math.cos(a) * r, y + Math.sin(a) * r], [x + Math.cos(a + 2) * r * 0.8, y + Math.sin(a + 2) * r * 0.8], [x + Math.cos(a + 3.9) * r, y + Math.sin(a + 3.9) * r]]);
    solid(k, p, [x - r, y - r, r * 2, r * 2], 0.4, 1.4);
  });
}

/** The table something used to stand on. */
function shelf(k: Pen, y = 172): void {
  solid(k, poly([[40, y], [260, y], [272, y + 14], [28, y + 14]]), [28, y, 244, 14], 0);
  solid(k, poly([[52, y + 14], [248, y + 14], [244, y + 24], [56, y + 24]]), [52, y + 14, 196, 10], 0, 1.4);
}

/** A cousin, cut from black paper: `rot` in degrees about the middle; arms and legs as angles from straight down. */
function cousin(k: Pen, x: number, y: number, s: number, o: { rot?: number; arms?: readonly [number, number]; legs?: readonly [number, number]; flip?: boolean } = {}): void {
  const { c } = k;
  c.save();
  c.translate(x, y);
  c.rotate(((o.rot ?? 0) * Math.PI) / 180);
  c.scale(o.flip ? -s : s, s);
  const limb = (x0: number, y0: number, deg: number, l: number, w: number, foot: boolean): void => {
    const a = (deg * Math.PI) / 180, x1 = x0 + Math.sin(a) * l, y1 = y0 + Math.cos(a) * l;
    stroke(k, poly([[x0, y0], [x1, y1]], false), w);
    if (foot) stroke(k, poly([[x1, y1], [x1 + 6 * Math.cos(a), y1 - 6 * Math.sin(a)]], false), w * 0.8);
  };
  ink(k, path('M-9,-22 C-13,-8 -12,8 -14,16 L14,16 C12,6 12,-8 9,-22 Z'));
  const [a0, a1] = o.arms ?? [20, -20], [l0, l1] = o.legs ?? [8, -8];
  limb(6, -17, a0, 27, 6, false); limb(-6, -17, a1, 27, 6, false);
  limb(5, 14, l0, 29, 7.5, true); limb(-5, 14, l1, 29, 7.5, true);
  ink(k, circle(0, -32, 9.5, 10.5));
  ink(k, path('M9,-34 L14.5,-30 L8,-28 Z'));
  ink(k, path('M-10,-33 C-10,-47 9,-48 10,-37 C4,-41 -2,-40 -5,-34 Z'));
  c.restore();
}

/** Nana, in profile, facing right: bun, spectacles, chin. */
function nanaHead(k: Pen, x: number, y: number, s: number): void {
  const { c } = k;
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  // Shawl and shoulders.
  const shawl = path('M-62,84 C-60,46 -34,34 -8,34 C22,34 46,50 52,84 Z');
  solid(k, shawl, [-62, 34, 114, 50], 0.05);
  const fringe = new Path2D();
  for (let i = -56; i < 50; i += 7) { fringe.moveTo(i, 84 - Math.abs(i) * 0.16); fringe.lineTo(i - 2, 92); }
  stroke(k, fringe, 1.1);
  // Head.
  const head = path('M-26,30 C-44,14 -46,-22 -28,-42 C-10,-60 20,-58 32,-38 C36,-31 36,-24 38,-18 C40,-12 50,-4 49,0 C48,4 41,3 40,5 C39,8 44,11 41,14 C40,16 42,19 38,23 C32,33 16,28 8,38 L-18,40 Z');
  solid(k, head, [-46, -58, 96, 100], 0.86);
  // Hair, pulled back into a bun.
  const hair = path('M30,-40 C22,-60 -8,-66 -28,-46 C-48,-26 -44,10 -30,22 C-26,8 -22,-8 -8,-18 C6,-28 22,-28 30,-40 Z');
  solid(k, hair, [-48, -66, 80, 90], 0);
  const bun = circle(-40, -50, 17, 15);
  solid(k, bun, [-57, -65, 34, 30], 0);
  stroke(k, path('M-54,-62 L-24,-36 M-26,-64 L-52,-38'), 1.6);
  // Spectacles.
  const lens = circle(27, -13, 11.5, 11);
  c.fillStyle = k.paper; c.fill(lens); stroke(k, lens, 2.4);
  stroke(k, path('M15,-15 L-14,-10 C-18,-9 -20,-4 -18,0'), 2);
  ink(k, circle(31, -12, 2.6));
  // Ear, brow, mouth.
  stroke(k, path('M-14,-8 C-22,-14 -26,0 -16,6 M17,-30 C24,-35 31,-33 34,-29 M27,15 C32,14 37,14 40,14 M22,8 C24,12 24,16 22,20'), 1.6);
  c.restore();
}

function ground(k: Pen, y: number): void {
  const { c } = k;
  c.save();
  c.beginPath(); c.rect(-200, y, 700, 200); c.clip();
  c.fillStyle = k.paper; c.fillRect(-200, y, 700, 200);
  lines(k, -200, y, 700, 200, 0, 3.4, 1.2);
  c.restore();
  stroke(k, poly([[-200, y], [500, y]], false), 1.8);
}

const HEIRLOOM: Record<'vase' | 'bust' | 'clock' | 'urn' | 'portrait' | 'teapot', (k: Pen) => void> = {
  vase: (k) => {
    const body = path('M132,42 L168,42 C166,60 160,66 164,76 C186,92 190,132 166,172 L134,172 C110,132 114,92 136,76 C140,66 134,60 132,42 Z');
    solid(k, body, [110, 42, 80, 130]);
    stroke(k, path('M117,108 C135,116 165,116 183,108 M118,120 C135,128 165,128 182,120 M136,76 C145,80 155,80 164,76'), 1.6);
    for (const x of [130, 150, 170]) ink(k, circle(x, 119 - Math.abs(150 - x) * 0.05 - 3, 3.2));
  },
  bust: (k) => {
    solid(k, path('M122,172 L178,172 L170,154 L130,154 Z'), [122, 154, 56, 18], 0.4);
    solid(k, path('M108,154 C106,128 130,122 138,116 L138,102 L164,102 L164,116 C176,122 196,130 192,154 Z'), [108, 102, 86, 52]);
    solid(k, path('M130,84 C126,54 142,38 156,40 C176,42 178,62 175,76 C182,86 180,88 175,89 C176,100 172,110 160,110 C144,110 134,102 130,84 Z'), [126, 38, 56, 72], 0.72);
    stroke(k, path('M130,66 C138,58 142,62 148,54 C154,60 162,52 168,58 M133,58 C140,48 150,50 156,44 M160,72 L170,71 M166,78 L172,84 M160,96 L172,95 M139,78 C134,74 133,86 139,88'), 1.7);
  },
  clock: (k) => {
    solid(k, path('M104,172 L104,96 C104,56 196,56 196,96 L196,172 Z'), [104, 60, 92, 112], 0.82);
    solid(k, poly([[96, 164], [204, 164], [208, 174], [92, 174]]), [92, 164, 116, 10], 0);
    solid(k, circle(150, 108, 33), [117, 75, 66, 66], 0.8);
    const ticks = new Path2D();
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; ticks.moveTo(150 + Math.cos(a) * 26, 108 + Math.sin(a) * 26); ticks.lineTo(150 + Math.cos(a) * 30, 108 + Math.sin(a) * 30); }
    stroke(k, ticks, 2);
    stroke(k, path('M150,108 L138,92 M150,108 L170,102'), 3);
    ink(k, circle(150, 108, 3.5)); ink(k, circle(150, 152, 6));
    stroke(k, path('M150,141 L150,150 M140,58 C140,44 160,44 160,58'), 2);
  },
  urn: (k) => {
    solid(k, path('M112,84 C104,126 126,142 138,150 L132,172 L168,172 L162,150 C174,142 196,126 188,84 Z'), [106, 84, 90, 88]);
    solid(k, path('M106,74 L194,74 L188,86 L112,86 Z'), [106, 74, 88, 12], 0.3);
    solid(k, path('M120,74 C122,56 178,56 180,74 Z'), [120, 58, 60, 16], 0.5);
    solid(k, circle(150, 53, 6), [144, 47, 12, 12], 0.5);
    stroke(k, path('M112,92 C88,88 88,120 114,118 M188,92 C212,88 212,120 186,118'), 4);
    stroke(k, path('M132,108 L168,108 M138,116 L162,116'), 1.6);
  },
  portrait: (k) => {
    solid(k, poly([[98, 34], [202, 34], [202, 174], [98, 174]]), [98, 34, 104, 140], 0);
    solid(k, poly([[112, 48], [188, 48], [188, 160], [112, 160]]), [112, 48, 76, 112], 0.5);
    stroke(k, path('M98,34 L112,48 M202,34 L188,48 M98,174 L112,160 M202,174 L188,160'), 1.6);
    ink(k, path('M122,160 C122,128 138,124 150,124 C162,124 178,128 178,160 Z'));
    solid(k, circle(150, 98, 17, 21), [133, 77, 34, 42], 0.65);
    ink(k, path('M132,96 C128,70 172,68 168,96 C162,84 140,82 132,96 Z'));
    stroke(k, path('M142,97 L147,97 M154,97 L159,97 M144,111 C148,108 153,108 157,111 M150,99 L149,105'), 1.8);
  },
  teapot: (k) => {
    stroke(k, path('M190,96 C222,84 224,134 186,138'), 8); stroke(k, path('M190,96 C222,84 224,134 186,138'), 4, k.paper);
    solid(k, path('M112,132 C92,126 92,96 72,88 L82,80 C108,88 104,104 116,110 Z'), [72, 80, 44, 52], 0.4);
    solid(k, path('M108,118 C108,82 192,82 192,118 C192,152 178,166 166,170 L134,170 C122,166 108,152 108,118 Z'), [108, 88, 84, 82]);
    solid(k, path('M126,92 C130,74 170,74 174,92 Z'), [126, 78, 48, 14], 0.5);
    solid(k, circle(150, 73, 6), [144, 67, 12, 12], 0.5);
    stroke(k, path('M124,130 C134,122 140,138 150,130 C160,122 166,138 176,130'), 1.8);
  },
};

const CRACKS: readonly (readonly Pt[])[] = [
  [[138, 60], [152, 84], [140, 100], [160, 122], [148, 144], [158, 172]], [[152, 84], [176, 92]], [[160, 122], [182, 134]], [[140, 100], [116, 108]],
];
const BITS: readonly (readonly [number, number, number])[] = [[78, 74, 9], [226, 68, 11], [64, 122, 7], [240, 118, 8], [92, 42, 6], [210, 34, 7], [246, 158, 6], [52, 158, 8]];

function broken(kind: keyof typeof HEIRLOOM): (k: Pen) => void {
  return (k) => {
    shelf(k);
    burst(k, 150, 108, 84, 132, 34, 1.3);
    k.c.save();
    k.c.translate(150, 172); k.c.rotate(-0.07); k.c.translate(-150, -172);
    HEIRLOOM[kind](k);
    shatter(k, CRACKS, []);
    k.c.restore();
    shatter(k, [], BITS);
  };
}

const CUTS: Record<Woodcut, (k: Pen) => void> = {
  vase: broken('vase'), bust: broken('bust'), clock: broken('clock'), urn: broken('urn'), portrait: broken('portrait'), teapot: broken('teapot'),
  tea: (k) => {
    shelf(k);
    HEIRLOOM.teapot(k);
    stroke(k, path('M66,72 C58,60 74,54 66,42 M80,66 C74,56 86,50 80,38'), 1.6);
    solid(k, path('M214,150 L250,150 C250,166 240,171 232,171 C224,171 214,166 214,150 Z'), [214, 150, 36, 21], 0.55);
  },
  coffin: (k) => {
    ground(k, 158);
    burst(k, 150, 96, 86, 120, 26, 1.2, Math.PI * 1.08, Math.PI * 1.92);
    solid(k, poly([[36, 112], [84, 92], [236, 100], [262, 118], [262, 160], [236, 172], [84, 172], [36, 154]]), [36, 92, 226, 80], 0.1);
    solid(k, poly([[36, 112], [84, 92], [236, 100], [262, 118], [236, 128], [84, 124]]), [36, 92, 226, 36], 0);
    // The lid, not quite down.
    solid(k, poly([[30, 96], [80, 68], [240, 34], [272, 44], [264, 58], [82, 90], [40, 110]]), [30, 34, 242, 76], 0.45);
    stroke(k, path('M96,74 L226,46'), 1.6);
    // A hand, with an objection.
    stroke(k, path('M178,112 L184,82'), 13);
    stroke(k, path('M184,84 L176,40'), 12); stroke(k, path('M177,46 L164,22 M176,44 L173,16 M178,44 L184,17 M180,47 L195,25 M176,54 L160,42'), 5);
    for (const x of [92, 150, 208]) { solid(k, circle(x, 146, 6), undefined, 0, 2); }
    stroke(k, path('M78,46 L70,32 M96,40 L92,24 M58,56 L46,46'), 2.6);
  },
  lifebelt: (k) => {
    const { c } = k;
    // The ship's side, and the gap in it.
    solid(k, path('M-60,-20 L78,-20 L78,66 L-60,66 Z'), [-60, -20, 138, 86], 0);
    solid(k, poly([[-60, 54], [92, 54], [92, 68], [-60, 68]]), [-60, 54, 152, 14], 0.5);
    stroke(k, path('M0,54 L0,18 M28,54 L28,18 M56,54 L56,18 M-60,20 L64,20'), 3);
    // Sea.
    for (let i = 0; i < 8; i++) {
      const y = 122 + i * 13 + i * i * 0.6, w = new Path2D();
      w.moveTo(-160, y);
      for (let x = -160; x < 480; x += 26) w.quadraticCurveTo(x + 13, y - 8 - i * 0.8, x + 26, y);
      stroke(k, w, 1 + i * 0.22);
    }
    // What can be seen of the cousin.
    c.save(); c.beginPath(); c.rect(-100, -100, 600, 230); c.clip();
    stroke(k, path('M128,140 L122,84 M146,140 L158,92'), 11);
    stroke(k, path('M122,84 L110,80 M158,92 L170,84'), 8);
    c.restore();
    stroke(k, path('M104,130 C116,122 126,128 136,126 C146,122 158,128 172,130 M98,120 L90,106 M178,120 L190,104 M136,72 L136,58'), 2);
    // Lifebelt, thrown.
    const ring = new Path2D(); ring.arc(222, 88, 33, 0, Math.PI * 2); ring.arc(222, 88, 16, 0, Math.PI * 2, true);
    solid(k, ring, [189, 55, 66, 66], 0.6);
    c.save(); c.clip(ring);
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + 0.5; c.strokeStyle = k.ink; c.lineWidth = 10; c.beginPath(); c.moveTo(222 + Math.cos(a) * 12, 88 + Math.sin(a) * 12); c.lineTo(222 + Math.cos(a) * 36, 88 + Math.sin(a) * 36); c.stroke(); }
    c.restore();
    stroke(k, ring, 2);
    stroke(k, path('M194,72 C160,40 120,40 92,46'), 1.6);
  },
  stairs: (k) => {
    k.c.translate(26, 36); k.c.scale(0.86, 0.86);
    const steps: Pt[] = [[-200, 34]];
    for (let i = 0; i < 9; i++) { const x = 40 + i * 26, y = 34 + i * 18; steps.push([x, y], [x, y + 18]); }
    steps.push([600, 196], [600, 420], [-200, 420]);
    solid(k, poly(steps), [-200, 34, 800, 390], 0);
    const rail = new Path2D();
    for (let i = 0; i < 9; i++) { rail.moveTo(27 + i * 26, 34 + i * 18); rail.lineTo(27 + i * 26, -8 + i * 18); }
    stroke(k, rail, 1.6);
    stroke(k, path('M6,-22 L262,155'), 4.5);
    cousin(k, 14, -14, 0.9, { arms: [80, 62], legs: [6, -12] });
    cousin(k, 116, 36, 0.9, { rot: 118, arms: [150, 60], legs: [40, -30] });
    cousin(k, 196, 92, 0.9, { rot: 236, arms: [120, 200], legs: [50, -40] });
    stroke(k, path('M62,-8 C84,-14 98,-4 106,8 M150,32 C170,34 184,48 190,64 M224,112 C240,120 250,134 254,150'), 1.7);
    burst(k, 262, 176, 10, 26, 12, 1.8);
  },
  cat: (k) => {
    // A shelf, with one thing on it, for now.
    solid(k, poly([[206, 128], [320, 128], [320, 142], [206, 142]]), [206, 128, 114, 14], 0);
    k.c.save(); k.c.translate(181, 41); k.c.scale(0.5, 0.5); k.c.rotate(0.1); HEIRLOOM.vase(k); k.c.restore();
    stroke(k, path('M-70,62 L14,70 M-90,84 L4,88 M-70,106 L20,106 M-40,126 L34,122 M-30,48 L36,54'), 1.8);
    // Mittens, at full stretch.
    ink(k, path('M44,96 C54,72 96,66 132,70 C148,72 160,70 170,74 C184,78 184,92 172,97 C150,106 120,108 96,108 C72,110 50,110 44,96 Z'));
    ink(k, path('M160,82 C160,60 184,56 197,66 C206,73 206,88 196,94 C182,100 162,98 160,82 Z'));
    ink(k, path('M166,66 L166,46 L180,60 Z')); ink(k, path('M184,60 L196,44 L199,68 Z'));
    stroke(k, path('M150,94 L188,112 M164,92 L206,106'), 8);
    stroke(k, path('M66,100 L26,122 M78,104 L44,132'), 9);
    stroke(k, path('M48,90 C22,82 18,54 32,40'), 7);
    for (const p of [[188, 112], [206, 106]] as const) stroke(k, path(`M${p[0]},${p[1]} l7,-1 M${p[0]},${p[1]} l6,4`), 2);
    const eye = circle(188, 75, 4.6); k.c.fillStyle = k.paper; k.c.fill(eye); ink(k, circle(189.5, 75, 1.8));
    stroke(k, path('M194,86 L200,88 M191,90 L196,93'), 1.6, k.paper);
    stroke(k, path('M202,80 L220,76 M202,84 L220,86'), 1);
  },
  tannoy: (k) => {
    k.c.translate(-10, 8); k.c.scale(0.92, 0.92);
    solid(k, poly([[28, 40], [54, 40], [54, 160], [28, 160]]), [28, 40, 26, 120], 0.4);
    stroke(k, path('M54,100 L84,100'), 9);
    solid(k, path('M84,84 L108,84 C140,80 172,54 196,24 C214,62 214,138 196,176 C172,146 140,120 108,116 L84,116 Z'), [84, 24, 130, 152], 0.25);
    solid(k, circle(196, 100, 19, 77), [177, 23, 38, 154], 0.3);
    ink(k, circle(194, 100, 8, 26));
    const arcs = new Path2D();
    for (let i = 0; i < 4; i++) { const r = 34 + i * 20; arcs.moveTo(212 + r * Math.cos(-0.62), 100 + r * Math.sin(-0.62)); arcs.arc(212, 100, r, -0.62, 0.62); }
    stroke(k, arcs, 3);
  },
  tears: (k) => {
    burst(k, 150, 84, 88, 118, 32, 1.1);
    const mask = path('M84,30 C120,44 180,44 216,30 C226,92 204,152 150,176 C96,152 74,92 84,30 Z');
    solid(k, mask, [74, 30, 152, 146], 0.62);
    ink(k, path('M104,84 C112,68 132,74 136,88 C126,82 114,82 104,92 Z')); ink(k, path('M196,84 C188,68 168,74 164,88 C174,82 186,82 196,92 Z'));
    ink(k, path('M118,142 C126,112 174,112 182,142 C166,126 134,126 118,142 Z'));
    stroke(k, path('M100,66 C108,54 126,54 136,64 M200,66 C192,54 174,54 164,64 M150,86 C146,100 144,104 150,108'), 2);
    for (const [x, y, s] of [[114, 104, 1], [188, 112, 1.2], [104, 140, 1.3], [200, 152, 1.5], [92, 178, 1.5]] as const) {
      solid(k, path(`M${x},${y - 9 * s} C${x + 8 * s},${y + 2 * s} ${x + 5 * s},${y + 9 * s} ${x},${y + 9 * s} C${x - 5 * s},${y + 9 * s} ${x - 8 * s},${y + 2 * s} ${x},${y - 9 * s} Z`), undefined, 0, 1.8);
    }
    stroke(k, path('M84,30 C60,24 46,40 34,26 M216,30 C240,24 254,40 266,26'), 3);
  },
  footprints: (k) => {
    const { c } = k;
    solid(k, poly([[-200, 60], [500, 60], [500, 400], [-200, 400]]), undefined, 0, 1.6);
    c.save(); c.beginPath(); c.rect(-200, -200, 700, 260); c.clip(); lines(k, -200, -200, 700, 260, 90, 9, 0.8); c.restore();
    const boards = new Path2D(); for (let i = -14; i < 16; i++) { boards.moveTo(150 + i * 20, 60); boards.lineTo(150 + i * 62, 220); }
    stroke(k, boards, 0.8);
    // The urn on its side, and what was in it.
    ink(k, path('M44,112 C58,96 92,100 104,110 C120,112 124,124 108,128 C80,136 50,132 40,124 C34,120 38,114 44,112 Z'));
    c.save(); c.translate(-28, 176); c.rotate(-1.5); c.scale(0.62, 0.62); HEIRLOOM.urn(k); c.restore();
    const print = (x: number, y: number, s: number, a: number, side: number): void => {
      c.save(); c.translate(x, y); c.rotate(a); c.scale(s * side, s * 0.8);
      ink(k, path('M-6,-16 C-10,-30 10,-32 8,-14 C7,-6 5,-2 5,2 L-4,2 C-4,-4 -4,-8 -6,-16 Z')); ink(k, path('M-4,6 L5,6 C6,16 -4,17 -4,6 Z'));
      c.restore();
    };
    ([[112, 142, 0.72, 1.2, 1], [142, 128, 0.72, 1.25, -1], [166, 150, 0.8, 1.2, 1], [196, 132, 0.78, 1.0, -1], [218, 152, 0.86, 0.9, 1], [238, 118, 0.72, 0.7, -1], [262, 128, 0.72, 0.6, 1], [262, 94, 0.6, 0.4, -1], [280, 98, 0.6, 0.35, 1]] as const).forEach(([x, y, s, a, d]) => print(x, y, s, a, d));
  },
  scissors: (k) => {
    k.c.translate(5, 4); k.c.scale(0.96, 0.96);
    solid(k, path('M112,16 L274,16 C286,16 286,34 274,34 L274,168 C274,182 286,184 286,172 L286,166 L128,166 C112,166 112,150 112,150 Z'), [112, 16, 174, 166], 0.9);
    const text = new Path2D(); for (let i = 0; i < 9; i++) { text.moveTo(134, 48 + i * 12); text.lineTo(250 - (i % 3) * 14, 48 + i * 12); }
    stroke(k, text, 1.5);
    stroke(k, path('M112,88 L196,96'), 9, k.paper);
    stroke(k, path('M112,86 L200,94 M112,92 L200,97'), 1.4);
    solid(k, path('M66,84 L196,62 C206,66 204,76 196,80 L70,100 Z'), [66, 62, 140, 38], 0.1);
    solid(k, path('M66,102 L198,122 C206,118 204,108 196,104 L70,86 Z'), [66, 86, 140, 38], 0.5);
    const handle = (y: number): void => { const h = new Path2D(); h.ellipse(36, y, 30, 21, y < 93 ? 0.4 : -0.4, 0, Math.PI * 2); stroke(k, h, 10); stroke(k, h, 4.6, k.paper); };
    handle(64); handle(124);
    ink(k, circle(82, 93, 5.5));
  },
  exhibit: (k) => {
    const { c } = k;
    burst(k, 158, 104, 96, 128, 30, 1.1);
    stroke(k, path('M44,8 C40,40 86,32 82,66'), 2.4);
    c.save(); c.translate(158, 108); c.rotate(0.12);
    solid(k, poly([[-88, -30], [-62, -52], [96, -52], [96, 52], [-62, 52], [-88, 30]]), [-88, -52, 184, 104], 0.9);
    solid(k, circle(-68, 0, 7), undefined, 0, 2.4);
    c.fillStyle = k.ink; c.textAlign = 'center';
    c.font = "700 24px Georgia, 'Times New Roman', serif"; c.fillText('EXHIBIT', 18, -16);
    c.font = "700 58px Georgia, 'Times New Roman', serif"; c.fillText('A', 18, 36);
    c.textAlign = 'left';
    stroke(k, path('M-44,-42 L88,-42 M-44,43 L88,43'), 1.2);
    c.restore();
    // Somebody's hand, being helpful.
    solid(k, path('M-60,150 L18,140 C34,134 52,130 62,126 C74,122 78,132 68,137 L56,143 C70,142 78,146 74,152 C78,156 74,162 68,162 C68,168 62,172 54,172 L20,176 L-60,190 Z'), [-60, 122, 138, 68], 0.1);
    solid(k, poly([[-60, 140], [-8, 134], [-2, 184], [-60, 194]]), [-60, 134, 58, 60], 0);
  },
  nana: (k) => {
    solid(k, path('M54,-60 C24,20 30,110 40,220 L262,220 C272,110 276,20 246,-60 Z'), [30, -60, 246, 280], 0);
    solid(k, path('M72,-60 C50,20 54,110 60,220 L240,220 C246,110 250,20 228,-60 Z'), [50, -60, 200, 280], 0.8);
    for (const [x, y] of [[92, 14], [208, 14], [82, 78], [220, 78], [150, -14]] as const) ink(k, circle(x, y, 3));
    nanaHead(k, 146, 98, 1.05);
    // Ear trumpet, for appearances.
    solid(k, path('M126,96 L76,60 C62,58 52,42 58,30 C40,44 38,82 56,96 C60,84 66,78 74,76 L122,104 Z'), [38, 30, 90, 74], 0.1);
  },
  eye: (k) => {
    const { c } = k;
    burst(k, 150, 100, 104, 142, 40, 1.2);
    const rim = circle(150, 100, 92); solid(k, rim, [58, 8, 184, 184], 0.7, 7);
    stroke(k, path('M242,96 L360,84 M58,100 L-40,96'), 7);
    c.save(); c.clip(rim);
    const eye = path('M72,104 C100,56 200,56 228,104 C200,146 100,146 72,104 Z');
    solid(k, eye, [72, 60, 156, 84], 0.9, 3);
    c.clip(eye);
    solid(k, circle(158, 100, 33), [125, 67, 66, 66], 0, 3);
    ink(k, circle(158, 100, 16));
    c.fillStyle = k.paper; c.fill(circle(166, 91, 6));
    c.restore();
    stroke(k, path('M70,92 C104,44 196,44 230,92 M88,72 L76,58 M112,56 L104,40 M140,49 L137,32 M168,49 L171,32 M192,56 L200,42 M214,70 L226,58 M84,132 C112,166 188,166 216,132 M96,150 C124,176 176,176 204,150'), 2.4);
  },
  crown: (k) => {
    burst(k, 150, 86, 74, 136, 44, 1.4, Math.PI, Math.PI * 2);
    solid(k, path('M50,152 C70,138 230,138 250,152 C262,166 258,184 244,186 C210,194 90,194 56,186 C42,184 38,166 50,152 Z'), [40, 140, 220, 52], 0.35);
    stroke(k, path('M44,188 L30,200 M44,188 L34,184 M256,188 L270,200 M256,188 L268,184'), 3);
    solid(k, path('M84,144 L70,62 L108,96 L128,42 L150,90 L172,42 L192,96 L230,62 L216,144 C190,154 110,154 84,144 Z'), [70, 42, 160, 110], 0.6);
    solid(k, path('M84,144 L81,126 C112,136 188,136 219,126 L216,144 C190,154 110,154 84,144 Z'), [81, 126, 138, 28], 0);
    for (const [x, y] of [[70, 57], [128, 36], [172, 36], [230, 57]] as const) solid(k, circle(x, y, 7), [x - 7, y - 7, 14, 14], 0.5);
    for (const x of [110, 150, 190]) solid(k, circle(x, 141 - Math.abs(150 - x) * 0.05, 5.5), undefined, 0, 2);
  },
  saw: (k) => {
    ground(k, 176);
    // A desirable family home, in two lots.
    solid(k, poly([[52, 74], [138, 74], [138, 178], [52, 178]]), [52, 74, 86, 104], 0.75);
    solid(k, poly([[164, 80], [250, 80], [250, 178], [164, 178]]), [164, 80, 86, 98], 0.4);
    solid(k, poly([[40, 76], [96, 26], [140, 26], [140, 76]]), [40, 26, 100, 50], 0);
    solid(k, poly([[162, 82], [162, 30], [206, 32], [262, 82]]), [162, 30, 100, 52], 0);
    for (const [x, y] of [[66, 92], [102, 92], [66, 134], [184, 98], [218, 98], [218, 138]] as const) { ink(k, poly([[x, y], [x + 20, y], [x + 20, y + 26], [x, y + 26]])); stroke(k, path(`M${x + 10},${y} l0,26 M${x},${y + 13} l20,0`), 1.6, k.paper); }
    ink(k, poly([[106, 140], [130, 140], [130, 178], [106, 178]])); ink(k, poly([[172, 144], [190, 144], [190, 178], [172, 178]]));
    solid(k, poly([[60, 34], [76, 34], [76, 54], [60, 54]]), [60, 34, 16, 20], 0);
    k.c.save(); k.c.translate(151, 60); k.c.rotate(1.38);
    const blade: Pt[] = [[-96, -11], [70, -20], [70, 14]];
    for (let x = 64; x > -96; x -= 8) blade.push([x + 4, 14], [x, 20], [x - 4, 14]);
    solid(k, poly(blade), [-100, -20, 172, 42], 0.2);
    solid(k, path('M-96,-22 C-120,-26 -136,-10 -134,6 C-132,22 -112,28 -94,20 Z'), [-136, -26, 44, 52], 0);
    ink(k, circle(-114, 0, 8, 10));
    k.c.restore();
  },
  secret: (k) => {
    k.c.save(); k.c.beginPath(); k.c.rect(-200, -200, 700, 600); k.c.clip(); lines(k, -200, -200, 700, 600, 90, 6, 0.7); k.c.restore();
    nanaHead(k, 92, 106, 1.12);
    // Finger to the lips.
    stroke(k, path('M150,176 L143,122'), 15); stroke(k, path('M150,176 L143,122'), 10.5, k.paper); stroke(k, path('M140,128 L147,127'), 1.4);
    solid(k, path('M130,150 C126,176 134,200 150,210 L190,210 C186,184 176,160 164,150 C152,142 134,140 130,150 Z'), [126, 144, 64, 66], 0.4);
    // The next favourite, all ears.
    k.c.save(); k.c.translate(240, 118); k.c.scale(-2.5, 2.5);
    ink(k, path('M-13,-14 C-14,-30 12,-31 12,-16 C12,-13 11,-12 12,-10 L15.5,-5.5 L12.5,-4 C13,-1 13,3 9,4 L5,5 L6,12 L-9,12 L-9,2 C-12,-3 -13,-8 -13,-14 Z'));
    ink(k, path('M-30,64 C-30,20 -14,10 -2,10 C10,10 22,18 24,64 Z'));
    ink(k, path('M-14,-12 C-18,-32 8,-38 14,-24 C8,-26 2,-24 -4,-18 Z'));
    // An ear, open.
    stroke(k, path('M-5,-13 C-8,-16 -1,-18 -1,-12 C-1,-9 -4,-9 -4,-6'), 1, k.paper);
    k.c.restore();
  },
  push: (k) => {
    ground(k, 170);
    cousin(k, 96, 116, 1.25, { arms: [92, 84], legs: [26, -30] });
    cousin(k, 208, 108, 1.25, { rot: 34, arms: [150, 120], legs: [-6, -36] });
    stroke(k, path('M140,70 L156,64 M142,84 L160,82 M140,98 L156,102 M236,36 C252,44 262,58 266,74 M222,28 C244,30 262,42 274,58'), 2.4);
    // The other half of the message.
    solid(k, path('M70,50 C50,34 48,14 60,10 C68,8 72,16 72,20 C74,14 82,8 90,14 C98,22 88,40 70,50 Z'), [48, 8, 48, 42], 0.5);
    solid(k, circle(80, 60, 2.6), undefined, 0, 1.6);
  },
  dumbwaiter: (k) => {
    ground(k, 178);
    // The cabinet in the wall: counter, cornice, its panels.
    solid(k, path('M150,26 L262,26 L262,178 L150,178 Z'), [150, 26, 112, 152], 0.86);
    solid(k, path('M142,14 L270,14 L264,28 L148,28 Z'), [142, 14, 128, 14], 0.7);
    solid(k, path('M144,122 L268,122 L268,131 L144,131 Z'), [144, 122, 124, 9], 0.6);
    for (const x of [158, 209]) solid(k, path(`M${x},140 L${x + 44},140 L${x + 44},170 L${x},170 Z`), [x, 140, 44, 30], 0.5, 1.4);
    // The plate over it.
    solid(k, path('M168,33 L244,33 L244,49 L168,49 Z'), undefined, 0, 1.4);
    k.c.fillStyle = k.ink; k.c.font = 'bold 10px Georgia, "Times New Roman", serif'; k.c.textAlign = 'center'; k.c.textBaseline = 'middle';
    k.c.fillText('ONE HAM', 206, 41.5);
    // The hatch, the top door on its way down, and most of a cousin.
    ink(k, path('M162,55 L250,55 L250,122 L162,122 Z'));
    solid(k, path('M165,55 L247,55 L247,71 L165,71 Z'), [165, 55, 82, 16], 0.3, 1.4);
    stroke(k, path('M196,66 L216,66'), 2.6);
    cousin(k, 180, 98, 1.3, { rot: 84, arms: [150, 170], legs: [30, -26] });
    // Gravy, already.
    ink(k, path('M172,122 L236,122 C236,127 232,126 231,132 C230,139 226,139 225,132 C224,126 214,126 213,136 C212,150 206,150 205,136 C204,127 192,126 190,131 C189,136 185,136 184,131 C183,126 172,127 172,122 Z'));
    // The relative responsible.
    cousin(k, 66, 118, 1.3, { rot: 14, arms: [96, 76], legs: [-2, -44] });
    stroke(k, path('M96,146 L110,142 M98,158 L112,158'), 2.2);
    // The bell on its spring, and the rope over its pulley.
    stroke(k, path('M150,38 C136,28 126,38 132,44 C137,48 143,41 137,38 C130,35 120,36 116,44'), 2);
    k.c.save(); k.c.translate(115, 45); k.c.rotate(0.35);
    solid(k, path('M-3,0 L3,0 C5,8 7,12 11,17 L-11,17 C-7,12 -5,8 -3,0 Z'), [-11, 0, 22, 17], 0.55, 1.6);
    ink(k, circle(0, 19, 2.6));
    k.c.restore();
    burst(k, 112, 55, 17, 25, 9, 1.6, 1.3, 4.4);
    stroke(k, path('M272,42 L272,166 M292,42 L292,166'), 2.6);
    stroke(k, path('M272,46 L272,164 M292,46 L292,164'), 1, k.paper);
    solid(k, circle(282, 42, 12), [270, 30, 24, 24], 0.5); solid(k, circle(282, 42, 3), undefined, 0, 1.6);
    stroke(k, path('M282,30 L282,14'), 2.4);
  },
  sleeper: (k) => {
    ground(k, 176);
    solid(k, path('M40,176 L40,96 C40,66 66,64 74,88 L78,130 L222,130 L226,88 C234,64 260,66 260,96 L260,176 Z'), [40, 66, 220, 110], 0.3);
    solid(k, path('M74,128 C74,58 226,58 226,128 Z'), [74, 76, 152, 52], 0.55);
    k.c.save(); k.c.translate(0, -2);
    stroke(k, path('M96,132 C120,120 170,120 202,134'), 24);
    stroke(k, path('M202,134 L246,128 M200,140 L240,146'), 10); stroke(k, path('M246,128 L250,112 M240,146 L246,132'), 8);
    stroke(k, path('M124,128 L112,166'), 8);
    ink(k, circle(84, 112, 16)); ink(k, path('M72,100 L54,72 C66,72 88,84 98,102 Z')); solid(k, circle(53, 70, 5), undefined, 0, 1.8);
    k.c.restore();
    k.c.fillStyle = k.ink;
    for (const [x, y, s] of [[104, 72, 22], [130, 48, 30], [166, 20, 40]] as const) { k.c.font = `italic 700 ${s}px Georgia, 'Times New Roman', serif`; k.c.fillText('Z', x, y); }
  },
};

/** Draw a cut to fill a box: a ruled sky to the edges, the picture as large as it goes, a border round it. */
export function drawWoodcut(c: C, cut: Woodcut, x: number, y: number, w: number, h: number, inkColour: string, paper: string): void {
  const k: Pen = { c, ink: inkColour, paper };
  c.save();
  c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = paper; c.fillRect(x, y, w, h);
  // Sky: ruled lines, closer together towards the top.
  c.strokeStyle = inkColour;
  for (let t = 0, yy = y; yy < y + h; t++) { c.lineWidth = Math.max(0.35, 0.95 - ((yy - y) / h) * 0.7); c.beginPath(); c.moveTo(x, yy); c.lineTo(x + w, yy); c.stroke(); yy += 3 + t * 0.07; }
  const s = Math.min(w / 306, h / 206);
  c.translate(x + w / 2, y + h / 2);
  c.scale(s, s);
  c.translate(-150, -100);
  CUTS[cut](k);
  c.restore();
  c.strokeStyle = inkColour; c.lineWidth = 1.6; c.strokeRect(x, y, w, h);
}
