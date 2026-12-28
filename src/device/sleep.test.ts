import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { readdirSync, readFileSync } from "node:fs";
import { readCard, type Card } from "@taal/cards";
import { NOBODY, openStore, type DeviceStore, type Entry } from "@taal/store";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Night } from "@/screens/sleep/answer";
import { askOf, due, settle } from "./ideas";
import { toldAtHome } from "./logs";
import { newWeek, personOf, planToday, type Held } from "./person";
import { addSaid, askNight, fromGoogle, isEarly, isLastNight, keepNight, minutesIn, own, sayNight, takeBack, written } from "./sleep";

const cards: Card[] = ["content/moves", "content/breaths"].flatMap((f) => readdirSync(f).filter((n) => /^[a-z0-9_]+\.yaml$/.test(n)).map((n) => readCard(readFileSync(`${f}/${n}`, "utf8"), n.slice(0, -5))));
const zone = "Asia/Kolkata", NOW = new Date("2026-12-28T09:00:00+05:30"), look = { now: NOW, zone }, TODAY = "2026-12-28";
const open = (now = NOW) => openStore({ name: "s", engine: { indexedDB: new IDBFactory(), IDBKeyRange }, zone: () => zone, now: () => +now, signal: { online: () => false, watch: () => () => {} } });
/** As Google gives it, in its own time. */
const slept = (minutes: number, woke = "2026-12-28T06:10:00+05:30"): Night => ({ is: "night", minutes, from: new Date(Date.parse(woke) - (minutes + 20) * 60_000).toISOString(), to: new Date(woke).toISOString() });
const heldBy = (s: DeviceStore): Held => ({ now: NOW, zone, cards, entries: s.all(), profile: { ...NOBODY, birth_year: 1992, ready_at: `${TODAY}T01:00:00Z`, setup: { goal: "stronger", days: 3, minutes: 30, screen: [false, false, false, false, false, false, false, true] } } });
const told = (hours: number, at = "2026-12-28T07:00:00+05:30") => ({ kind: "sleep" as const, data: { hours }, source: "voice" as const, sure: "said" as const, happened_at: at });
const nights = (s: DeviceStore) => s.all().filter((e) => e.kind === "sleep").map((e) => [minutesIn(e as Entry<"sleep">), e.source, e.sure]);
const hours = (s: DeviceStore) => personOf(heldBy(s)).facts.sleep_hours;
afterEach(() => vi.unstubAllGlobals());

describe("a night from Google Health on this device", () => {
  it("is written down for today, with its source and its two times", async () => {
    const s = await open(), { entry, before } = await keepNight(s, slept(430), 430, look);
    expect(before).toBeNull(); expect(s.all()).toEqual([entry]); expect(entry).toMatchObject({ kind: "sleep", source: "google_health", sure: "confirmed", day: TODAY, happened_at: "2026-12-28T00:40:00.000Z", data: { hours: 7.17, from: "22:40", to: "06:10" }, replaces: null }); expect(minutesIn(entry as Entry<"sleep">)).toBe(430);
    for (const m of [1, 239, 241, 299, 359, 361, 433, 719]) expect(minutesIn({ data: { hours: Math.round((m / 60) * 100) / 100 } } as Entry<"sleep">)).toBe(m);
  });
  it.each([[240, "four hours"], [299, "one minute under five"], [320, "a little over five"]])("%s minutes make the day lighter exactly as saying it does", async (m) => {
    const a = await open(), b = await open(), week = newWeek(heldBy(a)), plan = (s: DeviceStore) => planToday(heldBy(s), week), full = plan(a);
    await keepNight(a, slept(m), m, look); await b.add(told(Math.round((m / 60) * 100) / 100));
    const sets = (p: ReturnType<typeof plan>) => p.items.filter((i) => i.kind === "move").reduce((n, i) => n + Number(/ (\d+)x/.exec(i.what)?.[1] ?? 0), 0);
    expect(plan(a)).toEqual(plan(b)); expect(sets(plan(a))).toBeLessThan(sets(full)); expect(plan(a).why).toEqual([`sleep:${Math.round((m / 60) * 100) / 100}`]); expect(full.why).toEqual([]);
  });
  it("a usual night changes nothing", async () => { const s = await open(), week = newWeek(heldBy(s)), full = planToday(heldBy(s), week); await keepNight(s, slept(430), 430, look); expect(planToday(heldBy(s), week)).toEqual(full); });
  it("counts for someone who woke before four, when the day of a log hasn't turned yet", async () => {
    const early = slept(200, "2026-12-28T03:30:00+05:30"), s = await open(); expect(isLastNight(early, look)).toBe(true); await keepNight(s, early, 200, look); expect(hours(s)).toBe(3.33);
  });
  it("is last night only when it ended today", () => {
    expect(isLastNight(slept(400), look)).toBe(true); expect(isLastNight(slept(400, "2026-12-27T06:10:00+05:30"), look)).toBe(false); expect(isLastNight(slept(300, "2026-12-27T03:30:00+05:30"), look)).toBe(false);
    // At two in the morning it is still the day before, and its night is the one that ended that morning. One that ended just now has to wait for its own day.
    for (const [now, woke, early] of [["29T02:00", "29T01:05", true], ["29T02:00", "28T06:10", false], ["29T02:00", "28T23:30", false], ["29T04:30", "29T03:30", false], ["29T09:00", "29T06:10", false]] as const) expect(isEarly(slept(300, `2026-12-${woke}:00+05:30`), { now: new Date(`2026-12-${now}:00+05:30`), zone }), `${now} ${woke}`).toBe(early);
    expect(isLastNight(slept(400), { now: new Date("2026-12-29T02:00:00+05:30"), zone })).toBe(true); expect(isLastNight(slept(400), { now: new Date("2026-12-29T05:00:00+05:30"), zone })).toBe(false);
  });
  it("with other minutes is the person's word, still says where it came from, and leaves Google's times out", async () => {
    const s = await open(), { entry } = await keepNight(s, slept(430), 390, look); expect(entry).toMatchObject({ source: "google_health", sure: "said", data: { hours: 6.5 } }); expect(entry.data).not.toHaveProperty("from"); expect(own(written(s.all(), look))).toMatchObject({ data: { hours: 6.5 } });
  });
});

