import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ARJUN, as, database, MEENA, migrate, MIGRATIONS, refusal, uuid } from "./database.ts";

let db: PGlite;
beforeAll(async () => { db = await database(); });
beforeEach(async () => { await db.exec("delete from public.voices; delete from private.voices_at_sarvam; delete from private.used_numbers"); await db.query("insert into auth.users (id) values ($1), ($2) on conflict do nothing", [MEENA, ARJUN]); });

const WORDS = "My name is Sunita, and I am an adult. Taal may use my voice.";
/** Runs one of the functions as our server, and keeps what it did. */
const ask = async <T,>(name: string, args: Record<string, unknown>, on = db) => as(on, "server", async (tx) => (await tx.query<{ a: T }>(`select public.${name}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join()}) a`, Object.values(args))).rows[0].a, true);
const keep = (person: string, sarvam_id: string, more = {}, on = db) => ask<string | null>("keep_voice", { person, sarvam_id, speaker: "Sunita", for_whom: "Meena", language: "en", words: WORDS, ...more }, on);
interface Of { voice: { id: string; sarvam_id: string; speaker: string } | null; leaving: boolean }
const of = (person: string) => ask<Of>("voice_of", { person }), waiting = () => ask<{ id: string; sarvam_id: string }[]>("voices_to_delete", { how_many: 5 });
const minutesLater = () => db.exec("update private.voices_at_sarvam set tried_at = tried_at - interval '2 minutes'");

describe("a lent voice in the record", () => {
  it("is kept with what was said yes to, and only its owner can be asked about it", async () => {
    const id = await keep(MEENA, "svc-1");
    expect(await of(MEENA)).toMatchObject({ voice: { id, sarvam_id: "svc-1", speaker: "Sunita", for_whom: "Meena", language: "en" }, leaving: false });
    expect(await of(ARJUN)).toEqual({ voice: null, leaving: false });
    expect((await db.query("select words, withdrawn_at from public.voices")).rows).toEqual([{ words: WORDS, withdrawn_at: null }]);
  });
  it("a person can read what was agreed, never Sarvam's number for it, by any way there is", async () => {
    await keep(MEENA, "svc-secret");
    await as(db, { id: MEENA }, async (tx) => {
      expect((await tx.query("select speaker from public.voices")).rows).toEqual([{ speaker: "Sunita" }]);
      const all = JSON.stringify((await tx.query("select public.everything() a")).rows); expect(all).toContain("Sunita"); expect(all).not.toContain("svc-secret");
    });
    for (const sql of ["select * from private.voices_at_sarvam", `select public.voice_of('${MEENA}')`, "select public.voices_to_delete(5)", `select public.keep_voice('${MEENA}', 'svc-x', 'Any', 'One', 'en', '${WORDS}')`, `insert into public.voices (person_id, speaker, for_whom, language, words) values ('${MEENA}', 'Any', 'One', 'en', '${WORDS}')`, "update public.voices set speaker = 'x'", "delete from public.voices", `select public.use_number('0123456789abcdef', now())`])
      for (const who of [{ id: MEENA }, { id: ARJUN }, "nobody"] as const) expect(await refusal(as(db, who, (tx) => tx.query(sql))), sql).toBe("42501");
  });
  it("is silent from the moment the yes is taken back, and waits to be deleted at Sarvam", async () => {
    const id = await keep(MEENA, "svc-1"); expect(await waiting()).toEqual([]);
    expect(await ask("drop_voice", { person: MEENA })).toBe(true); expect(await of(MEENA)).toEqual({ voice: null, leaving: true });
    expect(await waiting()).toEqual([{ id, sarvam_id: "svc-1" }]);
    // Sarvam couldn't be reached. It isn't asked again at once, and it isn't forgotten.
    expect(await waiting()).toEqual([]); await minutesLater(); expect(await waiting()).toEqual([{ id, sarvam_id: "svc-1" }]);
    await ask("voice_deleted", { voice: id });
    expect(await of(MEENA)).toEqual({ voice: null, leaving: false }); await minutesLater(); expect(await waiting()).toEqual([]);
    expect((await db.query("select 1 from public.voices")).rows).toEqual([]); expect(await ask("drop_voice", { person: MEENA })).toBe(false);
  });
  it("a new one takes the place of the old one, which goes at Sarvam too", async () => {
    const old = await keep(MEENA, "svc-1"), now = await keep(MEENA, "svc-2"); expect((await of(MEENA)).voice).toMatchObject({ id: now, sarvam_id: "svc-2" });
    expect(await waiting()).toEqual([{ id: old, sarvam_id: "svc-1" }]);
  });
  it("one that may still be used can't be marked as deleted by mistake", async () => {
    const id = await keep(MEENA, "svc-1"); await ask("voice_deleted", { voice: id }); expect((await of(MEENA)).voice).toMatchObject({ id });
  });
  it("outlives the account only as a number for Sarvam to delete", async () => {
    const id = await keep(MEENA, "svc-1"), theirs = await keep(ARJUN, "svc-9");
    await as(db, { id: MEENA }, (tx) => tx.query("select public.delete_everything()"), true);
    expect(await waiting()).toEqual([{ id, sarvam_id: "svc-1" }]); expect((await db.query("select id from public.voices")).rows).toEqual([{ id: theirs }]);
    // Removed by hand in Supabase's own pages, it is the same.
    await db.query("delete from auth.users where id = $1", [ARJUN]); expect(await waiting()).toEqual([{ id: theirs, sarvam_id: "svc-9" }]);
  });
  it("made for someone who is gone by then, or with something wrong in it, is not kept and not forgotten", async () => {
    expect(await keep(uuid(), "svc-1")).toBeNull(); expect(await keep(MEENA, "svc-2", { words: "yes" })).toBeNull(); expect(await of(MEENA)).toEqual({ voice: null, leaving: false });
    expect((await waiting()).map((v) => v.sarvam_id).sort()).toEqual(["svc-1", "svc-2"]);
  });
  it("a number counts once", async () => {
    const until = "2099-01-01T00:00:00Z", use = (mark: string) => ask<boolean>("use_number", { mark, until });
    expect(await use("a".repeat(43))).toBe(true); expect(await use("a".repeat(43))).toBe(false); expect(await use("b".repeat(43))).toBe(true);
  });
  it("comes to a record that already holds something, and changes none of it", async () => {
    const before = await database(MIGRATIONS.filter((f) => !f.includes("_voice")));
    await before.query("insert into public.consents (person_id, what, words_version) values ($1, 'health', '1')", [MEENA]);
    await migrate(before, MIGRATIONS.filter((f) => f.includes("_voice")));
    expect((await before.query("select what from public.consents")).rows).toEqual([{ what: "health" }]); expect(await keep(MEENA, "svc-1", {}, before)).toMatch(/^[0-9a-f-]{36}$/);
  });
});
