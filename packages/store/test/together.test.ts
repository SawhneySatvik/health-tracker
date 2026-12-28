import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ARJUN, as, database, MEENA, type Who } from "./database.ts";

let db: PGlite; const INVITE = "0".repeat(63) + "2", /** The key of the friend's device, from the yes on. */ LINK = "0".repeat(63) + "1";
beforeAll(async () => { db = await database(); for (const p of [MEENA, ARJUN]) await db.query("insert into public.consents (person_id, what, words_version) values ($1, 'health', '1')", [p]); });
beforeEach(async () => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-28T06:30:00Z")); await db.exec("delete from private.pairs"); await ask({ id: MEENA }, "invite_buddy", { link: INVITE, me: "Meena", other: "Ravi", shows: [], quiet_ok: false, language: "hi", zone: "Asia/Kolkata" }); });
afterEach(() => { vi.useRealTimers(); });
const later = (seconds: number) => { vi.setSystemTime(Date.now() + seconds * 1000); };
const ask = <T,>(who: Who, name: string, args: Record<string, unknown> = {}) => as(db, who, async (tx) => (await tx.query<{ a: T }>(`select public.${name}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join()}) a`, Object.values(args))).rows[0].a, true);
interface Room { no?: string; now: number; start: number | null; me: { ready: boolean }; them: { here: boolean; ready: boolean } }
const meena = (step: string, p = MEENA) => ask<Room>({ id: p }, "move_together", { step }), ravi = (step: string, link = LINK) => ask<Room | null>("server", "link_together", { link, step }), yes = () => ask("server", "link_yes", { link: INVITE, key: LINK, name: null, zone: "Asia/Kolkata" });

describe("moving together", () => {
  it("is only for two who said yes", async () => {
    expect(await meena("here")).toEqual({ no: "none" }); expect(await ravi("ready", INVITE)).toEqual({ no: "none" }); expect(await ravi("ready", "0".repeat(64))).toBeNull(); expect(await meena("ready", ARJUN)).toEqual({ no: "none" }); await yes(); expect(await meena("here")).toMatchObject({ start: null, me: { ready: false }, them: { here: false, ready: false } }); expect(await ravi("ready", INVITE)).toBeNull(); // the link that was sent opens this door neither
    await ravi("ready"); await ask("server", "link_stop", { link: LINK }); expect((await db.query("select 1 from private.together")).rows).toEqual([]); expect(await meena("ready")).toEqual({ no: "none" }); expect(await ravi("ready")).toBeNull();
  });
  it("both ready gives both the same start, six seconds ahead by the database's clock", async () => {
    await yes(); await meena("ready"); later(3); expect(await ravi("here")).toMatchObject({ start: null, them: { here: true, ready: true } }); await meena("here"); later(2); const b = (await ravi("ready"))!; expect(b.start! - b.now).toBe(6000); expect(b.now).toBe(Date.now()); later(1); const a = await meena("here"); expect(a.start).toBe(b.start); expect(a.start! - a.now).toBe(5000);
  });
  it("two who tap at the same moment get one start", async () => { await yes(); await meena("here"); await ravi("here"); const both = await Promise.all([meena("ready"), ravi("ready"), meena("here"), ravi("here")]); expect(new Set(both.map((r) => r!.start).filter(Boolean)).size).toBe(1); expect((await meena("here")).start).toBe((await ravi("here"))!.start); });
  it("not when one was ready more than two minutes ago, took it back, or isn't there any more", async () => {
    await yes(); await meena("ready"); for (let i = 0; i < 8; i++) { later(15); await meena("here"); } later(1); expect(await ravi("ready")).toMatchObject({ start: null, them: { here: true, ready: false } }); expect((await meena("ready")).start).not.toBeNull();
    await db.exec("delete from private.together"); await meena("ready"); await meena("wait"); expect((await ravi("ready"))!.start).toBeNull(); await meena("leave"); expect(await ravi("here")).toMatchObject({ them: { here: false, ready: false }, me: { ready: true } });
    await db.exec("delete from private.together"); await meena("ready"); later(21); expect(await ravi("ready")).toMatchObject({ start: null, them: { here: false, ready: false } });
  });
  it("one who drops out doesn't stop the other, who can come back in, and a new round has a start of its own", async () => {
    await yes(); await meena("ready"); const { start } = (await ravi("ready"))!; later(30); expect(await ravi("here")).toMatchObject({ start, them: { here: false } }); await meena("here"); expect((await ravi("here"))!.them.here).toBe(true); await meena("leave"); expect((await ravi("here"))!.start).toBe(start);
    later(200); expect(await meena("ready")).toMatchObject({ start: null }); const next = (await ravi("ready"))!; expect(next.start).toBeGreaterThan(start!); expect((await meena("here")).start).toBe(next.start); later(607); expect((await meena("here")).start).toBeNull();
  });
  it("the link has room for looking every second, and no more; leaving always works", async () => {
    await yes(); for (let i = 0; i < 60; i++) expect((await ravi("here"))!.no).toBeUndefined(); expect(await ravi("ready")).toEqual({ no: "often" }); expect((await ravi("leave"))!.no).toBeUndefined(); expect((await db.query("select 1 from private.together")).rows).toEqual([]);
    // The other door of the same link has its own count.
    expect(await ask("server", "link_look", { link: LINK })).toMatchObject({ state: "on" });
  });
  it("a new link for a friend with another phone ends the round of the old one at once", async () => {
    await yes(); await meena("ready"); await ravi("ready"); expect((await db.query("select 1 from private.together")).rows).toHaveLength(2); await ask({ id: MEENA }, "new_buddy_link", { link: "0".repeat(63) + "3" });
    expect((await db.query("select 1 from private.together")).rows).toEqual([]); expect(await ravi("here")).toBeNull(); expect(await meena("here")).toEqual({ no: "none" });
  });
  it("the night forgets a round that nobody left properly", async () => { await yes(); await meena("ready"); await db.exec("select private.forget_old_visitors()"); expect((await db.query("select 1 from private.together")).rows).toHaveLength(1); later(90_000); await db.exec("select private.forget_old_visitors()"); expect((await db.query("select 1 from private.together")).rows).toEqual([]); expect((await meena("here")).me.ready).toBe(false); });
  it("works for a friend with an account, and holds nothing but times", async () => {
    await ask({ id: ARJUN }, "take_invitation", { link: INVITE, me: "Arjun", shares: false, shows: [], quiet_ok: false, zone: "Asia/Kolkata" }); await meena("ready"); expect((await meena("ready", ARJUN)).start).not.toBeNull(); expect(await ravi("here")).toBeNull();
    expect((await db.query<{ c: string; t: string }>("select column_name c, data_type t from information_schema.columns where table_schema = 'private' and table_name = 'together'")).rows.filter((r) => r.t !== "timestamp with time zone").map((r) => r.c).sort()).toEqual(["pair", "side"]);
  });
});
