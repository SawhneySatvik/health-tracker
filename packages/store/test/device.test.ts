import { describe, expect, it, vi } from "vitest";
import { newId, type Entry, type PlanItem } from "../src/index.ts";
import { STEPS, Tables } from "../src/tables.ts";
import { Phone } from "./phones.ts";

const water = (ml: number, happened_at?: string) => ({ kind: "water" as const, data: { ml }, source: "tap" as const, sure: "confirmed" as const, happened_at });
const ml = (entries: Entry[]) => entries.map((e) => (e.data as { ml: number }).ml);
const DAY = "2026-12-26", at = (time: string, day = DAY) => `${day}T${time}:00+05:30`;

describe("a guest with no account, no server and no signal", () => {
  it("logs, fixes, takes back, and finds it all again after closing the app", async () => {
    const phone = new Phone(); phone.signal = false;
    const s = await phone.open();
    const a = await s.add(water(250, at("09:00"))), b = await s.add(water(300, at("08:00"))), c = await s.add(water(400, at("10:00")));
    expect(ml(s.day(DAY))).toEqual([300, 250, 400]);
    const fixed = await s.fix(a.id, { ml: 200 });
    expect(fixed).toMatchObject({ replaces: a.id, sure: "confirmed", day: DAY, happened_at: a.happened_at });
    await s.remove(b.id); await s.remove(b.id);
    expect(ml(s.day(DAY))).toEqual([200, 400]);
    expect(await s.sync()).toEqual({ sent: 0, got: 0, waiting: 5 });
    await s.close();
    const again = await phone.open();
    expect(ml(again.day(DAY))).toEqual([200, 400]);
    expect(again.waiting(DAY)).toEqual(new Set([fixed.id, c.id]));
    await again.close();
  });
  it("gives back an entry in the shape of the contract, with its day turning over at 4 am", async () => {
    const s = await new Phone().open(), e = await s.add(water(250, at("01:30", "2026-12-27")));
    expect(e).toEqual({ id: expect.any(String), person_id: expect.any(String), kind: "water", data: { ml: 250 }, source: "tap", sure: "confirmed", happened_at: "2026-12-26T20:00:00.000Z", day: DAY, replaces: null, gone: false });
    expect(s.day(DAY)).toEqual([e]);
    expect(s.day("2026-12-27")).toEqual([]);
  });
  it("refuses what isn't a proper log, and saves nothing of it", async () => {
    const s = await new Phone().open();
    await expect(s.add(water(0))).rejects.toThrow();
    await expect(s.add({ ...water(1), data: { ml: 200, note: "sad" } as never })).rejects.toThrow();
    await expect(s.add(water(200, "at noon"))).rejects.toThrow();
    const e = await s.add(water(200, at("09:00")));
    await expect(s.fix(e.id, { ml: -4 })).rejects.toThrow();
    await expect(s.fix(newId(), { ml: 4 })).rejects.toThrow("not here");
    await s.remove(newId());
    expect((await s.sync()).waiting).toBe(1);
  });
  it("fixes the newest version when handed an old id, and wipes every version when taken back", async () => {
    const phone = new Phone(), s = await phone.open(), a = await s.add({ kind: "note", data: { words: "secret one" }, source: "voice", sure: "guess", happened_at: at("09:00") });
    await s.fix(a.id, { words: "secret two" });
    const c = await s.fix(a.id, { words: "secret three" });
    expect(s.day(DAY)).toEqual([c]);
    await s.remove(a.id);
    expect(s.day(DAY)).toEqual([]);
    await expect(s.fix(c.id, { words: "x" })).rejects.toThrow();
    await s.close();
    const db = new Tables("taal", phone.engine), lines = await db.lines.toArray();
    expect(lines).toHaveLength(4);
    expect(JSON.stringify(lines)).not.toContain("secret");
  });
  it("keeps logs the server made, under their own ids, once", async () => {
    const s = await new Phone().open();
    const made: Entry = { id: newId(), person_id: newId(), kind: "sleep", happened_at: "2026-12-26T02:00:00Z", day: DAY, source: "voice", sure: "said", data: { hours: 5 }, replaces: null, gone: false };
    await s.keep([made]); await s.keep([made]);
    expect(s.day(DAY).map((e) => [e.id, e.data])).toEqual([[made.id, { hours: 5 }]]);
    expect(s.day(DAY)[0].person_id).not.toBe(made.person_id);
    await s.keep([{ ...made, id: newId(), data: { hours: 6 }, replaces: made.id, day: "2026-12-25" }]); // The coach moved it to another day.
    expect(s.day(DAY)).toEqual([]);
    expect(s.day("2026-12-25").map((e) => e.data)).toEqual([{ hours: 6 }]);
    await s.remove(made.id);
    expect(s.day("2026-12-25")).toEqual([]);
  });
});

