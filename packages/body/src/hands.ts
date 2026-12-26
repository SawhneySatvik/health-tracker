import type { Hand } from "@taal/cards";
import { RAD, STILL, about, chain, cross, long, rx, rz, scale, sub, turned, undo, unit, type Quat, type Vec } from "./math.ts";
import type { Rest } from "./rest.ts";

/** `flat` is for a hand that carries weight. Cards never ask for it: the contact does. */
export type Shape = Hand | "flat";
type Bends = readonly [number, number, number];

/**
 * How far each finger bends at its three knuckles, in degrees from dead straight, and how much of its fan it keeps.
 * The thumb's root turns freely, so it is one turn as an axis times degrees, on the left hand, from where the data
 * holds it. Its other two joints only bend. Thumb and grip were found by fitting: tip to first finger for the mudra,
 * over the fingers for the fist, and round a 30 mm bar for the grip.
 */
const SHAPES: Record<Exclude<Shape, "open">, { fingers: Record<string, Bends>; fan: number; thumb?: { root: Vec; bends: readonly [number, number] } }> = {
  flat: { fingers: { index: [0, 0, 0], middle: [0, 0, 0], ring: [0, 0, 0], pinky: [0, 0, 0] }, fan: 1, thumb: { root: [0, -4, 40], bends: [-8, 10] } },
  fist: { fingers: { index: [80, 98, 60], middle: [82, 98, 60], ring: [84, 98, 60], pinky: [86, 96, 60] }, fan: 0, thumb: { root: [-4.5, -31, -4.5], bends: [36, 26] } },
  grip: { fingers: { index: [66, 62, 55], middle: [70, 64, 60], ring: [72, 66, 60], pinky: [76, 66, 55] }, fan: 0.15, thumb: { root: [-15, -32, 9], bends: [18, 34] } },
  mudra: { fingers: { index: [42, 58, 30], middle: [22, 10, 6], ring: [18, 10, 6], pinky: [15, 10, 6] }, fan: 0.6, thumb: { root: [12, -12, -3], bends: [6, -2] } },
};

/** The bar of a dumbbell, seen from the wrist with the hand hanging and the palm in: how deep in the palm, and how far down it. */
export const BAR = { deep: 0.029, down: 0.88, radius: 0.015 } as const;

/** The turn of every finger bone from the one before it, for one hand. */
export function handTurns(rest: Rest, s: "l" | "r", shape: Shape): Record<string, Quat> {
  const out: Record<string, Quat> = {}, k = s === "l" ? 1 : -1, back = undo(rest.bind[`hand_${s}`]), want = shape === "open" ? null : SHAPES[shape];
  const way = (f: string, i: number) => turned(back, sub(rest.joints[i < 3 ? `${f}_0${i + 1}_${s}` : `${f}_03_${s}_end`], rest.joints[`${f}_0${i}_${s}`]));
  for (const f of ["index", "middle", "ring", "pinky"]) {
    let drawn = 0;
    for (const i of [1, 2, 3] as const) {
      const d = way(f, i), total = Math.atan2(-k * d[0], Math.hypot(d[1], d[2])) / RAD, fan = Math.atan2(d[2], -d[1]) / RAD, keep = i === 1 ? want?.fan ?? 1 : 1;
      // A finger bends in its own plane, which the fan has swung away from the hand's.
      out[`${f}_0${i}_${s}`] = want ? chain(rx(-fan * keep), rz(-k * (want.fingers[f][i - 1] - (total - drawn))), rx(fan)) : STILL;
      drawn = total;
    }
  }
  const root = want?.thumb?.root, hinge = unit(cross(way("thumb", 2), way("thumb", 3))), axis: Vec = root ? [root[0], k * root[1], k * root[2]] : [0, 0, 1];
  out[`thumb_01_${s}`] = root ? about(scale(axis, 1 / long(axis)), long(axis) * RAD) : STILL;
  for (const i of [2, 3]) out[`thumb_0${i}_${s}`] = about(hinge, (want?.thumb?.bends[i - 2] ?? 0) * RAD);
  return out;
}
