import { NOBODY, type Entry, type PlanItem, type Profile } from "@taal/store";
import { describe, expect, it } from "vitest";
import type { Held } from "@/device/person";
import { cycles, doses, ladder, moods, nights, pains, readings, told, weightOff } from "./past";

let n = 0;
const entry = (day: string, kind: string, data: object, more: object = {}) => ({ id: String(n++), person_id: "p", kind, data, happened_at: `${day}T06:00:00Z`, day, source: "voice", sure: "said", replaces: null, gone: false, ...more }) as unknown as Entry;
const held = (entries: Entry[], profile: Partial<Profile> = {}): Held => ({ profile: { ...NOBODY, ready_at: "2026-12-10T06:00:00Z", ...profile }, entries, now: new Date("2026-12-26T06:00:00Z"), zone: "Asia/Kolkata", cards: [] });
/** Someone who answered the health questions, all with no. */
const WELL = { setup: { screen: [false, false, false, false, false, false, false, true] } } as Partial<Profile>;
const item = (day: string, kind: string) => ({ id: day + kind, day, slot: "18:00", kind, what: "x", why: [], state: "to_do", entry_id: null }) as unknown as PlanItem;

describe("what the squares show", () => {
  it("counts cycles from the day setup was finished, newest first", () => { expect(cycles(held([]), []).map((c) => c.start)).toEqual(["2026-12-24", "2026-12-17", "2026-12-10"]); expect(cycles(held([]), [])[0].now).toBe(true); });
  it("counts planned rest as a beat, but not a rest that is still to come", () => {
    const [now] = cycles(held([entry("2026-12-24", "water", { ml: 200 })]), [item("2026-12-25", "breath"), item("2026-12-26", "move"), item("2026-12-27", "breath")]);
    expect(now.beats.slice(0, 4)).toEqual(["done", "rest", "open", "open"]); expect(now).toMatchObject({ count: 2, complete: false });
  });
  it("completes a cycle at five, and nothing is lost by a missed day", () => { const days = [17, 18, 20, 21, 23].map((d) => entry(`2026-12-${d}`, "mood", { is: "okay" })); expect(cycles(held(days), [])[1]).toMatchObject({ count: 5, complete: true }); });
  it("leaves out what was taken back, what is a guess and what was never read", () => {
    const h = held([entry("2026-12-25", "sleep", { hours: 6 }, { gone: true, data: null }), entry("2026-12-24", "sleep", { hours: 5 }, { sure: "guess" }), entry("2026-12-23", "sleep", { hours: 7 }), entry("2026-12-22", "unread", { words: "slept 4 hours" })]);
    expect(nights(h).filter((x) => x.hours !== null)).toEqual([{ day: "2026-12-23", hours: 7 }]); expect(nights(h)).toHaveLength(14); expect(cycles(h, [])[1].beats.filter((b) => b === "done")).toHaveLength(1);
  });
  it("takes the last word on a day", () => { expect(moods(held([entry("2026-12-26", "mood", { is: "low" }), entry("2026-12-26", "mood", { is: "good" })])).at(-1)).toEqual({ day: "2026-12-26", is: "good" }); });
  it("hides weight while talk of weight is off, and keeps the rest", () => {
    const all = [entry("2026-12-20", "weight", { kg: 70 }), entry("2026-12-21", "sugar", { mg_dl: 140, when: "fasting" })];
    expect(readings(held(all, WELL)).map((r) => r.words.kind)).toEqual(["sugar", "weight"]); expect(readings(held(all, { ...WELL, marks: [{ kind: "no_weight_goals", until: null }] })).map((r) => r.words.kind)).toEqual(["sugar"]);
  });
  it("counts doses for each medicine that is still taken, and pain from the last 30 days", () => {
    const m = (name: string, active = true) => ({ id: name, name, ingredient: "", strength: null, times: [], food: "any", active }) as never;
    const h = held([entry("2026-12-20", "dose", { medicine: "Telma", taken: true }), entry("2026-12-21", "dose", { medicine: "Telma", taken: false }), entry("2026-11-01", "dose", { medicine: "Telma", taken: true }), entry("2026-12-22", "pain", { part: "knee", side: "left" })], { medicines: [m("Telma"), m("Old", false)] });
    expect(doses(h)).toEqual([{ name: "Telma", taken: 1, missed: 1 }]); expect(pains(h)).toEqual([{ day: "2026-12-22", part: "knee", side: "left" }]);
  });
});

