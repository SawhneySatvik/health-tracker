import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SIGNS } from "@taal/rules";
import type { Entry, PlanItem, Profile } from "@taal/store";
import { overUntil } from "@taal/store/day";
import { BuddyAsk } from "@/buddy/shapes";

const kept = new Map<string, string>(), storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
const tellers = new Set<() => void>(); let mine: Pick<Profile, "marks"> = { marks: [] };
const store = { account: () => ({ name: "a" }), person: () => ({ id: "p", local: false }), profile: () => mine, saveProfile: async (p: Partial<Profile>) => { mine = { ...mine, ...p }; tellers.forEach((t) => t()); }, watch: (t: () => void) => { tellers.add(t); return () => void tellers.delete(t); }, all: () => [] as Entry[], week: () => [] as PlanItem[] };
vi.mock("@/switches", () => ({ SWITCHES: { buddy: true, push: true } }));
let example = false;
vi.mock("./example", () => ({ inExample: () => example }));
let caught: Promise<void> = Promise.resolve();
vi.mock("./taal", () => ({ openTaal: async () => store, caught: () => caught, heardAll: () => caught, zoneHere: () => "Asia/Kolkata" }));

const now = new Date("2026-12-26T06:00:00Z"), zone = "Asia/Kolkata";
const log = (kind: string, day: string, data: object, more: object = {}) => ({ id: crypto.randomUUID(), person_id: "p", kind, data, happened_at: `${day}T06:00:00Z`, day, source: "tap", sure: "said", replaces: null, gone: false, ...more }) as unknown as Entry;
const item = (day: string, kind: string, what: string, state = "to_do") => ({ id: crypto.randomUUID(), day, slot: "18:00", kind, what, why: ["pain:knee"], state, entry_id: null }) as PlanItem;
const set = (day: string, move = "squat", more: object = {}) => log("set", day, { move, card_version: 1, reps: 8, kg: 40, felt: "hard" }, more);

