import { SIDES, tag } from "./bones.ts";
import { add, clamp, dot, far, mix, scale, sub, turned, undo, type Vec } from "./math.ts";
import { restOf, type Mark, type Rest } from "./rest.ts";
import { SKIN_BONES, onSkin, type Move } from "./skin.ts";
import type { Skeleton } from "./types.ts";

/** The body as simple shapes: limbs are round rods, the trunk is a stack of ovals, the head is a ball. Enough to feel what is inside what. */
export interface Rod { name: string; from: string; to: string; radius: number }
export interface Oval { bone: string; /** Middle, from the bone, standing. */ middle: Vec; wide: number; deep: number; tall: number }
export interface Volume { rods: Rod[]; trunk: Oval[]; head: { middle: Vec; radius: number } }

const RODS = [["upperarm", "lowerarm"], ["lowerarm", "hand"], ["hand", "middle_03"], ["thigh", "calf"], ["calf", "foot"], ["foot", "ball"]] as const;
const known = new WeakMap<Rest, Volume>();
const middle = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0.03;

export function volumeOf(rest: Rest): Volume {
  let v = known.get(rest);
  if (v) return v;
  const main = rest.marks.map((m) => SKIN_BONES[m.on[m.by.indexOf(Math.max(...m.by))]]);
  // Measured on both sides together, so they always weigh the same.
  const round = RODS.map(([from, to]) => middle(SIDES.flatMap((side) => {
    const s = tag(side), a = rest.joints[`${from}_${s}`], b = rest.joints[`${to}_${s}`], out: number[] = [];
    rest.marks.forEach((m, i) => {
      if (!main[i].endsWith(`_${s}`) || /clavicle/.test(main[i])) return;
      const t = dot(sub(m.at, a), sub(b, a)) / far(a, b) ** 2, d = far(m.at, mix(a, b, t));
      if (t > 0.15 && t < 0.85 && d < 0.14) out.push(d);
    });
    return out;
  })));
  const rods = SIDES.flatMap((side) => RODS.map(([from, to], i): Rod => { const s = tag(side); return { name: `${from}_${s}`, from: `${from}_${s}`, to: `${to}_${s}`, radius: round[i] }; }));
  const levels = ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01"].map((b) => rest.joints[b]), trunk = ["pelvis", "spine_01", "spine_02", "spine_03"].map((bone, i): Oval => {
    const low = levels[i][1] - (i ? 0 : 0.09), high = i === 3 ? rest.joints.upperarm_l[1] : levels[i + 1][1];
    const ring = rest.marks.filter((m, k) => /^(pelvis|spine|clavicle|hip|leg_top|shoulder)/.test(main[k]) && m.at[1] > low - 0.03 && m.at[1] < high + 0.03).map((m) => m.at);
    const xs = ring.map((p) => Math.abs(p[0])), zs = ring.map((p) => p[2]), front = Math.max(...zs), back = Math.min(...zs);
    return { bone, middle: sub([0, (low + high) / 2, (front + back) / 2], rest.joints[bone]), wide: Math.max(...xs), deep: (front - back) / 2, tall: high - low };
  });
  const skull = rest.marks.filter((m) => m.part === "head").map((m) => m.at), centre: Vec = [0, (rest.joints.head[1] + Math.max(...skull.map((p) => p[1]))) / 2, (Math.max(...skull.map((p) => p[2])) + Math.min(...skull.map((p) => p[2]))) / 2];
  v = { rods, trunk, head: { middle: sub(centre, rest.joints.head), radius: middle(skull.map((p) => far(p, centre))) } };
  known.set(rest, v);
  return v;
}

/** How deep a point is inside the trunk, in metres. Below 0 it is outside. */
export function inTrunk(v: Volume, b: Skeleton, p: Vec): number {
  return Math.max(...v.trunk.map((o) => {
    const at = sub(turned(undo(b[o.bone].turn), sub(p, b[o.bone].at)), o.middle);
    if (Math.abs(at[1]) > o.tall / 2) return -1;
    return (1 - Math.hypot(at[0] / o.wide, at[2] / o.deep)) * Math.min(o.wide, o.deep);
  }));
}
export const inHead = (v: Volume, b: Skeleton, p: Vec) => v.head.radius - far(p, add(b.head.at, turned(b.head.turn, v.head.middle)));
export function inRod(r: Rod, b: Skeleton, p: Vec): number {
  const a = b[r.from].at, z = b[r.to].at, t = clamp(dot(sub(p, a), sub(z, a)) / far(a, z) ** 2, 0, 1);
  return r.radius - far(p, mix(a, z, t));
}

