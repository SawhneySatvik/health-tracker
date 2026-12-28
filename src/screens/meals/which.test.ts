import type { PlannedMeal } from "@taal/store";
import { describe, expect, it } from "vitest";
import { daysOf, nextMeal } from "./which";

const TIMES = { breakfast: "08:30", lunch: "13:30", snack: "17:00", dinner: "20:30" }, D = "2026-12-28", SLOTS = ["breakfast", "lunch", "snack", "dinner"] as const;
const week = (eaten: string[] = []): PlannedMeal[] => ["2026-12-27", D, "2026-12-29"].flatMap((day) => SLOTS.map((slot) => ({ day, slot, parts: [{ dish: "dal", n: 1 }], entry_id: eaten.includes(`${day} ${slot}`) ? "x" : null })));
const at = (clock: string, eaten?: string[]) => { const m = nextMeal(week(eaten), D, clock, TIMES)!; return `${m.day} ${m.slot}`; };

describe("the meal the page opens with", () => {
  it("is the next one today, or the one that was just now", () => { expect(at("06:00")).toBe(`${D} breakfast`); expect(at("09:50")).toBe(`${D} breakfast`); expect(at("10:30")).toBe(`${D} lunch`); expect(at("14:59")).toBe(`${D} lunch`); expect(at("20:00")).toBe(`${D} dinner`); });
  it("isn't one that is eaten already", () => { expect(at("13:40", [`${D} lunch`])).toBe(`${D} snack`); });
  it("is the last one that isn't logged when all hours are past, also after midnight, and the last one when all are", () => { expect(at("23:30")).toBe(`${D} dinner`); expect(at("01:30")).toBe(`${D} dinner`); expect(at("23:30", [`${D} dinner`])).toBe(`${D} snack`); expect(at("23:30", SLOTS.map((s) => `${D} ${s}`))).toBe(`${D} dinner`); });
  it("is still the one that is eaten in part, as long as its hour lasts, and also when all hours are past", () => {
    const begun = (clock: string, slot: string, done: boolean) => nextMeal(week([`${D} ${slot}`]), D, clock, TIMES, () => done)!.slot;
    expect(begun("13:40", "lunch", false)).toBe("lunch"); expect(begun("13:40", "lunch", true)).toBe("snack"); expect(begun("15:30", "lunch", false)).toBe("snack"); expect(begun("00:46", "dinner", false)).toBe("dinner"); expect(begun("00:46", "dinner", true)).toBe("snack");
  });
  it("is some meal of the week when today has none, and nothing when there are none", () => { expect(nextMeal(week(), "2027-03-01", "10:00", TIMES)?.day).toBe("2026-12-27"); expect(nextMeal([], D, "10:00", TIMES)).toBeNull(); });
  it("knows the days in order", () => { expect(daysOf(week().reverse())).toEqual(["2026-12-27", D, "2026-12-29"]); });
});
