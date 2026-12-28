import { readdirSync, readFileSync } from "node:fs";
import { readCard } from "@taal/cards";
import { newId, NOBODY, type Entry, type Medicine, type PlanItem, type Profile } from "@taal/store";
import { describe, expect, it } from "vitest";
import { newWeek, type Held } from "@/device/person";
import en from "../../../content/words/en.json";
import { fill, type Say } from "../shell/words";
import { beatsOf, homeClock, hours, realDay } from "./real";

const say: Say = (k, b) => fill((en as Record<string, string>)[k], b), cards = ["squat", "sit_to_stand"].map((id) => readCard(readFileSync(`content/moves/${id}.yaml`, "utf8"), id));
const at = (ist: string) => new Date(`2026-12-26T${ist}:00+05:30`), NO = [false, false, false, false, false, false, false, true] as Profile["setup"]["screen"];
const held = (now: string, p: Partial<Profile> = {}, entries: Entry[] = []): Held => ({ profile: { ...NOBODY, ready_at: "2026-12-24T06:00:00Z", ...p, setup: { screen: NO, goal: "stronger", ...p.setup } }, entries, now: at(now), zone: "Asia/Kolkata", cards });
const log = (kind: string, data: object, ist = "08:00", more: object = {}) => ({ id: newId(), person_id: newId(), kind, data, happened_at: at(ist).toISOString(), day: "2026-12-26", source: "voice", sure: "said", replaces: null, gone: false, ...more }) as unknown as Entry;
const med = (name: string, times: string[]): Medicine => ({ id: newId(), name, ingredient: "", strength: null, times, food: "any", active: true });
const day = (h: Held, plan: PlanItem[] = newWeek(h)) => realDay({ held: h, plan }, say);

