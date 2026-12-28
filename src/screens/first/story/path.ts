// Where a hand has scrolled to, for a page with one scene that lasts longer than the others, and the breath in that scene.
import { APART } from "../scrub";

/** Screens of scrolling that the breath has to itself, on top of the way to it and from it. */
export const STAY = 1.8;
export interface Path { count: number; /** The scene that lasts longer, or -1. */ stay: number }

/** How many screens there are to scroll, from the first scene to the last. */
export const screens = ({ count, stay }: Path) => (count - 1) * APART + (stay < 0 ? 0 : STAY);
/** `x` is the scene and how far towards the next one. `q` is how far through the long scene, from 0 to 1. */
export function reach(at: number, path: Path): { x: number; q: number } {
  const last = path.count - 1, begins = path.stay * APART, s = Math.min(screens(path), Math.max(0, at));
  if (path.stay < 0 || s <= begins) return { x: Math.min(last, s / APART), q: 0 };
  return s < begins + STAY ? { x: path.stay, q: (s - begins) / STAY } : { x: Math.min(last, (s - STAY) / APART), q: 1 };
}
/** The screens to scroll until a scene stands. */
export const startOf = (scene: number, path: Path) => scene * APART + (path.stay >= 0 && scene > path.stay ? STAY : 0);

/** One breath, in seconds: in, a short wait, a longer way out, and a rest. */
export const PARTS = [4, 2, 5, 1] as const;
export const BREATH = PARTS.reduce<number>((a, b) => a + b, 0);
const soft = (u: number) => u * u * (3 - 2 * u);
/** Which part of the breath it is, how far through that part, and how full the chest is. */
export function breathAt(seconds: number): { part: number; through: number; full: number } {
  let t = ((seconds % BREATH) + BREATH) % BREATH, part = 0;
  while (part < PARTS.length - 1 && t >= PARTS[part]) t -= PARTS[part++];
  const through = Math.min(1, t / PARTS[part]);
  return { part, through, full: [soft(through), 1, 1 - soft(through), 0][part] };
}
/** The breath goes on with the hand while it scrolls, back as well as forward, and by itself once the hand has rested. So nothing ever jumps. */
export const breatheOn = (t: number, scrolled: number, idle: number, seconds: number) => t + scrolled * BREATH + (scrolled ? 0 : seconds * Math.min(1, Math.max(0, (idle - 0.25) / 0.6)));
