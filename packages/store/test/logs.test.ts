import { beforeEach, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { PGlite } from "@electric-sql/pglite";
import { DATA, KINDS } from "../src/index.ts";
import type { Line } from "../src/line.ts";
import { ARJUN, as, database, MEENA, refusal, uuid } from "./database.ts";

let db: PGlite;
beforeAll(async () => { db = await database(); });
beforeEach(async () => { await db.exec("delete from entries"); });

const today = new Date().toISOString();
const line = (o: Partial<Line> = {}): Line => ({ id: uuid(), person_id: MEENA, kind: "note", happened_at: today, day: today.slice(0, 10), source: "voice", sure: "said", data: { words: "secret words" }, replaces: null, gone: false, made_at: today, ...o });
type Answer = { id: string; ok: boolean; why?: string }[];
type Page = { lines: Line[]; mark: string | null; more: boolean; now: string };
const send = (lines: unknown, who = MEENA) => as(db, { id: who }, async (tx) => (await tx.query<{ a: Answer }>("select add_entries($1::jsonb) a", [JSON.stringify(lines)])).rows[0].a, true);
const since = (mark: string | null, who = MEENA, n = 500) => as(db, { id: who }, async (tx) => (await tx.query<{ p: Page }>("select entries_since($1::text::timestamptz, $2) p", [mark, n])).rows[0].p);
const kept = async () => (await db.query<{ id: string; data: unknown }>("select id, data from entries order by server_at")).rows;

describe("shapes of a log in the database", () => {
  it("are the very ones the device checks. If this fails, entry.ts changed: replace private.entry_shape in a new migration", async () => {
    for (const kind of KINDS) {
      const { $schema: _s, ...shape } = z.toJSONSchema(DATA[kind]) as Record<string, unknown>;
      expect((await db.query<{ s: unknown }>("select private.entry_shape($1) s", [kind])).rows[0].s, kind).toEqual(shape);
    }
  });
  it("say yes and no to the same data as the device, on hundreds of good and bad ones", async () => {
    const good: Record<string, unknown> = {
      meal: { slot: "lunch", items: [{ dish: "dal", how_much: "1 bowl", kcal: [100, 300] }] }, water: { ml: 250 }, set: { move: "squat", card_version: 1, reps: 8, side: "left", felt: "hard" }, workout: { name: "Legs", minutes: 20, sets: 6 },
      breath: { which: "box", minutes: 5 }, sleep: { hours: 6.5, from: "23:15", to: "05:45" }, mood: { is: "low" }, weight: { kg: 61.5 }, pressure: { high: 120, low: 80, pulse: 70 }, sugar: { mg_dl: 110, when: "fasting" },
      dose: { medicine: "Glycomet", taken: true }, pain: { part: "knee", how_bad: 4, sharp: false }, note: { words: "क्या हाल" }, unread: { words: "" },
    };
    const odd = [null, "", "x", "24:00", -1, 0, 1.5, 9999, true, [], [300, 100], [1, 2, 3], ["a", "b"], {}, "left", "low", "x".repeat(2001)];
    let tried = 0, yes = 0;
    for (const kind of KINDS) {
      const base = good[kind] as Record<string, unknown>, all: unknown[] = [base, { ...base, extra: 1 }, [], "text", 5];
      for (const key of Object.keys(DATA[kind].shape)) { const { [key]: _gone, ...rest } = base; all.push(rest, ...odd.map((v) => ({ ...base, [key]: v }))); }
      if (kind === "meal") for (const key of ["dish", "how_much", "grams", "kcal", "protein_g"]) all.push(...odd.map((v) => ({ slot: "lunch", items: [{ dish: "dal", how_much: "1", [key]: v }] })));
      const { rows } = await db.query<{ ok: boolean }>("select private.fits(private.entry_shape($1), d) ok from jsonb_array_elements($2::jsonb) with ordinality as x (d, n) order by n", [kind, JSON.stringify(all)]);
      all.forEach((data, i) => {
        const device = DATA[kind].safeParse(data).success;
        // The database also stops any text over 2,000 letters, which the device leaves open for names.
        if (!JSON.stringify(data).includes("x".repeat(2001))) expect(rows[i].ok, `${kind} ${JSON.stringify(data)}`).toBe(device);
        tried++; if (device) yes++;
      });
    }
    expect(tried).toBeGreaterThan(700);
    expect(yes).toBeGreaterThan(60);
  });
});

describe("sending", () => {
  it("takes a night that came from Google Health, and refuses a source it doesn't know", async () => {
    const night = line({ kind: "sleep", data: { hours: 5.8 }, source: "google_health", sure: "confirmed" }), odd = line({ kind: "sleep", data: { hours: 5.8 }, source: "watch" as never });
    expect(await send([night, odd])).toEqual([{ id: night.id, ok: true }, { id: odd.id, ok: false, why: "23514" }]);
    expect((await since(null)).lines.map((l) => l.source)).toEqual(["google_health"]);
  });
  it("changes nothing the second time", async () => {
    const a = line();
    expect(await send([a])).toEqual([{ id: a.id, ok: true }]);
    expect(await send([{ ...a, data: { words: "something else" } }])).toEqual([{ id: a.id, ok: true }]);
    expect(await kept()).toEqual([{ id: a.id, data: { words: "secret words" } }]);
  });
  it("answers for each line, so a bad one doesn't hold up the rest, and never repeats what was in it", async () => {
    const a = line(), bad = line({ data: { words: 5 } as never }), other = line({ person_id: ARJUN }), odd = line({ happened_at: "at breakfast" }), empty = line({ gone: true }), b = line();
    const answers = await send([a, bad, other, odd, empty, b]);
    expect(answers.map((x) => x.ok)).toEqual([true, false, false, false, false, true]);
    expect(answers.filter((x) => !x.ok).map((x) => x.why)).toEqual(["23514", "23514", "22007", "23514"]);
    expect(JSON.stringify(answers)).not.toMatch(/secret|breakfast/);
    expect((await kept()).map((k) => k.id)).toEqual([a.id, b.id]);
  });
  it("fails as a whole when the account is gone, so the device keeps its lines and nothing is marked as refused", async () => {
    const nobody = uuid();
    expect(await refusal(send([line({ person_id: nobody })], nobody))).toBe("23503");
  });
  it("refuses more than 200 at a time, and anything that isn't a list", async () => {
    expect(await refusal(send(Array.from({ length: 201 }, () => line())))).toBe("22023");
    expect(await refusal(send({ a: 1 }))).toBe("22023");
  });
  it("lets two people use the same id without either noticing", async () => {
    const id = uuid();
    expect((await send([line({ id })]))[0].ok).toBe(true);
    expect((await send([line({ id, person_id: ARJUN, data: { words: "his" } })], ARJUN))[0].ok).toBe(true);
    expect((await since(null, ARJUN)).lines.map((l) => l.data)).toEqual([{ words: "his" }]);
  });
});

describe("removing", () => {
  it("empties every version, in whatever order the lines arrive", async () => {
    const orders = [[0, 1, 2, 3], [3, 2, 1, 0], [2, 0, 3, 1], [1, 3, 0, 2]];
    for (const order of orders) {
      const a = line(), b = line({ replaces: a.id }), gone = line({ replaces: b.id, gone: true, data: null }), late = line({ replaces: a.id });
      const all = [a, b, gone, late];
      for (const i of order) await send([all[i]]);
      expect((await kept()).map((k) => k.data), order.join()).toEqual([null, null, null, null]);
      await db.exec("delete from entries");
    }
  });
  it("leaves other logs, and other people's, alone", async () => {
    const a = line(), b = line(), his = line({ id: a.id, person_id: ARJUN });
    await send([a, b]); await send([his], ARJUN);
    await send([line({ replaces: a.id, gone: true, data: null })]);
    expect((await since(null)).lines.filter((l) => l.data).map((l) => l.id)).toEqual([b.id]);
    expect((await since(null, ARJUN)).lines[0].data).toEqual({ words: "secret words" });
  });
});

describe("what's new", () => {
  it("gives each line once, page by page, with marks finer than a millisecond", async () => {
    const all = Array.from({ length: 25 }, () => line());
    await send(all);
    const got: string[] = []; let mark: string | null = null, pages = 0;
    for (;;) { const p: Page = await since(mark, MEENA, 10); got.push(...p.lines.map((l) => l.id)); mark = p.mark; pages++; if (!p.more) break; }
    expect(got).toEqual(all.map((l) => l.id));
    expect(pages).toBe(3);
    expect(await since(mark)).toMatchObject({ lines: [], mark, more: false });
    expect(Object.keys((await since(null)).lines[0]).sort()).toEqual([...Object.keys(all[0])].sort());
  });
  it("tells other devices about a removal, with the old line emptied", async () => {
    const a = line(); await send([a]);
    const { mark } = await since(null);
    await send([line({ replaces: a.id, gone: true, data: null })]);
    expect((await since(mark)).lines.map((l) => [l.id === a.id, l.data, l.gone])).toEqual(expect.arrayContaining([[true, null, false], [false, null, true]]));
  });
  it("goes back two weeks, not for ever", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-02-01T10:00:00Z") });
    await send([line({ day: "2027-01-10" }), line({ day: "2027-01-20" }), line({ day: "2027-02-01" })]);
    expect((await since(null)).lines.map((l) => l.day)).toEqual(["2027-01-20", "2027-02-01"]);
    vi.useRealTimers();
  });
  it("shows a stranger nothing", async () => {
    await send([line()]);
    expect((await since(null, ARJUN)).lines).toEqual([]);
  });
});