describe("a real day", () => {
  it("shows today's workout with its reasons, and never calls itself a sample", () => {
    const d = day(held("09:00")); expect(d.sample).toBe(false); expect(d.realms.move[0]).toMatchObject({ go: "start", href: "/move/now" }); expect(d.realms.move[0].next).toMatch(/^Squat.*\d+ minutes\.$/); expect(d.realms.move[0].why.length).toBeGreaterThan(0);
  });
  it("sends someone with chest pain to a doctor, with breathing still open", () => {
    const d = day(held("09:00", { setup: { screen: [true, false, false, false, false, false, false, true] } })); expect(d.realms.move[0].next).toMatch(/doctor/); expect(d.realms.move[0].href).toMatch(/breath/); expect(d.gentle).toBe(true); expect(d.today.some((e) => e.href === "/move/now")).toBe(false);
  });
  it("tells somebody under 18 that Taal is for adults, with a plan or without", () => {
    const young = held("09:00", { birth_year: 2010 }); for (const plan of [newWeek(held("09:00")), []]) { const { realms } = day(young, plan); expect(realms.move).toHaveLength(1); expect(realms.move[0]).toMatchObject({ next: say("setup.about.adult"), href: "/move/now?do=belly_breath" }); }
  });
  it("puts what happened first and what is to come after it, in order", () => {
    const d = day(held("14:00", {}, [log("sleep", { hours: 6.83 }, "06:10"), log("meal", { slot: "breakfast", items: [{ dish: "poha", how_much: "1 plate" }] }, "07:30", { sure: "guess" })]));
    expect(d.today.filter((e) => e.done).map((e) => [e.time, e.what, e.guess ?? false])).toEqual([["6:10", "Slept 6 h 50", false], ["7:30", "1 plate poha", true]]);
    expect(d.today.filter((e) => !e.done).map((e) => e.what)).toEqual(["Lunch", "Squat", "Dinner"]); expect(d.realms.food[0].next).toMatch(/lunch/);
  });
  it("ticks off doses one by one, and says which is late", () => {
    const p = { medicines: [med("Glycomet 500", ["08:00", "20:00"])] };
    expect(day(held("09:00", p)).realms.health[1].next).toMatch(/was due at 8:00/);
    const one = day(held("09:00", p, [log("dose", { medicine: "Glycomet 500", taken: true })])); expect(one.today.filter((e) => e.tick && "dose" in e.tick)).toHaveLength(1); expect(one.realms.health[1].next).toMatch(/at 8:00/);
    expect(day(held("21:00", p, [log("dose", { medicine: "Glycomet 500", taken: true }), log("dose", { medicine: "Glycomet 500", taken: true }, "20:05")])).realms.health[1].next).toMatch(/Every medicine/);
  });
  it("counts sets of one movement on one line", () => { const s = () => log("set", { move: "squat", card_version: 1, reps: 8 }); const d = day(held("19:00", {}, [s(), s(), s()])); expect(d.today.find((e) => e.realm === "move" && e.done)).toMatchObject({ what: "Squat, 3 sets", logs: [expect.any(String), expect.any(String), expect.any(String)] }); });
  it("promises a lighter tomorrow only where tomorrow has a workout", () => {
    const h = held("19:00"), plan = newWeek(h).map((i) => (i.day === "2026-12-26" ? { ...i, state: "done" as const } : i)), next = (p: PlanItem[]) => realDay({ held: h, plan: p, rest: "Tomorrow you rest." }, say).realms.move[0].next;
    const other = plan.filter((i) => i.day !== "2026-12-27"), move = { ...plan.find((i) => i.kind === "move")!, id: newId(), day: "2026-12-27", state: "to_do" as const };
    expect(next([...other, move])).toBe(en["day.move.done"]); expect(next(other)).toBe("Tomorrow you rest.");
  });
  it("says why today is lighter", () => expect(day(held("09:00", {}, [log("sleep", { hours: 5 })])).why).toMatch(/You slept 5 hours/));
  it("says how much of a dish without saying its name twice", () => {
    const eaten = (dish: string, how_much: string) => day(held("14:00", {}, [log("meal", { slot: "lunch", items: [{ dish, how_much }] })])).today.find((e) => e.done && e.realm === "food")?.what;
    expect([eaten("roti", "2 roti"), eaten("dal", "0.5 katori"), eaten("pani puri", "1 plate, 6 pieces"), eaten("honey", "2 spoons"), eaten("egg", "1 egg")]).toEqual(["2 roti", "½ katori dal", "1 plate pani puri", "2 spoon honey", "1 egg"]);
  });
  it("hides food numbers for someone who should not see them", () => {
    const meal = log("meal", { slot: "breakfast", items: [{ dish: "poha", how_much: "1 plate", protein_g: [4, 7] }] });
    expect(day(held("14:00", {}, [meal])).realms.food[0].why.join()).toMatch(/4 to 7 g/); expect(day(held("14:00", { marks: [{ kind: "no_weight_goals", until: null }] }, [meal])).realms.food[0].why.join()).not.toMatch(/\d/);
  });
  it("counts beats from the day setup was finished, and rest as one", () => {
    const h = held("09:00", {}, [log("water", { ml: 250 })]), rest = { ...newWeek(h)[0], id: newId(), day: "2026-12-25", kind: "rest", what: "rest" };
    expect(beatsOf({ held: h, plan: [rest] })).toEqual(["open", "rest", "done", "open", "open", "open", "open"]);
  });
  it("tells the time and the hours the way people do", () => { expect([homeClock("18:05"), homeClock("00:30"), homeClock("12:00")]).toEqual(["6:05", "12:30", "12:00"]); expect([hours(7, say), hours(6.5, say)]).toEqual(["7 hours", "6 h 30"]); });
  it("only names movements that exist for the body behind each tab", () => {
    const ids = new Set(["moves", "breaths"].flatMap((d) => readdirSync(`content/${d}`)).map((f) => f.replace(".yaml", ""))), all = Object.values(day(held("09:00")).realms).flat();
    expect(all.flatMap((t) => t.shows ?? []).filter((id) => !ids.has(id))).toEqual([]);
    expect(all.filter((t) => t.place !== "thali" && !t.shows).map((t) => t.id)).toEqual([]); // food keeps its film, everything else has a body
  });
});