describe("what the person says and what Google says", () => {
  it("knows the person's own word, and doesn't take a nap or a nod for it", async () => {
    const s = await open(new Date("2026-12-28T18:00:00+05:30")), then = { now: new Date("2026-12-28T18:00:00+05:30"), zone }; expect(own(written(s.all(), then))).toBeNull();
    await s.add(told(1, "2026-12-28T15:00:00+05:30")); expect(written(s.all(), then)).toBeNull();
    await s.add(told(5)); expect(own(written(s.all(), then))).toMatchObject({ data: { hours: 5 } });
    const t = await open(); await keepNight(t, slept(430), 430, look); expect(written(t.all(), look)).not.toBeNull(); expect(own(written(t.all(), look))).toBeNull();
  });
  it("Google's number takes the place of theirs only when they choose it, and a change of mind brings theirs back", async () => {
    const s = await open(); await s.add(told(5)); expect(hours(s)).toBe(5);
    const kept = await keepNight(s, slept(430), 430, look); expect(nights(s)).toEqual([[430, "google_health", "confirmed"]]); expect(hours(s)).toBe(7.17);
    await takeBack(s, kept); expect(nights(s)).toEqual([[300, "voice", "said"]]); expect(hours(s)).toBe(5);
    const alone = await open(); await takeBack(alone, await keepNight(alone, slept(240), 240, look)); expect(alone.all()).toEqual([]);
  });
  it("a night said after Google's was kept wins, also when Google has the later hour", async () => {
    for (const woke of ["2026-12-28T06:10:00+05:30", "2026-12-28T08:40:00+05:30", "2026-12-28T03:30:00+05:30"]) {
      const s = await open(); await keepNight(s, slept(430, woke), 430, look); await addSaid(s, told(5), zone); expect(nights(s), woke).toEqual([[300, "voice", "said"]]); expect(hours(s)).toBe(5);
      const t = await open(); await keepNight(t, slept(430, woke), 430, look); await sayNight(t, 270, look); expect(nights(t), woke).toEqual([[270, "tap", "said"]]); expect(hours(t)).toBe(4.5);
    }
  });
  it("a night that was only half heard takes nothing away until it is confirmed", async () => {
    const s = await open(); await keepNight(s, slept(430, "2026-12-28T08:40:00+05:30"), 430, look); const guess = await addSaid(s, { ...told(5), sure: "guess" }, zone); expect(hours(s)).toBe(7.17);
    await s.fix(guess.id, guess.data); expect(hours(s)).toBe(5); await s.remove(s.all().at(-1)!.id); expect(hours(s)).toBe(7.17);
  });
  it("a nap, another day and every other log are added as they always were", async () => {
    const s = await open(new Date("2026-12-28T18:00:00+05:30")); await keepNight(s, slept(430), 430, { now: new Date("2026-12-28T18:00:00+05:30"), zone });
    await addSaid(s, told(1, "2026-12-28T15:00:00+05:30"), zone); await addSaid(s, told(8, "2026-12-27T07:00:00+05:30"), zone); await addSaid(s, { kind: "water", data: { ml: 250 }, source: "voice", sure: "said" }, zone);
    expect(nights(s)).toEqual([[480, "voice", "said"], [430, "google_health", "confirmed"], [60, "voice", "said"]]); expect(s.all()).toHaveLength(4);
  });
  it("said on this page, it stands at seven in the morning, or now when it is earlier", async () => {
    const at = async (now: string) => { const s = await open(new Date(now)); return (await sayNight(s, 300, { now: new Date(now), zone })).entry; };
    expect(await at("2026-12-28T15:00:00+05:30")).toMatchObject({ day: TODAY, happened_at: "2026-12-28T01:30:00.000Z", source: "tap", sure: "said", data: { hours: 5 } });
    expect(await at("2026-12-28T05:00:00+05:30")).toMatchObject({ day: TODAY, happened_at: "2026-12-27T23:30:00.000Z" }); expect(await at("2026-12-29T02:00:00+05:30")).toMatchObject({ day: TODAY, happened_at: "2026-12-28T01:30:00.000Z" });
  });
});

