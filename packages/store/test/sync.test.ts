import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { newId, type DeviceStore, type Entry, type Sender } from "../src/index.ts";
import { Tables } from "../src/tables.ts";
import { ARJUN, as, database, MEENA } from "./database.ts";
import { Phone, record, settled } from "./phones.ts";

// Real tables, real access rules and the real functions. Only the network between is made up.
let db: PGlite;
beforeAll(async () => { db = await database(); });
beforeEach(async () => { await db.exec("delete from entries; delete from shared; delete from people; delete from facts; delete from consents"); await agree(MEENA); await agree(ARJUN); });
const agree = (person: string) => db.query("insert into consents (person_id, what, words_version) values ($1, 'health', '1')", [person]);
const open: DeviceStore[] = [];
afterEach(async () => { vi.useRealTimers(); await Promise.all(open.splice(0).map((s) => s.close().catch(() => {}))); });

const NOON = "2026-12-26T12:00:00+05:30", DAY = "2026-12-26";
const clockAt = (t: string) => vi.useFakeTimers({ toFake: ["Date"], now: new Date(t) });
let soon = 0;
/** Each a second after the last, so that the order of a day is never a toss-up. */
const water = (ml: number, happened_at = new Date(Date.now() + ++soon * 1000).toISOString()) => ({ kind: "water" as const, data: { ml }, source: "tap" as const, sure: "confirmed" as const, happened_at });
const ml = (entries: Entry[]) => entries.map((e) => (e.data as { ml: number }).ml);
const kept = async () => (await db.query<{ id: string; data: { ml: number } | null; gone: boolean }>("select id, data, gone from entries order by server_at")).rows;
const start = async (phone: Phone, sender?: Sender, person = MEENA) => { const s = await phone.open(); open.push(s); if (sender) { await s.connect(person, sender); await settled(s); } return s; };

describe("offline for a day", () => {
  it("keeps everything, sends it in order once there is signal, and marks what is still waiting", async () => {
    clockAt(NOON);
    const phone = new Phone(), r = record(db), s = await start(phone, r.sender);
    phone.setSignal(false);
    for (let i = 1; i <= 130; i++) await s.add(water(i));
    const wrong = s.day(DAY)[0];
    await s.fix(wrong.id, { ml: 1000 });
    expect(await s.sync()).toEqual({ sent: 0, got: 0, waiting: 131 });
    expect(s.waiting(DAY).size).toBe(130);
    expect(await kept()).toEqual([]);
    clockAt("2026-12-27T12:00:00+05:30");
    phone.setSignal(true);
    await settled(s);
    expect((await kept()).map((k) => k.data!.ml)).toEqual([...Array.from({ length: 130 }, (_, i) => i + 1), 1000]);
    expect(s.waiting(DAY).size).toBe(0);
    expect(await s.sync()).toEqual({ sent: 0, got: 0, waiting: 0 });
    expect(r.calls.filter((c) => c === "send_entries")).toHaveLength(3); // 50 at a time.
  });
  it("waits longer after each failure, up to five minutes, and never gives up", async () => {
    clockAt(NOON);
    const phone = new Phone(), r = record(db), s = await start(phone, r.sender);
    r.lose = "call"; phone.pauses = [];
    await s.add(water(250));
    for (let i = 0; i < 6; i++) { await settled(s); phone.pass(300_000); }
    await settled(s);
    expect(phone.pauses.length).toBeGreaterThan(9);
    phone.pauses.forEach((pause, i) => { const turn = Math.min(300_000, 2000 * 2 ** i); expect(pause).toBeGreaterThanOrEqual(turn / 2); expect(pause).toBeLessThanOrEqual(turn); });
    expect((await s.sync()).waiting).toBe(1);
    r.lose = null;
    phone.pass(300_000); await settled(s);
    expect(ml(s.day(DAY))).toEqual([250]);
    expect(await kept()).toHaveLength(1);
  });
  it("gives up on a call that never answers, as in a tunnel, and tries again", async () => {
    clockAt(NOON);
    const phone = new Phone(), r = record(db);
    let stuck = true;
    const s = await start(phone, { ...r.sender, send: (l) => (stuck ? new Promise(() => {}) : r.sender.send(l)) });
    await s.add(water(250));
    const going = s.sync();
    await vi.waitFor(() => { phone.pass(30_000); expect(phone.trouble.length).toBeGreaterThan(0); });
    expect((await going).waiting).toBe(1);
    stuck = false; phone.pass(300_000); await settled(s);
    expect(await kept()).toHaveLength(1);
  });
});

