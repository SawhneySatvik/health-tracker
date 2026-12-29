import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ARJUN, as, database, MEENA, migrate, MIGRATIONS, refusal } from "../../../packages/store/test/database.ts";

// The four that somebody may show to a buddy they really trust: today's workout, meals, sleep and medicines taken. For each: nothing is kept, and nothing is answered, without its tick.

const SITE = "http://localhost:3000", DB = "https://db.example", CLOSER = "20261229100000_closer.sql", OLD = MIGRATIONS.filter((f) => f < CLOSER), pair = generateKeyPairSync("ec", { namedCurve: "P-256" });
const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString("base64url"), later = () => Math.floor(Date.now() / 1000) + 3600, day = "2026-12-28", zone = "Asia/Kolkata";
const FOUR = ["workout", "meals", "sleep", "meds"] as const, ALL = ["week", "plan", "last", "cheers", ...FOUR];
const TODAY = { day, workout: { moves: ["sit_to_stand", "wall_push_up", "walk"], minutes: 12, reps: 24, on: false }, meals: { breakfast: ["roti", "dal"], lunch: ["other"] }, sleep: 5.5, meds: { taken: 2, of: 2 } };
/** In the database a workout has the second until which it is going on. */
const KEPT = { ...TODAY, workout: { moves: TODAY.workout.moves, minutes: 12, reps: 24, on_until: null } };

