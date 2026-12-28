import { dot, sub, type Vec } from "./math.ts";

/**
 * Clothes are cut from the shells that came with the body. Each edge is a number that is positive inside the garment and
 * falls to 0 at the hem. A cut is measured once on the plain woman and once on the plain man, and then follows every shape.
 */
export type Edge = (at: Vec, arm: number) => number;
export interface Garment { name: string; shell: "tights" | "skirt" | "hair"; edges: (at: Spots) => Edge[]; push: number }

/** Where the garment's landmarks are on this body: joints by name. */
export type Spots = (joint: string) => Vec;
const above = (y: number): Edge => (p) => p[1] - y, below = (y: number): Edge => (p) => y - p[1];
const sleeve = (end: number): Edge => (_, arm) => (arm < 0 ? 1 : (end - arm) * 0.25);
/** Hands hang beside the hips, so trousers must be told to leave them out. */
const offArms: Edge = (_, arm) => (arm < 0 ? 1 : -1);
/** Across the thigh, square to the bone, this share of the way to the knee. */
const thigh = (at: Spots, share: number): Edge => (p) => {
  const s = p[0] > 0 ? "l" : "r", hip = at(`thigh_${s}`), way = sub(at(`calf_${s}`), hip), size = Math.hypot(...way);
  return share * size - dot(sub(p, hip), way) / size;
};
/** A round neck: lower in front than behind. */
const neck = (at: Spots, drop: number): Edge => (p) => at("neck_01")[1] - drop - p[1] - (p[2] - at("neck_01")[2]) * 0.45;

export const GARMENTS = {
  tshirt: { name: "top", shell: "tights", push: 0.009, edges: (at) => [neck(at, 0.005), above(at("thigh_l")[1] + 0.055), sleeve(0.62)] },
  long_top: { name: "top", shell: "tights", push: 0.012, edges: (at) => [neck(at, 0.005), thigh(at, 0.35), sleeve(1.15)] },
  shorts: { name: "bottom", shell: "tights", push: 0.005, edges: (at) => [offArms, below(at("spine_01")[1] - 0.005), thigh(at, 0.6)] },
  leggings: { name: "bottom", shell: "tights", push: 0.0015, edges: (at) => [offArms, below(at("spine_01")[1]), above(at("foot_l")[1] + 0.05)] },
  /** The same clothes with room in them. Their drape is in `drape.ts`. */
  tee: { name: "top", shell: "tights", push: 0, edges: (at) => [neck(at, -0.014), above(at("thigh_l")[1] + 0.004), sleeve(0.7)] },
  loose_shorts: { name: "bottom", shell: "tights", push: 0, edges: (at) => [offArms, below(at("spine_01")[1] - 0.005), thigh(at, 0.74)] },
  tights: { name: "bottom", shell: "tights", push: 0, edges: (at) => [offArms, below(at("spine_01")[1]), above(at("foot_l")[1] + 0.05)] },
} satisfies Record<string, Garment>;

/** How far along an arm a point is, from its bones: 0 at the shoulder, 1 at the elbow, 2 at the wrist, and -1 off the arm. */
export function armward(p: Vec, at: Spots, bones: ArrayLike<number>, shares: ArrayLike<number>, i: number, names: readonly string[]): number {
  let on = 0, side = "l";
  for (let c = 0; c < 4; c++) { const n = names[bones[i * 4 + c]]; if (/^(arm_|upperarm|elbow|lowerarm|forearm|wrist|hand|thumb|index|middle|ring|pinky)/.test(n)) { on += shares[i * 4 + c]; side = n.slice(-1); } }
  if (on < 90) return -1;
  const [a, b, c] = ["upperarm", "lowerarm", "hand"].map((n) => at(`${n}_${side}`)), along = (s: Vec, e: Vec) => dot(sub(p, s), sub(e, s)) / dot(sub(e, s), sub(e, s)), first = along(a, b);
  return first < 1 ? Math.max(0, first) : 1 + Math.max(0, along(b, c));
}