describe("sent twice", () => {
  it("changes nothing when the record has a line but its answer was lost", async () => {
    clockAt(NOON);
    const r = record(db), s = await start(new Phone(), r.sender);
    r.lose = "answer";
    await s.add(water(250)); await s.add(water(300)); await settled(s);
    expect(await kept()).toHaveLength(2);
    expect((await s.sync()).waiting).toBe(2);
    r.lose = null;
    await settled(s);
    expect(await kept()).toHaveLength(2);
    expect(ml(s.day(DAY))).toEqual([250, 300]);
    expect((await s.sync()).waiting).toBe(0);
  });
});

describe("two devices", () => {
  it("shows a log from the metro on the laptop later, with its fix and its removal", async () => {
    clockAt(NOON);
    const phone = new Phone(), a = await start(phone, record(db).sender), b = await start(new Phone(), record(db).sender);
    phone.setSignal(false);
    const lunch = await a.add({ kind: "meal", data: { slot: "lunch", items: [{ dish: "dal", how_much: "1 bowl", kcal: [120, 180] }] }, source: "voice", sure: "guess" });
    phone.setSignal(true); await settled(a);
    expect(await settled(b)).toMatchObject({ waiting: 0 });
    expect(b.day(DAY)).toEqual(a.day(DAY));
    expect(b.day(DAY)[0].id).toBe(lunch.id);
    const fixed = await b.fix(lunch.id, { slot: "dinner" }); await settled(b); await settled(a);
    expect(a.day(DAY)).toEqual([fixed]);
    await a.remove(lunch.id); await settled(a); await settled(b);
    expect(b.day(DAY)).toEqual([]);
    expect((await kept()).map((k) => k.data)).toEqual([null, null, null]);
  });
  it("agree after both fixed the same log with no signal", async () => {
    clockAt(NOON);
    const pa = new Phone(), pb = new Phone(), a = await start(pa, record(db).sender), b = await start(pb, record(db).sender);
    const e = await a.add(water(250)); await settled(a); await settled(b);
    pa.setSignal(false); pb.setSignal(false);
    clockAt("2026-12-26T13:00:00+05:30"); await a.fix(e.id, { ml: 300 });
    clockAt("2026-12-26T14:00:00+05:30"); await b.fix(e.id, { ml: 400 });
    pb.setSignal(true); await settled(b); pa.setSignal(true); await settled(a); await settled(b);
    expect(ml(a.day(DAY))).toEqual([400]);
    expect(b.day(DAY)).toEqual(a.day(DAY));
    expect(await kept()).toHaveLength(3); // Nothing was overwritten.
  });
  it("a removal wins over a fix made elsewhere, and wipes it on both and in the record", async () => {
    clockAt(NOON);
    const pb = new Phone(), a = await start(new Phone(), record(db).sender), b = await start(pb, record(db).sender);
    const note = await a.add({ kind: "note", data: { words: "secret one" }, source: "voice", sure: "said" }); await settled(a); await settled(b);
    pb.setSignal(false);
    await b.fix(note.id, { words: "secret two" });
    await a.remove(note.id); await settled(a);
    pb.setSignal(true); await settled(b); await settled(a);
    expect([a.day(DAY), b.day(DAY)]).toEqual([[], []]);
    expect(JSON.stringify(await kept())).not.toContain("secret");
    await b.close();
    expect(JSON.stringify(await new Tables("taal", pb.engine).lines.toArray())).not.toContain("secret");
  });
  it("a log taken back before it was ever sent leaves none of its words in the record", async () => {
    clockAt(NOON);
    const phone = new Phone(), s = await start(phone, record(db).sender);
    phone.setSignal(false);
    const e = await s.add({ kind: "note", data: { words: "secret" }, source: "voice", sure: "said" }); await s.remove(e.id);
    phone.setSignal(true); await settled(s);
    expect((await kept()).map((k) => [k.data, k.gone])).toEqual([[null, false], [null, true]]);
  });
  it("a new device starts with the last two weeks", async () => {
    clockAt("2026-12-01T12:00:00+05:30");
    const a = await start(new Phone(), record(db).sender); await a.add(water(100)); await settled(a);
    clockAt(NOON);
    await a.add(water(250)); await settled(a);
    const b = await start(new Phone(), record(db).sender);
    expect([ml(b.day("2026-12-01")), ml(b.day(DAY))]).toEqual([[], [250]]);
  });
});

