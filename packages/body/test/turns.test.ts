import { describe, expect, it } from "vitest";
import { measure } from "../src/measure.ts";
import { LIMITS, mustBePossible, pastLimits } from "../src/limits.ts";
import { posed } from "../src/free.ts";
import { DEGREE_KEYS, degreesOf, mirrored, type Pose } from "../src/turns.ts";
import { PEOPLE } from "./people.ts";

const POSES: Pose[] = [
  { root_pitch: 32, hip_bend: 118, hip_out: 15, hip_turn: 12, knee_bend: 112, ankle_up: 26, arm_up: 88, arm_round: 4, elbow_bend: 6 },
  { root_pitch: 125, hip_bend: 95, arm_up: 160, arm_round: 20, wrist_bend: -40, forearm_turn: -30 },
  { hip_bend_l: 90, hip_bend_r: -20, knee_bend_l: 90, knee_bend_r: 95, arm_up: 60, arm_round_l: 90, arm_round_r: -20, arm_turn: 35, forearm_turn: 80, wrist_bend: 50 },
  { root_roll: 80, root_yaw: 20, arm_up_l: 90, arm_round_l: 90, ankle_up: -30, toes_up: 25, elbow_bend: 120 },
];

describe("degrees", () => {
  it.each(POSES)("come back the same when read off the bones %#", (pose) => {
    const asked = degreesOf(pose), read = measure(posed(pose, PEOPLE.average_woman), asked);
    for (const k of DEGREE_KEYS) expect(read[k], k).toBeCloseTo(asked[k], 1);
    expect(Math.max(read.foot_side_l, read.foot_side_r, Math.abs(read.hand_side_l), Math.abs(read.hand_side_r))).toBeLessThan(0.1);
  });
  it("let one side speak for itself", () => {
    const d = degreesOf({ knee_bend: 20, knee_bend_l: 50 });
    expect([d.knee_bend_l, d.knee_bend_r]).toEqual([50, 20]);
  });
  it("mirror into the other side and back", () => {
    const d = degreesOf({ knee_bend_l: 50, back_twist: 10, neck_side: -5, root_pitch: 7 }), m = mirrored(d);
    expect([m.knee_bend_l, m.knee_bend_r, m.back_twist, m.neck_side, m.root_pitch]).toEqual([0, 50, -10, 5, 7]);
    expect(mirrored(m)).toEqual(d);
  });
});

describe("limits", () => {
  it("refuse a pose past them and name the joint", () => {
    expect(() => mustBePossible(degreesOf({ knee_bend_r: 170 }), "bottom")).toThrow("bottom: knee_bend_r is 170 degrees, and it stops at 160");
    expect(() => mustBePossible(degreesOf({ knee_bend: -5 }), "bottom")).toThrow("knee_bend_l");
  });
  it("cover every turn, and hold for zero", () => {
    expect(pastLimits(degreesOf({}))).toEqual([]);
    for (const [k, [low, high]] of Object.entries(LIMITS)) expect(low <= 0 && high > 0, k).toBe(true);
  });
  it("stop an arm behind the body early", () => {
    expect(pastLimits(degreesOf({ arm_up_l: 90, arm_round_l: 170 }))).toEqual([{ key: "arm_up_l", is: 90, limit: 60 }]);
    expect(pastLimits(degreesOf({ arm_up_l: 90, arm_round_l: 90 }))).toEqual([]);
  });
});
