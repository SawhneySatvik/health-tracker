import { readdirSync, readFileSync } from "node:fs";
import { readCard, type Card } from "@taal/cards";
import { LIBRARY } from "@taal/rules";
import { NOBODY, type Entry, type PlanItem, type Profile } from "@taal/store";
import { describe, expect, it } from "vitest";
import { swappedItem, talkFor, workoutOf } from "./workout";
import type { Held } from "@/device/person";

const cards: Card[] = readdirSync("content/moves").filter((n) => /^[a-z0-9_]+\.yaml$/.test(n)).map((n) => readCard(readFileSync(`content/moves/${n}`, "utf8"), n.slice(0, -5))).filter((c) => LIBRARY[c.id]);
const zone = "Asia/Kolkata", now = new Date("2026-12-26T18:00:00+05:30"), day = "2026-12-26";
const no = Array(8).fill(false) as Profile["setup"]["screen"] & boolean[]; no[7] = true;
const profile = (o: Partial<Profile> = {}): Profile => ({ ...NOBODY, ready_at: "2026-12-20T10:00:00+05:30", setup: { goal: "move", days: 3, minutes: 30, place: "home", kit: ["dumbbell", "dumbbells"], food_type: "veg", screen: no as never }, ...o });
const held = (o: Partial<Held> = {}): Held => ({ profile: profile(), entries: [], now, zone, cards, ...o });
const item = (what: string, o: Partial<PlanItem> = {}): PlanItem => ({ id: crypto.randomUUID(), day, slot: "18:00", kind: "move", what, why: ["goal:move"], state: "to_do", entry_id: null, ...o });
const sets = (move: string, days: string[]): Entry[] => days.map((d) => ({ id: crypto.randomUUID(), person_id: crypto.randomUUID(), happened_at: `${d}T18:00:00+05:30`, day: d, source: "coach", sure: "said", replaces: null, gone: false, kind: "set", data: { move, card_version: 1, reps: 8 } }));

describe("today's workout", () => {
  it("is the plan's moves in order, after something easy, each tied to its own line", () => {
    const plan = [item("squat 2x8"), item("one_arm_row 3x8 5kg"), item("belly_breath 1x180s", { kind: "breath" })], w = workoutOf(held(), plan);
    expect(w.parts.map((p) => p.move)).toEqual([expect.any(String), "squat", "one_arm_row"]); expect(w.parts[0]).toMatchObject({ warm: true, sets: 1 });
    expect(w.parts[2]).toMatchObject({ reps: 8, sets: 3, kg: 5, talk: "full", rest: 60 }); expect(w.items).toEqual([null, plan[0].id, plan[1].id]); expect(w).toMatchObject({ bar: null, before: [], why: ["goal:move"] });
  });
  it("leaves out what is done already", () => { const w = workoutOf(held(), [item("squat 2x8", { state: "done" })]); expect(w).toMatchObject({ parts: [], bar: "nothing" }); });
  it("asks about sugar first when a medicine can lower it, and does not start after a danger sign", () => {
    const medicines: Profile["medicines"] = [{ id: crypto.randomUUID(), name: "Glimestar 2", ingredient: "glimepiride", times: ["08:00"], active: true } as never];
    expect(workoutOf(held({ profile: profile({ medicines }) }), [item("squat 2x8")]).before).toEqual(["sugar_checked", "eaten", "snack_near"]);
    const over = workoutOf(held({ profile: profile({ marks: [{ kind: "today_over", until: "2026-12-27T04:00:00+05:30" } as never] }) }), [item("squat 2x8")]); expect(over).toMatchObject({ parts: [], bar: "today_over" });
  });
  it("gives one movement by name, from the plan or from the library, and never one they may not do", () => {
    expect(workoutOf(held(), [], "sumo_squat").parts).toMatchObject([{ move: "sumo_squat", reps: 8, sets: 2 }]);
    const plan = [item("squat 3x11")]; expect(workoutOf(held(), plan, "squat")).toMatchObject({ parts: [{ reps: 11, sets: 3 }], items: [plan[0].id] });
    const screen = [...no] as boolean[]; screen[1] = true; expect(workoutOf(held({ profile: profile({ setup: { ...profile().setup, screen: screen as never } }) }), [], "squat").bar).toBe("gentle_only");
    expect(workoutOf(held(), [], "flying").bar).toBe("unknown_id");
  });
  it("talks less once they know a movement, and only counts for someone who asked for that", () => {
    expect([talkFor("full", 0), talkFor("full", 1), talkFor("full", 2), talkFor("less", 1), talkFor("less", 0), talkFor("counts", 0)]).toEqual(["full", "full", "less", "less", "full", "counts"]);
    expect(workoutOf(held({ entries: sets("squat", ["2026-12-20", "2026-12-23"]) }), [], "squat").parts[0].talk).toBe("less");
  });
  it("keeps the line of the plan when the movement changes", () => { const i = item("squat 3x8", { why: ["goal:move", "went_well"] }); expect(swappedItem(i, { move: "sit_to_stand", reps: 8, sets: 3, rest: 60, talk: "full" })).toMatchObject({ id: i.id, what: "sit_to_stand 3x8", why: ["goal:move", "you_asked"] }); });
});