describe("watching", () => {
  it("tells at once and after each change, and hands back the same list until then", async () => {
    const s = await new Phone().open(), seen: number[][] = [];
    const stop = s.watchDay(DAY, (e) => seen.push(ml(e)));
    const a = await s.add(water(250, at("09:00")));
    const list = s.day(DAY), today = s.today();
    await s.add(water(100, at("09:00", "2026-12-20")));
    expect(s.day(DAY)).toBe(list);
    expect(s.today().done).toBe(today.done);
    await s.fix(a.id, { ml: 300 });
    stop();
    await s.remove(a.id);
    expect(seen).toEqual([[], [250], [300]]);
  });
  it("sees what another tab does", async () => {
    const phone = new Phone(), one = await phone.open(), two = await phone.open(), seen: number[][] = [];
    two.watchDay(DAY, (e) => seen.push(ml(e)));
    const a = await one.add(water(250, at("09:00")));
    await vi.waitFor(() => expect(seen).toEqual([[], [250]]));
    await two.remove(a.id);
    await vi.waitFor(() => expect(one.day(DAY)).toEqual([]));
    await one.close(); await two.close();
  });
});

describe("today", () => {
  const item = (o: Partial<PlanItem>): PlanItem => ({ id: newId(), day: "", slot: "evening", kind: "move", what: "squat", why: ["You slept 7 hours"], state: "to_do", entry_id: null, ...o });
  it("is what is done, what is next and what can wait, and a log taken back puts its plan back", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(at("20:00")) });
    try {
      const s = await new Phone().open();
      expect(s.today()).toEqual({ day: DAY, done: [], next: null, later: [] });
      const [a, b, c, other] = [item({ day: DAY }), item({ day: DAY, what: "breath" }), item({ day: DAY, state: "let_go" }), item({ day: "2026-12-27" })];
      await s.savePlan([a, b, c, other]);
      expect(s.today()).toMatchObject({ next: a, later: [b] });
      expect(s.today()).toBe(s.today());
      const log = await s.add({ kind: "set", data: { move: "squat", card_version: 1, reps: 8 }, source: "coach", sure: "said" });
      await s.setPlanItem(a.id, "done", log.id);
      expect(s.today()).toEqual({ day: DAY, done: [log], next: b, later: [] });
      await s.remove(log.id);
      expect(s.today()).toEqual({ day: DAY, done: [], next: a, later: [b] });
      vi.setSystemTime(new Date(at("03:59", "2026-12-27")));
      expect(s.today().day).toBe(DAY);
      vi.setSystemTime(new Date(at("04:00", "2026-12-27")));
      expect(s.today()).toEqual({ day: "2026-12-27", done: [], next: other, later: [] });
    } finally { vi.useRealTimers(); }
  });
});

