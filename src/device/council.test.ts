import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { readdirSync, readFileSync } from "node:fs";
import { readCard, type Card } from "@taal/cards";
import type { Small } from "@taal/rules";
import { NOBODY, openStore, type Entry, type PlanItem, type Profile } from "@taal/store";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { PlanAsk, type PlanIdea } from "@/plan-turn";
import file from "../../content/food/small.json";
import { meet } from "./council";
import { askOf, due, mark, settle } from "./ideas";
import { changePlan, newWeek, type Held } from "./person";

const cards: Card[] = ["content/moves", "content/breaths"].flatMap((f) => readdirSync(f).filter((n) => /^[a-z0-9_]+\.yaml$/.test(n)).map((n) => readCard(readFileSync(`${f}/${n}`, "utf8"), n.slice(0, -5))));
const small = file.ideas.map((s) => ({ id: s.id, holds: s.holds, food_types: s.suits, helps: s.helps })) as unknown as Small[];
const NOW = new Date("2026-12-28T09:00:00+05:30"), TODAY = "2026-12-28", TOMORROW = "2026-12-29";
const held = (o: Partial<Profile> = {}, entries: Entry[] = [], now = NOW): Held => ({ now, zone: "Asia/Kolkata", cards, small, entries, profile: { ...NOBODY, birth_year: 1992, ready_at: `${TODAY}T01:00:00Z`, ...o, setup: { goal: "stronger", days: 3, minutes: 30, place: "home", kit: ["dumbbells"], food_type: "veg", screen: [false, false, false, false, false, false, false, true], doctor_agreed: false, height_cm: 165, weight_kg: 62, sex: "woman", ...o.setup } } });
let n = 0;
const entry = (kind: string, data: object, o: object = {}) => ({ id: `e${n++}`, person_id: "p", kind, data, happened_at: `${TODAY}T02:00:00Z`, day: TODAY, source: "voice", sure: "said", replaces: null, gone: false, ...o }) as unknown as Entry;
const row = (id: string, day = TODAY, what = `${id} 2x10`, o: Partial<PlanItem> = {}): PlanItem => ({ id: crypto.randomUUID(), day, slot: "18:00", kind: "move", what, why: ["goal:stronger"], state: "to_do", entry_id: null, ...o });
const say = (o: Partial<PlanIdea> & { change: PlanIdea["change"] }): PlanIdea => ({ from: "health", round: 1, day: TODAY, why: "sleep", words: "One set less of [what].", against: [], ...o });
const lighten = (what: string, o: Partial<PlanIdea> = {}) => say({ change: { on: "move", do: "lighten", what }, ...o });

