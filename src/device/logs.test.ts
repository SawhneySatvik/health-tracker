import { readFileSync } from "node:fs";
import { readCard } from "@taal/cards";
import { NOBODY, type Entry, type PlanItem } from "@taal/store";
import { describe, expect, it } from "vitest";
import { HomeAsk } from "@/home-turn";
import { grant, toldAtHome, toLog, usualOf } from "./logs";
import { newWeek, type Held } from "./person";

const cards = ["squat", "sit_to_stand", "knee_push_up", "plank", "glute_bridge"].map((id) => readCard(readFileSync(`content/moves/${id}.yaml`, "utf8"), id));
const held = (entries: Entry[] = []): Held => ({ profile: { ...NOBODY, name: "Asha", ready_at: "2026-12-26T05:00:00Z", setup: { screen: [false, false, false, false, false, false, false, true], goal: "stronger", days: 3, minutes: 20 } }, entries, now: new Date("2026-12-26T06:00:00Z"), zone: "Asia/Kolkata", cards });
const log = (kind: string, data: object, day = "2026-12-26", more = {}) => ({ id: crypto.randomUUID(), person_id: "p", kind, data, day, happened_at: `${day}T02:00:00Z`, source: "voice", sure: "said", replaces: null, gone: false, ...more }) as unknown as Entry;
const meal = (day: string, dish: string) => log("meal", { slot: "breakfast", items: [{ dish, how_much: "2 piece" }] }, day), names = (p: readonly PlanItem[], day: string) => p.filter((i) => i.day === day && i.kind === "move").length;

describe("what the talk at home may know and do", () => {
  it("tells the server a shape it takes, with nothing from Mind in it", () => {
    const h = held([log("sleep", { hours: 6 }), log("mood", { is: "low" }), log("note", { words: "secret" })]), told = toldAtHome(h, newWeek(h), (e) => `${e.kind} ${JSON.stringify(e.data)}`, () => "Saturday");
    expect(HomeAsk.safeParse({ ...told, words: "x", language: "en", realm: "food", now: h.now.toISOString(), only_log: false, aloud: true, said: [] }).error).toBeUndefined();
    expect(JSON.stringify(told)).not.toMatch(/"low"|secret|screen/); expect(told.about.facts).toEqual(['Today: sleep {"hours":6}']); expect(told.about.week).toHaveLength(7);
  });
  it("knows a usual breakfast only after three days of it", () => {
    const days = ["2026-12-23", "2026-12-24", "2026-12-25"]; expect(usualOf(days.map((d) => meal(d, "idli")), "2026-12-26")).toEqual({ breakfast: [{ dish: "idli", how_much: "2 piece" }] }); expect(usualOf([meal(days[0], "idli"), meal(days[1], "idli"), meal(days[2], "poha")], "2026-12-26")).toEqual({});
  });
  it("writes down only kinds and numbers that can be", () => {
    const l = (kind: string, data: object) => toLog({ kind, data: data as never, happened_at: "2026-12-26T02:00:00Z", time: "now", sure: "said", piece: "" }, "voice");
    expect(l("sleep", { hours: 6 })).toMatchObject({ kind: "sleep", data: { hours: 6 } }); expect(l("sleep", { hours: 60 })).toBeNull(); expect(l("note", { words: "x" })).toBeNull(); expect(l("set", { move: "squat" })).toBeNull(); expect(l("robot", {})).toBeNull();
  });
  it("moves a whole day to the next free one, all or nothing", () => {
    const h = held(), week = newWeek(h), day = week.find((i) => i.kind === "move")!.day, n = names(week, day), r = grant(h, week, { do: "shift", what: "all", day });
    expect(r.no).toBeNull(); expect(names(r.plan, day)).toBe(0); expect(r.plan.filter((i) => i.kind === "move")).toHaveLength(week.filter((i) => i.kind === "move").length); expect(n).toBeGreaterThan(1);
    expect(grant(h, week, { do: "shift", what: "all", day, to_day: "2026-12-20" })).toEqual({ plan: week, no: "unknown_day" }); expect(grant(h, week, { do: "add", what: "handstand", day }).no).toBe("unknown_id");
  });
  it("picks what comes instead, when nobody named it", () => {
    const h = held(), week = newWeek(h), day = week.find((i) => i.kind === "move" && i.what.startsWith("squat"))!.day, r = grant(h, week, { do: "swap", what: "squat", day });
    expect(r.no).toBeNull(); expect(names(r.plan, day)).toBe(names(week, day)); expect(r.plan.some((i) => i.day === day && i.what.startsWith("squat"))).toBe(false); expect(grant(h, week, { do: "swap", what: "plank", day: "2027-01-01" }).no).toBe("not_in_plan");
  });
});
