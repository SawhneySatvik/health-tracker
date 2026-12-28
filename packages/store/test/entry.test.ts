import { describe, expect, it } from "vitest";
import { Entry } from "../src/index.ts";

const base = { id: "0198f1de-7c1a-7000-8000-000000000001", person_id: "0198f1de-7c1a-7000-8000-000000000002", happened_at: "2026-12-26T08:10:00+05:30", day: "2026-12-26", source: "voice", sure: "said", replaces: null, gone: false };
describe("a log", () => {
  it("takes each kind in its own shape", () => {
    expect(Entry.safeParse({ ...base, kind: "water", data: { ml: 250 } }).success).toBe(true);
    expect(Entry.safeParse({ ...base, kind: "meal", data: { slot: "breakfast", items: [{ dish: "poha", how_much: "1 plate", kcal: [220, 320] }] } }).success).toBe(true);
  });
  it("refuses a shape from another kind, an impossible number, and anything extra", () => {
    expect(Entry.safeParse({ ...base, kind: "water", data: { hours: 7 } }).success).toBe(false);
    expect(Entry.safeParse({ ...base, kind: "sleep", data: { hours: 70 } }).success).toBe(false);
    expect(Entry.safeParse({ ...base, kind: "water", data: { ml: 250, note: "felt sad" } }).success).toBe(false);
    expect(Entry.safeParse({ ...base, kind: "meal", data: { slot: "lunch", items: [{ dish: "dal", how_much: "1 bowl", kcal: [300, 100] }] } }).success).toBe(false);
  });
  it("knows a night read from Google Health, and no source it was never told of", () => {
    const night = { ...base, kind: "sleep", data: { hours: 5.8, from: "23:40", to: "06:10" }, sure: "confirmed" };
    expect(Entry.safeParse({ ...night, source: "google_health" }).success).toBe(true); expect(Entry.safeParse({ ...night, source: "watch" }).success).toBe(false);
  });
});
