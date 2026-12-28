import { readdirSync, readFileSync } from "node:fs";
import { readCard, type Card } from "@taal/cards";
import { LIBRARY, readDose } from "@taal/rules";
import { NOBODY, type Entry, type PlanItem, type Profile } from "@taal/store";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/switches", () => ({ SWITCHES: { welcome: true, replan: true } }));
import type { Held } from "@/device/person";
import { againItems, comingBack, doneOn, threeMinutes, workoutsDone } from "./easy";
import { askedIn, workoutOf } from "./workout";

const cards: Card[] = ["moves", "breaths"].flatMap((d) => readdirSync(`content/${d}`).filter((n) => /^[a-z0-9_]+\.yaml$/.test(n)).map((n) => readCard(readFileSync(`content/${d}/${n}`, "utf8"), n.slice(0, -5)))).filter((c) => LIBRARY[c.id]);
const approved = JSON.parse(readFileSync("content/approved.json", "utf8")) as Record<string, { say: string }>;
const zone = "Asia/Kolkata", now = new Date("2026-12-26T18:00:00+05:30"), today = "2026-12-26";
const no = Array(8).fill(false) as boolean[]; no[7] = true;
const profile = (o: Partial<Profile> = {}): Profile => ({ ...NOBODY, ready_at: "2026-12-01T10:00:00+05:30", setup: { goal: "move", days: 3, minutes: 30, place: "home", kit: ["dumbbell", "dumbbells"], food_type: "veg", screen: no as never, time_zone: zone }, ...o }) as Profile;
const held = (o: Partial<Held> = {}): Held => ({ profile: profile(), entries: [], now, zone, cards, ...o });
const log = (kind: string, data: object, day: string, o: object = {}) => ({ id: crypto.randomUUID(), person_id: crypto.randomUUID(), happened_at: `${day}T18:00:00+05:30`, day, source: "coach", sure: "said", replaces: null, gone: false, kind, data, ...o }) as unknown as Entry;
const set = (move: string, day: string, d: object = { reps: 8 }) => log("set", { move, ...d }, day);
const item = (what: string, day: string, o: Partial<PlanItem> = {}): PlanItem => ({ id: crypto.randomUUID(), day, slot: "18:00", kind: "move", what, why: [], state: "to_do", entry_id: null, ...o });
const sick = (n: number) => { const s = [...no]; s[n] = true; return profile({ setup: { ...profile().setup, screen: s as never } }); };

describe("three easy minutes", () => {
  it("is two light movements and a breath, all approved, about three minutes of doing", () => {
    const all = threeMinutes(cards, () => true); expect(all.map((x) => x.card.id)).toEqual(["sit_to_stand", "cat_cow", "belly_breath"]);
    for (const { card } of all) expect(approved[card.id]?.say, card.id).toBe("yes");
    const seconds = all.reduce((s, { card, dose }) => s + (dose.seconds ?? dose.reps! * card.moments.reduce((n, m) => n + m.seconds, 0)), 0) + 20; expect(seconds).toBeGreaterThan(150); expect(seconds).toBeLessThan(210);
  });
  it("takes the next light one where a rule says no, and only the breath where nothing else may be done", () => {
    expect(threeMinutes(cards, (c) => c.id !== "cat_cow").map((x) => x.card.id)).toEqual(["sit_to_stand", "wall_push_up", "belly_breath"]);
    expect(threeMinutes(cards, (c) => c.id === "belly_breath")).toMatchObject([{ card: { id: "belly_breath" }, dose: { seconds: 180 } }]);
    expect(threeMinutes([], () => true)).toEqual([]);
  });
  it("asks the health rules like any workout: heart trouble leaves the breath, and after a danger sign the day is over", () => {
    expect(workoutOf(held(), [], { easy: true })).toMatchObject({ parts: [{ move: "sit_to_stand", reps: 5, sets: 1 }, { move: "cat_cow" }, { move: "belly_breath", seconds: 60 }], items: [null, null, null], bar: null });
    expect(workoutOf(held({ profile: sick(0) }), [], { easy: true }).parts.map((p) => p.move)).toEqual(["belly_breath"]);
    expect(workoutOf(held({ profile: profile({ marks: [{ kind: "today_over", until: "2026-12-27T04:00:00+05:30" } as never] }) }), [], { easy: true }).parts.map((p) => p.move)).toEqual(["belly_breath"]);
    const medicines = [{ id: crypto.randomUUID(), name: "Glimestar 2", ingredient: "glimepiride", times: ["08:00"], active: true }] as never;
    expect(workoutOf(held({ profile: profile({ medicines }) }), [], { easy: true }).before).toEqual(["sugar_checked", "eaten", "snack_near"]);
  });
});

