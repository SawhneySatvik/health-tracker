import type { Entry, PlanItem } from "@taal/store";
import { describe, expect, it } from "vitest";
import { goodOf, nextOf } from "./after";

const zone = "Asia/Kolkata", now = new Date("2026-12-28T18:00:00+05:30"), today = "2026-12-28";
const set = (day: string, move: string, data: object, more: object = {}) => ({ id: crypto.randomUUID(), person_id: crypto.randomUUID(), happened_at: `${day}T18:00:00+05:30`, day, source: "coach", sure: "said", replaces: null, gone: false, kind: "set", data: { move, card_version: 1, ...data }, ...more }) as unknown as Entry;
const item = (day: string, what: string, o: object = {}) => ({ id: what, day, slot: "18:00", kind: "move", what, why: [], state: "to_do", entry_id: null, ...o }) as unknown as PlanItem;

describe("one good thing", () => {
  it("is nothing where nothing was written down, or only a guess", () => { expect(goodOf([], today, false)).toBeNull(); expect(goodOf([set(today, "squat", { reps: 8 }, { sure: "guess" })], today, true)).toBeNull(); expect(goodOf([set(today, "squat", { reps: 8 }, { gone: true })], today, true)).toBeNull(); });
  it("is the first workout, once", () => { expect(goodOf([set(today, "squat", { reps: 8 })], today, true)).toEqual({ is: "first" }); });
  it("compares with the last day of the same movement, not with the best one", () => {
    const past = [set("2026-12-20", "squat", { reps: 20 }), set("2026-12-26", "squat", { reps: 8 }), set("2026-12-26", "squat", { reps: 6 })];
    expect(goodOf([...past, set(today, "squat", { reps: 8 }), set(today, "squat", { reps: 8 })], today, false)).toEqual({ is: "more", move: "squat", n: 2 });
    expect(goodOf([...past, set(today, "squat", { reps: 4 })], today, false)).toEqual({ is: "week", n: 2 });
  });
  it("never calls more of a lighter weight more, and never says heavier than a set without kilos", () => {
    const at = (kg: number | undefined, reps: number, day: string) => set(day, "one_arm_row", { reps, ...(kg && { kg }) });
    expect(goodOf([at(5, 8, "2026-12-26"), at(4, 12, today)], today, true)).toEqual({ is: "all" });
    expect(goodOf([at(5, 8, "2026-12-26"), at(7.5, 6, today)], today, true)).toEqual({ is: "heavier", move: "one_arm_row", n: 2.5 });
    expect(goodOf([at(undefined, 8, "2026-12-26"), at(5, 8, today)], today, true)).toEqual({ is: "all" });
  });
  it("says easier only when they said so themselves", () => {
    const past = set("2026-12-26", "squat", { reps: 8, felt: "hard" });
    expect(goodOf([past, set(today, "squat", { reps: 8, felt: "right" })], today, false)).toEqual({ is: "easier", move: "squat" }); expect(goodOf([past, set(today, "squat", { reps: 8 })], today, false)).toEqual({ is: "week", n: 2 });
  });
  it("says a hold was longer from five seconds on", () => { const past = set("2026-12-26", "plank", { seconds: 20 }); expect(goodOf([past, set(today, "plank", { seconds: 30 })], today, false)).toEqual({ is: "longer", move: "plank", n: 10 }); expect(goodOf([past, set(today, "plank", { seconds: 22 })], today, true)).toEqual({ is: "all" }); });
  it("counts, when there is nothing else to say", () => { expect(goodOf([set("2026-12-01", "plank", { seconds: 20 }), set(today, "squat", { reps: 5 })], today, false)).toEqual({ is: "reps", n: 5 }); });
});
describe("a set that was only said to be done", () => {
  it("makes no number: nothing is more than last time, and nothing is counted up", () => {
    const past = set("2026-12-26", "squat", { reps: 1 }), now = [set(today, "squat", { reps: 1 }), set(today, "squat", { reps: 1 })] as Entry[], loose = new Set(now.map((e) => e.id));
    expect(goodOf([past, ...now], today, false)).toEqual({ is: "more", move: "squat", n: 1 }); expect(goodOf([past, ...now], today, false, loose)).toEqual({ is: "week", n: 2 });
    expect(goodOf([set("2026-12-01", "plank", { seconds: 20 }), ...now], today, false, loose)).toBeNull();
  });
  it("still is a workout", () => { const e = set(today, "squat", { reps: 1 }); expect(goodOf([e], today, false, new Set([e.id]))).toEqual({ is: "first" }); });
});
describe("what comes next", () => {
  it("is a breath still open today, then the next day with movements", () => {
    const plan = [item("2026-12-30", "squat 2x8"), item("2026-12-29", "wall_push_up 2x8"), item(today, "anulom_vilom 1x180s", { kind: "breath" }), item(today, "plank 2x20s", { state: "done" })];
    expect(nextOf(plan, now, zone)).toMatchObject({ is: "breath", day: "today" }); plan[2].state = "done"; expect(nextOf(plan, now, zone)).toMatchObject({ is: "move", day: "tomorrow", item: { id: "wall_push_up 2x8" } });
    plan[1].state = "done"; expect(nextOf(plan, now, zone)).toMatchObject({ day: "2026-12-30" }); expect(nextOf([], now, zone)).toBeNull();
  });
  it("is the next workout when the breath is left out, as the page asks for both", () => { const plan = [item(today, "anulom_vilom 1x180s", { kind: "breath" }), item("2026-12-30", "squat 2x8")]; expect(nextOf(plan.filter((i) => i.kind !== "breath"), now, zone)).toMatchObject({ is: "move", day: "2026-12-30" }); });
});
