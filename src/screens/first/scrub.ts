// How far down the first page you are, turned into which scene shows and how far it has come apart.

/** Screens of scrolling from one scene to the next. */
export const APART = 1.3;
/** A scene is whole for this much of the way on both sides of its middle, and turns into the next one in between. */
const WHOLE = 0.27;
/** How far the words move with the hand while a scene is whole, in px. So the first notch of a wheel already does something. */
const WITH = 46;

const smooth = (a: number, b: number, x: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

/**
 * The picture is where the hand is, a tenth of a second behind at most, so that a wheel's steps don't show.
 * After a long jump it skips ahead, so nobody watches five scenes go by.
 */
export function follow(x: number, want: number, seconds: number, still: boolean): number {
  if (still) return Math.round(want);
  const gap = want - x;
  if (Math.abs(gap) > 1.6) return want - Math.sign(gap);
  const next = x + gap * (1 - Math.exp(-seconds * 16));
  return Math.abs(want - next) < 0.0004 ? want : next;
}

/**
 * Where the picture should be when the hand has stopped. Between two scenes it goes on to the nearer one by itself, because half a scene can't be read.
 * Only the picture does that. The page stays exactly where it was left.
 */
export function wanted(at: number, idle: number): number {
  if (idle < 0.35) return at;
  const near = Math.round(at), off = at - near;
  return Math.abs(off) <= WHOLE ? at : near + Math.sign(off) * WHOLE;
}
/** It goes there in about half a second, more slowly than it follows a hand. */
export const settle = (x: number, want: number, seconds: number) => { const next = x + (want - x) * (1 - Math.exp(-seconds * 7)); return Math.abs(want - next) < 0.0004 ? want : next; };

/** The two scenes in play and how far between them. */
export function between(x: number, count: number): { from: number; k: number } {
  const from = Math.min(count - 2, Math.max(0, Math.floor(x))), f = Math.min(1, Math.max(0, x - from));
  return { from, k: f <= WHOLE ? 0 : f >= 1 - WHOLE ? 1 : (f - WHOLE) / (1 - 2 * WHOLE) };
}

/** What a scene's words do: its headline is real only at rest, because in between it is made of pixels. They move with the hand, and hold still while the pixels fly. */
export function shown(scene: number, from: number, k: number, x: number = from + (k >= 1 ? 1 : 0)): { title: boolean; words: number; shift: number } {
  const f = Math.min(1, Math.max(0, x - from));
  if (scene === from) return { title: k <= 0.01, words: 1 - smooth(0, 0.16, k), shift: -WITH * Math.min(1, f / WHOLE) };
  if (scene === from + 1) return { title: k >= 0.97, words: smooth(0.86, 1, k), shift: WITH * Math.min(1, (1 - f) / WHOLE) };
  return { title: false, words: 0, shift: 0 };
}

/** The scene that is at rest, or -1 while one turns into the next. */
export const atRest = (from: number, k: number) => (k === 0 ? from : k === 1 ? from + 1 : -1);
