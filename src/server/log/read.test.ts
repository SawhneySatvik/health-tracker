import { describe, expect, it, vi } from "vitest";
import { known } from "./mark.ts";
import { readLog, type Outside } from "./read.ts";
import type { Asked, Thing } from "./shape.ts";

const a: Asked = { words: "do roti khayi", language: "hi", now: new Date("2026-12-26T21:30:00+05:30"), zone: "Asia/Kolkata", medicines: [{ name: "Glimepiride", ingredient: "glimepiride", times: ["08:30"], food: "with", active: true }] };
const me = { visitor: "test", purse: "building" as const };
const things: Thing[] = [{ kind: "meal", what: "roti", amount: "do", time: "", how: "done" }];
const outside = (o: Partial<Outside>): Outside => ({ danger: async () => null, mark: async () => things, ...o });

describe("danger comes first", () => {
  it("asks nobody when the fixed words find it, and says what to do for someone whose medicine lowers sugar", async () => {
    const mark = vi.fn(), danger = vi.fn(), r = await readLog({ ...a, words: "sugar low ho gayi, do roti khayi" }, me, { danger, mark });
    expect(r).toMatchObject({ danger: { sign: "low_sugar" } }); expect(mark).not.toHaveBeenCalled(); expect(danger).not.toHaveBeenCalled();
  });
  it("throws the lines away when the check finds danger, and stops the marking", async () => {
    let stopped = false; const r = await readLog(a, me, outside({ danger: async () => "emergency", mark: (_, u) => new Promise((_yes, no) => u.signal.addEventListener("abort", () => { stopped = true; no(new Error("stopped")); })) }));
    expect(Object.keys(r)).toEqual(["danger"]); expect(stopped).toBe(true);
  });
  it("reads nothing when the check fails", async () => { expect(await readLog(a, me, outside({ danger: async () => { throw new Error("down"); } }))).toMatchObject({ unread: true, checked: false, words: expect.stringMatching(/\S/) }); });
  it("keeps the words unread when the marks fail", async () => { expect(await readLog(a, me, outside({ mark: async () => { throw new Error("down"); } }))).toEqual({ unread: true, checked: true }); expect(await readLog(a, me, outside({ mark: async () => null }))).toEqual({ unread: true, checked: true }); });
  it("treats a low reading as danger even when the check passed", async () => { expect(await readLog({ ...a, words: "sugar check ki, 61" }, me, outside({ mark: async () => [{ kind: "sugar", what: "sugar", amount: "61", time: "", how: "done" }] }))).toMatchObject({ danger: { sign: "low_sugar" } }); });
  it("doesn't read an order to the coach as a log", async () => { const mark = vi.fn(); expect(await readLog({ ...a, words: "ruko" }, me, outside({ mark }))).toEqual({ lines: [] }); expect(mark).not.toHaveBeenCalled(); });
});
describe("the hint for the model", () => {
  it("names the words we know, and doesn't take 'good' for jaggery or 'late' for a latte", () => {
    expect(known("I am late, good mood, 2 rotis and took Glimepiride", "en", a.medicines)).toEqual(["good (mood)", "rotis (meal)", "Glimepiride (medicine)"]);
  });
});
