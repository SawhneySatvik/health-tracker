// How far down the first page you are, turned into which scene shows and how far it has come apart.

/** Screens of scrolling from one scene to the next. */
export const APART = 1.5;

const smooth = (a: number, b: number, x: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

/**
 * The pixels follow the scroll with a little weight: slow to start, never faster than `TOP` scenes a second.
 * After a long jump they skip ahead, so nobody watches five scenes go by.
 */
const TOP = 0.62;
export function follow(x: number, want: number, seconds: number, still: boolean): number {
  if (still) return Math.round(want);
  const gap = want - x, size = Math.abs(gap);
  if (size > 1.6) return want - Math.sign(gap);
  const next = x + Math.sign(gap) * Math.min(size, seconds * Math.min(TOP, 0.06 + size * 3));
  return Math.abs(want - next) < 0.0004 ? want : next;
}

/** The two scenes in play and how far between them. Each scene holds still for a while on both sides of its middle. */
export function between(x: number, count: number): { from: number; k: number } {
  const from = Math.min(count - 2, Math.max(0, Math.floor(x))), f = x - from;
  return { from, k: f < 0.1 ? 0 : f > 0.9 ? 1 : (f - 0.1) / 0.8 };
}

/** What a scene's words do: its headline is real only at rest, because in between it is made of pixels. */
export function shown(scene: number, from: number, k: number): { title: boolean; words: number; shift: number } {
  if (scene === from) { const words = 1 - smooth(0, 0.16, k); return { title: k <= 0.01, words, shift: -14 * (1 - words) }; }
  if (scene === from + 1) { const words = smooth(0.86, 1, k); return { title: k >= 0.97, words, shift: 14 * (1 - words) }; }
  return { title: false, words: 0, shift: 0 };
}

/** The scene that is at rest, or -1 while one turns into the next. */
export const atRest = (from: number, k: number) => (k === 0 ? from : k === 1 ? from + 1 : -1);
