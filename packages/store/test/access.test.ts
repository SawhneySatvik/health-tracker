import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ARJUN, as, database, MEENA, refusal, uuid, type Who } from "./database.ts";

let db: PGlite;
beforeAll(async () => { db = await database(); });

const PLAN = uuid(), TALK = uuid();
type Verb = "read" | "add" | "change" | "remove";
/** For each table: a good row, a harmless change, and what its owner may do. Nobody else may do anything, ever. */
const TABLES: Record<string, { row: Record<string, unknown>; change: string; owner: Verb[]; key?: string }> = {
  people: { row: { name: "Meena" }, change: "name = 'M'", owner: ["read", "add", "change"] },
  setup: { row: { goal: "stronger" }, change: "goal = 'calm'", owner: ["read", "add", "change"] },
  concerns: { row: { kind: "pain", part: "knee" }, change: "state = 'gone'", owner: ["read", "add", "change", "remove"] },
  medicines: { row: { name: "Glycomet" }, change: "active = false", owner: ["read", "add", "change", "remove"] },
  marks: { row: { kind: "no_weight_goals" }, change: "until = now()", owner: ["read", "add", "remove"] },
  consents: { row: { what: "health", words_version: "1" }, change: "withdrawn_at = now()", owner: ["read", "add", "change"] },
  entries: { row: { id: uuid(), kind: "water", happened_at: "2026-12-26T08:00:00Z", day: "2026-12-26", source: "tap", sure: "confirmed", data: { ml: 250 } }, change: "day = '2026-12-25'", owner: ["read", "add"] },
  shared: { row: { kind: "setup", id: "goal", data: '"calm"' }, change: "changed_at = now()", owner: ["read", "add", "change"] },
  sessions: { row: { workout: "sit_to_stand" }, change: "rep = 3", owner: ["read", "add", "change", "remove"] },
  plans: { row: { week_start: "2026-12-21", made_by: "setup" }, change: "state = 'old'", owner: ["read", "add", "change"] },
  plan_items: { row: { plan_id: PLAN, day: "2026-12-26", slot: "evening", kind: "move", what: "squat" }, change: "state = 'done'", owner: ["read", "add", "change"] },
  ideas: { row: { plan_id: PLAN, from: "move", round: 1, change: {}, outcome: "taken" }, change: "rule = 'x'", owner: ["read"] },
  reminders: { row: { what: "Walk", at: "18:30" }, change: `"on" = false`, owner: ["read", "add", "change", "remove"] },
  days: { row: { day: "2026-12-26" }, change: "beat = 'done'", owner: ["read"] },
  facts: { row: { realm: "move", kind: "like", fact: "Likes mornings" }, change: "last_used = now()", owner: ["read", "add", "change"] },
  talks: { row: { realm: "move" }, change: "note = 'Short'", owner: ["read", "add", "change", "remove"] },
  turns: { row: { talk_id: TALK, realm: "move", n: 1, who: "person", words: "Aur neeche?" }, change: "words = 'x'", owner: ["read", "add"] },
  voices: { row: { speaker: "Sunita", for_whom: "Meena", language: "en", words: "My name is Sunita, and I am an adult." }, change: "speaker = 'Any'", owner: ["read"] },
  devices: { row: { address: { endpoint: "https://push.example/1" } }, change: "address = '{}'", owner: [] },
  testers: { row: {}, change: "stopped_at = now()", owner: [] },
};
/** Tables with no person in them. Only our server may touch the first; the rest are reached through functions alone. */
const OURS = { "public.calls": ["read", "add", "change", "remove"], "private.call_counts": [], "private.call_holds": [], "private.call_places": [], "private.evenings": [], "private.used_numbers": [], "private.voices_at_sarvam": [],
  "private.link_uses": [], "private.nudges": [], "private.old_links": [], "private.pair_days": [], "private.pair_sides": [], "private.pairs": [],
  "private.push_addresses": [], "private.push_people": [], "private.push_sent": [], "private.ring_calls": [], "private.ring_people": [], "private.together": [] };

/** For the buddy, notifications and moving together: what a person may ask for themself, and what only our server may, for a link or a notification. */
const BUDDY = {
  person: ["change_buddy", "invite_buddy", "move_together", "my_buddy", "new_buddy_link", "nudge_buddy", "push_days", "push_hold", "push_look", "push_off", "push_on", "push_times", "ring_look", "ring_off", "ring_on", "ring_spare", "saw_nudges", "show_buddy", "stop_buddy", "take_invitation"],
  server: ["link_look", "link_nudge", "link_push", "link_push_on", "link_saw", "link_stop", "link_together", "link_yes", "push_done", "push_due", "push_nudge", "ring_done", "ring_due"],
};