describe("what leaves the device for the specialists", () => {
  const SECRET = /zebra/i, secret = (s: string) => `Zebra ${s}`;
  // Every place where a person's own words, or the name of a medicine, can be.
  const life = held({
    name: secret("name"), concerns: [{ id: "c1", kind: "condition", what: secret("illness"), state: "now" }, { id: "c2", kind: "allergy", what: secret("nut"), state: "now" }, { id: "c3", kind: "injury", what: secret("knee"), state: "old" }] as never,
    medicines: [{ id: "m1", name: secret("tablet"), ingredient: secret("salt"), strength: secret("40"), times: ["08:00"], food: "after", active: true }] as never,
  }, [
    entry("sleep", { hours: 4.5, note: secret("dream") }), entry("mood", { is: "low", note: secret("sad") }), entry("pain", { part: secret("elbow"), level: 4 }), entry("pain", { part: "knee", side: "left" }), entry("note", { text: secret("letter") }), entry("dose", { medicine: secret("tablet"), taken: true }),
    entry("meal", { slot: "breakfast", items: [{ dish: secret("curry"), how_much: secret("bowl") }] }), entry("symptom", { what: secret("cough") }),
  ]);
  it("holds nothing the person said, no medicine and no illness, for a day or for a week", () => {
    for (const about of ["day", "week"] as const) { const sent = JSON.stringify(askOf(life, newWeek(life), { seen: [] }, about, "hi")); expect(JSON.stringify(life)).toMatch(SECRET); expect(sent).not.toMatch(SECRET); expect(sent).toMatch(/"mood":"low"/); expect(sent).toMatch(/"pain":\["elsewhere","knee"\]/); }
  });
  it("couldn't hold it either: every field is a number, a date, a clock or a word from a list", () => {
    const open: string[] = [];
    const walk = (s: { type?: string; enum?: unknown; const?: unknown; format?: string; pattern?: string; properties?: Record<string, never>; items?: never; anyOf?: never[]; additionalProperties?: unknown }, at: string) => {
      if (s.type === "string" && !s.enum && s.const === undefined && !s.format && !s.pattern) open.push(at);
      if (s.type === "object" && s.additionalProperties !== false) open.push(`${at} takes more`);
      for (const [k, v] of Object.entries(s.properties ?? {})) walk(v, `${at}.${k}`); if (s.items) walk(s.items, `${at}[]`); for (const v of s.anyOf ?? []) walk(v, at);
    };
    walk(z.toJSONSchema(PlanAsk) as never, "ask"); expect(open).toEqual([]);
  });
  it("tells no food numbers, and says little protein only once the day is over, never to someone who asked for no such talk", () => {
    const eaten = [entry("meal", { slot: "lunch", items: [{ dish: "tea", how_much: "1 cup", kcal: [30, 60], protein_g: [1, 2] }] })], evening = new Date("2026-12-28T21:00:00+05:30"), of = (h: Held) => askOf(h, newWeek(h), { seen: [] }, "day", "en").reasons;
    expect(of(held({}, eaten))).not.toContain("protein_low"); expect(of(held({}, eaten, evening))).toContain("protein_low"); expect(of(held({ marks: [{ kind: "no_weight_goals", until: null }] }, eaten, evening))).not.toContain("protein_low");
    expect(JSON.stringify(askOf(held({}, eaten, evening), [], { seen: [] }, "day", "en"))).not.toMatch(/kcal|bmi|weight|height|_kg/);
  });
  it("offers only movements this person may do", () => { const h = held({}, [entry("pain", { part: "knee" })]), a = askOf(h, newWeek(h), { seen: [] }, "day", "en"); expect(a.moves).not.toContain("squat"); expect(a.moves.length).toBeGreaterThan(5); expect(askOf(held({ setup: { screen: [true, false, false, false, false, false, false, false] } as never }), [], { seen: [] }, "day", "en").moves).toEqual([]); });
  it("marks what is the person's own, and what last night has changed already", () => {
    const h = held({}, [entry("sleep", { hours: 5.5 })]), plan = [row("goblet_squat"), row("one_arm_row", TODAY, "one_arm_row 1x10"), row("floor_press", TOMORROW, "floor_press 2x10", { why: ["you_asked"] })], a = askOf(h, plan, { seen: [] }, "day", "en");
    expect(a.days[0].lines.map((l) => [l.id, l.sets, l.kept])).toEqual([["goblet_squat", 1, true], ["one_arm_row", 1, false]]); expect(a.days[1].lines[0].kept).toBe(true);
  });
  it("offers no food change where food is for a doctor to plan", () => { for (const what of ["kidney", "heart_failure", "eating_disorder"]) { const h = held({ concerns: [{ id: "c", kind: "condition", what, state: "now" }] as never }); expect(askOf(h, newWeek(h), { seen: [] }, "week", "en").small, what).toEqual([]); } });
  it("offers no food change to someone who took this week's out, chose it or has done it", () => {
    const h = held(), week = newWeek(h), meal = week.find((i) => i.kind === "meal")!, less = week.filter((i) => i !== meal), smalls = (p: PlanItem[], seen: string[] = []) => askOf(h, p, { seen }, "week", "en").small.length;
    expect(smalls(week)).toBeGreaterThan(3); expect(smalls(less)).toBeGreaterThan(3); expect(smalls(less, [mark(meal)])).toBe(0); expect(smalls([...less, { ...meal, why: ["you_asked"] }])).toBe(0); expect(smalls([...less, { ...meal, state: "done" }])).toBe(0);
  });
});