describe("a wrong clock", () => {
  const YEAR = 365 * 86_400_000;
  it("a year ahead or behind: every line still goes both ways, and nothing is cleared away", async () => {
    for (const off of [YEAR, -YEAR]) {
      await db.exec("delete from entries");
      clockAt(NOON);
      const phone = new Phone(); phone.off = off;
      const wrong = await start(phone, record(db).sender), right = await start(new Phone(), record(db).sender);
      await wrong.add(water(250, NOON)); await settled(wrong);
      await right.add(water(300, NOON)); await settled(right); await settled(wrong);
      expect(ml(wrong.day(DAY)).sort()).toEqual([250, 300]);
      expect(ml(right.day(DAY)).sort()).toEqual([250, 300]);
      expect(wrong.clockOff()).toBe(off / 60_000);
      expect(right.clockOff()).toBe(0);
    }
  });
  it("a log with no time given lands on the right day on both devices, once the record has told the phone its time", async () => {
    const plain = (ml: number) => ({ kind: "water" as const, data: { ml }, source: "tap" as const, sure: "confirmed" as const });
    for (const off of [YEAR, -YEAR, 5 * 3_600_000]) {
      await db.exec("delete from entries");
      clockAt(NOON);
      const phone = new Phone(); phone.off = off;
      const wrong = await start(phone, record(db).sender), right = await start(new Phone(), record(db).sender);
      const e = await wrong.add(plain(250)); await settled(wrong); await settled(right);
      expect([e.day, wrong.today().day], `${off}`).toEqual([DAY, DAY]);
      expect([ml(wrong.day(DAY)), ml(right.day(DAY))], `${off}`).toEqual([[250], [250]]);
      // Opened again with no signal: it still knows.
      await wrong.close(); phone.signal = false;
      const again = await start(phone);
      expect((await again.add(plain(300))).day, `${off} opened again`).toBe(DAY);
      // Then someone puts the clock right, still with no signal.
      phone.off = 0;
      expect((await again.add(plain(350))).day, `${off} put right`).toBe(DAY);
    }
  });
  it("a fix made after seeing another wins, even over a phone a year ahead", async () => {
    clockAt(NOON);
    const phone = new Phone(); phone.off = YEAR;
    const ahead = await start(phone, record(db).sender), right = await start(new Phone(), record(db).sender);
    const e = await ahead.add(water(250, NOON)); await ahead.fix(e.id, { ml: 300 }); await settled(ahead); await settled(right);
    await right.fix(e.id, { ml: 200 }); await settled(right); await settled(ahead);
    expect([ml(ahead.day(DAY)), ml(right.day(DAY))]).toEqual([[200], [200]]);
  });
  it("put right while the app is open doesn't leave the waiting line stuck in the future", async () => {
    clockAt(NOON);
    const phone = new Phone(), r = record(db); phone.off = YEAR;
    const s = await start(phone, r.sender);
    r.lose = "call"; await s.add(water(250, NOON)); await settled(s);
    phone.off = 0; r.lose = null;
    phone.pass(300_000); await settled(s);
    expect((await s.sync()).waiting).toBe(0);
  });
});