beforeEach(() => { vi.stubGlobal("localStorage", storage); vi.stubGlobal("addEventListener", () => {}); vi.stubGlobal("removeEventListener", () => {}); vi.resetModules(); kept.clear(); example = false; mine = { marks: [] }; tellers.clear(); caught = Promise.resolve(); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const load = () => import("./buddy"), held = () => JSON.parse(kept.get("taal.hold") ?? "null"), heard = () => vi.waitFor(() => { expect(held()).not.toBeNull(); expect(held()).not.toHaveProperty("tell"); });

describe("what a buddy may be told", () => {
  it("is the days moved, the rest days, the days with a workout, and one name", async () => {
    const { shownOf } = await load();
    const plan = [item("2026-12-25", "rest", "rest"), item("2026-12-26", "move", "squat 3x8"), item("2026-12-27", "meal", "dal"), item("2026-12-28", "move", "plank 2x30s"), item("2026-12-28", "meal", "dal"), item("2027-01-09", "rest", "rest")];
    expect(shownOf([set("2026-12-24"), log("workout", "2026-12-20", { name: "walk", minutes: 20, sets: 0 }), set("2026-12-19", "plank")], plan, now, zone)).toEqual({
      days: [{ day: "2026-12-20", what: "moved" }, { day: "2026-12-24", what: "moved" }, { day: "2026-12-25", what: "rest" }, { day: "2026-12-27", what: "rest" }], plan: ["2026-12-26", "2026-12-28"], last: "squat",
    });
  });
  it("is the same whatever else is on this device", async () => {
    const { shownOf } = await load(), plan = [item("2026-12-26", "move", "squat 3x8")], few = [set("2026-12-25")];
    const more = [log("meal", "2026-12-26", { slot: "lunch", items: [{ dish: "SECRET", how_much: "1" }] }), log("sleep", "2026-12-26", { hours: 3 }), log("mood", "2026-12-26", { is: "low" }), log("weight", "2026-12-26", { kg: 91 }), log("pressure", "2026-12-26", { high: 170, low: 99 }), log("sugar", "2026-12-26", { mg_dl: 300, when: "fasting" }),
      log("dose", "2026-12-26", { medicine: "SECRET", taken: false }), log("pain", "2026-12-26", { part: "knee", sharp: true }), log("note", "2026-12-26", { words: "SECRET" }), log("unread", "2026-12-26", { words: "SECRET" }), log("water", "2026-12-26", { ml: 200 }), log("breath", "2026-12-26", { which: "belly_breath", minutes: 5 })];
    expect(shownOf([...few, ...more], plan, now, zone)).toEqual(shownOf(few, plan, now, zone));
    const said = JSON.stringify(shownOf([...few, ...more], plan, now, zone));
    for (const w of ["SECRET", "knee", "low", "91", "40", "hard", "why"]) expect(said).not.toContain(w);
    // the day isn't called missed anywhere: it just isn't there
    expect(said).not.toContain("2026-12-24");
  });
  it("fits the shape our server takes, and nothing more does", async () => {
    const { shownOf } = await load(), t = shownOf([set("2026-12-25"), set("2026-12-26")], [item("2026-12-27", "rest", "rest"), item("2026-12-28", "move", "squat 3x8")], now, zone);
    expect(BuddyAsk.safeParse({ do: "show", ...t, zone }).success).toBe(true); expect(BuddyAsk.safeParse({ do: "show", ...t, zone, kg: 1 }).success).toBe(false); expect(Object.keys(t).sort()).toEqual(["days", "last", "plan"]);
  });
  it("leaves out a log that was taken back, one that is a guess, and a set of none", async () => {
    const { shownOf } = await load();
    expect(shownOf([set("2026-12-26", "squat", { gone: true }), set("2026-12-25", "plank", { sure: "guess" }), log("set", "2026-12-24", { move: "squat", card_version: 1, reps: 0 })], [], now, zone)).toEqual({ days: [], plan: [], last: null });
  });
  it("goes by the person's own day, which turns at four", async () => {
    const { shownOf } = await load(), late = new Date("2026-12-26T21:30:00Z"); // three at night on the 27th in Delhi
    expect(shownOf([set("2026-12-26")], [item("2026-12-26", "move", "squat 3x8")], late, zone)).toMatchObject({ days: [{ day: "2026-12-26", what: "moved" }], plan: ["2026-12-26"] });
  });
});

describe("while nobody has said yes", () => {
  const until = "2027-01-02T06:00:00.000Z", pair = (more: object = {}) => ({ side: "person", state: "asked", me: "Meena", other: "Ravi", until, mine: { shares: true, shows: [], quiet_ok: false }, app: false, seen_as: null, them: null, nudges: [], left: 3, can: [], ...more });
  const server = (now: () => object | null) => { const said: { do?: string; days?: object[] }[] = []; vi.stubGlobal("fetch", vi.fn(async (_path: string, asked?: RequestInit) => { const a = asked?.body ? JSON.parse(String(asked.body)) : {}; said.push(a); return Response.json(a.do === "show" ? { kept: true } : { in: true, agreed: true, ended: false, pair: now() }); })); return said; };
  it("the days are sent already, so that their first look isn't an empty one, and once is enough", async () => {
    vi.useFakeTimers({ now, toFake: ["Date"] }); store.all = () => [set("2026-12-26")]; const said = server(() => pair()), { lookBuddy, sendShown } = await load();
    await lookBuddy(); await vi.waitFor(() => expect(said.filter((a) => a.do === "show")).toHaveLength(1)); expect(said.find((a) => a.do === "show")).toEqual({ do: "show", days: [{ day: "2026-12-26", what: "moved" }], zone });
    expect(await sendShown()).toBe(false); store.all = () => []; expect(await sendShown()).toBe(true); expect(said.at(-1)).toEqual({ do: "show", days: [], zone });
  });
  it("with nobody asked, nothing goes", async () => { const said = server(() => null), { lookBuddy, sendShown } = await load(); await lookBuddy(); expect(await sendShown()).toBe(false); expect(said.some((a) => a.do === "show")).toBe(false); });
});

describe("after a danger sign", () => {
  const answers = (...all: (number | null)[]) => { const f = vi.fn((_path: string, _asked?: RequestInit) => { const s = all.shift(); return s ? Promise.resolve(new Response(JSON.stringify(s === 200 ? { kinds: [], workout: null, medicine: [] } : { why: s === 501 ? "closed" : "away" }), { status: s })) : Promise.reject(new Error("no signal")); }); vi.stubGlobal("fetch", f); return f; };
  const bodies = (f: ReturnType<typeof answers>) => f.mock.calls.map((c) => JSON.parse(String(c[1]?.body)));

  it("is quiet for the day, and after chest pain or fainting until they have moved", async () => {
    const { holdOf } = await load();
    expect(Object.fromEntries(SIGNS.map((s) => [s, holdOf(s)]))).toEqual({ despair: "today", emergency: "until_moved", starving: "today", dizzy: "today", low_sugar: "today", sharp_pain: "today" });
  });
  it("shows and says nothing for the rest of that day, and keeps no reason", async () => {
    vi.useFakeTimers({ now, toFake: ["Date"] }); answers(200); const { holdFor, hushed, latestNudge } = await load();
    expect(hushed({ marks: [] })).toBe(false); holdFor("despair"); expect(hushed({ marks: [] })).toBe(true); expect(await latestNudge()).toBeNull();
    expect([...kept.values()].join()).not.toMatch(/despair/); expect(hushed({ marks: [] }, new Date("2026-12-26T22:29:00Z"))).toBe(true); expect(hushed({ marks: [] }, new Date("2026-12-26T22:31:00Z"))).toBe(false);
  });
  it("goes by the mark on the person too, when this browser keeps nothing", async () => {
    const { hushed } = await load(); expect(hushed({ marks: [{ kind: "today_over", until: "2026-12-26T22:30:00.000Z" }] }, now)).toBe(true);
  });
  it("is told to the notifications once, and again later when there was no signal", async () => {
    vi.useFakeTimers({ now, toFake: ["Date"] }); const f = answers(null, 503, 200), { holdFor, sendHold } = await load();
    holdFor("emergency"); await vi.waitFor(() => expect(f).toHaveBeenCalledTimes(1)); await sendHold(); await sendHold(); await sendHold(); await sendHold();
    expect(f).toHaveBeenCalledTimes(3); expect(bodies(f).at(-1)).toEqual({ do: "hold", how: "until_moved" });
  });
  it("lets a lighter sign not shorten the quiet after chest pain", async () => {
    vi.useFakeTimers({ now, toFake: ["Date"] }); const f = answers(200, 200), { holdFor } = await load();
    holdFor("emergency"); await heard(); holdFor("dizzy"); await new Promise((r) => setTimeout(r, 20));
    expect(f).toHaveBeenCalledTimes(1); expect(held()).toMatchObject({ still: { until: "2026-12-26T22:30:00.000Z" } });
  });
  it("a sign for the made-up person in the example changes nothing for whoever holds the phone, and theirs doesn't reach the example", async () => {
    vi.useFakeTimers({ now, toFake: ["Date"] }); const f = answers(200, 200), { holdFor, hushed, sendHold } = await load();
    example = true; holdFor("emergency"); await sendHold(); await new Promise((r) => setTimeout(r, 10)); expect(kept.size).toBe(0); expect(f).not.toHaveBeenCalled(); example = false; expect(hushed({ marks: [] })).toBe(false);
    holdFor("dizzy"); expect(hushed({ marks: [] })).toBe(true); await heard(); example = true; expect(hushed({ marks: [] })).toBe(false);
  });
  it("a lighter sign the next day doesn't end the wait after chest pain, and whoever comes next on this device doesn't inherit it", async () => {
    vi.useFakeTimers({ now, toFake: ["Date"] }); answers(200, 200); const { holdFor, hushed, forgetHold } = await load(); holdFor("emergency"); await heard();
    vi.setSystemTime(new Date("2026-12-27T06:00:00Z")); holdFor("dizzy"); expect(held()).toMatchObject({ until: "2026-12-27T22:30:00.000Z", still: { until: "2026-12-26T22:30:00.000Z" } }); await heard(); forgetHold(); expect(kept.has("taal.hold")).toBe(false); expect(hushed({ marks: [] })).toBe(false);
  });
  it("after chest pain the buddy's lines about moving wait in the app too, until they have moved", async () => {
    vi.useFakeTimers({ now, toFake: ["Date"] }); const n = (what: string, i: number) => ({ id: `0e8a7f8e-3f5c-4c55-9a57-1f2f0c1d0b0${i}`, what, day: "2026-12-27", seen: false }), all = vi.spyOn(store, "all");
    vi.stubGlobal("fetch", vi.fn(async (path: string) => Response.json(path.startsWith("/api/push") ? { kinds: [], workout: null, medicine: [] } : { in: true, agreed: true, ended: false, pair: { side: "person", state: "on", other: "Ravi", mine: { shares: false }, nudges: [n("go", 1), n("kind", 2), n("here", 3)] } }))); const { holdFor, lookBuddy, latestNudge } = await load();
    holdFor("emergency"); vi.setSystemTime(new Date("2026-12-27T06:00:00Z")); await lookBuddy(); expect(await latestNudge()).toMatchObject({ what: "here" });
    all.mockReturnValue([set("2026-12-27")]); await lookBuddy(); expect(await latestNudge()).toMatchObject({ what: "go" });
    // taken back with undo: they haven't moved, so it waits again
    all.mockReturnValue([set("2026-12-27", "squat", { gone: true })]); await lookBuddy(); expect(await latestNudge()).toMatchObject({ what: "here" }); all.mockRestore();
  });
  it("doesn't send yesterday's any more, but does send the long one", async () => {
    vi.useFakeTimers({ now, toFake: ["Date"] }); const f = answers(null, null, 200), { holdFor, sendHold } = await load();
    holdFor("dizzy"); await vi.waitFor(() => expect(f).toHaveBeenCalledTimes(1)); vi.setSystemTime(new Date("2026-12-27T06:00:00Z")); await sendHold(); expect(f).toHaveBeenCalledTimes(1); expect(kept.has("taal.hold")).toBe(false);
    holdFor("emergency"); await vi.waitFor(() => expect(f).toHaveBeenCalledTimes(2)); vi.setSystemTime(new Date("2026-12-28T06:00:00Z")); await sendHold(); expect(f).toHaveBeenCalledTimes(3);
  });
  it("never throws into the danger screen, and is sent and kept in mind where nothing can be written down", async () => {
    vi.useFakeTimers({ now, toFake: ["Date"] });
    vi.stubGlobal("localStorage", { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); }, removeItem() { throw new Error("no"); } }); const f = answers(200), { holdFor, hushed } = await load();
    expect(() => holdFor("emergency")).not.toThrow(); await vi.waitFor(() => expect(f).toHaveBeenCalledTimes(1)); expect(hushed({ marks: [] })).toBe(true);
  });
  it("is said again when the first notification is switched on later, because our server had nobody to keep it for", async () => {
    vi.useFakeTimers({ now, toFake: ["Date"] }); const f = answers(200, 200, 200), { holdFor, holdAgain } = await load();
    await holdAgain(); expect(f).toHaveBeenCalledTimes(0);
    holdFor("dizzy"); await heard(); await holdAgain(); expect(bodies(f)).toEqual([{ do: "hold", how: "today" }, { do: "hold", how: "today" }]);
    vi.setSystemTime(new Date("2026-12-28T06:00:00Z")); await holdAgain(); expect(f).toHaveBeenCalledTimes(2); expect(kept.has("taal.hold")).toBe(false);
  });
  it("and after chest pain also days later, until they have moved", async () => {
    vi.useFakeTimers({ now, toFake: ["Date"] }); const f = answers(200, 200, 200), { holdFor, holdAgain } = await load(), all = vi.spyOn(store, "all");
    holdFor("emergency"); await heard();
    vi.setSystemTime(new Date("2026-12-28T06:00:00Z")); all.mockReturnValue([set("2026-12-26")]); await holdAgain(); expect(bodies(f)).toEqual([{ do: "hold", how: "until_moved" }, { do: "hold", how: "until_moved" }]);
    all.mockReturnValue([set("2026-12-27")]); await holdAgain(); expect(f).toHaveBeenCalledTimes(2); all.mockRestore();
  });
  it("a sign just before the day turns is quiet for 8 hours all the same", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-26T22:20:00Z"), toFake: ["Date"] }); answers(200); const { holdFor, hushed } = await load(); holdFor("dizzy");
    expect(hushed({ marks: [] }, new Date("2026-12-27T06:19:00Z"))).toBe(true); expect(hushed({ marks: [] }, new Date("2026-12-27T06:21:00Z"))).toBe(false);
  });
});

