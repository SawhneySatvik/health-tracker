import { describe, expect, it } from "vitest";
import { z } from "zod";
import { addDays, dayOf, newId, realTime } from "../src/day.ts";
import { current, emptied, newest, versions, type Line } from "../src/line.ts";

let n = 0;
const line = (o: Partial<Line> = {}): Line => ({ id: `0198f1de-7c1a-7000-8000-${String(++n).padStart(12, "0")}`, person_id: "0198f1de-7c1a-7000-8000-0000000000aa", kind: "water", happened_at: "2026-12-26T08:00:00.000Z", day: "2026-12-26", source: "tap", sure: "confirmed", data: { ml: 250 }, replaces: null, gone: false, made_at: "2026-12-26T08:00:00.000Z", ...o });
const ml = (lines: Line[]) => current(lines).map((e) => (e.data as { ml: number }).ml);

describe("versions of a log", () => {
  it("shows the last fix, and each log once", () => {
    const a = line(), b = line({ replaces: a.id, data: { ml: 300 } }), c = line({ replaces: b.id, data: { ml: 350 } });
    expect(ml([c, a, b, line({ data: { ml: 100 }, happened_at: "2026-12-26T07:00:00.000Z" })])).toEqual([100, 350]);
  });
  it("shows one of two fixes made apart, the same one whatever the order they come in", () => {
    const a = line(), b = line({ replaces: a.id, data: { ml: 300 }, made_at: "2026-12-26T09:00:00.000Z" }), c = line({ replaces: a.id, data: { ml: 400 }, made_at: "2026-12-26T10:00:00.000Z" });
    expect(ml([a, b, c])).toEqual([400]);
    expect(ml([c, b, a])).toEqual([400]);
    expect(ml([c, b])).toEqual([400]); // The first line never came.
  });
  it("lets a fix win over what it fixed, even from a phone whose clock is a year ahead", () => {
    const a = line(), ahead = line({ replaces: a.id, data: { ml: 300 }, made_at: "2027-12-26T09:00:00.000Z" }), after = line({ replaces: ahead.id, data: { ml: 200 } });
    expect(ml([a, ahead, after])).toEqual([200]);
  });
  it("shows nothing once removed, not even a fix that arrives later, and says what to empty", () => {
    const a = line(), b = line({ replaces: a.id }), gone = line({ replaces: b.id, data: null, gone: true }), late = line({ replaces: a.id, data: { ml: 900 }, made_at: "2030-01-01T00:00:00.000Z" });
    expect(ml([a, b, gone, late])).toEqual([]);
    expect(emptied([a, b, gone, late]).map((l) => [l.id, l.data])).toEqual([[a.id, null], [b.id, null], [late.id, null]]);
    expect(emptied([a, b])).toEqual([]);
  });
  it("does not hang on lines that replace each other", () => {
    const a = line(), b = line({ replaces: a.id }); a.replaces = b.id;
    expect(versions([a, b]).flat()).toHaveLength(2);
    expect(newest([a, b])).toBeNull();
  });
  it("keeps quiet about a line it can't read", () => {
    expect(current([line({ kind: "dance" as never, data: { steps: 4 } as never }), line({ data: { hours: 7 } as never })])).toEqual([]);
  });
});

describe("days", () => {
  it("turns over at 4 am where the person is", () => {
    expect(dayOf("2026-12-26T19:30:00Z", "Asia/Kolkata")).toBe("2026-12-26"); // 1:00 am on the 27th
    expect(dayOf("2026-12-26T22:29:59Z", "Asia/Kolkata")).toBe("2026-12-26"); // 3:59
    expect(dayOf("2026-12-26T22:30:00Z", "Asia/Kolkata")).toBe("2026-12-27"); // 4:00
    expect(dayOf("2026-12-26T22:30:00Z", "America/New_York")).toBe("2026-12-26");
    expect(dayOf("2026-12-31T20:00:00Z", "Asia/Kolkata")).toBe("2026-12-31"); // New year, 1:30 am
  });
  it("holds on the days the clocks change", () => {
    expect(dayOf("2026-03-08T07:59:00Z", "America/New_York")).toBe("2026-03-07"); // 3:59 am, an hour after the jump
    expect(dayOf("2026-03-08T08:00:00Z", "America/New_York")).toBe("2026-03-08");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("tells the real time from a wrong clock, and still does once the clock is put right", () => {
    const seen = Date.parse("2026-12-26T06:30:00Z"), later = seen + 3_600_000;
    for (const ahead of [3 * 3_600_000, 400 * 86_400_000, -3 * 3_600_000, -400 * 86_400_000]) {
      expect(realTime(later + ahead, { seen, ahead }), `${ahead} still wrong`).toBe(later);
      expect(realTime(later, { seen, ahead }), `${ahead} put right`).toBe(later);
    }
    expect(realTime(later, undefined)).toBe(later);
    expect(realTime(later + 5000, { seen, ahead: 5000 })).toBe(later + 5000); // A few seconds are the time the answer took.
  });
  it("makes ids the contract takes, all different", () => {
    const ids = Array.from({ length: 500 }, newId);
    expect(new Set(ids).size).toBe(500);
    expect(ids.every((id) => z.uuid().safeParse(id).success)).toBe(true);
  });
});