describe("closed in the middle of a send", () => {
  it("carries on the next time the app opens, with each log in the record once", async () => {
    clockAt(NOON);
    for (const taken of [true, false]) {
      await db.exec("delete from entries");
      const phone = new Phone(), r = record(db);
      // The phone dies while waiting: either the record had already taken the lines, or it never heard of them.
      const s = await start(phone, { ...r.sender, send: async (lines) => { if (taken) await r.sender.send(lines); return new Promise(() => {}); } });
      for (let i = 1; i <= 3; i++) await s.add(water(i * 100));
      const before = async () => (await kept()).length;
      if (taken) await vi.waitFor(async () => expect(await before()).toBeGreaterThan(0));
      await s.close();
      const again = await start(phone, record(db).sender);
      expect(ml(again.day(DAY))).toEqual([100, 200, 300]);
      expect((await kept()).map((k) => k.data!.ml)).toEqual([100, 200, 300]);
      expect((await again.sync()).waiting).toBe(0);
    }
  });
});

describe("a log the record refuses", () => {
  it("doesn't hold up the others, stays on the device, and gets another chance when the app opens again", async () => {
    clockAt(NOON);
    const phone = new Phone(), r = record(db);
    let picky = true;
    const sender: Sender = { ...r.sender, send: async (lines) => { const bad = lines.filter((l) => picky && (l.data as { ml: number })?.ml === 13); const rest = lines.filter((l) => !bad.includes(l)); return [...bad.map((l) => ({ id: l.id, ok: false, why: "23514" })), ...(rest.length ? await r.sender.send(rest) : [])]; } };
    const s = await start(phone, sender);
    await s.add(water(13)); await s.add(water(250)); await settled(s);
    expect((await kept()).map((k) => k.data!.ml)).toEqual([250]);
    expect((await s.sync()).waiting).toBe(1);
    expect(ml(s.day(DAY))).toEqual([13, 250]);
    expect(s.waiting(DAY).size).toBe(1);
    await s.close(); picky = false;
    const again = await start(phone, sender);
    expect((await again.sync()).waiting).toBe(0);
    expect(await kept()).toHaveLength(2);
  });
  it("a log from a newer app is kept unseen, and shows once this app can read it", async () => {
    clockAt(NOON);
    const r = record(db), odd = { id: newId(), person_id: MEENA, kind: "dance", happened_at: new Date().toISOString(), day: DAY, source: "tap", sure: "said", data: { steps: 9 }, replaces: null, gone: false, made_at: new Date().toISOString() };
    const phone = new Phone(), s = await start(phone, { ...r.sender, since: async (m) => { const p = await r.sender.since(m); return m ? p : { ...p, lines: [odd, ...p.lines], mark: p.mark ?? new Date().toISOString() }; } });
    expect(s.day(DAY)).toEqual([]);
    await s.close();
    expect((await new Tables("taal", phone.engine).lines.toArray()).map((l) => l.data)).toEqual([{ steps: 9 }]);
  });
});

describe("two weeks on the device", () => {
  it("lets go of older days once the record has them, and never of a guest's, who has no record", async () => {
    clockAt("2026-12-01T12:00:00+05:30");
    const phone = new Phone(), s = await start(phone);
    await s.add(water(100)); const moved = await s.add(water(150));
    clockAt(NOON);
    await s.add(water(250)); await s.fix(moved.id, { ml: 160 }); await settled(s);
    expect([ml(s.day("2026-12-01")), ml(s.day(DAY))]).toEqual([[100, 160], [250]]);
    await s.connect(MEENA, record(db).sender); await settled(s);
    expect([ml(s.day("2026-12-01")), ml(s.day(DAY))]).toEqual([[], [250]]);
    expect(await kept()).toHaveLength(4);
  });
  it("holds on to an old log the record hasn't taken", async () => {
    clockAt("2026-12-01T12:00:00+05:30");
    const r = record(db), s = await start(new Phone(), { ...r.sender, send: async (lines) => lines.map((l) => ({ id: l.id, ok: false })) });
    await s.add(water(100)); await settled(s);
    clockAt(NOON); await s.add(water(250)); await settled(s);
    expect([ml(s.day("2026-12-01")), ml(s.day(DAY)), (await s.sync()).waiting]).toEqual([[100], [250], 2]);
  });
});