const insert = (table: string, row: Record<string, unknown>) => ({
  sql: `insert into public.${table} (${Object.keys(row).map((k) => `"${k}"`).join()}) values (${Object.keys(row).map((_, i) => `$${i + 1}`).join()})`,
  values: Object.values(row),
});
const rowFor = (table: string, person_id: string) => ({ ...TABLES[table].row, person_id });
const needs = async (table: string, person: string) => {
  if (table === "plan_items" || table === "ideas") await db.query("insert into plans (id, person_id, week_start, made_by) values ($1, $2, '2026-12-28', 'night') on conflict do nothing", [PLAN, person]);
  if (table === "turns") await db.query("insert into talks (id, person_id, realm) values ($1, $2, 'move') on conflict do nothing", [TALK, person]);
};

/** Tries one thing on Meena's row, as somebody. True only if it really happened. */
async function can(who: Who, verb: Verb, table: string): Promise<boolean> {
  await needs(table, MEENA);
  if (verb === "add") { const q = insert(table, rowFor(table, MEENA)); return (await refusal(as(db, who, (tx) => tx.query(q.sql, q.values)))) === "ok"; }
  const row = insert(table, rowFor(table, MEENA));
  await db.query(row.sql, row.values);
  const sql = { read: `select * from public.${table} where person_id = $1`, change: `update public.${table} set ${TABLES[table].change} where person_id = $1`, remove: `delete from public.${table} where person_id = $1` }[verb];
  try { return await as(db, who, async (tx) => { const r = await tx.query(sql, [MEENA]); return (verb === "read" ? r.rows.length : r.affectedRows ?? 0) > 0; }); }
  catch (e) { expect((e as { code: string }).code).toBe("42501"); return false; }
  finally { await db.query(`delete from public.${table} where person_id = $1`, [MEENA]); }
}

describe("who can reach a row", () => {
  const verbs: Verb[] = ["read", "add", "change", "remove"];
  for (const [table, t] of Object.entries(TABLES)) {
    it(`${table}: the owner may ${t.owner.join(", ") || "do nothing"}; a stranger and nobody may do nothing`, async () => {
      const found = async (who: Who) => { const yes: Verb[] = []; for (const v of verbs) if (await can(who, v, table)) yes.push(v); return yes; };
      expect(await found({ id: MEENA })).toEqual(t.owner);
      expect(await found({ id: ARJUN })).toEqual([]);
      expect(await found("nobody")).toEqual([]);
      // Signed in, but the token names no one.
      expect(await found({ id: undefined })).toEqual([]);
    });
  }

  it("covers every table there is, and every one has its rules switched on", async () => {
    const { rows } = await db.query<{ name: string; rules: boolean }>("select n.nspname || '.' || c.relname as name, c.relrowsecurity as rules from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind in ('r', 'p') and n.nspname in ('public', 'private') order by 1");
    expect(rows.map((r) => r.name)).toEqual([...Object.keys(TABLES).map((t) => `public.${t}`), ...Object.keys(OURS)].sort());
    expect(rows.filter((r) => !r.rules)).toEqual([]);
  });

  it("keeps the cost tables to our server, and the counts to their functions", async () => {
    for (const [table, server] of Object.entries(OURS)) for (const who of [{ id: MEENA }, "nobody", "server"] as Who[]) {
      const { rows } = await db.query<Record<Verb, boolean>>(`select has_table_privilege($1, '${table}', 'select') as read, has_table_privilege($1, '${table}', 'insert') as add, has_table_privilege($1, '${table}', 'update') as change, has_table_privilege($1, '${table}', 'delete') as remove`, [who === "nobody" ? "anon" : who === "server" ? "service_role" : "authenticated"]);
      expect(Object.entries(rows[0]).filter(([, yes]) => yes).map(([verb]) => verb), `${table} ${JSON.stringify(who)}`).toEqual(who === "server" ? server : []);
    }
  });

  it("gives nobody any table, view or function at all", async () => {
    const { rows } = await db.query("select c.relname as name from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v') and has_table_privilege('anon', c.oid, 'select, insert, update, delete') union all select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')");
    expect(rows).toEqual([]);
  });

  it("lets a person use only these functions, and our server only these", async () => {
    const may = async (role: string) => (await db.query<{ name: string }>("select n.nspname || '.' || p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and has_function_privilege($1, p.oid, 'execute') order by 1", [role])).rows.map((r) => r.name);
    const checks = ["private.are_times", "private.entry_shape", "private.fits", "private.is_guest", "private.is_zone", "private.shared_shape"];
    expect(await may("authenticated")).toEqual(["private.agreed", ...checks, "private.still_here", ...["add_entries", "delete_everything", "entries_since", "everything", "my_account", "my_settings", "send_entries", "share_things", ...BUDDY.person].sort().map((f) => `public.${f}`)]);
    expect(await may("service_role")).toEqual([...checks, ...["check_evening", "claim_evening", "drop_voice", "end_evening", "evening_done", "free_evening", "keep_voice", "reserve_call", "settle_call", "spent_on_calls", "start_evening", "take_place", "use_number", "voice_deleted", "voice_of", "voices_to_delete", "wipe_old_words", ...BUDDY.server].sort().map((f) => `public.${f}`)]);
  });

  it("never lets a row change hands", async () => {
    for (const [table, t] of Object.entries(TABLES)) {
      if (!t.owner.includes("add")) continue;
      await needs(table, MEENA);
      const theft = insert(table, rowFor(table, ARJUN));
      expect(await refusal(as(db, { id: MEENA }, (tx) => tx.query(theft.sql, theft.values))), `${table}: adding for someone else`).toBe("42501");
      if (!t.owner.includes("change")) continue;
      const row = insert(table, rowFor(table, MEENA));
      expect(await refusal(as(db, { id: MEENA }, async (tx) => { await tx.query(row.sql, row.values); await tx.query(`update public.${table} set person_id = $1`, [ARJUN]); })), `${table}: giving a row away`).toBe("42501");
    }
  });

  it("does not let a row hang from someone else's", async () => {
    const theirs = uuid();
    await db.query("insert into plans (id, person_id, week_start, made_by) values ($1, $2, '2027-01-04', 'week')", [theirs, ARJUN]);
    const item = insert("plan_items", { ...rowFor("plan_items", MEENA), plan_id: theirs });
    expect(await refusal(as(db, { id: MEENA }, (tx) => tx.query(item.sql, item.values)))).toBe("23503");
  });
});