describe("what the rules make of the ideas", () => {
  const tired = held({}, [entry("sleep", { hours: 5.5 })]);
  it("takes a good one, keeps the line's id, and writes down the reason in full", () => {
    const plan = [row("goblet_squat", TOMORROW)], h = held({}, [entry("mood", { is: "low" })]), r = settle(h, plan, [lighten("goblet_squat", { day: TOMORROW, why: "mood" })], { seen: [] });
    expect(r.plan).toEqual([{ ...plan[0], what: "goblet_squat 1x10", why: ["goal:stronger", "mood:low"] }]); expect(r.ideas).toMatchObject([{ from: "health", outcome: "taken", rule: null, why: ["mood:low"], words: "One set less of [what]." }]);
  });
  it("refuses a reason that isn't so, whatever the server said", () => { const plan = [row("goblet_squat")]; for (const why of ["sleep", "pain", "worked", "mood", "gentle", "protein_low"] as const) { const r = settle(held(), plan, [lighten("goblet_squat", { why })], { seen: [] }); expect(r.plan, why).toEqual(plan); expect(r.ideas[0].outcome).toBe("dropped"); } });
  it("counts hard work only for a movement that uses the same muscles", () => {
    const sets = [1, 2, 3].map((k) => entry("set", { move: "floor_press", set: k, reps: 10 }, { day: "2026-12-27", happened_at: `2026-12-27T1${k}:00:00Z` })), h = held({}, sets), plan = [row("floor_press", TOMORROW), row("goblet_squat", TOMORROW)], less = (what: string) => settle(h, plan, [lighten(what, { day: TOMORROW, why: "worked" })], { seen: [] }).ideas[0];
    expect(askOf(h, plan, { seen: [] }, "day", "en")).toMatchObject({ reasons: expect.arrayContaining(["worked"]) }); expect(less("floor_press")).toMatchObject({ outcome: "taken", why: [expect.stringMatching(/^worked:(chest|shoulders|arm_back)$/)] }); expect(less("goblet_squat")).toMatchObject({ outcome: "dropped", rule: "reason:none" });
  });
  it("doesn't take off a set that the short night has taken off already", () => { const plan = [row("goblet_squat")], r = settle(tired, plan, [lighten("goblet_squat")], { seen: [] }); expect(r.plan).toEqual(plan); expect(r.ideas[0]).toMatchObject({ outcome: "dropped", rule: "already_done" }); });
  it("never touches what the person asked for, or brings back what they took out", () => {
    const own = [row("goblet_squat", TOMORROW, "goblet_squat 3x10", { why: ["you_asked"] })], low = held({}, [entry("mood", { is: "low" })]); expect(settle(low, own, [lighten("goblet_squat", { day: TOMORROW, why: "mood" })], { seen: [] })).toMatchObject({ plan: own, ideas: [{ rule: "you_asked" }] });
    const add = say({ from: "move", why: "goal", day: TOMORROW, change: { on: "move", do: "add", what: "bird_dog" } }), plan = [row("floor_press", TOMORROW)]; expect(settle(held(), plan, [add], { seen: [] }).ideas[0].outcome).toBe("taken"); expect(settle(held(), plan, [add], { seen: [`${TOMORROW} bird_dog`] })).toMatchObject({ plan, ideas: [{ rule: "you_asked" }] });
  });
  it("lets a stronger voice stop a weaker one, for a true reason, and not the other way round", () => {
    const plan = [row("one_arm_row", TOMORROW)], h = held({}, [entry("mood", { is: "low" })]), swap = (from: "move" | "health", by: "move" | "health", why: "mood" | "sleep") => settle(h, plan, [say({ from, day: TOMORROW, why: "mood", change: { on: "move", do: "swap", what: "one_arm_row", to: "superman" }, against: [{ by, why }] })], { seen: [] }).ideas[0];
    expect(swap("move", "health", "mood")).toMatchObject({ outcome: "dropped", rule: "against:health" }); expect(swap("move", "health", "sleep").outcome).toBe("taken"); expect(swap("health", "move", "mood").outcome).toBe("taken");
  });
  it("isn't confused by a food line left over from last week", () => {
    const old = row("sprouts", "2026-12-21", "sprouts", { kind: "meal", slot: "meal", why: ["one_change"] }), now = row("sprouts", TODAY, "sprouts", { kind: "meal", slot: "meal", why: ["one_change"] }), food = (change: PlanIdea["change"], plan: PlanItem[]) => settle(held(), plan, [say({ from: "food", why: "goal", change })], { seen: [] });
    const swapped = food({ on: "meal", do: "swap", what: "sprouts", to: "curd_at_lunch" }, [old, now]); expect(swapped.ideas[0].outcome).toBe("taken"); expect(swapped.plan).toEqual([old, { ...now, what: "curd_at_lunch", why: ["goal:stronger"] }]);
    expect(food({ on: "meal", do: "add", what: "curd_at_lunch" }, [old]).ideas[0].outcome).toBe("taken");
  });
  it("leaves what is done alone", () => { const plan = [row("goblet_squat", TODAY, "goblet_squat 2x10", { state: "done" })]; expect(settle(held({}, [entry("mood", { is: "low" })]), plan, [lighten("goblet_squat", { why: "mood" })], { seen: [] })).toMatchObject({ plan, ideas: [{ rule: "not_in_plan" }] }); });
});

