// The ancestors in oils (portraits.webp, painted by scripts/paint-portraits.ts):
// where each one is on the sheet, and the sheet once it has been fetched.
export const PORTRAIT_KEYS = ['ambrose', 'hester', 'cuthbert', 'prudence', 'eric', 'heir', 'youngNana', 'grandpa'] as const;
export const PORTRAIT_W = 512, PORTRAIT_H = 533;
export const PORTRAIT_SHEET: readonly [number, number] = [PORTRAIT_W * 4, PORTRAIT_H * 2];
export const portraitCell = (key: string): [number, number] => { const i = (PORTRAIT_KEYS as readonly string[]).indexOf(key); return [(i % 4) * PORTRAIT_W, Math.floor(i / 4) * PORTRAIT_H]; };

let sheet: HTMLImageElement | null = null;
export async function loadPortraits(): Promise<void> {
  try {
    const im = new Image();
    im.src = new URL('./portraits.webp', import.meta.url).href;
    await im.decode();
    sheet = im;
  } catch (e) { console.warn('[clay] no portraits to load:', e); }
}
/** Hang a sitter's portrait on a canvas; false if there is no painting of them. */
export function drawSitter(g: CanvasRenderingContext2D, key: string, x: number, y: number, w: number, h: number): boolean {
  if (!sheet || !(PORTRAIT_KEYS as readonly string[]).includes(key)) return false;
  const [sx, sy] = portraitCell(key);
  g.drawImage(sheet, sx, sy, PORTRAIT_W, PORTRAIT_H, x, y, w, h);
  return true;
}
