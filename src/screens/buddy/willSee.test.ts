import { describe, expect, it } from "vitest";
import { Shown, SHOWS, type Show } from "@/buddy/shapes";
import { named } from "@/buddy/closer";
import { CLOSE } from "@/buddy/lists";
import { previewOf } from "./willSee";

const told = { days: [{ day: "2026-12-24", what: "moved" as const }, { day: "2026-12-26", what: "rest" as const }, { day: "2026-12-28", what: "moved" as const }, { day: "2026-12-30", what: "rest" as const }], plan: ["2026-12-29", "2026-12-31"], last: "wall_push" };
const see = (shows: readonly Show[], more: Partial<typeof told> = {}) => previewOf({ name: "Asha", day: "2026-12-28", told: { ...told, ...more }, shows, move: () => "Wall push-up" });

describe("what a buddy would see now", () => {
  it("is in the very shape our server gives, for every choice", () => {
    for (let k = 0; k < 2 ** SHOWS.length; k++) { const shows = SHOWS.filter((_, i) => k & (1 << i)), seen = see(shows); expect(Shown.parse(seen)).toEqual(seen); }
  });
  it("is the name and today when nothing else is switched on", () => expect(see([])).toEqual({ name: "Asha", day: "2026-12-28", today: "moved", quiet: false }));
  it("shows a part only when it is switched on, and no planned rest among the days that were", () => expect(see(["week", "plan", "last", "cheers"])).toEqual({
    name: "Asha", day: "2026-12-28", today: "moved", week: told.days.slice(0, 3), plan: told.plan, last: { id: "wall_push", name: "Wall push-up" }, cheers: 0, quiet: false,
  }));
  it("says nothing about a day that holds nothing", () => expect(see(["week", "last"], { days: [], last: null as never })).toEqual({ name: "Asha", day: "2026-12-28", today: "not_yet", week: [], last: null, quiet: false }));
  it("holds the four of today only where they are ticked, named by the lines our server names them with", () => {
    const today = { workout: { moves: ["wall_push_up", "walk", "squat", "plank", "not_ours"], minutes: 12, reps: 24, on: false }, meals: { breakfast: ["roti", "x", "y"] }, sleep: 5.5, meds: { taken: 2, of: 2 } }, names = { move: (id: string) => (id === "not_ours" ? null : `<${id}>`), act: (id: string) => `(${id})`, dish: (id: string) => (id === "roti" ? "Roti" : null), other: "something else" };
    expect(named(today, names)).toEqual({ workout: { names: ["<wall_push_up>", "(walk)", "<squat>"], more: 1, minutes: 12, reps: 24, on: false }, meals: { breakfast: [{ id: "roti", name: "Roti" }, { id: "other", name: "something else" }] }, sleep: 5.5, meds: { taken: 2, of: 2 } });
    for (let k = 0; k < 16; k++) { const on = CLOSE.filter((_, i) => k & (1 << i)), closer = named(Object.fromEntries(on.map((c) => [c, today[c]])), names), seen = previewOf({ name: "Asha", day: "2026-12-28", told, shows: [], move: () => null!, closer }); expect(Object.keys(closer).sort()).toEqual([...on].sort()); expect(Shown.parse(seen)).toEqual(seen); }
    expect(named({ workout: null, meals: null, sleep: null, meds: null }, names)).toEqual({ workout: null, meals: null, sleep: null, meds: null }); expect(named({}, names)).toEqual({});
  });
});
