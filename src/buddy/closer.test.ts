import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Entry, Medicine, PlanItem, Profile } from "@taal/store";
import { ACTS, closerOf, type Today } from "./closer.ts";
import { ABOUT_MOVING, CLOSE, type Show } from "./lists.ts";

// What leaves the device for the four, and that nothing does without its tick.

const now = new Date("2026-12-28T06:30:00Z"), zone = "Asia/Kolkata", day = "2026-12-28";
const log = (kind: string, at: string, data: object, more: object = {}) => ({ id: crypto.randomUUID(), person_id: "p", kind, data, happened_at: `${day}T${at}:00Z`, day, source: "tap", sure: "said", replaces: null, gone: false, ...more }) as unknown as Entry;
const set = (at: string, move = "sit_to_stand", more: object = {}, over: object = {}) => log("set", at, { move, card_version: 1, reps: 8, ...more }, over);
const meal = (slot: string, ...dishes: string[]) => log("meal", "03:00", { slot, items: dishes.map((dish) => ({ dish, how_much: "2 big ones", kcal: [200, 240] })) });
const dose = (medicine: string, taken = true, more: object = {}) => log("dose", "03:30", { medicine, taken }, more);
const pill = (name: string, ...times: string[]) => ({ id: "m", name, ingredient: "telmisartan", strength: "40 mg", times, food: "after", active: true }) as Medicine;
const HOLDS = new Set(["roti", "dal", "poha", "curd"]), TELMA = pill("Telma 40", "08:00"), GLYCO = pill("Glycomet", "20:00");
const of = (ticked: readonly Show[], entries: readonly Entry[], more: Partial<Today> = {}) => closerOf(ticked, { entries, medicines: [], dish: (id) => HOLDS.has(id), now, zone, on: false, ...more });
/** Everything a day can hold, with a secret in every field that takes words. */
const SECRET = "SECRET", DAY = [set("02:00", "sit_to_stand", { kg: 41, felt: "hard" }), log("workout", "02:30", { name: SECRET, minutes: 20, sets: 0 }), meal("breakfast", "roti", SECRET), log("sleep", "01:00", { hours: 5.2, from: "23:47", to: "05:13", felt: "poor" }), dose("Telma 40"),
  log("mood", "04:00", { is: "low" }), log("weight", "04:00", { kg: 91.7 }), log("pressure", "04:00", { high: 171, low: 99 }), log("sugar", "04:00", { mg_dl: 303, when: "fasting" }), log("pain", "04:00", { part: "knee", sharp: true }), log("note", "04:00", { words: SECRET }), log("unread", "04:00", { words: SECRET }), log("water", "04:00", { ml: 777 }), log("breath", "04:00", { which: "belly_breath", minutes: 5 })];

