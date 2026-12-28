import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ARJUN, as, database, MEENA, migrate, MIGRATIONS, refusal, uuid } from "./database.ts";

let db: PGlite;
beforeAll(async () => { db = await database(); });
beforeEach(async () => { await db.exec("delete from talks; delete from facts"); });
afterEach(() => { vi.useRealTimers(); });

const me = { id: MEENA }, SECRET = "MIND_SECRET";
const run = <T = Record<string, unknown>>(sql: string, values: unknown[] = [], who: Parameters<typeof as>[1] = me) => as(db, who, async (tx) => (await tx.query<T>(sql, values)).rows, true);
const fact = async (o: Record<string, unknown> = {}, into = "facts") => {
  const row = { id: uuid(), realm: "move", kind: "like", fact: "Likes mornings", words: "subah", state: "kept", ...o };
  await run(`insert into ${into} (${Object.keys(row).join()}) values (${Object.keys(row).map((_, i) => `$${i + 1}`).join()})`, Object.values(row));
  return row.id as string;
};
const facts = async () => (await db.query<{ id: string; fact: string | null; words: string | null; state: string }>("select id, fact, words, state from facts order by made_at, id")).rows;

/** Fills every place in Mind that can hold words, through Mind's own way in. */
async function fillMind() {
  const talk = uuid();
  await run("insert into mind_talks (id, note) values ($1, $2)", [talk, `${SECRET} note`]);
  await run("insert into mind_turns (talk_id, n, who, words, did) values ($1, 1, 'person', $2, $3)", [talk, `${SECRET} turn`, JSON.stringify({ did: SECRET })]);
  await fact({ realm: "mind", kind: "pain", fact: `${SECRET} fact`, words: SECRET }, "mind_facts");
  return talk;
}

describe("facts in the database", () => {
  it("knows by itself which ones the coach is always given", async () => {
    await fact({ kind: "allergy" }); await fact();
    expect(await run("select kind, always from facts order by kind")).toEqual([{ kind: "allergy", always: true }, { kind: "like", always: false }]);
    expect(await refusal(run("insert into facts (realm, kind, fact, always) values ('move', 'like', 'x', true)"))).toBe("428C9");
  });
  it("puts the old one to rest only when the new one is kept", async () => {
    const a = await fact(), b = await fact({ state: "asked", replaces: a });
    expect((await facts()).map((f) => f.state)).toEqual(["kept", "asked"]);
    await run("update facts set state = 'kept' where id = $1", [b]);
    expect((await facts()).map((f) => f.state)).toEqual(["replaced", "kept"]);
  });
  it("leaves the old one alone after a no", async () => {
    const a = await fact(), b = await fact({ state: "asked", replaces: a });
    await run("update facts set state = 'removed' where id = $1", [b]);
    expect((await facts()).map((f) => [f.state, f.fact])).toEqual([["kept", "Likes mornings"], ["removed", null]]);
  });
  it("empties every version when one is removed, from either end", async () => {
    for (const which of [0, 1, 2]) {
      const a = await fact(), b = await fact({ replaces: a }), c = await fact({ replaces: b });
      await run("update facts set state = 'removed' where id = $1", [[a, b, c][which]]);
      expect((await facts()).map((f) => [f.state, f.fact, f.words])).toEqual(Array(3).fill(["removed", null, null]));
      await db.exec("delete from facts");
    }
  });
});

describe("words", () => {
  it("can be read for 30 days, and are wiped each night after that. The talk's note stays", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-01T10:00:00Z") });
    const talk = uuid();
    await run("insert into talks (id, realm, note) values ($1, 'move', 'Squat, knee was fine')", [talk]);
    await run("insert into turns (talk_id, realm, n, who, words) values ($1, 'move', 1, 'person', 'hello')", [talk]);
    const mind = await fillMind();
    const words = async () => [(await run("select words from turns")).length, (await run("select words from mind_turns")).length, (await db.query("select 1 from turns")).rows.length];
    const wipe = async () => (await run<{ n: number }>("select wipe_old_words() n", [], "server"))[0].n;
    vi.setSystemTime(new Date("2026-12-31T09:59:00Z"));
    expect(await wipe()).toBe(0);
    expect(await words()).toEqual([1, 1, 2]);
    vi.setSystemTime(new Date("2026-12-31T10:01:00Z"));
    expect(await words()).toEqual([0, 0, 2]); // Out of reach at once, even before the wipe.
    expect((await run<{ all: { turns: unknown[] } }>("select everything() as all"))[0].all.turns).toEqual([]); // In a download too.
    expect(await wipe()).toBe(2);
    expect(await words()).toEqual([0, 0, 0]);
    expect(await run("select note from talks")).toEqual([{ note: "Squat, knee was fine" }]);
    expect(await run("select id from mind_talks")).toEqual([{ id: mind }]);
  });
  it("can't be kept longer by sending a later date, or by a change", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-01T10:00:00Z") });
    const talk = uuid();
    await run("insert into talks (id, realm) values ($1, 'move')", [talk]);
    await run("insert into turns (talk_id, realm, n, who, words, made_at, server_at) values ($1, 'move', 1, 'person', 'hello', '2040-01-01', '2040-01-01')", [talk]);
    expect(await refusal(run("update turns set n = 2"))).toBe("42501");
    vi.setSystemTime(new Date("2027-01-01T10:00:00Z"));
    expect((await run<{ n: number }>("select wipe_old_words() n", [], "server"))[0].n).toBe(1);
  });
});