describe("settings", () => {
  const body = { shape: "woman" as const, height_cm: 158, build: 0.4, muscle: 0.3, curves: 0.5, skin: "warm_4", hair: "bun", wear: "kurta" };
  it("start with the usual ones, keep each change, and refuse nonsense", async () => {
    const phone = new Phone(), s = await phone.open();
    expect(s.settings()).toEqual({ language: "en", look: "auto", body: null });
    await s.saveSettings({ language: "hi" });
    expect(await s.saveSettings({ body })).toEqual({ language: "hi", look: "auto", body });
    await expect(s.saveSettings({ look: "disco" as never })).rejects.toThrow();
    await s.close();
    expect((await phone.open()).settings()).toEqual({ language: "hi", look: "auto", body });
  });
});

describe("tables from an older version of the app", () => {
  /** What version 1 left on a phone, written with nothing of ours in between. Never edit it: it stands for real phones. */
  async function version1(engine: Phone["engine"]) {
    const me = "0198f1de-7c1a-4000-8000-000000000001", id = (n: number) => `0198f1de-7c1a-4000-8000-00000000010${n}`;
    const line = (n: number, o: object) => ({ id: id(n), person_id: me, kind: "water", happened_at: "2026-12-26T03:30:00.000Z", day: DAY, source: "tap", sure: "confirmed", data: { ml: 250 }, replaces: null, gone: false, made_at: "2026-12-26T03:30:00.000Z", ...o });
    const db = await new Promise<IDBDatabase>((yes, no) => {
      const r = engine.indexedDB.open("taal", 10); // Dexie writes version 1 as 10.
      r.onerror = () => no(r.error); r.onsuccess = () => yes(r.result);
      r.onupgradeneeded = () => {
        const lines = r.result.createObjectStore("lines", { keyPath: "id" }); lines.createIndex("day", "day"); lines.createIndex("replaces", "replaces");
        r.result.createObjectStore("waiting", { keyPath: "n", autoIncrement: true }).createIndex("id", "id", { unique: true });
        r.result.createObjectStore("plan", { keyPath: "id" }).createIndex("day", "day");
        r.result.createObjectStore("kept", { keyPath: "key" });
      };
    });
    await new Promise<void>((yes) => {
      const t = db.transaction(["lines", "waiting", "kept"], "readwrite"); t.oncomplete = () => yes();
      for (const l of [line(1, {}), line(2, { data: { ml: 300 }, replaces: id(1) }), line(3, { data: null }), line(4, { data: null, replaces: id(3), gone: true })]) t.objectStore("lines").add(l);
      for (const n of [2, 3, 4]) t.objectStore("waiting").add({ id: id(n) });
      t.objectStore("kept").add({ key: "person", value: { id: me, local: true } }); t.objectStore("kept").add({ key: "settings", value: { language: "te", look: "night", body: null } });
    });
    db.close();
  }
  it("open with every log, everything still waiting, and the same person", async () => {
    const phone = new Phone(); await version1(phone.engine);
    const s = await phone.open();
    expect(ml(s.day(DAY))).toEqual([300]);
    expect(s.settings()).toEqual({ language: "te", look: "night", body: null });
    expect((await s.sync()).waiting).toBe(3);
    await s.add(water(100, at("10:00")));
    expect(new Set(s.day(DAY).map((e) => e.person_id)).size).toBe(1);
  });
  it("step up to a later version without losing a line", async () => {
    const phone = new Phone(); await version1(phone.engine);
    // A made-up version 2, to prove the way up works before the first real one is needed.
    const steps = [...STEPS, { version: 2, stores: { lines: "id, day, replaces, kind", notes: "id" }, change: (tx: Parameters<NonNullable<(typeof STEPS)[0]["change"]>>[0]) => tx.table("kept").put({ key: "stepped", value: true }) }];
    const s = await phone.open({ steps });
    expect(ml(s.day(DAY))).toEqual([300]);
    expect((await s.sync()).waiting).toBe(3);
    await s.close();
    // Someone still has the older app open in a tab, or goes back to it.
    expect(ml((await phone.open()).day(DAY))).toEqual([300]);
  });
});