describe("no number from Google goes to a language model", () => {
  it.each([[430, 430], [240, 240], [240, 233]])("%s minutes, kept as %s: not in the talk, and not with the specialists", async (m, as) => {
    const s = await open(), empty = heldBy(s), week = newWeek(empty); await keepNight(s, slept(m), as, look); const h = heldBy(s), line = (e: Entry) => `${e.kind} ${JSON.stringify(e.data)}`;
    expect(personOf(h).facts.sleep_hours).not.toBeNull(); expect(h.entries.some(fromGoogle)).toBe(true);
    expect(toldAtHome(h, week, line, (d) => d)).toEqual(toldAtHome(empty, week, line, (d) => d)); expect(JSON.stringify(toldAtHome(h, week, line, (d) => d))).not.toContain("sleep");
    for (const about of ["day", "week"] as const) { const ask = askOf(h, week, { seen: [] }, about, "en"); expect(ask.facts.slept).toBeNull(); expect(ask.reasons).not.toContain("sleep"); expect(ask).toEqual(askOf(empty, week, { seen: [] }, about, "en")); }
    // Nobody is asked about a night they can't be told of.
    expect(due(h, week, [])).toEqual(due(empty, week, []));
  });
  it("the rules here still look at every idea with it: a set the short night took off isn't taken off twice", async () => {
    const s = await open(), week = newWeek(heldBy(s)); await keepNight(s, slept(320), 320, look); const h = heldBy(s), line = week.find((i) => i.day === TODAY && i.kind === "move" && planToday(h, week).items.find((x) => x.id === i.id)?.what !== i.what)!;
    const r = settle(h, week, [{ from: "health", round: 1, day: TODAY, change: { on: "move", do: "lighten", what: line.what.split(" ")[0] }, why: "goal", words: "One set less.", against: [] }], { seen: [] }); expect(r.ideas).toMatchObject([{ outcome: "dropped", rule: "already_done" }]); expect(r.plan).toEqual(week);
  });
  it("not the day after either, when the talk is told of yesterday", async () => {
    const s = await open(), empty = heldBy(s), week = newWeek(empty), n = slept(240, "2026-12-27T06:10:00+05:30"), line = (e: Entry) => `${e.kind} ${JSON.stringify(e.data)}`;
    await keepNight(s, n, 240, { now: new Date("2026-12-27T09:00:00+05:30"), zone }); const h = heldBy(s); expect(h.entries).toMatchObject([{ day: "2026-12-27", source: "google_health" }]);
    expect(toldAtHome(h, week, line, (d) => d)).toEqual(toldAtHome(empty, week, line, (d) => d)); for (const about of ["day", "week"] as const) expect(askOf(h, week, { seen: [] }, about, "en")).toEqual(askOf(empty, week, { seen: [] }, about, "en"));
  });
  it("a night the person said still does, as before", async () => {
    const s = await open(), week = newWeek(heldBy(s)); await s.add(told(4)); const h = heldBy(s); expect(askOf(h, week, { seen: [] }, "day", "en")).toMatchObject({ facts: { slept: 4 }, reasons: ["sleep", "goal"] }); expect(due(h, week, [])).toContain(`sleep:${TODAY}`);
    expect(toldAtHome(h, week, (e) => `${e.kind} ${JSON.stringify(e.data)}`, (d) => d).about.facts).toEqual(['Today: sleep {"hours":4}']);
  });
});

describe("asking our server", () => {
  it("takes only an answer in its shape. Anything else, or none, is Google being away", async () => {
    const says = (r: () => Promise<Response>) => vi.stubGlobal("fetch", vi.fn(r)); const n = slept(430);
    says(async () => Response.json(n)); expect(await askNight()).toEqual(n); says(async () => Response.json({ is: "nothing" })); expect(await askNight()).toEqual({ is: "nothing" });
    for (const bad of [{ ...n, minutes: 9999 }, { is: "robot" }, { ...n, token: "x" }]) { says(async () => Response.json(bad)); expect(await askNight()).toEqual({ is: "away" }); }
    says(async () => new Response("", { status: 500 })); expect(await askNight()).toEqual({ is: "away" }); says(async () => { throw new TypeError("no signal"); }); expect(await askNight()).toEqual({ is: "away" });
  });
});