describe("the wall around Mind", () => {
  const reads = async (role: string) => (await db.query<{ name: string }>("select c.relname as name from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm') and has_table_privilege($1, c.oid, 'select') order by 1", [role])).rows.map((r) => r.name);

  it("nothing from Mind comes out of any table, view or function but Mind's own", async () => {
    await fillMind();
    const mine = await reads("authenticated"), servers = await reads("service_role");
    expect(mine.filter((t) => t.startsWith("mind_"))).toEqual(["mind_facts", "mind_talks", "mind_turns"]);
    expect(servers.filter((t) => /^(mind_|facts$|talks$|turns$)/.test(t))).toEqual([]);
    for (const t of mine.filter((t) => !t.startsWith("mind_"))) expect(JSON.stringify(await run(`select * from ${t}`)), t).not.toContain(SECRET);
    for (const t of servers) expect(JSON.stringify(await run(`select * from ${t}`, [], "server")), t).not.toContain(SECRET);
    expect(JSON.stringify(await run("select entries_since()"))).not.toContain(SECRET);
    // So that this test can't pass just because there was nothing to find.
    for (const t of ["mind_facts", "mind_talks", "mind_turns"]) expect(JSON.stringify(await run(`select * from ${t}`)), t).toContain(SECRET);
  });
  it("the general way in can't count, change, add or link to a row from Mind", async () => {
    const talk = await fillMind(), id = (await run<{ id: string }>("select id from mind_facts"))[0].id;
    expect(await run("select count(*)::int n from facts")).toEqual([{ n: 0 }]);
    expect(await run("update facts set realm = 'move' returning id")).toEqual([]);
    expect(await refusal(fact({ realm: "mind" }))).toBe("42501");
    expect(await refusal(fact({ replaces: id }))).toBe("23503");
    expect(await refusal(run("insert into turns (talk_id, realm, n, who, words) values ($1, 'move', 2, 'person', 'x')", [talk]))).toBe("23503");
    const open = await fact();
    expect(await refusal(run("update facts set realm = 'mind' where id = $1", [open]))).toBe("42501");
  });
  it("Mind's own way in shows only Mind, only its owner's, and can't carry a row out", async () => {
    await fillMind(); await fact();
    expect(await run("select realm from mind_facts")).toEqual([{ realm: "mind" }]);
    expect(await run("select * from mind_facts union all select * from mind_facts", [], { id: ARJUN })).toEqual([]);
    expect(await refusal(run("select * from mind_facts", [], "nobody"))).toBe("42501");
    expect(await refusal(run("select * from mind_facts", [], "server"))).toBe("42501");
    expect(await refusal(run("update mind_facts set realm = 'move'"))).toBe("44000");
    expect(await refusal(run("insert into mind_facts (person_id, kind, fact) values ($1, 'like', 'x')", [ARJUN]))).toBe("44000");
  });
  it("a mark from Mind says nothing about where it came from", async () => {
    const { rows } = await db.query<{ c: string }>("select column_name c from information_schema.columns where table_name = 'marks' order by 1");
    expect(rows.map((r) => r.c)).toEqual(["id", "kind", "made_at", "person_id", "server_at", "until"]);
  });
});