describe("back after some days", () => {
  const plan = [item("squat 2x8", "2026-12-23"), item("squat 2x8", "2026-12-25")];
  it("is a workout before, nothing today, and three whole days without the one that was planned", () => {
    expect(comingBack(held({ entries: [set("squat", "2026-12-22")] }), plan)).toBe(true);
    expect(comingBack(held({ entries: [set("squat", "2026-12-23")] }), plan)).toBe(false);
    expect(comingBack(held({ entries: [set("squat", "2026-12-22"), log("breath", { which: "belly_breath", minutes: 3 }, today)] }), plan)).toBe(false);
  });
  it("is not said to someone new, nor after rest that was planned, and is always said after a week", () => {
    expect(comingBack(held(), plan)).toBe(false); expect(comingBack(held({ entries: [set("squat", "2026-12-22")] }), [])).toBe(false);
    expect(comingBack(held({ entries: [set("squat", "2026-12-10")] }), [])).toBe(true);
    expect(comingBack(held({ entries: [set("squat", "2026-12-10"), log("meal", { items: [] }, today)] }), [])).toBe(true);
  });
  it("doesn't count what was only guessed, or taken back", () => { expect(comingBack(held({ entries: [log("set", { move: "squat", reps: 8 }, "2026-12-22", { sure: "guess" })] }), plan)).toBe(false); });
});

describe("do this again", () => {
  const day = "2026-12-20", did = [set("squat", day, { reps: 10 }), set("squat", day, { reps: 8 }), set("floor_press", day, { reps: 9, kg: 5 }), log("breath", { which: "belly_breath", minutes: 3 }, day), log("workout", { name: "walk", minutes: 20, sets: 0 }, day)];
  it("is the same movements, sets and kilos, and never more than was done", () => {
    expect(doneOn(did, day, today).map((i) => i.what)).toEqual(["squat 2x8", "floor_press 1x9 5kg", "belly_breath 1x180s"]);
    expect(workoutOf(held({ entries: did }), [], { again: day })).toMatchObject({ parts: [{ move: "squat", sets: 2, reps: 8 }, { move: "floor_press", kg: 5 }, { move: "belly_breath", seconds: 180 }], bar: null });
  });
  it("lets a muscle rest that worked yesterday or today", () => {
    for (const d of ["2026-12-25", today]) { const r = againItems(held({ entries: [set("squat", d), set("squat", d), set("squat", d)] }), [], d); expect(r.items).toEqual([]); expect(r.bar).toMatch(/^rest:/); }
  });
  it("leaves out what the health questions no longer allow, and says which rule when nothing is left", () => {
    expect(workoutOf(held({ entries: did, profile: sick(1) }), [], { again: day }).parts.map((p) => p.move)).not.toContain("floor_press");
    expect(workoutOf(held({ entries: [set("floor_press", day)], profile: sick(0) }), [], { again: day })).toMatchObject({ parts: [], bar: "doctor_first" });
    expect(workoutOf(held(), [], { again: "2026-12-01" })).toMatchObject({ parts: [], bar: "nothing" });
    // Somebody whose year says they are under 18 hears that, and not that a doctor could change it.
    for (const what of [{ again: day }, null, { move: "squat" }]) expect(workoutOf(held({ entries: [set("floor_press", day)], profile: profile({ birth_year: 2010 }) }), [item("squat 3x10", today)], what)).toMatchObject({ bar: "adults" });
    expect(workoutOf(held({ profile: profile({ birth_year: 2010 }) }), [], { move: "belly_breath" }).bar).toBeNull();
  });
  it("ticks off today's plan where it is the same movement", () => { const plan = [item("squat 3x10", today)]; expect(workoutOf(held({ entries: did }), plan, { again: day }).items[0]).toBe(plan[0].id); });
  it("lists the last workouts, the newest first", () => { expect(workoutsDone(held({ entries: [...did, set("push_up", "2026-12-24")] }))).toEqual([{ day: "2026-12-24", moves: ["push_up"] }, { day, moves: ["squat", "floor_press", "belly_breath"] }]); });
});

it("reads the address, and takes nothing from it but a movement or a day", () => {
  expect([askedIn("?do=squat"), askedIn("?easy"), askedIn(`?again=${today}`), askedIn("?again=1;drop"), askedIn("")]).toEqual([{ move: "squat" }, { easy: true }, { again: today }, null, null]);
  expect(readDose("squat 2x8")?.id).toBe("squat");
});