describe("when they are asked", () => {
  const plan = [row("goblet_squat"), row("one_arm_row", TOMORROW)];
  it("is once a day, once a week, and once after a very short night or a pain", () => {
    expect(due(held(), plan, [])).toEqual([`week:${TODAY}`, `day:${TODAY}`]); expect(due(held(), plan, [`week:${TODAY}`, `day:${TODAY}`])).toEqual([]);
    const after = [`week:${TODAY}`, `day:${TODAY}`]; expect(due(held({}, [entry("sleep", { hours: 4.9 })]), plan, after)).toEqual([`sleep:${TODAY}`]); expect(due(held({}, [entry("sleep", { hours: 5 })]), plan, after)).toEqual([]); expect(due(held({}, [entry("pain", { part: "knee" })]), plan, after)).toEqual([`pain:${TODAY}`]);
    // Half past three at night is still the same day.
    expect(due(held({}, [], new Date("2026-12-29T03:30:00+05:30")), plan, after)).toEqual([]); expect(due(held({}, [], new Date("2026-12-29T04:30:00+05:30")), plan, after)).toEqual([`day:${TOMORROW}`]);
  });
  it("is never before setup, without a plan, or on a day that ended in danger", () => { expect(due(held({ ready_at: null }), plan, [])).toEqual([]); expect(due(held(), [], [])).toEqual([]); expect(due(held({ marks: [{ kind: "today_over", until: "2026-12-28T22:30:00Z" }] }), plan, [])).toEqual([]); });
});

