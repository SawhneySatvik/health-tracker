import { readFileSync } from "node:fs";
import type { PlanItem, PlannedMeal } from "@taal/store";
import { describe, expect, it } from "vitest";
import type { Say } from "../shell/words";
import { LINES, MEALS, rowsOf } from "./changes";
import { dayPairs, linePairs, mealPairs, setupPairs } from "./pairs";

const W = JSON.parse(readFileSync("content/words/en.json", "utf8")) as Record<string, string>;
const say = ((k: string, o: Record<string, string | number> = {}) => (W[k] ?? `no words for ${k}`).replace(/\{(\w+)\}/g, (_, x) => String(o[x]))) as Say;
const how = { cards: [], say, dayName: (d: string) => `day ${d.slice(-2)}` };
const item = (id: string, day: string, what: string, more: object = {}) => ({ id, day, slot: "18:00", kind: "move", what, why: [], state: "to_do", ...more }) as unknown as PlanItem;

describe("old and new, in words", () => {
  const was = [item("a", "2026-12-28", "squat 3x8"), item("b", "2026-12-29", "plank 2x30s")];
  it("names both sides of a line, with its day", () => {
    const [p, ...rest] = linePairs(rowsOf(LINES, was, [{ ...was[0], day: "2026-12-30" }, was[1]]), how);
    expect(rest).toEqual([]); expect(p.was!.name).toBe(p.now!.name); expect(p.was!.more).toMatch(/^day 28/); expect(p.now!.more).toMatch(/^day 30/);
  });
  it("has one side only for a line that is gone, and for one that is new", () => {
    expect(linePairs(rowsOf(LINES, was, [was[0]]), how)).toMatchObject([{ id: "b", now: null }]); expect(linePairs(rowsOf(LINES, [was[0]], was), how)).toMatchObject([{ id: "b", was: null }]);
  });
  it("after a new plan it shows the days that read otherwise, in order, and leaves out the rest", () => {
    const now = [was[0], item("c", "2026-12-30", "squat 3x8")];
    expect(dayPairs(was, now, how).map((p) => p.id)).toEqual(["2026-12-29", "2026-12-30"]); expect(dayPairs(was, was, how)).toEqual([]);
  });
  it("says what was answered before and now, each with its own words", () => {
    const old = { days: 3, minutes: 20, place: "home" as const, goal: "stronger" as const }, all = setupPairs(old, { days: 5, minutes: 20, place: "gym", goal: "stronger" }, say);
    expect(all.map((p) => p.id)).toEqual(["days", "place"]); expect([all[0].was!.name, all[0].now!.name].map((n) => n.slice(-3))).toEqual([": 3", ": 5"]); expect(all[1].was!.name).not.toBe(all[1].now!.name);
    expect(JSON.stringify(setupPairs(old, { days: 5, minutes: 45, place: "gym", goal: "lose_weight" } as never, say))).not.toContain("no words for setup.time");
  });
  it("shows the meal that was, beside the one that is", () => {
    const meal = (dish: string) => ({ day: "2026-12-28", meal: "lunch", parts: [{ dish }] }) as unknown as PlannedMeal, rows = rowsOf(MEALS, [meal("rajma")], [meal("chole")]);
    expect(mealPairs(rows, (parts) => parts.map((x) => x.dish).join(), () => "lunch")).toMatchObject([{ was: { name: "rajma", more: "lunch" }, now: { name: "chole", more: "lunch" } }]);
  });
});