describe("settings", () => {
  it("travel between devices, and the last change to arrive wins", async () => {
    const pa = new Phone(), a = await start(pa, record(db).sender), b = await start(new Phone(), record(db).sender);
    await a.saveSettings({ language: "hi" }); await settled(a);
    await b.saveSettings({ look: "night" }); await settled(b); await settled(a);
    expect(a.settings()).toEqual({ language: "hi", look: "night", body: null });
    pa.setSignal(false); await a.saveSettings({ look: "day" }); await a.saveSettings({ body: { shape: "man", height_cm: 170, build: 0.5, muscle: 0.5, curves: 0, skin: "s", hair: "h", wear: "w" } });
    await b.saveSettings({ look: "auto" }); await settled(b);
    pa.setSignal(true); await settled(a); await settled(b);
    expect(b.settings()).toEqual(a.settings());
    expect(b.settings()).toMatchObject({ language: "hi", look: "day", body: { shape: "man" } });
  });
  it("reach a new device that has never saved any", async () => {
    const a = await start(new Phone(), record(db).sender); await a.saveSettings({ language: "te", look: "night" }); await settled(a);
    expect((await start(new Phone(), record(db).sender)).settings()).toEqual({ language: "te", look: "night", body: null });
  });
  it("a guest's own choices go along when they sign in", async () => {
    const s = await start(new Phone()); await s.saveSettings({ language: "ta" });
    await s.connect(MEENA, record(db).sender); await settled(s);
    expect((await db.query("select language from people")).rows).toEqual([{ language: "ta" }]);
  });
});

describe("whose device it is", () => {
  it("a guest's logs become theirs when they sign in", async () => {
    clockAt(NOON);
    const s = await start(new Phone()); await s.add(water(250));
    await s.connect(MEENA, record(db).sender); await settled(s);
    expect(s.day(DAY)[0].person_id).toBe(MEENA);
    expect(await kept()).toHaveLength(1);
  });
  it("never mixes two people: the first has to leave, and is told what would be lost", async () => {
    clockAt(NOON);
    const phone = new Phone(), s = await start(phone, record(db).sender);
    phone.setSignal(false); await s.add(water(250));
    await expect(s.connect(ARJUN, record(db, ARJUN).sender)).rejects.toThrow("someone else");
    expect(await s.leave()).toEqual({ left: false, waiting: 1 });
    expect(ml(s.day(DAY))).toEqual([250]);
    phone.setSignal(true); await settled(s);
    expect(await s.leave()).toEqual({ left: true, waiting: 0 });
    expect(s.day(DAY)).toEqual([]);
    await s.connect(ARJUN, record(db, ARJUN).sender); await settled(s);
    expect(s.day(DAY)).toEqual([]);
    expect(await kept()).toHaveLength(1);
  });
});

describe("two tabs", () => {
  it("one signs out: the other sends nothing more to that record, and brings nothing back from it", async () => {
    clockAt(NOON);
    const phone = new Phone(), one = await start(phone, record(db).sender), r = record(db), two = await start(phone, r.sender);
    await one.add(water(250)); await settled(one);
    expect(await one.leave()).toEqual({ left: true, waiting: 0 });
    r.calls.length = 0;
    await two.add(water(300)); await settled(two);
    expect(r.calls).toEqual([]);
    expect(ml(two.day(DAY))).toEqual([300]);
    expect(await kept()).toHaveLength(1);
    // The next person starts from the beginning of their own record, with what this guest logged.
    await two.connect(ARJUN, record(db, ARJUN).sender); await settled(two);
    expect((await two.sync()).waiting).toBe(0);
    expect(await kept()).toHaveLength(2);
  });
});

