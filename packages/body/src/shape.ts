import { SHAPES } from "./frame.ts";
import { clamp } from "./math.ts";
import type { Person } from "./types.ts";

export type ShapeName = (typeof SHAPES)[number];
export type Shape = Partial<Record<ShapeName, number>>;

const up = (x: number) => Math.max(0, (x - 0.5) * 2);
const down = (x: number) => Math.max(0, (0.5 - x) * 2);

/** How much of each shape change this person has. Height is left out: `rest.ts` finds it, because every other change moves it a little. */
export function shapeOf(p: Person): Shape {
  const b = clamp(p.build, 0, 1), m = clamp(p.muscle, 0, 1), c = (clamp(p.curves, 0, 1) - 0.5) * 2, sex = p.shape;
  const s: Shape = { man: sex === "man" ? 1 : 0 };
  s[`${sex}_heavy`] = up(b); s[`${sex}_slim`] = down(b);
  s[`${sex}_strong`] = up(m); s[`${sex}_soft`] = down(m);
  s[`${sex}_big`] = up(b) * up(m);
  if (sex === "woman") { s.bust = c * 0.35; s.hips = c * 0.6; s.waist = -c * 0.35; }
  else { s.hips = c * 0.35; s.waist = c * 0.3; }
  return s;
}
