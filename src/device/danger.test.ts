import { describe, expect, it } from "vitest";
import { gateOf } from "@taal/rules";
import type { Profile } from "@taal/store";
import { afterDanger } from "./danger";

const now = new Date("2026-12-26T05:00:00Z"), p = { marks: [], setup: { screen: [false, false, false, false, false, false, false, true], doctor_agreed: true } } as unknown as Profile, after = (sign: Parameters<typeof afterDanger>[1]) => ({ ...p, ...afterDanger(p, sign, now, "Asia/Kolkata") });
describe("what stays after a danger sign", () => {
  it("ends the workouts of today, and turns off weight goals after one about food", () => {
    expect(after("dizzy").marks.map((m) => m.kind)).toEqual(["today_over"]); expect(after("starving").marks).toContainEqual({ kind: "no_weight_goals", until: null }); expect(after("dizzy").setup).toBe(p.setup);
  });
  it("asks the first health question again after chest pain or fainting, so no workout opens the next morning", () => {
    const { setup } = after("emergency"); expect(setup.screen![0]).toBeNull(); expect(gateOf(setup.screen!, true)).toBe("doctor");
  });
});
