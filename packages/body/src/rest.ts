import { JOINTS, MARKS, SHAPES } from "./frame.ts";
import { BONES, SIDES, tag } from "./bones.ts";
import { cross, fromAxes, rz, scale, sub, unit, type Quat, type Vec } from "./math.ts";
import { shapeOf, type Shape } from "./shape.ts";
import type { Person } from "./types.ts";

export interface Mark { part: string; on: readonly number[]; by: readonly number[]; at: Vec }
/** One person as the data drew them: legs a little apart, arms half raised, elbows bent. */
export interface Rest {
  person: Person; shape: Shape;
  /** Lifts and scales the drawn body so the soles are at 0 and the height is right. */
  lift: number; size: number;
  joints: Record<string, Vec>;
  /** For each bone, the turn from standing with the arms hanging to how the data drew it. */
  bind: Record<string, Quat>;
  marks: Mark[];
}

const near = new WeakMap<Person, Rest>(), known = new Map<string, Rest>();
export function restOf(p: Person): Rest {
  let r = near.get(p);
  if (r) return r;
  const key = [p.shape, p.height_cm, p.build, p.muscle, p.curves].join();
  r = known.get(key) ?? make(p);
  if (known.size > 40) known.clear();
  known.set(key, r); near.set(p, r);
  return r;
}

const at = (row: readonly number[], shape: Shape): Vec => {
  const v: Vec = [row[0], row[1], row[2]];
  SHAPES.forEach((name, i) => { const k = shape[name]; if (k) for (let a = 0; a < 3; a++) v[a] += k * row[3 + i * 3 + a]; });
  return scale(v, 1e-4);
};
/** A joint of the plain woman or man, before any other change. Clothes are cut on these two. */
export const plainJoint = (joint: string, sex: Person["shape"]) => at(JOINTS[joint], { man: sex === "man" ? 1 : 0 });
const SOLE = MARKS.filter((m) => m.part.startsWith("heel") || m.part.startsWith("ball")), CROWN = MARKS.find((m) => m.part === "crown");
function tallness(shape: Shape) {
  const soles = SOLE.map((m) => at(m.row, shape)[1]).sort((a, b) => a - b), floor = soles.slice(0, 4).reduce((a, b) => a + b, 0) / 4;
  return { floor, height: at(CROWN!.row, shape)[1] - floor };
}

function make(p: Person): Rest {
  const shape = shapeOf(p), want = p.height_cm / 100, plain = tallness(shape).height, which = want > plain ? "tall" : "short";
  // Real proportions change with height, but only so far. Past that the whole body is scaled.
  const full = tallness({ ...shape, [which]: 1 }).height;
  shape[which] = Math.min(1, (want - plain) / (full - plain));
  const { floor, height } = tallness(shape), size = want / height;
  const place = (row: readonly number[]): Vec => { const v = at(row, shape); return scale([v[0], v[1] - floor, v[2]], size); };
  const joints = Object.fromEntries(Object.entries(JOINTS).map(([j, row]) => [j, place(row)]));
  return { person: p, shape, lift: -floor, size, joints, bind: bindOf(joints), marks: MARKS.map((m) => ({ part: m.part, on: m.on, by: m.by, at: place(m.row) })) };
}

/** Bones hang down their own -y when standing. `side` is roughly where their x axis points. */
function hanging(down: Vec, side: Vec): Quat {
  const y = scale(unit(down), -1), z = unit(cross(side, y));
  return fromAxes(cross(y, z), y, z);
}

function bindOf(j: Record<string, Vec>): Record<string, Quat> {
  const bind: Record<string, Quat> = Object.fromEntries(BONES.map((b): [string, Quat] => [b, [0, 0, 0, 1]]));
  for (const side of SIDES) {
    const s = tag(side), way = (a: string, b: string) => sub(j[`${b}_${s}`], j[`${a}_${s}`]);
    // With the arms half raised, the data's shoulders sit a little higher than they hang.
    bind[`clavicle_${s}`] = rz(side === "left" ? 7 : -7);
    // The knee is a hinge across the body, square to where the foot points.
    const toe = way("foot", "ball"), ahead = unit([toe[0], 0, toe[2]]), across = cross([0, 1, 0], ahead);
    bind[`thigh_${s}`] = hanging(way("thigh", "calf"), across);
    bind[`calf_${s}`] = hanging(way("calf", "foot"), across);
    bind[`foot_${s}`] = bind[`ball_${s}`] = fromAxes(across, [0, 1, 0], ahead);
    // The data draws the elbow bent, which shows exactly which way its hinge turns.
    const arm = way("upperarm", "lowerarm"), fore = way("lowerarm", "hand"), hinge = unit(cross(fore, arm));
    bind[`upperarm_${s}`] = hanging(arm, hinge);
    bind[`lowerarm_${s}`] = hanging(fore, hinge);
    // The palm is square to the line of the fingers and the line across the knuckles.
    const fingers = way("hand", "middle_01"), knuckles = sub(j[`index_01_${s}`], j[`pinky_01_${s}`]);
    bind[`hand_${s}`] = hanging(fingers, unit(cross(knuckles, fingers)));
    for (const b of BONES) if (/^(thumb|index|middle|ring|pinky)/.test(b) && b.endsWith(s)) bind[b] = bind[`hand_${s}`];
  }
  return bind;
}