/**
 * Where the mass is, as shares of the whole, and how far along each limb it sits: de Leva, Journal of Biomechanics, 1996.
 * Woman first, then man. A heavier or stronger person's own shape then shifts the shares by how much bigger each part is.
 */
const MASS: Record<string, readonly [share: [number, number], along: [number, number]]> = {
  head: [[6.68, 6.94], [0, 0]], upper: [[15.45, 15.96], [0, 0]], middle: [[14.65, 16.33], [0, 0]], lower: [[12.47, 11.17], [0, 0]],
  upperarm: [[2.55, 2.71], [0.575, 0.577]], lowerarm: [[1.38, 1.62], [0.456, 0.457]], hand: [[0.56, 0.61], [0.5, 0.5]],
  thigh: [[14.78, 14.16], [0.361, 0.41]], calf: [[4.81, 4.33], [0.442, 0.446]], foot: [[1.29, 1.37], [0.3, 0.3]],
};
const TRUNK: Record<string, string> = { pelvis: "lower", spine_01: "middle", spine_02: "middle", spine_03: "upper" };

const weighed = new WeakMap<Rest, { points: Mark[]; share: number[] }>();
/** The body's weight as seventeen heavy points, each fixed to its bone. */
export function massOf(rest: Rest): { points: Mark[]; share: number[] } {
  const had = weighed.get(rest);
  if (had) return had;
  const p = rest.person, i = p.shape === "man" ? 1 : 0, normal = i ? 173 : 160, tall = p.height_cm / normal;
  const now = volumeOf(rest), plain = volumeOf(restOf({ ...p, height_cm: normal, build: 0.5, muscle: 0.5, curves: 0.5 })), points: Mark[] = [], share: number[] = [];
  const put = (bone: string, at: Vec, m: number) => { points.push({ part: "weight", on: [SKIN_BONES.indexOf(bone)], by: [1], at }); share.push(m); };
  now.rods.forEach((r, k) => { const [m, along] = MASS[r.name.slice(0, -2)]; put(r.from, mix(rest.joints[r.from], rest.joints[r.to], along[i]), m[i] * (r.radius / plain.rods[k].radius / tall) ** 2); });
  now.trunk.forEach((o, k) => { const was = plain.trunk[k], part = TRUNK[o.bone]; put(o.bone, add(rest.joints[o.bone], o.middle), MASS[part][0][i] * (part === "middle" ? 0.5 : 1) * ((o.wide * o.deep) / (was.wide * was.deep) / tall ** 2)); });
  put("head", add(rest.joints.head, now.head.middle), MASS.head[0][i]);
  const all = share.reduce((a, b) => a + b, 0), out = { points, share: share.map((m) => m / all) };
  weighed.set(rest, out);
  return out;
}
export function weightCentre(rest: Rest, moves: Move[]): Vec {
  const { points, share } = massOf(rest);
  return points.map((p, i) => scale(onSkin(moves, p), share[i])).reduce(add);
}

/** How far a spot on the floor is outside the shape these points make. Below 0 it is inside. */
export function outside(points: [number, number][], p: [number, number]): number {
  const hull = around(points);
  if (hull.length < 3) return Math.min(...points.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1])));
  let worst = -Infinity;
  hull.forEach((a, i) => { const c = hull[(i + 1) % hull.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); worst = Math.max(worst, ((c[1] - a[1]) * (p[0] - a[0]) - (c[0] - a[0]) * (p[1] - a[1])) / l); });
  return worst;
}
/** The outline of a set of points, going round one way. */
function around(points: [number, number][]) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: [number, number][]) => { const out: [number, number][] = []; for (const p of list) { while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], p) <= 1e-12) out.pop(); out.push(p); } return out.slice(0, -1); };
  return [...half(sorted), ...half(sorted.reverse())];
}