describe("the quiet, on all their devices", () => {
  const until = "2026-12-26T22:30:00.000Z", n = (what: string, i: number) => ({ id: `0e8a7f8e-3f5c-4c55-9a57-1f2f0c1d0b0${i}`, what, day: "2026-12-27", seen: false });
  const nudged = () => vi.stubGlobal("fetch", vi.fn(async (path: string) => Response.json(path.startsWith("/api/push") ? { kinds: [], workout: null, medicine: [] } : { in: true, agreed: true, ended: false, pair: { side: "person", state: "on", other: "Ravi", mine: { shares: false }, nudges: [n("go", 1), n("kind", 2)] } })));
  /** Runs what `keepShown` does a moment after a change, and waits for it. */
  const run = async (b: Awaited<ReturnType<typeof load>>) => { const stop = b.keepShown(store as never); await new Promise((r) => setTimeout(r, 2_700)); stop(); };

  it("the other device, which only has the mark, says no word about moving the next day, and none about calls", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-27T06:00:00Z"), toFake: ["Date"] }); nudged(); const { latestNudge, lookBuddy, ringHeld, hushed } = await load(), all = vi.spyOn(store, "all");
    mine = { marks: [{ kind: "quiet", until }, { kind: "still", until }] }; expect(hushed(mine, new Date("2026-12-26T12:00:00Z"))).toBe(true); expect(hushed(mine)).toBe(false);
    await lookBuddy(); expect(await latestNudge()).toBeNull(); expect(ringHeld(store as never)).toBe(true);
    all.mockReturnValue([set("2026-12-27")]); expect(ringHeld(store as never)).toBe(false); await lookBuddy(); expect(await latestNudge()).toMatchObject({ what: "go" }); all.mockRestore();
  });
  it("a mark that comes while the page is open takes the nudge away, and before the first news nothing about moving is said", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-27T06:00:00Z"), toFake: ["Date"] }); nudged(); let come = () => {}; caught = new Promise((ok) => { come = ok; }); const b = await load(), stop = b.keepShown(store as never);
    await b.lookBuddy(); expect(await b.latestNudge()).toBeNull(); come(); await vi.waitFor(async () => expect(await b.latestNudge()).toMatchObject({ what: "go" }));
    await store.saveProfile({ marks: [{ kind: "still", until }] }); expect(await b.latestNudge()).toBeNull(); stop();
  });
  it("the day they moved again is written down, taken off with an undo, and holds when the log has left the device", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-27T06:00:00Z"), toFake: ["Date"] }); nudged(); const b = await load(), all = vi.spyOn(store, "all"); mine = { marks: [{ kind: "no_weight_goals", until: null }, { kind: "still", until }] };
    all.mockReturnValue([set("2026-12-27")]); await run(b); expect(mine.marks).toEqual([{ kind: "no_weight_goals", until: null }, { kind: "still", until, moved: "2026-12-27" }]); expect(b.ringHeld(store as never)).toBe(false);
    all.mockReturnValue([set("2026-12-27", "squat", { gone: true })]); await run(b); expect(mine.marks[1]).toEqual({ kind: "still", until }); expect(b.ringHeld(store as never)).toBe(true);
    // a month on: the device keeps two weeks of logs, so this one is gone from here and was never taken back
    mine = { marks: [{ kind: "still", until, moved: "2026-12-27" }] }; all.mockReturnValue([]); vi.setSystemTime(new Date("2027-01-27T06:00:00Z")); await run(b); expect(mine.marks).toHaveLength(1); expect(b.ringHeld(store as never)).toBe(false);
    vi.setSystemTime(new Date("2027-02-27T06:00:00Z")); await run(b); expect(mine.marks).toEqual([]); all.mockRestore();
  }, 20_000);
  it("the worker of the notifications hears until when, and nothing else", async () => {
    vi.useFakeTimers({ now, toFake: ["Date"] }); nudged(); const box = new Map<string, string>(), put = async (k: string, r: Response) => void box.set(k, await r.text()); vi.stubGlobal("caches", { open: async () => ({ put }), delete: async () => { box.clear(); return true; } });
    const { holdFor, forgetHold } = await load(); holdFor("dizzy"); await vi.waitFor(() => expect(JSON.parse(box.get("/quiet")!)).toEqual({ until, moving: null }));
    holdFor("emergency"); await vi.waitFor(() => expect(JSON.parse(box.get("/quiet")!)).toEqual({ until, moving: expect.stringMatching(/^2027-02-24T06:00/) })); forgetHold(); await vi.waitFor(() => expect(box.size).toBe(0));
  });
  it("a friend with only a link is quiet until it is over, and what their own Taal knew before stays", async () => {
    vi.useFakeTimers({ now, toFake: ["Date"] }); const { holdNow, keepHold, quietHere, quietNow } = await import("./hold");
    // four in the morning, wherever the computer that runs this stands
    const until = overUntil(now, Intl.DateTimeFormat().resolvedOptions().timeZone);
    quietHere(); expect(quietNow()).toBe(true); expect(Object.keys(holdNow()!).sort()).toEqual(["tell", "until"]); expect(quietNow(Date.parse(until) - 60_000)).toBe(true); expect(quietNow(Date.parse(until) + 60_000)).toBe(false);
    keepHold({ until: "2026-12-20T22:30:00.000Z", still: { until: "2026-12-20T22:30:00.000Z" } }); quietHere(); expect(holdNow()).toMatchObject({ until, still: { until: "2026-12-20T22:30:00.000Z" } });
    keepHold(null); example = true; quietHere(); example = false; expect(kept.size).toBe(0);
  });
});
