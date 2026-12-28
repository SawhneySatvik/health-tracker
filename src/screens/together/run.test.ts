import { readCard } from "@taal/cards";
import { GENTLE, rowOf } from "@taal/rules";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALL, filled, slotAt, slotsOf, squaresOf, startHere, USUAL, wholeOf } from "./run";

const cards = Object.fromEntries(ALL.map((id) => [id, readCard(readFileSync(`content/${id === "belly_breath" ? "breaths" : "moves"}/${id}.yaml`, "utf8"))])), all = slotsOf(cards, () => true);

describe("three minutes side by side", () => {
  it("is about three minutes of approved movements that ask for little", () => {
    expect(wholeOf(all)).toBeGreaterThan(170); expect(wholeOf(all)).toBeLessThan(200);
    const said = JSON.parse(readFileSync("content/approved.json", "utf8")) as Record<string, { say: string }>;
    for (const id of ALL) expect(said[id]?.say, id).toBe("yes");
    for (const s of all) { expect(s.card.group === "breath" || GENTLE.includes(s.card.id), s.card.id).toBe(true); const row = rowOf(s.card.id); if (row?.reps) expect(s.reps).toBeLessThanOrEqual(row.reps[1]); }
  });
  it("keeps both on the same clock, whatever each of them may do", () => {
    const times = (x: typeof all) => x.map((s) => [s.from, s.go, s.to]);
    for (const may of [(id: string) => id === "belly_breath", (id: string) => id !== "cat_cow", (id: string) => id !== "sit_to_stand", (id: string) => id === "belly_breath" || id === "arm_circles"]) {
      const own = slotsOf(cards, (c) => may(c.id));
      expect(times(own)).toEqual(times(all));
      for (const s of own) { expect(may(s.card.id), s.card.id).toBe(true); expect(s.reps).toBeGreaterThan(0); }
    }
    expect(slotsOf(cards, (c) => c.id === "belly_breath").map((s) => s.card.id)).toEqual(["belly_breath", "belly_breath", "belly_breath"]);
  });
  it("gives nothing to somebody whose rules say no to everything", () => expect(slotsOf(cards, () => false)).toEqual([]));
  it("knows where they are, also for someone who comes back in the middle", () => {
    expect(slotAt(all, -1)).toBeNull(); expect(slotAt(all, wholeOf(all))).toBeNull();
    expect(slotAt(all, 0)).toMatchObject({ n: 0, doing: false }); expect(slotAt(all, all[1].go + 1)).toMatchObject({ n: 1, doing: true });
    expect(all.map((s) => s.card.id)).toEqual([...USUAL]);
  });
  it("fills its squares from nothing to all, and never back", () => {
    const whole = squaresOf(all).reduce((a, b) => a + b, 0); let was = 0;
    expect(filled(all, -5)).toBe(0); expect(filled(all, wholeOf(all))).toBe(whole);
    for (let t = 0; t <= wholeOf(all); t += 0.5) { const n = filled(all, t); expect(n).toBeGreaterThanOrEqual(was); was = n; }
  });
  it("starts both at the same moment, however wrong their clocks are", () => {
    const start = 1_000_000 + 6_000, base = 1_000_000; // by the database
    // one clock is an hour ahead and its answer took 400 ms, the other is right and took 100 ms
    const a = startHere({ now: base, start }, base + 3_600_000 - 200, base + 3_600_000 + 200)!, b = startHere({ now: base + 50, start }, base, base + 100)!;
    expect(a - 3_600_000).toBe(start); expect(b).toBe(start);
    expect(startHere({ now: base, start: null }, 0, 0)).toBeNull();
  });
});
