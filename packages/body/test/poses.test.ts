// Where the joints should be, worked out here with plain school geometry from bone lengths, not with the code being tested.
import { describe, expect, it } from "vitest";
import { posed } from "../src/free.ts";
import { restOf } from "../src/rest.ts";
import type { Pose } from "../src/turns.ts";
import type { Skeleton } from "../src/types.ts";
import { PEOPLE } from "./people.ts";

type P = [number, number, number];
const sin = (d: number) => Math.sin((d * Math.PI) / 180), cos = (d: number) => Math.cos((d * Math.PI) / 180);
const plus = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const gap = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Bone lengths with a ruler, and where hips, collar bones and head sit on a person standing still. */
function ruler(person: (typeof PEOPLE)[keyof typeof PEOPLE]) {
  const j = restOf(person).joints, still = posed({}, person), from = (a: string, b: string): P => [still[a].at[0] - still[b].at[0], still[a].at[1] - still[b].at[1], still[a].at[2] - still[b].at[2]];
  return { thigh: gap(j.thigh_l, j.calf_l), shin: gap(j.calf_l, j.foot_l), upper: gap(j.upperarm_l, j.lowerarm_l), fore: gap(j.lowerarm_l, j.hand_l), collar: from("upperarm_l", "clavicle_l"), from };
}
type Ruler = ReturnType<typeof ruler>;
/** The collar bone goes up by a fifth of the lift past 30 degrees, and up to 12 degrees forward with a forward arm. */
const shoulder = (b: Skeleton, r: Ruler, up: number, forward: number): P => {
  const a = Math.max(0, up - 30) / 5, [x, y, z] = r.collar, x1 = x * cos(a) - y * sin(a), y1 = x * sin(a) + y * cos(a), t = -12 * forward;
  return plus(b.clavicle_l.at, [x1 * cos(t) + z * sin(t), y1, -x1 * sin(t) + z * cos(t)]);
};

const CASES: { name: string; pose: Pose; want: (b: Skeleton, r: Ruler) => Record<string, P> }[] = [
  { name: "standing, arms hanging", pose: {}, want: (b, r) => ({
    calf_l: plus(b.thigh_l.at, [0, -r.thigh, 0]), foot_l: plus(b.thigh_l.at, [0, -r.thigh - r.shin, 0]), hand_l: plus(shoulder(b, r, 0, 0), [0, -r.upper - r.fore, 0]) }) },
  { name: "arms level in front", pose: { arm_up: 90 }, want: (b, r) => ({ hand_l: plus(shoulder(b, r, 90, 1), [0, 0, r.upper + r.fore]) }) },
  { name: "arms level to the sides", pose: { arm_up: 90, arm_round: 90 }, want: (b, r) => ({ hand_l: plus(shoulder(b, r, 90, 0), [r.upper + r.fore, 0, 0]) }) },
  { name: "arms straight overhead", pose: { arm_up: 180 }, want: (b, r) => ({ hand_l: plus(shoulder(b, r, 180, 0), [0, r.upper + r.fore, 0]) }) },
  { name: "elbows at a right angle", pose: { elbow_bend: 90 }, want: (b, r) => ({ lowerarm_l: plus(shoulder(b, r, 0, 0), [0, -r.upper, 0]), hand_l: plus(shoulder(b, r, 0, 0), [0, -r.upper, r.fore]) }) },
  { name: "sitting on a chair", pose: { hip_bend: 90, knee_bend: 90 }, want: (b, r) => ({ calf_l: plus(b.thigh_l.at, [0, 0, r.thigh]), foot_l: plus(b.thigh_l.at, [0, -r.shin, r.thigh]) }) },
  { name: "a squat with level thighs", pose: { root_pitch: 30, hip_bend: 120, knee_bend: 115, ankle_up: 25 }, want: (b, r) => ({
    calf_l: plus(b.thigh_l.at, [0, 0, r.thigh]), foot_l: plus(b.thigh_l.at, [0, -r.shin * cos(25), r.thigh - r.shin * sin(25)]) }) },
  { name: "folded forward from the hips", pose: { root_pitch: 90, hip_bend: 90 }, want: (b, r) => {
    const [x, y, z] = r.from("head", "pelvis"); // what was up now points forward, and what was in front points down
    return { head: plus(b.pelvis.at, [x, -z, y]), calf_l: plus(b.thigh_l.at, [0, -r.thigh, 0]) }; } },
  { name: "one leg out to the side", pose: { hip_out_l: 40 }, want: (b, r) => ({ foot_l: plus(b.thigh_l.at, [(r.thigh + r.shin) * sin(40), -(r.thigh + r.shin) * cos(40), 0]), foot_r: plus(b.thigh_r.at, [0, -r.thigh - r.shin, 0]) }) },
  { name: "a lunge, left leg in front", pose: { hip_bend_l: 90, knee_bend_l: 90, hip_bend_r: -15, knee_bend_r: 75 }, want: (b, r) => ({
    calf_l: plus(b.thigh_l.at, [0, 0, r.thigh]), calf_r: plus(b.thigh_r.at, [0, -r.thigh * cos(15), -r.thigh * sin(15)]),
    foot_r: plus(b.thigh_r.at, [0, -r.thigh * cos(15) - r.shin * cos(90), -r.thigh * sin(15) - r.shin * sin(90)]) }) },
  { name: "lying face up, one knee drawn in", pose: { root_pitch: -90, hip_bend_l: 90, knee_bend_l: 90 }, want: (b, r) => {
    const [x, y, z] = r.from("head", "pelvis"); // up is now behind, the front looks at the sky
    return { head: plus(b.pelvis.at, [x, z, -y]), calf_l: plus(b.thigh_l.at, [0, r.thigh, 0]), foot_l: plus(b.thigh_l.at, [0, r.thigh, r.shin]), foot_r: plus(b.thigh_r.at, [0, 0, r.thigh + r.shin]) }; } },
  { name: "back rounded in three parts, chin down", pose: { low_back_bend: 20, mid_back_bend: 15, chest_bend: 10, neck_bend: 30 }, want: (b, r) => {
    const chain = ["spine_01", "spine_02", "spine_03", "neck_01", "head"]; let at = b.pelvis.at as P;
    [0, 20, 35, 45, 60].forEach((lean, i) => { const [x, y, z] = r.from(chain[i], i ? chain[i - 1] : "pelvis"); at = plus(at, [x, y * cos(lean) - z * sin(lean), z * cos(lean) + y * sin(lean)]); });
    return { head: at }; } },
];

describe.each(Object.entries(PEOPLE))("%s", (_, person) => {
  const r = ruler(person);
  it.each(CASES)("$name", ({ pose, want }) => {
    const b = posed(pose, person);
    for (const [bone, at] of Object.entries(want(b, r))) expect(gap(b[bone].at, at), bone).toBeLessThan(0.01);
  });
  it("is as tall as asked, with both sides alike", () => {
    const j = restOf(person).joints, crown = restOf(person).marks.find((m) => m.part === "crown")!.at;
    expect(crown[1]).toBeCloseTo(person.height_cm / 100, 3);
    for (const b of ["thigh", "calf", "foot", "upperarm", "lowerarm", "hand"]) expect(gap(j[`${b}_l`], [-j[`${b}_r`][0], j[`${b}_r`][1], j[`${b}_r`][2]]), b).toBeLessThan(0.004);
  });
});