describe("your rights", () => {
  it("download holds the whole record and what is still waiting, and says so when it can't be whole", async () => {
    clockAt(NOON);
    const phone = new Phone(), r = record(db), s = await start(phone, r.sender);
    await s.add({ kind: "note", data: { words: "=1+1, \"नमस्ते\"" }, source: "voice", sure: "said" }); await settled(s);
    await as(db, { id: MEENA }, (tx) => tx.query("insert into mind_facts (kind, fact, state) values ('habit', 'Sleeps better after bhramari', 'kept')"), true);
    r.lose = "call"; await s.add(water(250)); await settled(s); r.lose = null;
    phone.signal = false; // The line is still waiting, but a download asks the record itself.
    const file = await s.download();
    expect(file).toMatchObject({ name: "taal-2026-12-26.csv", type: "text/csv;charset=utf-8", whole: true });
    expect(file.text.startsWith("\uFEFF")).toBe(true);
    for (const part of ["\uFEFFentries\r\n", "\r\n\r\nfacts\r\n", "\r\n\r\npeople\r\n", "bhramari", "ml: 250", "\"words: =1+1, \"\"नमस्ते\"\"\""]) expect(file.text, part).toContain(part);
    r.lose = "call";
    const half = await s.download();
    expect(half.whole).toBe(false);
    expect(half.text).toContain("ml: 250");
  });
  it("a guest's download is whole without any record", async () => {
    clockAt(NOON);
    const s = await start(new Phone()); await s.add(water(250));
    expect(await s.download()).toMatchObject({ whole: true, text: expect.stringContaining("ml: 250") });
  });
  it("delete clears the record and the device, or neither", async () => {
    clockAt(NOON);
    const other = newId();
    await db.query("insert into auth.users (id) values ($1)", [other]); await agree(other);
    const phone = new Phone(), r = record(db, other), s = await start(phone, r.sender, other);
    await s.add(water(250)); await s.saveSettings({ language: "hi" }); await settled(s);
    r.lose = "call";
    await expect(s.deleteEverything()).rejects.toThrow();
    expect(ml(s.day(DAY))).toEqual([250]);
    r.lose = null;
    r.lose = "answer"; // The record did it, but the phone never heard.
    await expect(s.deleteEverything()).rejects.toThrow();
    r.lose = null;
    await s.deleteEverything();
    expect(s.day(DAY)).toEqual([]);
    expect(s.settings().language).toBe("en");
    expect((await db.query("select 1 from auth.users where id = $1", [other])).rows).toEqual([]);
    expect(await kept()).toEqual([]);
    await s.close();
    expect(JSON.stringify(await new Tables("taal", phone.engine).kept.toArray())).not.toContain(other);
  });
  it("delete isn't undone by an answer that was still on its way", async () => {
    clockAt(NOON);
    const r = record(db); let answer = () => {};
    const s = await start(new Phone(), r.sender);
    await s.add(water(250)); await settled(s); await s.leave(true);
    await s.connect(MEENA, { ...r.sender, since: (m) => new Promise((yes) => { answer = () => yes(r.sender.since(m)); }) });
    await vi.waitFor(() => expect(r.calls.length).toBeGreaterThan(0));
    const going = s.sync();
    await s.leave(true); answer(); await going;
    expect(s.day(DAY)).toEqual([]);
  });
  it("a signed-in person who has no connection yet can't be told it is all gone", async () => {
    clockAt(NOON);
    const phone = new Phone(), s = await start(phone, record(db).sender); await s.add(water(250)); await settled(s); await s.close();
    const again = await start(phone);
    await expect(again.deleteEverything()).rejects.toThrow("nothing was deleted");
    expect(ml(again.day(DAY))).toEqual([250]);
  });
});

describe("the wall around Mind, on the device", () => {
  it("nothing from Mind ever reaches the phone's own tables", async () => {
    await as(db, { id: MEENA }, (tx) => tx.query("insert into mind_facts (kind, fact, words, state) values ('pain', 'MIND_SECRET', 'MIND_SECRET', 'kept')"), true);
    const phone = new Phone(), s = await start(phone, record(db).sender); await s.add(water(250)); await settled(s); await s.close();
    const tables = new Tables("taal", phone.engine); await tables.open();
    expect(tables.tables.map((t) => t.name).sort()).toEqual(["kept", "lines", "plan", "waiting"]);
    expect(JSON.stringify(await Promise.all(tables.tables.map((t) => t.toArray())))).not.toContain("MIND_SECRET");
  });
});