describe("a meeting", () => {
  const low = held({}, [entry("mood", { is: "low" })]), idea = lighten("one_arm_row", { day: TOMORROW, why: "mood" });
  const open = async (plan = [row("goblet_squat"), row("one_arm_row", TOMORROW)]) => { const s = await openStore({ name: `c${n++}`, engine: { indexedDB: new IDBFactory(), IDBKeyRange }, zone: () => "Asia/Kolkata", now: () => +NOW, signal: { online: () => false, watch: () => () => {} } }); await s.savePlan(plan); return s; };
  it("changes the plan, keeps what was said, and isn't held twice", async () => {
    const s = await open(), by = vi.fn(async () => [idea]); expect(await meet(s, () => low, "en", by)).toBe(true); expect(s.week()[1]).toMatchObject({ what: "one_arm_row 1x10", why: ["goal:stronger", "mood:low"] });
    expect(s.council()).toMatchObject({ tried: [`week:${TODAY}`, `day:${TODAY}`], seen: [`${TODAY} goblet_squat`, `${TOMORROW} one_arm_row`], ideas: [{ from: "health", outcome: "taken" }] });
    expect(await meet(s, () => low, "en", by)).toBe(false); expect(by).toHaveBeenCalledTimes(1); await s.close();
  });
  it("leaves the plan as it was when it fails, and doesn't try again that day", async () => {
    const s = await open(), before = s.week(), by = vi.fn(async (): Promise<PlanIdea[]> => { throw new Error("503"); }); await expect(meet(s, () => low, "en", by)).rejects.toThrow(); expect(s.week()).toEqual(before); expect(s.council().ideas).toEqual([]);
    expect(await meet(s, () => low, "en", by)).toBe(false); expect(by).toHaveBeenCalledTimes(1); await s.close();
  });
  it("gives way to a change the person made while they were thinking", async () => {
    const s = await open(), by = async () => { await s.savePlan(changePlan(low, s.week(), { on: "move", do: "swap", what: "one_arm_row", to: "superman" }, TOMORROW).plan); return [idea]; };
    expect(await meet(s, () => low, "en", by)).toBe(false); expect(s.week()[1]).toMatchObject({ what: expect.stringMatching(/^superman /), why: expect.arrayContaining(["you_asked"]) }); expect(s.council().ideas).toMatchObject([{ outcome: "dropped", rule: "not_in_plan" }]); await s.close();
  });
  it("doesn't take its own swap for something the person took out", async () => {
    const s = await open([row("goblet_squat"), row("sprouts", TODAY, "sprouts", { kind: "meal", slot: "meal", why: ["one_change"] })]); await meet(s, () => held(), "en", async () => [say({ from: "food", why: "goal", change: { on: "meal", do: "swap", what: "sprouts", to: "curd_at_lunch" } })]);
    expect(s.council().seen).toEqual([`${TODAY} goblet_squat`, `${TODAY} curd_at_lunch`]); await s.close();
  });
  it("remembers what the person took out until the week is over, however often they meet", async () => {
    const meal = row("sprouts", TODAY, "sprouts", { kind: "meal", slot: "meal", why: ["one_change"] }), s = await open([row("goblet_squat"), row("one_arm_row", TOMORROW), meal]), asked: string[][] = []; let h = held(); const by = async (a: PlanAsk) => { asked.push(a.small); return []; };
    await meet(s, () => h, "en", by); await s.savePlan(s.week().filter((i) => i.id !== meal.id && !i.what.startsWith("one_arm_row")));
    h = held({}, [entry("sleep", { hours: 4.5 })]); await meet(s, () => h, "en", by); h = held({}, [...h.entries, entry("pain", { part: "knee" })]); await meet(s, () => h, "en", by);
    expect(asked.map((x) => x.length > 0)).toEqual([true, false, false]); expect(s.council().seen).toContain(`${TOMORROW} one_arm_row`);
    // A new week starts afresh.
    h = held({}, [], new Date("2027-01-04T09:00:00+05:30")); await s.savePlan([...s.week(), row("goblet_squat", "2027-01-04")]); await meet(s, () => h, "en", by); expect(asked[3].length).toBeGreaterThan(0); expect(s.council().seen).toEqual(["2027-01-04 goblet_squat"]); await s.close();
  });
  it("changes nothing when a workout ended in danger in the meantime", async () => {
    const s = await open(), before = s.week(); let now = low; const by = async () => { now = held({ marks: [{ kind: "today_over", until: "2026-12-28T22:30:00Z" }] }, low.entries); return [idea]; };
    expect(await meet(s, () => now, "en", by)).toBe(false); expect(s.week()).toEqual(before); expect(s.council().ideas).toEqual([]); await s.close();
  });
});
