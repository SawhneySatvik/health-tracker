import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ARJUN, as, database, MEENA, migrate, MIGRATIONS, refusal } from "./database.ts";

const CAPS = { total: 800, perDay: { public: 60, building: 150 }, perVisitor: 10, talk: { guest: 600, signedIn: 1500 } };
let db: PGlite, code = "";
beforeAll(async () => { db = await database(); code = (await db.query<{ c: string }>("select private.code_of($1) c", [MEENA])).rows[0].c; });
beforeEach(async () => { await db.exec("delete from private.evenings; delete from private.call_holds; update private.call_counts set credits = 0, seconds = 0; delete from private.call_counts where scope <> 'all'"); });
afterEach(() => { vi.useRealTimers(); });
const at = (time: string) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(time)); };

const ask = <T,>(name: string, args: Record<string, unknown>, on = db) => as(on, "server", async (tx) => (await tx.query<{ a: T }>(`select public.${name}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join()}) a`, Object.values(args))).rows[0].a, true);
const claim = (who = code) => ask<boolean>("claim_evening", { who }), done = (who = code) => ask<boolean>("evening_done", { who }), check = (most = 40) => ask<boolean>("check_evening", { who: code, seconds: 150, most });
const hold = async () => (await ask<{ hold: { id: string } }>("reserve_call", { visitor: code, purse: "public", signed_in: true, credits: 7, seconds: 120, caps: CAPS })).hold;
const end = () => ask<{ hold: { id: string; credits: number } | null; seconds: number } | null>("end_evening", { who: code });

describe("one evening talk a day", () => {
  it("one of twenty askers at the same moment gets it, and another person has their own", async () => {
    expect((await Promise.all(Array.from({ length: 20 }, () => claim()))).filter(Boolean)).toHaveLength(1);
    expect(await done()).toBe(true); expect(await done("someone-else")).toBe(false); expect(await claim("someone-else")).toBe(true);
  });
  it("the day is India's, and turns at 4 in the morning", async () => {
    at("2026-12-27T17:00:00Z"); expect(await claim()).toBe(true); // 22:30
    at("2026-12-27T22:00:00Z"); expect(await claim()).toBe(false); // 03:30 the next morning
    at("2026-12-27T22:31:00Z"); expect(await done()).toBe(false); expect(await claim()).toBe(true); // 04:01
  });
  it("is free again when no address came, and never once it began", async () => {
    await claim(); await ask("free_evening", { who: code }); expect(await done()).toBe(false);
    await claim(); expect(await ask("start_evening", { who: code, hold: null })).toBe(true); await ask("free_evening", { who: code }); expect(await done()).toBe(true); expect(await claim()).toBe(false);
    expect(await ask("start_evening", { who: code, hold: null })).toBe(false);
  });
  it("words are checked only while it goes on, and only so often", async () => {
    at("2026-12-27T14:00:00Z"); expect(await check()).toBe(false); await claim(); expect(await check()).toBe(false);
    await ask("start_evening", { who: code, hold: null }); expect([await check(3), await check(3), await check(3), await check(3)]).toEqual([true, true, true, false]);
    at("2026-12-27T14:02:20Z"); expect(await check()).toBe(true); at("2026-12-27T14:02:31Z"); expect(await check()).toBe(false);
    at("2026-12-27T14:02:00Z"); await end(); expect(await check()).toBe(false);
  });
  it("goes on over 4 in the morning like any other", async () => { at("2026-12-27T22:29:30Z"); await claim(); await ask("start_evening", { who: code, hold: null }); at("2026-12-27T22:30:30Z"); expect(await check()).toBe(true); expect((await end())?.seconds).toBe(60); });
});

describe("its bill", () => {
  it("the length is by the record's own clock, given once, with what was set aside", async () => {
    at("2026-12-27T14:00:00Z"); await claim(); const h = await hold(); await ask("start_evening", { who: code, hold: h.id });
    at("2026-12-27T14:00:47Z"); expect(await end()).toEqual({ hold: expect.objectContaining({ id: h.id, credits: 7, seconds: 120, purse: "public", visitor: code }), seconds: 47 }); expect(await end()).toBeNull();
  });
  it("a talk nobody ends stays counted in full", async () => {
    at("2026-12-27T14:00:00Z"); await claim(); await ask("start_evening", { who: code, hold: (await hold()).id }); at("2026-12-27T16:00:00Z"); expect(await end()).toBeNull();
    await db.exec("select private.forget_old_visitors()"); expect(await ask("spent_on_calls", { visitor: code })).toMatchObject({ total: 7, today: { public: 7 }, mine: { credits: 7, seconds: 120 } });
  });
  it("two that nobody ended, on both sides of 4 in the morning: the newest ends, and the older one stays counted", async () => {
    at("2026-12-27T22:20:00Z"); await claim(); await ask("start_evening", { who: code, hold: null }); at("2026-12-27T22:40:00Z"); await claim(); const h = await hold(); await ask("start_evening", { who: code, hold: h.id });
    at("2026-12-27T22:40:30Z"); expect(await end()).toMatchObject({ hold: { id: h.id }, seconds: 30 }); expect(await end()).toMatchObject({ hold: null, seconds: 1230 }); expect(await end()).toBeNull();
  });
  it("nothing to end is nothing", async () => { expect(await end()).toBeNull(); await claim(); expect(await end()).toBeNull(); });
});

describe("who may ask, and what stays", () => {
  it("only our server", async () => {
    for (const f of ["evening_done('v')", "claim_evening('v')", "free_evening('v')", "start_evening('v', null)", "check_evening('v', 1, 1)", "end_evening('v')"]) for (const who of [{ id: MEENA }, { id: ARJUN, guest: true }, "nobody"] as const) expect(await refusal(as(db, who, (tx) => tx.query(`select public.${f}`))), f).toBe("42501");
  });
  it("nothing after two nights, or after they delete everything; and everything else still goes as before", async () => {
    await db.query("insert into private.evenings (who, day, made_at) values ('old', '2026-01-01', now() - interval '3 days'), ('new', '2026-01-01', now())"); await db.exec("select private.forget_old_visitors()");
    expect((await db.query("select who from private.evenings")).rows).toEqual([{ who: "new" }]);
    await claim(); const h = await hold(); await db.query("insert into public.calls (task, ok, who) values ('hear', true, $1)", [code]);
    await as(db, { id: MEENA }, (tx) => tx.query("select public.delete_everything()"), true);
    expect((await db.query("select who from private.evenings")).rows).toEqual([{ who: "new" }]); expect((await db.query("select who from public.calls")).rows).toEqual([{ who: null }]);
    expect((await db.query("select visitor from private.call_holds where id = $1", [h.id])).rows).toEqual([{ visitor: "" }]); expect((await db.query("select 1 from private.call_counts where name = $1", [code])).rows).toEqual([]); expect((await db.query("select 1 from auth.users where id = $1", [MEENA])).rows).toEqual([]);
    await db.query("insert into auth.users (id) values ($1)", [MEENA]);
  });
  it("comes to a record that already holds something, and changes none of it", async () => {
    const before = await database(MIGRATIONS.filter((f) => !f.includes("_evening"))); await before.query("insert into public.consents (person_id, what, words_version) values ($1, 'health', '1')", [MEENA]);
    await migrate(before, MIGRATIONS.filter((f) => f.includes("_evening"))); expect((await before.query("select what from public.consents")).rows).toEqual([{ what: "health" }]); expect(await ask("claim_evening", { who: "x" }, before)).toBe(true);
  });
});