describe("what a person can't say about themselves", () => {
  const me = { id: MEENA }, guest = { id: MEENA, guest: true };
  const add = (who: Who, table: string, row: Record<string, unknown>) => { const q = insert(table, row); return refusal(as(db, who, (tx) => tx.query(q.sql, q.values))); };

  it("a guest stays a guest, whatever they send", async () => {
    const mark = (who: Who) => as(db, who, async (tx) => { await tx.query("insert into people (guest) values (false)"); await tx.query("update people set guest = false"); return (await tx.query("select guest from people")).rows; });
    expect(await mark(guest)).toEqual([{ guest: true }]);
    expect(await mark(me)).toEqual([{ guest: false }]);
  });
  it("a guest can do everything except phone calls", async () => {
    expect(await add(guest, "consents", { what: "calls", words_version: "1" })).toBe("42501");
    expect(await add(guest, "reminders", { what: "Walk", at: "18:30", way: "call" })).toBe("42501");
    expect(await add(guest, "consents", { what: "health", words_version: "1" })).toBe("ok");
    expect(await add(guest, "reminders", { what: "Walk", at: "18:30" })).toBe("ok");
    expect(await add(me, "consents", { what: "calls", words_version: "1" })).toBe("ok");
    expect(await add(me, "reminders", { what: "Walk", at: "18:30", way: "call" })).toBe("ok");
  });
  it("a consent can be taken back once, and never quietly given again", async () => {
    await as(db, me, async (tx) => {
      await tx.query("insert into consents (what, words_version) values ('mind', '1')");
      expect((await tx.query("update consents set withdrawn_at = now()")).affectedRows).toBe(1);
      expect((await tx.query("update consents set withdrawn_at = null")).affectedRows).toBe(0);
    });
    expect(await refusal(as(db, me, (tx) => tx.query("update consents set what = 'calls'")))).toBe("42501");
  });
  it("\"today is over\" can't be cleared by asking", async () => {
    await as(db, me, async (tx) => {
      await tx.query("insert into marks (kind, until) values ('today_over', now() + interval '1 day'), ('no_weight_goals', null)");
      expect((await tx.query("delete from marks")).affectedRows).toBe(1);
      expect((await tx.query("select kind from marks")).rows).toEqual([{ kind: "today_over" }]);
    });
  });
  it("can't say a reminder was already sent", async () => {
    expect(await add(me, "reminders", { what: "Walk", at: "18:30", last_sent: "2030-01-01" })).toBe("42501");
  });
  it("refuses a child, a made-up time zone, a broken screen and a bad clock", async () => {
    const year = new Date().getFullYear();
    expect(await add(me, "people", { birth_year: year - 17 })).toBe("23514");
    expect(await add(me, "people", { birth_year: year - 18 })).toBe("ok");
    expect(await add(me, "people", { time_zone: "Asia/Nowhere" })).toBe("23514");
    expect(await add(me, "setup", { screen: JSON.stringify([true, false, null, false, false, false, false, true]) })).toBe("ok");
    expect(await add(me, "setup", { screen: JSON.stringify([true, "chest pain on Tuesday", null, false, false, false, false, true]) })).toBe("23514");
    expect(await add(me, "medicines", { name: "Glycomet", times: ["08:00", "25:00"] })).toBe("23514");
  });
});