describe("what is put together for the four", () => {
  it("each only when it is ticked, for every choice there is, and with nothing ticked only the day", () => {
    for (let k = 0; k < 16; k++) { const ticked = CLOSE.filter((_, i) => k & (1 << i)); expect(Object.keys(of(ticked, DAY, { medicines: [TELMA], on: true })).sort()).toEqual(["day", ...ticked].sort()); }
    expect(of(["week", "plan", "last", "cheers"], DAY, { medicines: [TELMA], on: true })).toEqual({ day });
  });
  it("what isn't ticked isn't even looked at", () => {
    const shut = new Proxy([] as Medicine[], { get: () => { throw new Error("looked"); } }), dish = vi.fn(() => true); expect(of(["workout", "sleep"], DAY, { medicines: shut, dish })).toHaveProperty("sleep"); expect(dish).not.toHaveBeenCalled(); expect(() => of(["meds"], DAY, { medicines: shut })).toThrow("looked");
  });
  it("no word of theirs, no medicine, no reading, no weight, no mood and no pain is ever in it", () => {
    const said = JSON.stringify(of([...CLOSE], DAY, { medicines: [TELMA, GLYCO], on: true })); for (const w of [SECRET, "Telma", "telmi", "Glyco", "40", "mg", "knee", "low", "91", "171", "303", "777", "breath", "hard", "poor", "23:47", "05:13", "08:00", "kcal", "big"]) expect(said, w).not.toContain(w);
    expect(JSON.parse(said)).toEqual({ day, workout: { moves: ["sit_to_stand"], minutes: 21, reps: 8, on: true }, meals: { breakfast: ["roti", "other"] }, sleep: 5, meds: { taken: 1, of: 2 } });
  });
  it("a guess, what was taken back, and another day aren't in it, and nothing written down is null", () => {
    const none = { day, workout: null, meals: null, sleep: null, meds: { taken: 0, of: 1 } };
    for (const over of [{ sure: "guess" }, { gone: true }, { day: "2026-12-27" }]) expect(of([...CLOSE], [set("02:00"), meal("lunch", "dal"), log("sleep", "01:00", { hours: 6 }), dose("Telma 40")].map((e) => ({ ...e, ...over }) as Entry), { medicines: [TELMA] })).toEqual(none);
  });
  it("the day turns at four, where they are", () => { const late = new Date("2026-12-28T21:30:00Z"); expect(of(["sleep"], [log("sleep", "01:00", { hours: 6 })], { now: late })).toEqual({ day, sleep: 6 }); expect(of(["sleep"], [log("sleep", "01:00", { hours: 6 })], { now: new Date("2026-12-28T22:31:00Z") })).toEqual({ day: "2026-12-29", sleep: null }); });
});

describe("a workout", () => {
  const of_ = (...e: Entry[]) => of(["workout"], e).workout;
  it("is the movements of ours, about how long, and how many", () => {
    expect(of_(set("02:00"), set("02:03"), set("02:07", "wall_push_up", { reps: 10 }))).toEqual({ moves: ["sit_to_stand", "wall_push_up"], minutes: 8, reps: 26, on: false });
    // The hours between two workouts aren't time spent moving.
    expect(of_(set("02:00"), set("09:00"))!.minutes).toBe(2); expect(of_(log("workout", "02:00", { name: "walk", minutes: 30, sets: 0 }))).toEqual({ moves: ["walk"], minutes: 30, reps: 0, on: false });
  });
  it("something in their own words is counted, and not named", () => { expect(of_(log("workout", "02:00", { name: "kabaddi with Rohan", minutes: 30, sets: 0 }))).toEqual({ moves: [], minutes: 30, reps: 0, on: false }); expect(of_(set("02:00", "Hello you!"))!.moves).toEqual([]); });
  it("a breath is no workout, and a set of none isn't either", () => { expect(of_(log("breath", "02:00", { which: "belly_breath", minutes: 5 }), set("02:00", "squat", { reps: 0 }))).toBeNull(); });
  it("can be going on before anything is counted", () => { expect(of(["workout"], [], { on: true }).workout).toEqual({ moves: [], minutes: 0, reps: 0, on: true }); });
});

