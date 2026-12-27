import { describe, expect, it } from "vitest";
import { card, ids } from "./cards.ts";

describe("the library", () => {
  it("reads every card, in English and Hindi", () => {
    expect(ids()).toEqual(expect.arrayContaining(["squat", "sit_to_stand"]));
    for (const id of ids()) for (const l of ["en", "hi"] as const) expect(card(id, l)?.id).toBe(id);
  });
  it("speaks Hindi where there are Hindi words, and keeps the poses", () => {
    const en = card("squat")!, hi = card("squat", "hi")!;
    expect(hi.say.go_down.action).toMatch(/कूल्हे/);
    expect(hi.moments).toEqual(en.moments);
    expect(card("squat", "xx" as never)!.say.go_down.action).toBe(en.say.go_down.action);
  });
  it("has nothing for a move nobody wrote", () => { expect(card("backflip")).toBeNull(); expect(card("../../.env")).toBeNull(); });
});
