import { describe, expect, it } from "vitest";
import type { Card } from "@taal/cards";
import { middleOf, underOf } from "../src/contact.ts";
import { far, type Vec } from "../src/math.ts";
import { onTheWay, planOf, poseAt } from "../src/pose.ts";
import { onSkin, skinMoves } from "../src/skin.ts";
import { ALL, LEFT_FOOT, made, squat } from "./cards.ts";
import { PEOPLE } from "./people.ts";

const STEPS = Array.from({ length: 21 }, (_, i) => i / 20);
/** The furthest any part moves along its surface while it is down in this moment and the one before, and the deepest any of it goes in. */
function wander(card: Card, person: (typeof PEOPLE)[keyof typeof PEOPLE]) {
  const plan = planOf(card, person, card.sides === "both" ? "both" : "left"), { rest, stands, surfaces } = plan;
  let slide = 0, sink = 0;
  stands.forEach((now, i) => {
    const before = stands.at(i - 1)!, down = now.pins.filter((p) => before.pins.some((q) => q.key === p.key));
    const seen = STEPS.map((t) => skinMoves(rest, onTheWay(plan, i, t)));
    for (const p of down) {
      const s = surfaces[p.on]!, along = (v: Vec): Vec => [v[0] * (1 - Math.abs(s.out[0])), v[1] * (1 - Math.abs(s.out[1])), v[2] * (1 - Math.abs(s.out[2]))];
      const first = along(middleOf(p, rest, seen[0]));
      for (const moves of seen) {
        slide = Math.max(slide, far(along(middleOf(p, rest, moves)), first));
        sink = Math.max(sink, ...underOf(p, rest).map((m) => { const at = onSkin(moves, rest.marks[m]); return s.at - (at[0] * s.out[0] + at[1] * s.out[1] + at[2] * s.out[2]); }));
      }
    }
  });
  return { slide, sink };
}

describe.each(Object.entries(PEOPLE))("%s", (_, person) => {
  it("keeps both feet still through a whole squat", () => {
    const { slide, sink } = wander(squat(), person);
    expect(slide).toBeLessThan(0.002);
    expect(sink).toBeLessThan(0.002);
  });
  it.each(Object.entries(ALL).filter(([n]) => n !== "bridge"))("%s: hands, feet, knees and back stay where they were put", (_, card) => {
    const { slide, sink } = wander(card(), person);
    expect(slide).toBeLessThan(0.01);
    expect(sink).toBeLessThan(0.006);
  });
});

describe("poseAt", () => {
  const person = PEOPLE.average_woman;
  it("gives the same pose for the same moment, whatever was asked before", () => {
    const card = squat(), a = poseAt(card, { moment: "go_down", through: 0.4, side: "both" }, person);
    poseAt(card, { moment: "bottom", through: 0.9, side: "both" }, PEOPLE.tall_heavy_man);
    expect(poseAt(squat(), { moment: "go_down", through: 0.4, side: "both" }, { ...person })).toEqual(a);
  });
  it("starts each moment where the last one ended", () => {
    const card = ALL.lunge();
    card.moments.forEach((m, i) => {
      if (!i) return;
      const a = poseAt(card, { moment: card.moments[i - 1].id, through: 1, side: "left" }, person), b = poseAt(card, { moment: m.id, through: 0, side: "left" }, person);
      for (const bone of Object.keys(a)) expect(far(a[bone].at, b[bone].at), `${m.id} ${bone}`).toBeLessThan(0.005);
    });
  });
  it("refuses a pose no joint makes, and names the joint", () => {
    const card = squat(); card.moments[2].pose.knee_bend = 175;
    expect(() => poseAt(card, { moment: "bottom", through: 1, side: "both" }, person)).toThrow(/knee_bend.*175.*160/);
    expect(() => poseAt(squat(), { moment: "nowhere", through: 1, side: "both" }, person)).toThrow(/nowhere/);
  });
  it("mirrors the card for the right side", () => {
    const at = (side: "left" | "right") => poseAt(ALL.lunge(), { moment: "low", through: 1, side }, person), l = at("left"), r = at("right");
    for (const b of ["foot", "calf", "hand"]) expect(far(l[`${b}_l`].at, [-r[`${b}_r`].at[0], r[`${b}_r`].at[1], r[`${b}_r`].at[2]]), b).toBeLessThan(0.002);
    expect(l.foot_l.at[2] - l.foot_r.at[2]).toBeGreaterThan(0.4);
  });
  it("lets the joints in `first` lead by about 15% of the moment", () => {
    // Arms only, so nothing on the floor changes the numbers.
    const card = made([{ id: "a", pose: {}, contacts: LEFT_FOOT }, { id: "b", pose: { arm_up_l: 80, arm_up_r: 80 }, contacts: LEFT_FOOT, first: ["arm_up_l"] }]);
    const lift = (t: number, s: string) => { const b = poseAt(card, { moment: "b", through: t, side: "left" }, person); return b[`hand_${s}`].at[1]; }, low = [lift(0, "l"), lift(0, "r")], high = [lift(1, "l"), lift(1, "r")];
    const half = [0, 1].map((i) => STEPS.map((_, k) => k / 40).find((_, k) => { const t = k / 20; return lift(t, "lr"[i]) > low[i] + (high[i] - low[i]) / 2; })! * 2);
    expect(half[1] - half[0]).toBeGreaterThan(0.09);
    expect(half[1] - half[0]).toBeLessThan(0.21);
  });
  it("adds a person's own nudge only where the card allows one, and stops at its edge", () => {
    const deep = (by: number) => poseAt(squat(), { moment: "bottom", through: 1, side: "both" }, person, { knee_bend: by, arm_round: 40 }), plain = deep(0);
    expect(deep(-40).pelvis.at[1]).toBeGreaterThan(plain.pelvis.at[1] + 0.03);
    expect(deep(60).pelvis.at[1]).toBeCloseTo(plain.pelvis.at[1], 3); // 115 is the card's most
    expect(far(deep(0).hand_l.at, poseAt(squat(), { moment: "bottom", through: 1, side: "both" }, person).hand_l.at)).toBeLessThan(0.001);
  });
});
