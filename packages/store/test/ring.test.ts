import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ARJUN, as, database, MEENA, refusal, type Who } from "./database.ts";

let db: PGlite;
beforeAll(async () => { db = await database(); });
beforeEach(async () => { india(28, "12:00"); await db.exec("delete from private.push_people; delete from private.ring_people; delete from private.ring_calls; delete from public.consents"); for (const p of [MEENA, ARJUN]) await agree(p); });
afterEach(() => { vi.useRealTimers(); });
/** A clock in India, in December 2026. */
const india = (day: number, time: string) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(`2026-12-${day}T${time}:00+05:30`)); };
const agree = (p: string) => db.query("insert into public.consents (person_id, what, words_version) values ($1, 'health', '1')", [p]);
const ask = <T,>(who: Who, name: string, args: Record<string, unknown> = {}) => as(db, who, async (tx) => (await tx.query<{ a: T }>(`select public.${name}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join()}) a`, Object.values(args))).rows[0].a, true);
const on = (at = "18:00", p = MEENA, zone = "Asia/Kolkata") => ask({ id: p }, "ring_on", { at, zone, language: "hi" }), off = (p = MEENA) => ask({ id: p }, "ring_off"), spare = () => ask({ id: MEENA }, "ring_spare");
const look = async (p = MEENA) => (await ask<{ on: { at: string } | null }>({ id: p }, "ring_look")).on;
const due = () => ask<{ call: string; language: string }[]>("server", "ring_due"), done = (call: string, how: string) => ask("server", "ring_done", { call, how });

describe("a reminder call", () => {
  it("goes out only after a yes, at the agreed time, and never at night", async () => {
    india(28, "18:00"); expect(await due()).toEqual([]);
    india(28, "12:00"); await on(); expect(await look()).toEqual({ at: "18:00", language: "hi" }); expect(await due()).toEqual([]);
    india(28, "17:59"); expect(await due()).toEqual([]); india(28, "18:10"); expect(await due()).toEqual([]); india(28, "18:09"); expect(await due()).toEqual([{ call: expect.any(String), language: "hi" }]);
    for (const night of ["07:59", "21:00", "03:00", "25:00"]) expect(await refusal(on(night)), night).toBe("23514");
  });
  it("goes out once a day, however often and by however many it is asked for", async () => {
    await on(); india(28, "18:01"); const all = await Promise.all([due(), due(), due()]); expect(all.flat()).toHaveLength(1);
    await done(all.flat()[0].call, "talked"); expect(await due()).toEqual([]);
    await off(); await on("18:05"); india(28, "18:06"); expect(await due()).toEqual([]); // stopping and starting again doesn't make a second one
    india(29, "18:06"); expect(await due()).toHaveLength(1);
  });
  it("isn't a second one for somebody whose day jumps", async () => {
    await on("20:00"); india(28, "20:00"); await done((await due())[0].call, "talked");
    await on("08:00", MEENA, "Pacific/Auckland"); vi.setSystemTime(new Date("2026-12-28T19:01:00Z")); expect(await due()).toEqual([]);
  });
  it("said yes to after the hour is for tomorrow", async () => { india(28, "18:03"); await on(); expect(await due()).toEqual([]); india(29, "18:03"); expect(await due()).toHaveLength(1); });
  it("ends for good with stop: in the app, in the call, and late", async () => {
    await on(); await off(); india(28, "18:00"); expect(await due()).toEqual([]);
    india(29, "12:00"); await on(); india(29, "18:00"); const [c] = await due(); await done(c.call, "stop"); expect(await look()).toBeNull(); india(30, "18:00"); expect(await due()).toEqual([]);
    india(30, "19:00"); await on(); india(31, "18:00"); const [d] = await due(); await done(d.call, "talked"); await done(d.call, "stop"); expect(await look()).toBeNull();
  });
  it("whose end never came back is the last one, because it may have ended with stop", async () => {
    await on(); india(28, "18:00"); expect(await due()).toHaveLength(1); india(29, "18:00"); expect(await due()).toEqual([]); expect(await look()).toBeNull();
    await on(); india(30, "18:00"); expect(await due()).toHaveLength(1); // until a new yes
  });
  it("spares a day, and only that one", async () => { await spare(); await on(); await spare(); await spare(); india(28, "18:00"); expect(await due()).toEqual([]); india(29, "18:00"); expect(await due()).toHaveLength(1); });
  it("doesn't go out in the quiet after a danger sign, also when nobody said to stop it, and does again once they have moved", async () => {
    const hold = (how: string) => ask({ id: MEENA }, "push_hold", { how }), moved = (...days: string[]) => ask({ id: MEENA }, "push_days", { days: JSON.stringify(days.map((day) => ({ day, what: "moved" }))) });
    await on(); await hold("today"); india(28, "18:00"); expect(await due()).toEqual([]); india(29, "12:00"); await hold("until_moved"); india(30, "18:00"); expect(await due()).toEqual([]);
    india(30, "19:00"); await moved("2026-12-30"); india(31, "18:00"); expect(await due()).toHaveLength(1);
  });
  it("gives up after three days with no answer", async () => {
    await on(); for (const d of [28, 29, 30]) { india(d, "18:00"); await done((await due())[0].call, "no_answer"); } expect(await look()).toBeNull();
  });
  it("needs the yes for health data, and ends with it. Stopping needs nothing", async () => {
    await on(); await db.query("update public.consents set withdrawn_at = now() where person_id = $1", [MEENA]); expect(await look()).toBeNull(); expect(await refusal(on())).toBe("TA001"); expect(await refusal(off())).toBe("ok");
  });
  it("is nobody else's business", async () => {
    await on(); await off(ARJUN); expect(await look()).not.toBeNull(); expect(await look(ARJUN)).toBeNull();
    for (const who of ["nobody", { id: MEENA }] as Who[]) for (const [name, args] of [["ring_due", {}], ["ring_done", { call: MEENA, how: "stop" }]] as const) expect(await refusal(ask(who, name, args)), name).toBe("42501");
    for (const who of ["nobody", "server"] as Who[]) expect(await refusal(ask(who, "ring_off"))).toBe("42501");
    for (const who of ["server", { id: MEENA }] as Who[]) expect(await refusal(as(db, who, (tx) => tx.query("select * from private.ring_people")))).toBe("42501");
  });
  it("is in the download, and has no place for a number", async () => {
    await on(); india(28, "18:00"); await due(); const all = await ask<{ reminder_calls: object[]; reminder_calls_made: object[]; buddy: unknown[]; notifications: unknown[] }>({ id: MEENA }, "everything");
    expect(all).toMatchObject({ reminder_calls: [{ at: "18:00", language: "hi" }], reminder_calls_made: [{ day: "2026-12-28", how: null }], buddy: [], notifications: [] });
    const { rows } = await db.query<{ c: string }>("select column_name c from information_schema.columns where table_schema = 'private' and table_name like 'ring%' order by 1"); expect(rows.map((r) => r.c)).toEqual(["at", "day", "how", "id", "language", "made_at", "person", "person", "yes_at", "zone"]);
  });
  it("is gone with the account", async () => { await on("18:00", ARJUN); await db.query("delete from auth.users where id = $1", [ARJUN]); expect((await db.query("select 1 from private.ring_people")).rows).toEqual([]); await db.query("insert into auth.users (id) values ($1)", [ARJUN]); });
});
