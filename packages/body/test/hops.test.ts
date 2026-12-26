import { Card } from "@taal/cards";
import { describe, expect, it } from "vitest";
import { poseAt } from "../src/pose.ts";
import { LEFT_FOOT, RIGHT_FOOT, made, squat } from "./cards.ts";
import { PEOPLE } from "./people.ts";

const FAR = 0.5, pose = { knee_bend: 40, hip_bend: 40, ankle_up: 18, root_pitch: 18 };
/** From the left foot to the right foot, half a metre to the right, and back. */
const hop = made([{ id: "left", pose, contacts: LEFT_FOOT }, { id: "over", pose, contacts: [], go: -FAR }, { id: "right", pose, contacts: RIGHT_FOOT }, { id: "back", pose, contacts: [], go: FAR }, { id: "left_again", pose, contacts: LEFT_FOOT }]);
const x = (m: string, through: number, person: (typeof PEOPLE)[keyof typeof PEOPLE], side: "both" | "right" = "both", bone = "pelvis") => poseAt(hop, { moment: m, through, side }, person)[bone].at[0];

describe("a jump that goes somewhere", () => {
  for (const [name, person] of Object.entries(PEOPLE)) it(`lands to the side and comes back, ${name}`, () => {
    const begin = x("left", 1, person), there = x("right", 1, person), foot = x("left", 1, person, "both", "foot_l");
    expect(begin - there).toBeGreaterThan(FAR - 0.3);
    expect(x("left_again", 1, person, "both", "foot_l")).toBeCloseTo(foot, 2);
    // Both feet are off the floor at the top.
    expect(Math.min(...["foot_l", "foot_r"].map((b) => poseAt(hop, { moment: "over", through: 1, side: "both" }, person)[b].at[1]))).toBeGreaterThan(0.08);
  });
  it("is at its fastest in the middle, and doesn't stand still in the air", () => {
    const p = Object.values(PEOPLE)[0], speed = (m: string, t: number) => Math.abs(x(m, t + 0.05, p) - x(m, t, p));
    expect(speed("over", 0.94)).toBeGreaterThan(speed("over", 0.4)); expect(speed("right", 0.02)).toBeGreaterThan(speed("right", 0.5));
  });
  it("goes the other way for the other side", () => {
    const p = Object.values(PEOPLE)[0]; expect(x("right", 1, p, "right") - x("left", 1, p, "right")).toBeGreaterThan(FAR - 0.3);
  });
  it("is refused with a foot still on the floor", () => {
    const card = squat(); expect(Card.safeParse(card).success).toBe(true); card.moments[0].go = 0.3; expect(Card.safeParse(card).success).toBe(false);
  });
});