describe("meals, sleep and medicines", () => {
  it("at most twelve dishes, and every meal of the day keeps its place", () => {
    const many = Array.from({ length: 20 }, (_, n) => `dish_${n}`), all = of(["meals"], ["breakfast", "lunch", "snack", "dinner"].map((s) => meal(s, ...many)), { dish: () => true }).meals!; expect(Object.values(all).map((d) => d.length)).toEqual([3, 3, 3, 3]); expect(of(["meals"], [meal("lunch", ...many)], { dish: () => true }).meals!.lunch).toHaveLength(12);
  });
  it("a dish that isn't in our table is only something else, and food at no named meal is in between", () => { expect(of(["meals"], [meal("lunch", "Telma 40 with milk", "my chest hurts", "dal"), meal("other", "curd")]).meals).toEqual({ lunch: ["other", "dal"], snack: ["curd"] }); });
  it("sleep is the last night they wrote down, to the half hour, and never one from Google Health", () => { const at = (h: number, more: object = {}, when = "01:00") => log("sleep", when, { hours: h }, more), s = (...e: Entry[]) => of(["sleep"], e).sleep; expect(s(at(6.3))).toBe(6.5); expect(s(at(6), at(7, {}, "02:00"))).toBe(7); expect(s(at(6), at(8, { source: "google_health" }, "02:00"))).toBe(6); expect(s(at(8, { source: "google_health" }))).toBeNull(); });
  it("medicines are two numbers: what is due today, and what they said they took", () => {
    const m = (medicines: Medicine[], ...e: Entry[]) => of(["meds"], e, { medicines }).meds; expect(m([TELMA, GLYCO], dose("telma 40"))).toEqual({ taken: 1, of: 2 }); expect(m([TELMA, GLYCO], dose("Telma 40"), dose("Glycomet"))).toEqual({ taken: 2, of: 2 }); expect(m([{ ...GLYCO, times: ["08:00", "20:00"] }], dose("Glycomet"))).toEqual({ taken: 1, of: 2 });
    // Skipped on purpose, or waiting for its yes: it doesn't count, and nothing says so.
    expect(m([TELMA], dose("Telma 40", false))).toEqual({ taken: 0, of: 1 }); expect(m([TELMA], dose("Telma 40", true, { sure: "guess" }))).toEqual({ taken: 0, of: 1 }); expect(m([TELMA, { ...GLYCO, active: false }], dose("Telma 40"))).toEqual({ taken: 1, of: 1 });
    // When it can't be told for sure, nothing is said.
    expect(m([])).toBeNull(); expect(m([TELMA], dose("Telma 40"), dose("Telma 40"))).toBeNull(); expect(m([TELMA, pill("Crocin")], dose("Telma 40"))).toBeNull(); expect(m([TELMA, pill("telma 40", "20:00")])).toBeNull(); expect(m([{ ...TELMA, active: false }])).toBeNull();
  });
  it("our own words for a walk are ids like the others", () => { for (const a of ACTS) expect(a).toMatch(/^[a-z0-9_]+$/); });
});

