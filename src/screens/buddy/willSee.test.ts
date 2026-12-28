import { describe, expect, it } from "vitest";
import { Shown, SHOWS, type Show } from "@/buddy/shapes";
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
});
