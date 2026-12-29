import type { Skeleton } from "../../packages/body/src/index.ts";
import type { View } from "../../packages/sight/src/index.ts";

/** How thick our drawn body is at each joint, in metres, from one bone to the next. */
const LIMBS: [string, string, number, number][] = [
  ["pelvis", "spine_02", 0.125, 0.12], ["spine_02", "spine_03", 0.12, 0.13], ["spine_03", "neck_01", 0.13, 0.065], ["neck_01", "head", 0.06, 0.06],
  ...["l", "r"].flatMap((s): [string, string, number, number][] => [["pelvis", `thigh_${s}`, 0.11, 0.095], [`thigh_${s}`, `calf_${s}`, 0.09, 0.055], [`calf_${s}`, `foot_${s}`, 0.058, 0.036], [`foot_${s}`, `ball_${s}`, 0.045, 0.032], [`upperarm_${s}`, `spine_03`, 0.06, 0.09], [`upperarm_${s}`, `lowerarm_${s}`, 0.052, 0.04], [`lowerarm_${s}`, `hand_${s}`, 0.04, 0.028], [`hand_${s}`, `middle_02_${s}`, 0.036, 0.022]]),
];
/** Someone as they begin, square by square like our icons: where to stand, drawn over what the camera sees. */
export function outlineOf(b: Skeleton, view: View, high = 40): string[] {
  const flat = (at: readonly number[]): [number, number] => (view === "side" ? [at[2], at[1]] : [at[0], at[1]]), head = flat(b.head.at), balls: [number, number, number][] = [[head[0] + (view === "side" ? 0.02 : 0), head[1] + 0.09, 0.105], [head[0] + (view === "side" ? 0.03 : 0), head[1] + 0.03, 0.08]];
  for (const [p, q, r, s] of LIMBS) { const a = flat(b[p].at), z = flat(b[q].at); for (let i = 0; i <= 12; i++) { const t = i / 12; balls.push([a[0] + (z[0] - a[0]) * t, a[1] + (z[1] - a[1]) * t, r + (s - r) * t]); } }
  // On few squares an arm would fall between two of them.
  const step = 1.72 / high; for (const c of balls) c[2] = Math.max(c[2], step * 0.72);
  const x0 = Math.min(...balls.map((c) => c[0] - c[2])), x1 = Math.max(...balls.map((c) => c[0] + c[2])), y0 = Math.min(...balls.map((c) => c[1] - c[2])), y1 = Math.max(...balls.map((c) => c[1] + c[2])),  w = Math.ceil((x1 - x0) / step), h = Math.ceil((y1 - y0) / step);
  return Array.from({ length: h }, (_, row) => Array.from({ length: w }, (_, col) => { const x = x0 + (col + 0.5) * step, y = y1 - (row + 0.5) * step; return balls.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r) ? "#" : "."; }).join(""));
}