let now: PGlite, old: PGlite, db: PGlite, calls: { name: string; args: Record<string, unknown> }[];
beforeAll(async () => { now = await database(); old = await database(OLD); });
beforeEach(async () => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-28T06:30:00Z")); calls = []; await fresh(now); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); vi.useRealTimers(); });
async function fresh(which: PGlite) {
  db = which; await db.exec("delete from auth.users"); await db.query("insert into auth.users (id) values ($1), ($2)", [MEENA, ARJUN]);
  for (const p of [MEENA, ARJUN]) await db.query("insert into public.consents (person_id, what, words_version) values ($1, 'health', '1')", [p]);
}

/** The app's own routes with the switch on or off, and the real migrations behind them. */
async function app(close: boolean) {
  vi.resetModules();
  for (const [k, v] of Object.entries({ NEXT_PUBLIC_TAAL_BUDDY: "on", NEXT_PUBLIC_TAAL_CLOSE: close ? "on" : "", SUPABASE_URL: DB, SUPABASE_PUBLISHABLE_KEY: "pub", SUPABASE_SECRET_KEY: "secret", VERCEL: "" })) vi.stubEnv(k, v);
  vi.stubGlobal("fetch", async (to: string | URL, o: RequestInit = {}) => {
    const path = String(to).replace(DB, "").split("?")[0], name = path.split("/rpc/")[1], who = new Headers(o.headers).get("authorization") ?? "";
    if (path.endsWith("/jwks.json")) return Response.json({ keys: [{ ...pair.publicKey.export({ format: "jwk" }), kid: "one", alg: "ES256", use: "sig" }] });
    if (!name) return Response.json({ message: "no" }, { status: 404 });
    const args = o.body ? (JSON.parse(String(o.body)) as Record<string, unknown>) : {}, me = who === "Bearer secret" ? "server" as const : { id: (JSON.parse(Buffer.from(who.split(".")[1], "base64url").toString()) as { sub: string }).sub }; calls.push({ name, args });
    const plain = Object.values(args).map((v) => (v && typeof v === "object" && !(Array.isArray(v) && typeof v[0] !== "object") ? JSON.stringify(v) : v));
    try { return Response.json((await as(db, me, async (tx) => (await tx.query<{ a: unknown }>(`select public.${name}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join()}) a`, plain)).rows[0], true)).a ?? null); }
    catch (e) { return Response.json({ code: (e as { code?: string }).code }, { status: 400 }); }
  });
  const [{ POST: buddy }, { POST: linked }, { COOKIE }] = await Promise.all([import("@/app/api/buddy/route.ts"), import("@/app/api/buddy/with/route.ts"), import("@/server/account.ts")]);
  const { GET } = await import("@/app/api/buddy/route.ts");
  const cookie = (sub: string) => { const t = `${b64({ alg: "ES256", kid: "one", typ: "JWT" })}.${b64({ sub, role: "authenticated", email: "m@example.com", is_anonymous: false, exp: later(), aud: "authenticated" })}`; return `${COOKIE}=base64-${b64({ access_token: `${t}.${sign("sha256", Buffer.from(t), { key: pair.privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`, refresh_token: "r1", expires_at: later(), expires_in: 3600, token_type: "bearer" })}`; };
  const head = (who?: string) => ({ host: "localhost:3000", origin: SITE, "content-type": "application/json", ...(who && { cookie: cookie(who) }) });
  const read = async (r: Response) => ({ status: r.status, ...((await r.json()) as object) }) as Record<string, any>;
  const me = async (ask?: object, who = MEENA, language = "en") => read(ask ? await buddy(new Request(`${SITE}/api/buddy?language=${language}`, { method: "POST", headers: head(who), body: JSON.stringify(ask) })) : await GET(new Request(`${SITE}/api/buddy?language=${language}`, { headers: head(who) })));
  const link = async (ask: object, language = "en") => read(await linked(new Request(`${SITE}/api/buddy/with`, { method: "POST", headers: head(), body: JSON.stringify((ask as { do: string }).do === "stop" ? ask : { language, ...ask }) })));
  /** As the page does it: one thing at a time, by its name, and one of the four with the yes that is on the page. Until exactly these are on. With the switch off the page says the whole list. */
  const tick = async (shows: readonly string[], who = MEENA) => {
    if (!close) return me({ do: "change", shows }, who); let at = await me(undefined, who);
    for (const show of ALL) { const on = shows.includes(show); if (on !== at.pair.mine.shows.includes(show)) at = await me({ do: "change", tick: { show, on }, ...(on && (FOUR as readonly string[]).includes(show) && { yes: at.pair.until }) }, who); expect(at.status).toBe(200); }
    return at;
  };
  return { me, link, tick, show: (closer?: object) => me({ do: "show", days: [{ day, what: "moved" }], zone, ...(closer && { closer }) }),
    /** Invited, and with a friend's key once they said yes. */
    asked: async () => (await me({ do: "invite", me: "Meena", other: "Ravi", shows: [], quiet_ok: false, language: "en", zone })).token as string,
    yes: async (token: string) => { /* The clock stands still in here, and no two yeses come at the very same moment. */ vi.setSystemTime(Date.now() + 1000); const key = randomBytes(32).toString("base64url"); expect((await link({ do: "yes", token, key, zone })).state).toBe("on"); return key; } };
}
type App = Awaited<ReturnType<typeof app>>;
const together = async (a: App) => a.yes(await a.asked()), look = async (a: App, token: string, language?: string) => (await a.link({ do: "look", token }, language)).them;
const kept = async () => (await db.query<{ closer: unknown; shows: string[] }>("select closer, shows from private.pair_sides where who = $1", [MEENA])).rows[0];
/** Straight at the database as the person, past our own server: what a changed app could send. */
const straight = (news: object) => refusal(as(db, { id: MEENA }, (tx) => tx.query("select public.show_buddy($1)", [JSON.stringify({ days: [], zone, ...news })]), true));

describe("each of the four, and only after its own tick", () => {
  it.each(FOUR)("%s: not ticked, it isn't passed on, isn't kept and isn't answered; ticked, only this one is; and taken back, it is wiped at once", async (part) => {
    const a = await app(true), key = await together(a);
    expect((await a.show(TODAY)).kept).toBe(true); expect(calls.findLast((c) => c.name === "show_buddy")!.args.news).not.toHaveProperty("closer"); expect((await kept()).closer).toEqual({}); expect(Object.keys(await look(a, key)).sort()).toEqual(["day", "name", "quiet", "today"]);

    // Everything else is ticked, and this one isn't.
    const others = ALL.filter((s) => s !== part); expect((await a.tick(others)).pair.mine.shows).toEqual(others); await a.show(TODAY);
    expect(calls.findLast((c) => c.name === "show_buddy")!.args.news).not.toHaveProperty(["closer", part]); expect((await kept()).closer).not.toHaveProperty(part); expect(await look(a, key)).not.toHaveProperty(part); expect((await a.me()).pair.seen_as).not.toHaveProperty(part);
    // Nor when somebody goes past our own server.
    expect(await straight({ closer: TODAY })).toBe("ok"); expect((await kept()).closer).not.toHaveProperty(part); expect(await look(a, key)).not.toHaveProperty(part);

    // This one alone.
    await a.tick([part]); expect((await kept()).closer).toEqual({}); await a.show(TODAY);
    expect((await kept()).closer).toEqual({ day, [part]: KEPT[part] }); const seen = await look(a, key); expect(seen[part]).toBeTruthy(); expect(FOUR.filter((p) => p in seen)).toEqual([part]); expect((await a.me()).pair.seen_as[part]).toEqual(seen[part]);

    // Taken back: gone from the table in the same moment, before anything new is sent.
    await a.tick([]); expect(await kept()).toEqual({ closer: {}, shows: [] }); expect(await look(a, key)).not.toHaveProperty(part);
    // Ticked again it is empty, and doesn't remember.
    await a.tick([part]); expect((await look(a, key))[part]).toBeNull();
  });
  it("the table itself has no room for a part that isn't ticked, or has more in it than its shape", async () => {
    const a = await app(true); await together(a); const put = (closer: object, shows: string[]) => refusal(db.query("update private.pair_sides set closer = $1, shows = $2 where who = $3", [JSON.stringify(closer), shows, MEENA]));
    expect(await put({ day, sleep: 5 }, ["sleep"])).toBe("ok"); expect(await put({ day, sleep: 5 }, [])).toBe("23514"); expect(await put({ sleep: 5 }, ["sleep"])).toBe("23514");
    for (const [part, bad] of [["meds", { taken: 1, of: 2, name: "Telma" }], ["meds", { taken: "Telma", of: 2 }], ["meds", { taken: 3, of: 2 }], ["meds", [1, 2]], ["meds", "Telma 40"], ["sleep", "badly"], ["sleep", 25], ["sleep", 5.25], ["sleep", -1], ["meals", { breakfast: ["my knee hurts"] }], ["meals", { night: ["roti"] }], ["meals", { lunch: "roti" }],
      ["meals", { lunch: Array(13).fill("roti") }], ["workout", { moves: ["Hello you"], minutes: 1, reps: 1 }], ["workout", { moves: [], minutes: 1, reps: 1, why: "chest" }], ["workout", { moves: [], reps: 1 }], ["workout", { moves: [], minutes: "a while", reps: 1 }], ["mood", "low"], ["weight", 70]] as const)
      expect(await put({ day, [part]: bad }, [part === "mood" || part === "weight" ? "sleep" : part]), JSON.stringify(bad)).toBe("23514");
    expect(await put({}, ["mood"])).toBe("23514");
  });
  it("never more than today: yesterday's isn't answered though nothing new came in, and the night's round takes it away", async () => {
    const a = await app(true), key = await together(a); await a.tick([...FOUR]); await a.show(TODAY); expect((await look(a, key)).sleep).toBe(5.5);
    vi.setSystemTime(new Date("2026-12-28T22:29:00Z")); expect((await look(a, key)).sleep).toBe(5.5); // one minute to four in the morning
    vi.setSystemTime(new Date("2026-12-28T22:31:00Z")); expect(await look(a, key)).toMatchObject({ day: "2026-12-29", workout: null, meals: null, sleep: null, meds: null });
    // The device still speaks of yesterday: it isn't taken.
    await a.show(TODAY); expect((await kept()).closer).toEqual({}); await db.query("update private.pair_sides set closer = $1 where who = $2", [JSON.stringify({ day, sleep: 5 }), MEENA]); await db.query("select private.forget_old_visitors()"); expect((await kept()).closer).toEqual({});
    // A device that says nothing about it takes it away as well.
    await db.query("update private.pair_sides set closer = $1 where who = $2", [JSON.stringify({ day, sleep: 5 }), MEENA]); await a.show(); expect((await kept()).closer).toEqual({});
  });
  it.each(FOUR)("%s: a device further west, where it is still yesterday, can't make what is kept from yesterday into today again", async (part) => {
    const a = await app(true), key = await together(a); await a.tick([part]); await a.show(TODAY); expect((await look(a, key))[part]).toBeTruthy();
    // On the same day another zone changes nothing of it.
    await a.me({ do: "show", days: [], zone: "Europe/London" }); expect((await kept()).closer).toEqual({ day, [part]: KEPT[part] }); await a.me({ do: "show", days: [], zone }); expect((await look(a, key))[part]).toBeTruthy();
    vi.setSystemTime(new Date("2026-12-28T23:00:00Z")); expect((await look(a, key))[part]).toBeNull(); // half past four in India, eleven in the evening in London
    expect((await a.me({ do: "show", days: [], zone: "Europe/London" })).status).toBe(200); expect((await kept()).closer).toEqual({}); expect((await look(a, key))[part]).toBeNull(); await a.me({ do: "show", days: [], zone }); expect((await look(a, key))[part]).toBeNull();
  });
  it("nothing of it is taken before the yes, whatever a device sends", async () => { const a = await app(true); await a.asked(); await a.show(TODAY); expect(calls.findLast((c) => c.name === "show_buddy")!.args.news).not.toHaveProperty("closer"); await straight({ closer: TODAY }); expect(await kept()).toEqual({ closer: {}, shows: [] }); });
  it("can't be ticked in an invitation, and only by the one it is about", async () => {
    const a = await app(true); for (const part of FOUR) expect((await a.me({ do: "invite", me: "Meena", shows: [part], quiet_ok: false, language: "en", zone })).status).toBe(400);
    const key = await together(a); for (const ask of [{ do: "change", token: key, shows: [...FOUR] }, { do: "nudge", token: key, what: "show me your sleep" }]) expect((await a.link(ask)).status).toBe(400); expect((await kept()).shows).toEqual([]);
  });
});

describe("a tick belongs to whoever has said yes, and to nobody after them", () => {
  /** The person's own choices, straight at the database, past our own server. */
  const choose = async (changes: object, who = MEENA) => (await as(db, { id: who }, (tx) => tx.query<{ a: { no?: string; ok?: true } }>("select public.change_buddy($1) a", [JSON.stringify(changes)]), true)).rows[0].a;
  /** One of the four is ticked for Ravi, and he has seen it. With it stands a tick of the first four, which stays. */
  const shownTo = async (a: App, part: string) => { const key = await together(a); await a.tick(["week", part]); await a.show(TODAY); expect((await look(a, key))[part]).toBeTruthy(); const { until } = (await a.me()).pair; return { key, until }; };
  /** Nothing of the four is ticked, kept, or seen, not even after her device has sent everything it has, in both ways. */
  const nothing = async (a: App, part: string, seen: () => Promise<object>, shows = ["week"]) => { await a.show(TODAY); await straight({ closer: TODAY }); expect(await kept()).toEqual({ closer: {}, shows }); expect(await seen()).not.toHaveProperty(part); expect((await a.me()).pair.mine.shows).toEqual(shows); expect((await a.me()).pair.seen_as).not.toHaveProperty(part); };

  it.each(FOUR)("%s: a new link takes it back, it isn't in what the new link offers, and whoever says yes to it sees nothing of it until it is ticked again", async (part) => {
    const a = await app(true); await shownTo(a, part); const token = (await a.me({ do: "again" })).token as string; expect(await kept()).toEqual({ closer: {}, shows: ["week"] }); expect(await a.link({ do: "look", token })).toMatchObject({ state: "asked", shows: ["week"] });
    const key = await a.yes(token); await nothing(a, part, () => look(a, key)); await a.tick(["week", part]); await a.show(TODAY); expect((await look(a, key))[part]).toBeTruthy();
  });
  it.each(FOUR)("%s: the same when the new link is taken with an account", async (part) => {
    const a = await app(true); await shownTo(a, part); const token = (await a.me({ do: "again" })).token; await a.me({ do: "take", token, me: "Arjun", shares: false, shows: [], quiet_ok: false, zone }, ARJUN); expect((await a.me()).pair.app).toBe(true); await nothing(a, part, async () => (await a.me(undefined, ARJUN)).pair.them);
  });
  it.each(FOUR)("%s: an old page can't bring it back for the next one, by its name or in a whole list, through our server or past it", async (part) => {
    const a = await app(true), was = await shownTo(a, part), token = (await a.me({ do: "again" })).token, key = await a.yes(token), tick = { show: part, on: true };
    for (const yes of [was.until, undefined, "2027-01-01T00:00:00+00:00"]) { expect(await a.me({ do: "change", tick, ...(yes && { yes }) })).toMatchObject({ status: 404, why: "none" }); expect(await choose({ tick, ...(yes && { yes }) })).toEqual({ no: "none" }); }
    await nothing(a, part, () => look(a, key));
    // Its whole old list: the first four are as it says, as they always were, and this one stays off, even with the right yes beside it.
    const { until } = (await a.me()).pair; for (const yes of [until, was.until, undefined]) { expect((await a.me({ do: "change", shows: ["week", "plan", part], ...(yes && { yes }) })).pair.mine.shows).toEqual(["week", "plan"]); expect(await choose({ shows: ["week", part], ...(yes && { yes }) })).toEqual({ ok: true }); await nothing(a, part, () => look(a, key)); }
  });
  it.each(FOUR)("%s: can't be ticked while nobody has said yes, in a first link or a new one, through our server or past it", async (part) => {
    const a = await app(true), token = await a.asked(), tick = { show: part, on: true }, refused = async () => {
      const { until } = (await a.me()).pair; for (const yes of [until, undefined]) { expect(await a.me({ do: "change", tick, ...(yes && { yes }) })).toMatchObject({ status: 404, why: "none" }); expect(await choose({ tick, ...(yes && { yes }) })).toEqual({ no: "none" }); expect((await a.me({ do: "change", shows: [part], ...(yes && { yes }) })).pair.mine.shows).toEqual([]); await choose({ shows: [part], ...(yes && { yes }) }); expect(await kept()).toEqual({ closer: {}, shows: [] }); }
      expect((await a.me({ do: "change", tick: { show: "week", on: true } })).pair.mine.shows).toEqual(["week"]); await a.me({ do: "change", tick: { show: "week", on: false } });
    }; await refused(); await a.yes(token); await a.me({ do: "again" }); await refused();
  });
  it.each(FOUR)("%s: stopping and asking anew, a link that ran out, and an account that was deleted all begin with it off", async (part) => {
    for (const end of [async (a: App) => { await a.me({ do: "stop" }); }, async () => { await db.query("update private.pairs set until = now() - interval '1 minute' where state = 'on'"); }, async () => { await db.query("delete from auth.users where id = $1", [MEENA]); await db.query("insert into auth.users (id) values ($1)", [MEENA]); await db.query("insert into public.consents (person_id, what, words_version) values ($1, 'health', '1')", [MEENA]); }]) {
      await fresh(now); const a = await app(true), was = await shownTo(a, part); await end(a); const key = await a.yes(await a.asked()); await nothing(a, part, () => look(a, key), []); expect(await a.me({ do: "change", tick: { show: part, on: true }, yes: was.until })).toMatchObject({ why: "none" });
    }
  });
  it.each(FOUR)("%s: a friend with an account who goes takes it with them, and their own tick isn't there for the next one either", async (part) => {
    const a = await app(true), take = async () => a.me({ do: "take", token: await a.asked(), me: "Arjun", shares: true, shows: [], quiet_ok: false, zone }, ARJUN); await take(); await a.tick([part]); await a.tick([part], ARJUN); await a.show(TODAY); await a.me({ do: "show", days: [], zone, closer: TODAY }, ARJUN);
    expect((await a.me()).pair.them[part]).toBeTruthy(); expect((await a.me(undefined, ARJUN)).pair.them[part]).toBeTruthy(); await a.me({ do: "stop" }, ARJUN); await take(); await nothing(a, part, async () => (await a.me(undefined, ARJUN)).pair.them, []); await a.me({ do: "show", days: [], zone, closer: TODAY }, ARJUN); expect((await a.me()).pair.them).not.toHaveProperty(part);
  });
  it.each(FOUR)("%s: the yes is told and asked back to the last digit, as a real Postgres keeps it", async (part) => {
    const a = await app(true), key = await together(a); await db.query("update private.pairs set until = until + interval '0.123456 seconds'"); const { until } = (await a.me()).pair; expect(until).toContain(".123456");
    const tick = { show: part, on: true }; expect((await a.me({ do: "change", tick, yes: until.replace(".123456", ".123") })).why).toBe("none"); expect((await a.me({ do: "change", tick, yes: until })).pair.mine.shows).toEqual([part]); await a.show(TODAY); expect((await look(a, key))[part]).toBeTruthy();
  });
  it.each(FOUR)("%s: the table has no room for it while nobody is there, and a yes finds it off even if it were", async (part) => {
    const a = await app(true), token = await a.asked(), put = () => db.query("update private.pair_sides set shows = $1, closer = $2 where who = $3", [["week", part], JSON.stringify({ day, [part]: KEPT[part] }), MEENA]); await put(); expect(await kept()).toEqual({ closer: {}, shows: ["week"] });
    await db.exec("alter table private.pair_sides disable trigger closer_after_yes"); try { await put(); expect((await kept()).shows).toEqual(["week", part]); expect(await a.link({ do: "look", token })).toMatchObject({ shows: ["week"] }); const key = await a.yes(token); expect(await kept()).toEqual({ closer: {}, shows: ["week"] }); await nothing(a, part, () => look(a, key)); } finally { await db.exec("alter table private.pair_sides enable trigger closer_after_yes"); }
  });
  it.each(FOUR)("%s: a changed app can't put it into an invitation, or take one with it", async (part) => {
    const a = await app(true), code = "a".repeat(64), ask = async (who: string, q: string, v: unknown[]) => as(db, { id: who }, (tx) => tx.query(q, v), true); await ask(MEENA, "select public.invite_buddy($1, 'Meena', 'Ravi', $2, false, 'en', $3)", [code, ["week", part], zone]); expect(await kept()).toEqual({ closer: {}, shows: ["week"] });
    await ask(ARJUN, "select public.take_invitation($1, 'Arjun', true, $2, false, $3)", [code, ["week", part], zone]); expect((await db.query("select shows from private.pair_sides where who = $1", [ARJUN])).rows[0]).toEqual({ shows: ["week"] }); await nothing(a, part, async () => (await a.me(undefined, ARJUN)).pair.them);
  });
});

describe("two tabs of the same person", () => {
  it.each(FOUR)("%s: our own server holds to it by itself, before the database is asked", async (part) => {
    const a = await app(true), changes = () => calls.filter((c) => c.name === "change_buddy").map((c) => (c.args as { changes: object }).changes), was = await together(a).then(async () => (await a.me()).pair.until as string), tick = { show: part, on: true };
    // For nobody's yes, or an old one: it isn't passed on at all. For this one it is, and with nothing beside it.
    for (const yes of [undefined, "2027-01-01T00:00:00+00:00"]) expect((await a.me({ do: "change", tick, ...(yes && { yes }) })).why).toBe("none"); expect(changes()).toEqual([]);
    // A whole list: what isn't on isn't in what is passed on. What is on may stay.
    await a.me({ do: "change", shows: ["week", ...FOUR], yes: was }); expect(changes()).toEqual([{ shows: ["week"], yes: was }]); await a.me({ do: "change", tick, yes: was }); expect(changes().at(-1)).toEqual({ tick, yes: was }); await a.me({ do: "change", shows: ["plan", ...FOUR] }); expect(changes().at(-1)).toEqual({ shows: ["plan", part] });
  });
  it.each(FOUR)("%s: taken back in one, and the other, which still shows it, changes something else: it stays off", async (part) => {
    const a = await app(true), key = await together(a); await a.tick([...FOUR]); await a.show(TODAY); const old = (await a.me()).pair; await a.tick(FOUR.filter((p) => p !== part)); expect((await kept()).closer).not.toHaveProperty(part);
    // The old tab turns on "week". By its name, as our page does. Or with its whole old list, as a page of another kind might.
    for (const change of [{ tick: { show: "week", on: true } }, { shows: ["week", ...old.mine.shows] }, { shows: ["week", ...old.mine.shows], yes: old.until }]) {
      const at = await a.me({ do: "change", ...change }); expect(at.pair.mine.shows).toEqual(["week", ...FOUR.filter((p) => p !== part)]); expect(at.pair.seen_as).not.toHaveProperty(part); await a.show(TODAY); await straight({ closer: TODAY }); expect((await kept()).closer).not.toHaveProperty(part); expect(await look(a, key)).not.toHaveProperty(part);
      expect((await as(db, { id: MEENA }, (tx) => tx.query<{ a: object }>("select public.change_buddy($1) a", [JSON.stringify(change)]), true)).rows[0].a).toEqual({ ok: true }); expect((await kept()).shows).toEqual(["week", ...FOUR.filter((p) => p !== part)]);
    }
    await a.tick([]); await a.me({ do: "change", shows: old.mine.shows, yes: old.until }); expect(await kept()).toEqual({ closer: {}, shows: [] });
  });
  it.each(FOUR)("%s: ticked in one, and the other, which doesn't know it yet, changes something else by its name: it stays on, and what is held of it too", async (part) => {
    const a = await app(true), key = await together(a); await a.tick([part]); await a.show(TODAY); const at = await a.me({ do: "change", tick: { show: "week", on: true } }); expect(at.pair.mine.shows).toEqual(["week", part]); expect((await kept()).closer).toEqual({ day, [part]: KEPT[part] });
    // A whole list that doesn't have it takes it out, and one that has it leaves it.
    expect((await a.me({ do: "change", shows: ["plan", part] })).pair.mine.shows).toEqual(["plan", part]); expect((await look(a, key))[part]).toBeTruthy(); expect((await a.me({ do: "change", shows: ["plan"] })).pair.mine.shows).toEqual(["plan"]); expect((await kept()).closer).toEqual({});
  });
  it.each(FOUR)("%s: taking it back needs no yes, and works from an old tab, and twice", async (part) => { const a = await app(true); await together(a); await a.tick(["week", part]); for (let n = 0; n < 2; n++) expect((await a.me({ do: "change", tick: { show: part, on: false } })).pair.mine.shows).toEqual(["week"]); expect(await kept()).toEqual({ closer: {}, shows: ["week"] }); });
  it("one message says one thing: a tick with a list, a tick for something we don't know, or with words in it, is refused whole", async () => {
    const a = await app(true); await together(a); const { until } = (await a.me()).pair, tick = { show: "sleep", on: true };
    for (const bad of [{ tick, shows: ["week"], yes: until }, { tick: { show: "mood", on: true }, yes: until }, { tick: { show: "sleep", on: "yes" }, yes: until }, { tick: { show: "sleep" }, yes: until }, { tick: { ...tick, meals: true }, yes: until }, { tick: ["sleep", "meals"], yes: until }]) expect((await a.me({ do: "change", ...bad })).status, JSON.stringify(bad)).toBe(400);
    for (const bad of [{ tick, shows: ["week"], yes: until }, { tick: { show: "mood", on: true }, yes: until }, { tick: { show: "sleep", on: "yes" }, yes: until }, { tick: { show: "sleep" }, yes: until }, { tick: ["sleep"], yes: until }, { tick: null, yes: until }]) { expect((await as(db, { id: MEENA }, (tx) => tx.query<{ a: object }>("select public.change_buddy($1) a", [JSON.stringify(bad)]), true)).rows[0].a, JSON.stringify(bad)).toEqual({ no: "none" }); expect((await kept()).shows).toEqual([]); }
  });
});

describe("what is in it", () => {
  it("names of ours in the reader's language, and never what somebody called something", async () => {
    const a = await app(true), key = await together(a); await a.tick([...FOUR]);
    await a.show({ ...TODAY, workout: { ...TODAY.workout, moves: ["sit_to_stand", "wall_push_up", "walk", "squat", "call_me_tonight"] }, meals: { breakfast: ["roti", "telma_40", "my_knee_hurts"], lunch: ["dal"] } });
    const text = JSON.stringify((await kept()).closer); for (const w of ["telma", "knee", "call_me"]) expect(text).not.toContain(w); expect(JSON.stringify(calls.at(-1))).not.toContain("telma");
    const en = await look(a, key), ta = await look(a, key, "ta"); expect(en.meals.breakfast).toEqual([{ id: "roti", name: "roti" }, { id: "other", name: "something else" }]); expect(ta.meals.lunch[0].name).toMatch(/[\u0b80-\u0bff]/);
    expect(en.workout).toMatchObject({ names: [expect.any(String), expect.any(String), "Walk"], more: 1, minutes: 12, reps: 24, on: false }); expect(ta.workout.names.join()).toMatch(/[\u0b80-\u0bff]/);
  });
  it("words, a dose, a time or a name beside the numbers are refused whole, and nothing of it is kept", async () => {
    const a = await app(true); await together(a); await a.tick([...FOUR]);
    for (const bad of [{ meds: { taken: 1, of: 2, names: ["Telma"] } }, { meds: { taken: 3, of: 2 } }, { meds: ["Telma"] }, { meals: { breakfast: ["Roti with my love"] } }, { meals: { breakfast: ["roti"], calories: 300 } }, { sleep: "badly" }, { sleep: 5.2 }, { workout: { ...TODAY.workout, stopped: "chest pain" } }, { mood: "low" }, { weight: 70 }]) expect((await a.show({ day, ...bad })).status, JSON.stringify(bad)).toBe(400);
    expect((await kept()).closer).toEqual({});
  });
  it("a workout is going on only as long as the device says so again, and when it is over nothing says why", async () => {
    const a = await app(true), key = await together(a); await a.tick(["workout"]); await a.show({ day, workout: { ...TODAY.workout, on: true } }); expect((await look(a, key)).workout.on).toBe(true);
    vi.setSystemTime(new Date("2026-12-28T06:39:00Z")); expect((await look(a, key)).workout.on).toBe(true); vi.setSystemTime(new Date("2026-12-28T06:41:00Z")); const silent = (await look(a, key)).workout; expect(silent.on).toBe(false);
    await a.show({ day, workout: { ...TODAY.workout, on: true } }); await a.show({ day, workout: { ...TODAY.workout, on: false } }); expect((await look(a, key)).workout).toEqual(silent);
  });
});

describe("when it ends", () => {
  const everywhere = async () => JSON.stringify(await Promise.all(["pairs", "pair_sides", "pair_days", "nudges"].map(async (t) => (await db.query(`select * from private.${t}`)).rows)));
  it("stopping, from either side, taking back the yes for health data, and deleting the account all wipe it", async () => {
    const a = await app(true), ready = async () => { await fresh(now); const key = await together(a); await a.tick([...FOUR]); await a.show(TODAY); expect(await everywhere()).toContain("sit_to_stand"); return key; };
    for (const end of [async () => a.me({ do: "stop" }), async (key: string) => a.link({ do: "stop", token: key }), async () => db.query("update public.consents set withdrawn_at = now() where person_id = $1", [MEENA]), async () => as(db, { id: MEENA }, (tx) => tx.query("select public.delete_everything()"), true)]) {
      const key = await ready(); await end(key); expect(await everywhere()).not.toContain("sit_to_stand"); expect(await everywhere()).not.toContain('"taken"'); expect((await a.link({ do: "look", token: key })).status).toBe(404);
    }
  });
  it("a friend who shows their own back can show the four too, and it all goes when they show nothing, or take back their yes", async () => {
    const a = await app(true), his = async () => (await db.query("select closer, shows from private.pair_sides where who = $1", [ARJUN])).rows[0];
    for (const end of [() => a.me({ do: "change", shares: false }, ARJUN), () => db.query("update public.consents set withdrawn_at = now() where person_id = $1", [ARJUN])]) {
      await fresh(now); await a.me({ do: "take", token: await a.asked(), me: "Arjun", shares: true, shows: [], quiet_ok: false, zone }, ARJUN); await a.tick(["sleep", "meds"], ARJUN); await a.me({ do: "show", days: [], zone, closer: TODAY }, ARJUN);
      expect((await a.me()).pair.them).toMatchObject({ name: "Arjun", sleep: 5.5, meds: { taken: 2, of: 2 } }); expect(await his()).toEqual({ closer: { day, sleep: 5.5, meds: TODAY.meds }, shows: ["sleep", "meds"] });
      await end(); expect(await his()).toEqual({ closer: {}, shows: [] });
    }
  });
  it("the download holds it", async () => {
    const a = await app(true); await together(a); await a.tick(["sleep"]); await a.show(TODAY); const all = (await as(db, { id: MEENA }, (tx) => tx.query<{ e: { buddy: { closer: object }[]; notifications: []; reminder_calls: [] } }>("select public.everything() e"))).rows[0].e;
    expect(all.buddy[0].closer).toEqual({ day, sleep: 5.5 }); expect(all).toHaveProperty("notifications_when"); expect(all).toHaveProperty("reminder_calls_made");
  });
});

describe("two more lines", () => {
  it("go both ways with the switch on, and count among the three", async () => {
    const a = await app(true), key = await together(a), see = await a.link({ do: "look", token: key }); expect(see.can).toEqual(["go", "proud", "here", "rest", "kind", "eat", "tonight"]);
    expect((await a.link({ do: "nudge", token: key, what: "eat" })).left).toBe(2); expect((await a.me()).pair.nudges[0].what).toBe("eat"); const back = await a.me({ do: "nudge", what: "tonight" }); expect(back.pair.can).toEqual(["thanks", "go", "proud", "here", "eat", "tonight"]); expect((await a.link({ do: "look", token: key })).nudges[0].what).toBe("tonight");
    await a.link({ do: "nudge", token: key, what: "tonight" }); await a.link({ do: "nudge", token: key, what: "eat" }); expect((await a.link({ do: "nudge", token: key, what: "eat" })).why).toBe("enough");
  });
  it("can't be sent before the yes", async () => { const a = await app(true); await a.asked(); expect((await a.me()).pair.can).toEqual([]); expect((await a.me({ do: "nudge", what: "eat" })).why).toBe("none"); });
  it("the one about moving waits for somebody who was told to stop, and the other doesn't", async () => {
    await db.query("insert into private.push_people (person, still_since, began) values ($1, $2, $2)", [MEENA, day]);
    const may = async (what: string) => (await db.query<{ m: boolean }>("select private.may_be_told(a, $1) m from (select jsonb_populate_record(null::private.push_addresses, jsonb_build_object('person', $2::text)) a) x", [what, MEENA])).rows[0].m;
    expect([await may("tonight"), await may("go"), await may("kind"), await may("eat"), await may("here")]).toEqual([false, false, false, true, true]);
  });
});

describe("with the switch off", () => {
  /** A whole walk, with every answer in it. What is made anew each time is taken out. */
  const walk = async (a: App) => {
    const said: unknown[] = [], note = (x: unknown) => { said.push(JSON.parse(JSON.stringify(x, (k, v) => (["token", "until", "id"].includes(k) ? null : v)))); }; const token = (await a.me({ do: "invite", me: "Meena", other: "Ravi", shows: ["week", "last"], quiet_ok: true, language: "en", zone })).token; note(await a.me()); note(await a.link({ do: "look", token })); const key = await a.yes(token);
    note(await a.me({ do: "show", days: [{ day, what: "moved" }], plan: ["2026-12-30"], last: "sit_to_stand", zone })); note(await a.link({ do: "look", token: key })); note(await a.link({ do: "nudge", token: key, what: "proud" })); note(await a.me({ do: "nudge", what: "thanks" })); note(await a.tick(["plan"])); note(await a.link({ do: "look", token: key }));
    for (const what of ["eat", "tonight"]) { note(await a.me({ do: "nudge", what })); note(await a.link({ do: "nudge", token: key, what })); } for (const part of FOUR) note(await a.tick([part])); note(await a.me({ do: "change", tick: { show: "week", on: true } })); note(await a.show(TODAY)); note(await a.link({ do: "stop", token: key })); note(await a.me()); return said;
  };
  it("the old database and the new one give the very same answers, all the way, and none of the four or the two lines is in them", async () => {
    const a = await app(false); await fresh(old); const before = await walk(a); await fresh(now); const after = await walk(a); expect(after).toEqual(before); const text = JSON.stringify(before);
    for (const w of ["eat", "tonight", "meals", "sleep", "meds", "closer"]) expect(text).not.toContain(`"${w}"`); expect(before.filter((s) => (s as { status: number }).status === 400)).toHaveLength(10);
    expect(JSON.stringify(calls)).not.toContain("closer");
  });
  it("what was ticked and sent while it was on isn't answered any more, breaks nothing, and goes with the next change", async () => {
    const on = await app(true), key = await together(on); await on.tick(["week", ...FOUR]); await on.show(TODAY); await on.link({ do: "nudge", token: key, what: "eat" }); await on.link({ do: "nudge", token: key, what: "here" });
    const off = await app(false), mine = await off.me(), theirs = await off.link({ do: "look", token: key }); expect(mine.pair.mine.shows).toEqual(["week"]); expect(mine.pair.nudges.map((n: { what: string }) => n.what)).toEqual(["here"]);
    for (const seen of [mine.pair.seen_as, theirs.them]) expect(Object.keys(seen).sort()).toEqual(["day", "name", "quiet", "today", "week"]); await off.tick(["week"]); expect(await kept()).toEqual({ closer: {}, shows: ["week"] });
  });
});

describe("the file", () => {
  const picture = async (d: PGlite) => (await d.query("select p.proname, pg_get_functiondef(p.oid) def, p.proacl::text acl from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) order by 1, 2")).rows, hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
  it("comes to a database with a pair in it, changes nothing about the pair, and running it once more does no harm", async () => {
    const d = await database(OLD); await d.query("insert into public.consents (person_id, what, words_version) values ($1, 'health', '1')", [MEENA]); const ask = (q: string, v: unknown[] = []) => as(d, { id: MEENA }, async (tx) => (await tx.query<{ a: Record<string, never> }>(`select ${q} a`, v)).rows[0].a, true);
    await ask("public.invite_buddy($1, 'Meena', 'Ravi', '{week,last}', true, 'en', 'Asia/Kolkata')", ["a".repeat(64)]); await ask("public.show_buddy($1)", [JSON.stringify({ days: [{ day, what: "moved" }], last: "sit_to_stand", zone })]); const was = await ask("public.my_buddy()");
    await migrate(d, [CLOSER]); expect(await ask("public.my_buddy()")).toEqual(was); const once = hash(await picture(d)); await migrate(d, [CLOSER]); expect(hash(await picture(d))).toBe(once); expect(await ask("public.my_buddy()")).toEqual(was); await d.close();
  });
  it("takes no function away, and leaves everybody's leave to use them as it was", async () => {
    const may = async (d: PGlite) => (await d.query<{ name: string }>("select r.rolname || ' ' || n.nspname || '.' || p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace, pg_roles r where r.rolname in ('anon', 'authenticated', 'service_role') and n.nspname in ('public', 'private') and has_function_privilege(r.oid, p.oid, 'execute') order by 1")).rows;
    expect(await may(now)).toEqual(await may(old));
  });
  it("has a way back for a build from before it: two lines take every tick, everything held and both new nudges away, and leave the rest", async () => {
    const a = await app(true), key = await together(a); await a.tick(["week", ...FOUR]); await a.show(TODAY); await a.link({ do: "nudge", token: key, what: "eat" }); await a.link({ do: "nudge", token: key, what: "here" });
    await db.exec("update private.pair_sides set closer = '{}', shows = array(select s from unnest(shows) s where s <> all (array['workout', 'meals', 'sleep', 'meds'])) where shows && array['workout', 'meals', 'sleep', 'meds']; delete from private.nudges where what in ('eat', 'tonight');");
    expect(await kept()).toEqual({ closer: {}, shows: ["week"] }); const raw = (await as(db, { id: MEENA }, (tx) => tx.query<{ b: { pair: { can: string[]; nudges: { what: string }[]; seen_as: object } } }>("select public.my_buddy() b"))).rows[0].b.pair; expect(raw.nudges.map((n) => n.what)).toEqual(["here"]); expect(Object.keys(raw.seen_as).sort()).toEqual(["day", "name", "quiet", "today", "week"]); expect(raw.can).not.toContain("eat");
  });
});