describe("readings, drawn", () => {
  const at = (day: string, time: string, kind: string, data: object, more: object = {}) => entry(day, kind, data, { happened_at: `${day}T${time}:00+05:30`, ...more });
  const two = [at("2026-12-26", "20:10", "pressure", { high: 128, low: 79 }), at("2026-12-26", "08:05", "pressure", { high: 136, low: 84 }), at("2026-12-20", "08:00", "pressure", { high: 141, low: 90 })];

  it("keeps every reading of a day, oldest first, with the time where the person is", () => {
    expect(told(held(two), "pressure").map((r) => [r.day, r.at, r.high, r.low])).toEqual([["2026-12-20", "08:00", 141, 90], ["2026-12-26", "08:05", 136, 84], ["2026-12-26", "20:10", 128, 79]]);
    const l = ladder(told(held(two), "pressure"), "2026-12-26", 14, "pressure")!;
    expect(l.days).toHaveLength(14); expect(l.days.at(-1)!.marks).toHaveLength(2); expect(l.days.filter((d) => d.marks.length)).toHaveLength(2);
  });
  it("marks a guess and leaves out what was taken back", () => {
    const h = held([at("2026-12-25", "08:00", "sugar", { mg_dl: 142, when: "fasting" }, { sure: "guess" }), at("2026-12-24", "08:00", "sugar", { mg_dl: 150, when: "other" }, { gone: true, data: null }), at("2026-12-23", "08:00", "sugar", { mg_dl: 118, when: "after_food" })]);
    expect(told(h, "sugar").map((r) => [r.high, r.guess, r.when])).toEqual([[118, false, "after_food"], [142, true, "fasting"]]);
  });
  it("puts a reading as high as its number, and joins the two numbers of a pressure", () => {
    const l = ladder(told(held(two), "pressure"), "2026-12-26", 14, "pressure")!, [first] = l.days.find((d) => d.marks.length)!.marks;
    expect(l).toMatchObject({ step: 10, rows: 8, low: 79, high: 141 }); expect(first).toMatchObject({ from: 2, to: 7 }); expect(l.days.at(-1)!.marks.map((m) => [m.from, m.to])).toEqual([[1, 6], [0, 5]]);
  });
  it("takes a longer step when the numbers are far apart, so that it always fits", () => {
    const sugar = (...all: number[]) => ladder(told(held(all.map((mg_dl, n) => at("2026-12-26", `0${n + 5}:00`, "sugar", { mg_dl, when: "other" }))), "sugar"), "2026-12-26", 14, "sugar")!;
    expect(sugar(110, 150)).toMatchObject({ step: 10, rows: 5 }); expect(sugar(90, 310)).toMatchObject({ step: 20, rows: 12 }); expect(sugar(10, 1000).rows).toBeLessThanOrEqual(12); expect(sugar(120)).toMatchObject({ rows: 1, low: 120, high: 120 });
  });
  it("draws half kilos without losing one to rounding", () => { const l = ladder(told(held([at("2026-12-20", "08:00", "weight", { kg: 70.3 }), at("2026-12-26", "08:00", "weight", { kg: 71.5 })], WELL), "weight"), "2026-12-26", 14, "weight")!; expect(l).toMatchObject({ step: 0.5, rows: 4, low: 70.3, high: 71.5 }); });
  it("draws only the days asked for, and nothing at all when they are empty", () => {
    const old = told(held([at("2026-12-01", "08:00", "sugar", { mg_dl: 300, when: "other" }), at("2026-12-20", "08:00", "sugar", { mg_dl: 120, when: "other" })]), "sugar");
    expect(ladder(old, "2026-12-26", 14, "sugar")).toMatchObject({ high: 120 }); expect(ladder(old, "2026-12-26", 28, "sugar")).toMatchObject({ high: 300 }); expect(ladder(old.slice(0, 1), "2026-12-26", 14, "sugar")).toBeNull();
  });
  it("hides weight for everyone whose weight we don't talk about, and nothing else", () => {
    const all = [at("2026-12-26", "08:00", "weight", { kg: 70 }), at("2026-12-26", "08:00", "sugar", { mg_dl: 120, when: "other" })], tablet = { medicines: [{ id: "m", name: "Gliclazide 40", ingredient: "gliclazide", strength: null, times: [], food: "any", active: true }] } as Partial<Profile>;
    const off = (p: Partial<Profile>) => { const h = held(all, { ...WELL, ...p }); return [weightOff(h), told(h, "weight").length, told(h, "sugar").length, readings(h).length]; };
    expect(off({})).toEqual([null, 1, 1, 2]); expect(off({ marks: [{ kind: "no_weight_goals", until: null }] })).toEqual(["silent", 0, 1, 1]); expect(off(tablet)).toEqual(["kept", 0, 1, 1]); expect(off({ concerns: [{ id: "c", kind: "pregnancy", what: "pregnant", state: "now" }] })).toEqual(["kept", 0, 1, 1]);
  });
});