describe("your rights", () => {
  const everywhere = async (person: string) => {
    const { rows } = await db.query<{ t: string }>("select c.relname t from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attname = 'person_id' where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by 1");
    return Object.fromEntries(await Promise.all(rows.map(async ({ t }) => [t, (await db.query(`select 1 from ${t} where person_id = $1`, [person])).rows.length] as const)));
  };
  /** One row in every table, for one person. */
  async function fill(person: string) {
    const plan = uuid(), talk = uuid();
    await db.exec(`
      insert into people (person_id, name) values ('${person}', 'M'); insert into setup (person_id, goal) values ('${person}', 'calm');
      insert into concerns (person_id, kind, part) values ('${person}', 'pain', 'knee'); insert into medicines (person_id, name) values ('${person}', 'Glycomet');
      insert into marks (person_id, kind) values ('${person}', 'no_weight_goals'); insert into consents (person_id, what, words_version) values ('${person}', 'health', '1');
      insert into entries (id, person_id, kind, happened_at, day, source, sure, data) values (gen_random_uuid(), '${person}', 'water', now(), current_date, 'tap', 'said', '{"ml": 200}');
      insert into sessions (person_id, workout) values ('${person}', 'legs'); insert into plans (id, person_id, week_start, made_by) values ('${plan}', '${person}', '2026-12-21', 'setup');
      insert into plan_items (person_id, plan_id, day, slot, kind, what) values ('${person}', '${plan}', current_date, 'evening', 'move', 'squat');
      insert into ideas (person_id, plan_id, "from", round, change, outcome) values ('${person}', '${plan}', 'move', 1, '{}', 'taken');
      insert into reminders (person_id, what, at) values ('${person}', 'Walk', '18:00'); insert into days (person_id, day) values ('${person}', current_date);
      insert into facts (person_id, realm, kind, fact) values ('${person}', 'mind', 'habit', '${SECRET}'); insert into talks (id, person_id, realm) values ('${talk}', '${person}', 'mind');
      insert into turns (person_id, talk_id, realm, n, who, words) values ('${person}', '${talk}', 'mind', 1, 'person', 'x');
      insert into devices (person_id, address) values ('${person}', '{}'); insert into testers (person_id) values ('${person}');
      insert into shared (person_id, kind, id, data) values ('${person}', 'about', 'name', '"M"');
      select keep_voice('${person}', 'svc-' || gen_random_uuid(), 'Sunita', 'Meena', 'en', 'My name is Sunita, and I am an adult.');`);
  }

  it("download gives every table, Mind too, and nobody else's rows", async () => {
    await fill(MEENA); await fill(ARJUN);
    const [{ all: whole }] = await run<{ all: Record<string, { person_id: string }[]> }>("select everything() as all");
    // What is kept in tables nobody can reach comes along under names of its own. The tests of each part fill it.
    const apart = Object.keys(whole).filter((k) => /^(buddy|notifications|reminder_calls)/.test(k)), all = Object.fromEntries(Object.entries(whole).filter(([k]) => !apart.includes(k)));
    expect(apart).toContain("buddy"); expect(apart.flatMap((k) => whole[k])).toEqual([]);
    expect(Object.keys(all).sort()).toEqual(Object.keys(await everywhere(MEENA)));
    expect(Object.values(all).map((rows) => rows.length)).toEqual(Object.keys(all).map(() => 1));
    expect(new Set(Object.values(all).flat().map((r) => r.person_id))).toEqual(new Set([MEENA]));
    expect(JSON.stringify(all.facts)).toContain(SECRET);
    expect(await refusal(run("select everything()", [], "nobody"))).toBe("42501");
    expect(await refusal(run("select everything()", [], { id: undefined }))).toBe("42501");
  });
  it("delete leaves nothing of a person but unnamed cost lines, and touches no one else", async () => {
    const code = (await db.query<{ c: string }>("select private.code_of($1) c", [MEENA])).rows[0].c;
    await run("insert into calls (task, credits, ok, who) values ('converse', 0.4, true, $1), ('hear', 0.1, true, 'someone')", [code], "server");
    await run("select reserve_call($1, 'public', false, 1, 1, '{\"total\": 9, \"perDay\": {\"public\": 9}, \"perVisitor\": 9, \"talk\": {\"guest\": 9}}')", [code], "server");
    const before = await everywhere(ARJUN);
    await run("select delete_everything()");
    expect(new Set(Object.values(await everywhere(MEENA)))).toEqual(new Set([0]));
    expect(await everywhere(ARJUN)).toEqual(before);
    expect((await db.query("select id from auth.users")).rows).toEqual([{ id: ARJUN }]);
    expect((await db.query("select task, who from calls order by task")).rows).toEqual([{ task: "converse", who: null }, { task: "hear", who: "someone" }]);
    // Not one cell anywhere still holds the person's id or code.
    const { rows } = await db.query<{ t: string }>("select format('%I.%I', schemaname, tablename) t from pg_tables where schemaname in ('public', 'private', 'auth')");
    for (const { t } of rows) { const text = JSON.stringify((await db.query(`select * from ${t}`)).rows); expect(text, t).not.toContain(MEENA); expect(text, t).not.toContain(code); }
    expect(await refusal(run("select delete_everything()"))).toBe("ok"); // Asked again, because the first answer was lost.
    // The old sign-in may still be in a browser somewhere. It can't start the record again.
    expect(await refusal(run("insert into people (name) values ('M')"))).toBe("23503");
  });
  it("makes a person's one-way code by the recipe our server uses for an address", async () => {
    const { createHash } = await import("node:crypto");
    expect((await db.query<{ c: string }>("select private.code_of($1) c", [ARJUN])).rows[0].c).toBe(createHash("sha256").update(`taal:${ARJUN}`).digest("hex").slice(0, 16));
  });
});

describe("the migrations", () => {
  it("each run on a database that already holds data", async () => {
    const other = await database(MIGRATIONS.slice(0, 2));
    await other.exec(`insert into people (person_id) values ('${MEENA}'); insert into entries (id, person_id, kind, happened_at, day, source, sure, data) values ('${uuid()}', '${MEENA}', 'water', now(), current_date, 'tap', 'said', '{"ml": 200}')`);
    await migrate(other, MIGRATIONS.slice(2));
    expect((await other.query("select data from entries")).rows).toEqual([{ data: { ml: 200 } }]);
    await other.close();
  });
});
