// Small tools for the end-of-match pages: a seeded pen that never uses the
// same line twice on a page, templates filled in one pass (so a player called
// "{o}" stays "{o}"), and counting in words.

/** Values for a template's {slots}. */
export type Slots = Record<string, string | number>;

/** Fill {slots} in one pass: what goes in is never read as a template again. */
export function fill(tpl: string, v: Slots): string {
  return tpl.replace(/\{(\w+)\}/g, (whole, k: string) => (k in v ? String(v[k]) : whole));
}

/** Does this template have everything it asks for? */
export function fits(tpl: string, v: Slots): boolean {
  for (const m of tpl.matchAll(/\{(\w+)\}/g)) if (v[m[1]] === undefined || v[m[1]] === '') return false;
  return true;
}

export class Pen {
  private a: number;
  private used = new Set<string>();

  constructor(seed: number) { this.a = seed >>> 0; }

  /** 0..1 (mulberry32, as everywhere else). */
  roll(): number {
    this.a = (this.a + 0x6d2b79f5) >>> 0;
    let t = this.a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  int(lo: number, hi: number): number { return lo + Math.floor(this.roll() * (hi - lo + 1)); }

  /** One of `xs`. */
  one<T>(xs: readonly T[]): T { return xs[Math.floor(this.roll() * xs.length)]; }

  /** One line not yet used on this page, filled in; only lines whose slots all have something in them. */
  line(tpls: readonly string[], v: Slots = {}): string {
    const ok = tpls.filter((t) => fits(t, v));
    const fresh = ok.filter((t) => !this.used.has(t));
    const pool = fresh.length ? fresh : ok;
    if (!pool.length) return '';
    const t = this.one(pool);
    this.used.add(t);
    return fill(t, v);
  }
}

const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** The day of the week it all happened on: the diary and the newspaper agree. */
export const dayOf = (seed: number): string => DAYS[(seed >>> 3) % 7];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export const count = (n: number): string => COUNT[n] ?? (n > 20 && n < 100 ? `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${COUNT[n % 10]}` : ''}` : String(n));
export const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${count(n)} times`);
export const plural = (n: number, one: string, many = `${one}s`): string => `${count(n)} ${n === 1 ? one : many}`;
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "a, b and c". */
export function list(xs: readonly string[]): string {
  return xs.length <= 1 ? xs[0] ?? '' : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/** A spoken line without its final full stop, for a sentence that goes on after the quote marks. */
export const said = (s: string): string => s.replace(/\.$/, '');
/** The same, but every line ends on some punctuation, for a quote that ends the sentence. */
export const saidFull = (s: string): string => (/[.!?…]$/.test(s) ? s : `${s}.`);

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** A thing with its article ("a phone", "an urn", "a pair of sneakers"), and the words that have to agree with it. */
export function agree(thing: string): { aThing: string; it: string; It: string; was: string; is: string } {
  const many = /s$/.test(thing) && !/ss$/.test(thing);
  return {
    aThing: many ? `a pair of ${thing}` : `${/^[aeiou]/.test(thing) ? 'an' : 'a'} ${thing}`,
    it: many ? 'them' : 'it', It: many ? 'They' : 'It', was: many ? 'were' : 'was', is: many ? 'are' : 'is',
  };
}

/** Fields that are not type to be set: ids, and names (which must match the rest of the game's). */
const AS_IS = new Set(['id', 'name', 'map', 'picture']);
/** The page as a printer would set it: every straight apostrophe curled. */
export function printed<T>(page: T): T {
  const set = (v: unknown, key: string): unknown =>
    typeof v === 'string' ? (AS_IS.has(key) ? v : v.replace(/'/g, '’').replace('J. Pettigrew', 'J.\u00a0Pettigrew'))
      : Array.isArray(v) ? v.map((x) => set(x, key))
        : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, set(x, k)]))
          : v;
  return set(page, '') as T;
}