describe("what the device really sends", () => {
  let mine: Pick<Profile, "marks" | "medicines">, entries: Entry[], sent: { do?: string; closer?: Record<string, unknown> }[], pair: { state: string; mine: { shares: boolean; shows: Show[]; quiet_ok: boolean } }, table: number;
  const store = { account: () => ({ name: "a" }), person: () => ({ id: "p", local: false }), profile: () => mine, saveProfile: async () => {}, watch: () => () => {}, all: () => entries, week: () => [] as PlanItem[] };
  beforeEach(() => {
    vi.resetModules(); vi.useFakeTimers({ now, toFake: ["Date"] }); vi.stubEnv("NEXT_PUBLIC_TAAL_BUDDY", "on"); vi.doMock("@/device/example", () => ({ inExample: () => false })); vi.doMock("@/device/taal", () => ({ openTaal: async () => store, caught: async () => {}, heardAll: async () => {}, zoneHere: () => zone })); vi.doMock("@/screens/shell/languages", () => ({ shownNow: () => "en" }));
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} }); vi.stubGlobal("addEventListener", () => {}); vi.stubGlobal("removeEventListener", () => {});
    mine = { marks: [], medicines: [TELMA, GLYCO] }; entries = DAY; sent = []; table = 200; pair = { state: "on", mine: { shares: true, shows: [], quiet_ok: false } };
    vi.stubGlobal("fetch", vi.fn(async (path: string, o?: RequestInit) => {
      if (path.startsWith("/api/food")) return Response.json({ dishes: { roti: "roti" } }, { status: table }); const a = o?.body ? JSON.parse(String(o.body)) : {}; if (a.do) sent.push(a); if (a.do === "change") pair.mine.shows = a.tick ? (a.tick.on ? [...pair.mine.shows, a.tick.show] : pair.mine.shows.filter((s) => s !== a.tick.show)) : a.shows ?? pair.mine.shows;
      return Response.json(a.do === "show" ? { kept: true } : { in: true, agreed: true, ended: false, pair: { side: "person", me: "Meena", other: "Ravi", until: "2027-01-02T06:00:00.000Z", app: false, seen_as: null, them: null, nudges: [], left: 3, can: [], ...pair } });
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); vi.doUnmock("@/device/example"); vi.doUnmock("@/device/taal"); vi.doUnmock("@/screens/shell/languages"); vi.resetModules(); });
  const load = (close = true) => { vi.stubEnv("NEXT_PUBLIC_TAAL_CLOSE", close ? "on" : ""); return import("@/device/buddy"); }, shows = () => sent.filter((a) => a.do === "show"), settle = () => new Promise((r) => setTimeout(r, 20));

  it.each(CLOSE)("%s goes after its own tick, and with the other three ticked it doesn't", async (part) => {
    const b = await load(); await b.lookBuddy(); await settle(); await b.sendShown(); expect(shows().length).toBeGreaterThan(0); expect(shows().every((a) => !("closer" in a))).toBe(true);
    await b.changeBuddy({ shows: CLOSE.filter((p) => p !== part) }); await settle(); expect(Object.keys(shows().at(-1)!.closer!)).not.toContain(part); expect(Object.keys(shows().at(-1)!.closer!)).toHaveLength(4);
    for (const show of CLOSE.filter((p) => p !== part)) await b.changeBuddy({ tick: { show, on: false } }); await b.changeBuddy({ tick: { show: part, on: true }, yes: "2027-01-02T06:00:00.000Z" }); await settle(); expect(Object.keys(shows().at(-1)!.closer!)).toEqual(["day", part]);
    await b.changeBuddy({ tick: { show: part, on: false } }); await settle(); expect(shows().at(-1)).not.toHaveProperty("closer"); for (const w of [SECRET, "Telma", "Glyco"]) expect(JSON.stringify(sent)).not.toContain(w);
  });
  it("nothing of it goes before the buddy has said yes, or with the switch off, whatever is ticked", async () => {
    pair = { state: "asked", mine: { shares: true, shows: [...CLOSE], quiet_ok: false } }; let b = await load(); await b.lookBuddy(); await settle(); expect(shows()).toHaveLength(1); expect(shows()[0]).not.toHaveProperty("closer");
    vi.resetModules(); sent = []; pair.state = "on"; b = await load(false); await b.lookBuddy(); await settle(); expect(shows()).toHaveLength(1); expect(shows()[0]).not.toHaveProperty("closer");
    vi.resetModules(); sent = []; b = await load(); await b.lookBuddy(); await settle(); expect(Object.keys(shows()[0].closer!)).toHaveLength(5);
  });
  it.each(CLOSE)("%s: taken back in another tab, or on another phone, it doesn't leave this one any more, though this one hasn't heard of it", async (part) => {
    pair.mine.shows = [...CLOSE]; const b = await load(); await b.lookBuddy(); await settle(); expect(Object.keys(shows().at(-1)!.closer!)).toContain(part); const n = shows().length;
    pair.mine.shows = CLOSE.filter((p) => p !== part); entries = [...DAY, meal("lunch", "roti"), set("05:00"), log("sleep", "05:00", { hours: 8 }), dose("Glycomet")]; await b.sendShown(); await settle(); expect(shows().length).toBeGreaterThan(n); for (const a of shows().slice(n)) expect(a.closer).not.toHaveProperty(part);
    // Nor when somebody new hasn't said yes yet, or when nobody can say how it stands.
    const m = shows().length; pair.state = "asked"; entries = [...entries, set("05:30")]; await b.sendShown(); await settle(); expect(shows().slice(m).every((a) => !("closer" in a))).toBe(true);
  });
  it("in the made-up example every switch does what it says, by the same rule, and nothing is sent to anybody", async () => {
    vi.doMock("@/device/example", () => ({ inExample: () => true })); vi.doMock("@/screens/shell/languages", async (real) => ({ ...(await real<object>()), shownNow: () => "en" })); vi.stubGlobal("fetch", vi.fn(async (path: string) => Response.json(path.startsWith("/api/food") ? { dishes: { roti: "Roti" } } : []))); const b = await load(), { answer } = await import("@/screens/example/pair");
    const at = async () => ((await answer("/api/buddy?language=en")) as { ok: { pair: { until: string; mine: { shows: Show[] }; seen_as: object } } }).ok.pair;
    // Asked three times at once while the clock goes on, it is one pair with one yes.
    let tick = 0; vi.stubGlobal("fetch", vi.fn(async (path: string) => { await new Promise((r) => setTimeout(r, 5 * ++tick)); vi.setSystemTime(+new Date() + 7); return Response.json(path.startsWith("/api/food") ? { dishes: { roti: "Roti" } } : []); })); const all = await Promise.all([at(), at(), at()]); expect(new Set(all.map((p) => p.until)).size).toBe(1); expect((await at()).until).toBe(all[0].until);
    const { until, mine: { shows: first } } = await at(); expect(first).toEqual(["week", "cheers"]);
    expect(await b.changeBuddy({ tick: { show: "last", on: true } })).toBeNull(); expect((await at()).mine.shows).toEqual(["week", "last", "cheers"]); expect(await b.changeBuddy({ tick: { show: "last", on: false } })).toBeNull(); expect((await at()).mine.shows).toEqual(first);
    for (const show of CLOSE) {
      for (const yes of [undefined, "2027-01-02T06:00:00.000Z"]) expect(await b.changeBuddy({ tick: { show, on: true }, ...(yes && { yes }) })).toBe("none"); await b.changeBuddy({ shows: [...first, show] }); expect((await at()).mine.shows).toEqual(first); expect((await at()).seen_as).not.toHaveProperty(show);
      expect(await b.changeBuddy({ tick: { show, on: true }, yes: until })).toBeNull(); expect((await at()).mine.shows).toEqual([...first, show]); expect((await at()).seen_as).toHaveProperty(show); await b.changeBuddy({ tick: { show, on: false } }); expect((await at()).seen_as).not.toHaveProperty(show);
    }
    expect(vi.mocked(fetch).mock.calls.every(([path]) => /^\/api\/(food|cards)\/en$/.test(String(path)))).toBe(true);
  });
  it("without our table of dishes all of it waits, because a dish can't be told from their own words, and then it goes", async () => {
    pair.mine.shows = ["meals", "sleep"]; table = 500; const b = await load(); await b.lookBuddy(); await settle(); expect(shows()).toHaveLength(1); expect(shows()[0]).not.toHaveProperty("closer"); table = 200; await b.sendShown(); expect(shows().at(-1)!.closer).toEqual({ day, meals: { breakfast: ["roti", "other"] }, sleep: 5 });
  });
  it("a workout is going on while it does, is said again every few minutes, and after a danger sign has simply ended", async () => {
    pair.mine.shows = ["workout"]; const b = await load(), on = () => (shows().at(-1)!.closer!.workout as { on: boolean }).on; b.moving(true); await b.lookBuddy(); await settle(); expect(on()).toBe(true); const n = shows().length;
    await b.sendShown(); expect(shows()).toHaveLength(n); vi.setSystemTime(+now + 5 * 60_000); await b.sendShown(); expect(shows()).toHaveLength(n + 1); expect(on()).toBe(true);
    mine.marks = [{ kind: "today_over", until: "2026-12-28T22:30:00.000Z" }]; await b.sendShown(); expect(on()).toBe(false); const danger = shows().at(-1); mine.marks = []; vi.setSystemTime(+now + 9 * 60_000); await b.sendShown(); expect(on()).toBe(true); b.moving(false); await b.sendShown(); expect(shows().at(-1)).toEqual(danger);
  });
  it("the two new lines are never said aloud, because the coach has no recording of them, and the one about moving waits like the others", async () => {
    const line = (what: string, i: number) => ({ id: `0e8a7f8e-3f5c-4c55-9a57-1f2f0c1d0b0${i}`, what, day, seen: false }), b = await load(); Object.assign(pair, { nudges: [line("tonight", 1), line("eat", 2), line("proud", 3)] });
    await b.lookBuddy(); expect(await b.latestNudge()).toMatchObject({ what: "proud" }); expect(ABOUT_MOVING).toEqual(["go", "kind", "tonight"]);
  });
});
