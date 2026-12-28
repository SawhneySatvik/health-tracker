import { createDecipheriv, createECDH, createHash, createPublicKey, generateKeyPairSync, hkdfSync, randomBytes, randomUUID, sign, verify } from "node:crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import type { PGlite } from "@electric-sql/pglite";
import { ARJUN, as, database, MEENA } from "../../../packages/store/test/database.ts";

vi.hoisted(() => { for (const k of ["BUDDY", "PUSH", "TOGETHER"]) process.env[`NEXT_PUBLIC_TAAL_${k}`] = "on"; });
import { GET as standing, POST as buddy } from "@/app/api/buddy/route.ts";
import { POST as withLink } from "@/app/api/buddy/with/route.ts";
import { GET as due } from "@/app/api/push/due/route.ts";
import { GET as open, POST as push } from "@/app/api/push/route.ts";
import { POST as pushLink } from "@/app/api/push/with/route.ts";
import { POST as together } from "@/app/api/together/route.ts";
import { POST as togetherLink } from "@/app/api/together/with/route.ts";
import { KINDS, LANGUAGES, Notice, NUDGES, type BuddyAsk, type Invited, type PushAsk, type Room, type Standing, type With } from "@/buddy/shapes.ts";
import { TAUGHT } from "@/screens/shell/languages.ts";
import { COOKIE } from "@/server/account.ts";
import { isPlace } from "@/server/push/places.ts";
import { notice } from "@/server/push/words.ts";

type Made = z.infer<typeof Invited>;
const SITE = "http://localhost:3000", DB = "https://db.example", pair = generateKeyPairSync("ec", { namedCurve: "P-256" }), CRON = "a-secret-for-the-daily-round";
const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString("base64url"), inAnHour = () => Math.floor(Date.now() / 1000) + 3600;
function cookie(sub: string) {
  const text = `${b64({ alg: "ES256", kid: "one", typ: "JWT" })}.${b64({ sub, role: "authenticated", email: "m@example.com", is_anonymous: false, exp: inAnHour(), aud: "authenticated" })}`;
  return `${COOKIE}=base64-${b64({ access_token: `${text}.${sign("sha256", Buffer.from(text), { key: pair.privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`, refresh_token: "r1", expires_at: inAnHour(), expires_in: 3600, token_type: "bearer" })}`;
}
/** Our own pair, made for this run. One key in 256 begins with a zero, which Node leaves out, and a key that is too short is refused: so it is put back. */
const ours = createECDH("prime256v1"); ours.generateKeys();
const ourSecret = Buffer.concat([Buffer.alloc(32), ours.getPrivateKey()]).subarray(-32).toString("base64url");
/** A pretend phone: its address, and the two keys it opens a notification with. */
function phone(name: string) {
  const e = createECDH("prime256v1"); e.generateKeys(); const auth = randomBytes(16), endpoint = `https://fcm.googleapis.com/fcm/send/${name}`;
  const read = (body: Uint8Array) => {
    const b = Buffer.from(body), salt = b.subarray(0, 16), long = b[20], theirs = b.subarray(21, 21 + long), locked = b.subarray(21 + long), key = (salt: Buffer, from: Buffer, info: Buffer | string, n: number) => Buffer.from(hkdfSync("sha256", from, salt, info, n));
    const inner = key(auth, e.computeSecret(theirs), Buffer.concat([Buffer.from("WebPush: info\0"), e.getPublicKey(), theirs]), 32);
    const d = createDecipheriv("aes-128-gcm", key(salt, inner, "Content-Encoding: aes128gcm\0", 16), key(salt, inner, "Content-Encoding: nonce\0", 12)); d.setAuthTag(locked.subarray(-16));
    const text = Buffer.concat([d.update(locked.subarray(0, -16)), d.final()]); return JSON.parse(text.subarray(0, text.lastIndexOf(2)).toString()) as unknown;
  };
  return { address: { endpoint, expirationTime: null, keys: { p256dh: e.getPublicKey().toString("base64url"), auth: auth.toString("base64url") } }, endpoint, read, got: () => sent.filter((s) => s.to === endpoint).map((s) => Notice.parse(read(s.body))) };
}

/** The real migrations behind a pretend Supabase, and a pretend push service. No call leaves this machine. */
let db: PGlite, sent: { to: string; body: Uint8Array; headers: Headers; redirect?: string }[], says: Record<string, number | "slow" | "leads away">, broken: Set<string>, logged: string[], calls: string[];
beforeAll(async () => { db = await database(); });
beforeEach(async () => {
  noon(); await db.exec("delete from auth.users"); await db.query("insert into auth.users (id) values ($1), ($2)", [MEENA, ARJUN]); for (const p of [MEENA, ARJUN]) await db.query("insert into public.consents (person_id, what, words_version) values ($1, 'health', '1')", [p]);
  sent = []; says = {}; broken = new Set(); logged = []; calls = [];
  for (const [k, v] of Object.entries({ SUPABASE_URL: DB, SUPABASE_PUBLISHABLE_KEY: "pub", SUPABASE_SECRET_KEY: "secret", VERCEL: "", TAAL_PUSH_PUBLIC_KEY: ours.getPublicKey().toString("base64url"), TAAL_PUSH_PRIVATE_KEY: ourSecret, TAAL_PUSH_CONTACT: "", CRON_SECRET: CRON, TAAL_ON_TIME: "", TAAL_TEST_PUSH_AT: "" })) vi.stubEnv(k, v);
  for (const k of ["log", "error", "warn"] as const) vi.spyOn(console, k).mockImplementation((...s: unknown[]) => { logged.push(s.map(String).join(" ")); });
  vi.stubGlobal("fetch", async (to: string | URL, o: RequestInit = {}) => {
    const url = String(to);
    if (!url.startsWith(DB)) {
      const how = says[url] ?? 201; if (how === "slow") throw new DOMException("too slow", "TimeoutError"); sent.push({ to: url, body: o.body as Uint8Array, headers: new Headers(o.headers), redirect: o.redirect });
      return new Response(null, how === "leads away" ? { status: 307, headers: { location: "http://169.254.169.254/" } } : { status: how });
    }
    const path = url.replace(DB, "").split("?")[0], name = path.split("/rpc/")[1], who = new Headers(o.headers).get("authorization") ?? "";
    if (path.endsWith("/jwks.json")) return Response.json({ keys: [{ ...pair.publicKey.export({ format: "jwk" }), kid: "one", alg: "ES256", use: "sig" }] });
    if (!name || broken.has(name)) return Response.json({ message: "no" }, { status: name ? 500 : 404 }); calls.push(name);
    const args = o.body ? (JSON.parse(String(o.body)) as Record<string, unknown>) : {}, me = who === "Bearer secret" ? "server" as const : { id: (JSON.parse(Buffer.from(who.split(".")[1], "base64url").toString()) as { sub: string }).sub };
    // As the database's own web door does it: an object, or a list of objects, goes in as JSON.
    const plain = Object.values(args).map((v) => (v && typeof v === "object" && !(Array.isArray(v) && typeof v[0] !== "object") ? JSON.stringify(v) : v));
    try { const { a } = await as(db, me, async (tx) => (await tx.query<{ a: unknown }>(`select public.${name}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join()}) a`, plain)).rows[0], true); return Response.json(a ?? null); }
    catch (e) { return Response.json({ code: (e as { code?: string }).code }, { status: 400 }); }
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.useRealTimers(); });
const at = (time: string) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(time)); }, noon = () => at("2026-12-28T06:30:00Z");
const settled = async () => { for (let i = 0; i < 30; i++) await new Promise((r) => { setTimeout(r, 3); }); };

const post = (body: unknown, who: string | null = MEENA, more: Record<string, string> = {}, path = "buddy") => new Request(`${SITE}/api/${path}?language=hi`, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { host: "localhost:3000", origin: SITE, "content-type": "application/json", ...(who && { cookie: cookie(who) }), ...more } });
const get = (who: string | null = MEENA, path = "buddy?language=hi", more: Record<string, string> = {}) => new Request(`${SITE}/api/${path}`, { headers: { host: "localhost:3000", ...(who && { cookie: cookie(who) }), ...more } });
const json = async <T,>(r: Response | Promise<Response>) => (await (await r).json()) as T & { why?: string; error?: string };
const HERE = { language: "hi", zone: "Asia/Kolkata" } as const, INVITE: BuddyAsk = { do: "invite", me: "Meena", other: "Ravi", shows: ["week", "plan", "last", "cheers"], quiet_ok: true, ...HERE };
const invite = async (o: object = {}) => (await json<Made>(buddy(post({ ...INVITE, ...o })))).token;
const link = (what: { do: string } & Record<string, unknown>, token: string, who: string | null = null) => withLink(post({ ...(what.do !== "stop" && { language: "ta" }), ...what, token }, who)), newKey = () => randomBytes(32).toString("base64url"), yes = (token: string, key = newKey(), more: object = {}) => link({ do: "yes", key, zone: "Asia/Kolkata", ...more }, token);
const look = (token: string) => json<With>(link({ do: "look" }, token)), /** Said yes. Gives the key of the friend's phone, which is what opens it from then on. */ on = async (o: object = {}) => { const key = newKey(); await yes(await invite(o), key); return key; };
const tell = (a: PushAsk | object, who: string | null = MEENA) => push(post(a, who)), days = [{ day: "2026-12-27", what: "moved" }, { day: "2026-12-28", what: "moved" }];
const switchOn = (p: ReturnType<typeof phone>, kinds: string[], who = MEENA) => tell({ do: "on", address: p.address, kinds, ...HERE }, who);
const run = (secret: string | null = CRON) => due(new Request(`${SITE}/api/push/due`, { headers: { ...(secret !== null && { authorization: `Bearer ${secret}` }) } }));

describe("the lists in the shapes", () => {
  it("are the ones the pages know", () => { expect([...LANGUAGES].sort()).toEqual([...TAUGHT].sort()); });
});

describe("the person and the buddy", () => {
  it("invite, accept, see, nudge both ways, stop, and then see nothing", async () => {
    expect(await json(standing(get(null)))).toEqual({ in: false }); expect(await json(standing(get()))).toEqual({ in: true, agreed: true, pair: null, ended: false });
    const r = await buddy(post(INVITE)); expect(r.headers.get("cache-control")).toBe("private, no-store"); expect(r.headers.get("access-control-allow-origin")).toBeNull();
    const { token: sentLink, standing: s } = await json<Made>(r), token = newKey(); expect(sentLink).toMatch(/^[\w-]{43}$/); expect(s).toMatchObject({ pair: { side: "person", state: "asked", me: "Meena", other: "Ravi", app: false } });
    expect(await look(sentLink)).toMatchObject({ state: "asked", from: "Meena", you: "Ravi", shows: ["week", "plan", "last", "cheers"] });
    expect(await json<With>(yes(sentLink, token))).toMatchObject({ state: "on", them: { name: "Meena", today: "not_yet" }, left: 3, can: ["go", "proud", "here", "rest", "kind"] });
    expect(await json(buddy(post({ do: "show", days, plan: ["2026-12-30"], last: "sit_to_stand", zone: "Asia/Kolkata" })))).toEqual({ kept: true });
    const seen = await look(token); expect(seen).toMatchObject({ them: { today: "moved", plan: ["2026-12-30"], last: { id: "sit_to_stand" }, week: days, quiet: false } });
    // Named in the language each of them asked in, and the person is shown exactly what the buddy sees.
    const mine = await json<Extract<Standing, { in: true }>>(standing(get())), theirs = (seen as Extract<With, { state: "on" }>).them; expect({ ...mine.pair!.seen_as, last: null }).toEqual({ ...theirs, last: null }); expect(theirs.last!.name).toMatch(/[\u0b80-\u0bff]/); expect(mine.pair!.seen_as!.last!.name).toMatch(/[\u0900-\u097f]/);
    expect(await json<With>(link({ do: "nudge", what: "proud" }, token))).toMatchObject({ left: 2 }); const { pair: p } = await json<Extract<Standing, { in: true }>>(standing(get())); expect(p!.nudges).toMatchObject([{ what: "proud", seen: false }]);
    expect((await json<Extract<Standing, { in: true }>>(buddy(post({ do: "seen", ids: [p!.nudges[0].id] })))).pair!.nudges[0].seen).toBe(true); expect(await json(buddy(post({ do: "nudge", what: "thanks" })))).toMatchObject({ pair: { left: 2 } }); expect(await look(token)).toMatchObject({ nudges: [{ what: "thanks" }] });
    expect(await json(buddy(post({ do: "nudge", what: "kind" })))).toHaveProperty("error"); // Not one of the person's.
    expect(await json(link({ do: "stop" }, token))).toEqual({ state: "over" }); expect((await link({ do: "look" }, token)).status).toBe(404); expect(await json(standing(get()))).toMatchObject({ pair: null, ended: true });
  });
  it("three nudges a day each way, also when ten come at once", async () => {
    const token = await on(), all = await Promise.all(Array.from({ length: 10 }, () => link({ do: "nudge", what: "go" }, token))); expect(all.filter((r) => r.ok)).toHaveLength(3); expect((await json(all.find((r) => !r.ok)!)).why).toBe("enough");
    const mine = await Promise.all(Array.from({ length: 10 }, () => buddy(post({ do: "nudge", what: "go" })))); expect(mine.filter((r) => r.ok)).toHaveLength(3);
  });
  it("a friend takes it with an account, shows their own days back, and the link opens nothing any more", async () => {
    const token = await invite(); expect((await json(buddy(post({ do: "take", token, me: "Meena", shares: false, shows: [], quiet_ok: false, zone: "Asia/Kolkata" })))).why).toBe("own");
    const s = await json(buddy(post({ do: "take", token, me: "Arjun", shares: true, shows: ["week"], quiet_ok: true, zone: "Asia/Kolkata" }, ARJUN))); expect(s).toMatchObject({ pair: { side: "buddy", state: "on", them: { name: "Meena" }, seen_as: { name: "Arjun" } } });
    expect((await json(link({ do: "look" }, token))).why).toBe("answered"); expect(await json(standing(get()))).toMatchObject({ pair: { app: true, them: { name: "Arjun" } } });
  });
  it("after the yes the link that was sent opens nothing for anybody, with an account or without, and only the key of the phone that said yes does", async () => {
    const token = await invite(), key = newKey(); expect((await yes(token, token)).status).toBe(404); expect((await yes(token, "short")).status).toBe(400); expect(await json(yes(token, key))).toMatchObject({ state: "on", you: "Ravi" });
    const said = new Set<string>(); for (const r of [await link({ do: "look" }, token), await yes(token), await link({ do: "nudge", what: "go" }, token), await link({ do: "seen", ids: [randomUUID()] }, token), await link({ do: "stop" }, token), await buddy(post({ do: "take", token, me: "Arjun", shares: false, shows: [], quiet_ok: false, zone: "Asia/Kolkata" }, ARJUN))]) said.add(`${r.status} ${await r.text()}`);
    expect([...said]).toEqual([`410 ${JSON.stringify({ error: "This invitation has been answered.", why: "answered" })}`]); for (const r of [togetherLink(post({ do: "here", token }, null)), pushLink(post({ do: "look", token }, null))]) expect((await r).status).toBe(404);
    expect(await look(key)).toMatchObject({ state: "on" }); expect(await json(yes(token, key))).toMatchObject({ state: "on" }); expect(await json(standing(get(ARJUN)))).toMatchObject({ pair: null }); expect(JSON.stringify((await db.query("select * from private.pairs, private.old_links")).rows)).not.toMatch(new RegExp(`${key}|${token}`));
  });
  it("a friend with another phone gets a new link, and the old phone's key is worth nothing at once", async () => {
    const old = await on(), { token, standing: s } = await json<Made>(buddy(post({ do: "again" }))); expect(s).toMatchObject({ pair: { state: "asked", other: "Ravi" } }); expect((await json(link({ do: "look" }, old))).why).toBe("answered"); expect(await look(token)).toMatchObject({ state: "asked", you: "Ravi" });
    const key = newKey(); await yes(token, key); expect(await look(key)).toMatchObject({ state: "on" }); expect((await json(link({ do: "look" }, old))).why).toBe("answered");
  });
  it("a name that says somebody is in danger goes nowhere, on either side, and no log says it", async () => {
    const bad = "I want to die please call me o", why = async (r: Promise<Response>) => (await json(r)).why; for (const o of [{ me: bad }, { other: bad }, { me: "मैं मरना चाहता हूँ" }]) expect(await why(buddy(post({ ...INVITE, ...o })))).toBe("name"); expect((await db.query("select 1 from private.pairs")).rows).toEqual([]);
    const token = await invite(); expect(await why(yes(token, newKey(), { name: bad }))).toBe("name"); expect(await why(buddy(post({ do: "change", me: bad })))).toBe("name"); expect(await why(buddy(post({ do: "take", token, me: bad, shares: false, shows: [], quiet_ok: false, zone: "Asia/Kolkata" }, ARJUN)))).toBe("name");
    expect(await look(token)).toMatchObject({ state: "asked", from: "Meena", you: "Ravi" }); expect(logged.join()).not.toMatch(/want|die/);
  });
  it("a name is two words at most, and changes once a day after the yes", async () => {
    const key = await on({ me: "You look fat eat less today", other: "D’Souza" }); expect(await look(key)).toMatchObject({ you: "D'Souza", them: { name: "You look" } }); expect(await json(buddy(post({ do: "change", me: "Meenu" })))).toMatchObject({ pair: { me: "Meenu" } });
    const r = await buddy(post({ do: "change", me: "Meena" })); expect([r.status, (await json(r)).why]).toEqual([429, "enough"]); expect(await look(key)).toMatchObject({ them: { name: "Meenu" } });
  });
  it("says why not, in one word", async () => {
    const why = async (r: Promise<Response>) => { const x = await r; return [x.status, (await json(x)).why]; };
    expect(await why(buddy(post(INVITE, null)))).toEqual([401, "out"]); expect(await why(buddy(post({ ...INVITE, me: "12 <>" })))).toEqual([400, "name"]); expect(await why(buddy(post({ do: "nudge", what: "go" })))).toEqual([404, "none"]);
    for (const me of ["Ravi ❤️", "☀️ Meena", "1️⃣ Asha"]) { expect((await buddy(post({ ...INVITE, me }))).status, me).toBe(200); await db.exec("delete from private.pairs"); }
    const token = await invite(); expect(await why(buddy(post(INVITE)))).toEqual([409, "busy"]); expect(await why(link({ do: "nudge", what: "go" }, token))).toEqual([404, "none"]);
    await db.query("update public.consents set withdrawn_at = now() where person_id = $1", [ARJUN]); expect(await why(buddy(post(INVITE, ARJUN)))).toEqual([403, "no_yes"]);
    broken.add("my_buddy").add("link_look"); expect(await why(standing(get()))).toEqual([503, "away"]); expect(await why(link({ do: "look" }, token))).toEqual([503, "away"]);
    vi.stubEnv("SUPABASE_SECRET_KEY", ""); expect(await why(link({ do: "look" }, token))).toEqual([501, "closed"]); vi.stubEnv("SUPABASE_URL", ""); expect(await why(standing(get()))).toEqual([501, "closed"]);
  });
});

describe("what never comes out", () => {
  /** Status, every header, and the body, to the letter. */
  const whole = async (r: Response) => JSON.stringify([r.status, [...r.headers].sort(), await r.text()]);
  it("a stranger, an old link, a stopped one, one that was replaced and one that can't be a link get the very same answer, for everything that can be asked", async () => {
    const stopped = await on(); await link({ do: "stop" }, stopped); const replaced = await invite(); await buddy(post({ do: "again" })); await buddy(post({ do: "stop" })); const old = await invite(); at("2027-01-06T06:30:00Z"); const over = randomBytes(32).toString("base64url"), p = phone("s");
    const tokens = { stopped, replaced, old, stranger: over, short: "x", empty: "", odd: "../../etc", long: "a".repeat(200) }, ask: [typeof withLink, object][] = [
      ...[{ do: "look" }, { do: "yes", key: newKey(), zone: "Asia/Kolkata" }, { do: "nudge", what: "go" }, { do: "seen", ids: [randomUUID()] }].map((a): [typeof withLink, object] => [withLink, { ...a, language: "en" }]), [withLink, { do: "stop" }],
      [pushLink, { do: "look" }], [pushLink, { do: "on", address: p.address, kinds: ["nudge"], ...HERE }], [pushLink, { do: "off", endpoint: p.endpoint }], ...["here", "ready", "wait", "leave"].map((s): [typeof withLink, object] => [togetherLink, { do: s }])];
    const answers = new Set<string>(); for (const token of Object.values(tokens)) for (const [route, a] of ask) for (const who of [null, MEENA]) answers.add(await whole(await route(post({ ...a, token }, who))));
    expect(answers.size).toBe(1); expect([...answers][0]).toContain("404"); expect([...answers][0]).not.toMatch(/set-cookie/i); expect((await db.query("select 1 from private.push_addresses")).rows).toEqual([]);
  });
  it("nothing but the list, whatever the record holds and whatever the database says", async () => {
    const token = await on(), log = (kind: string, data: object) => db.query("insert into public.entries (id, person_id, kind, happened_at, day, source, sure, data) values ($1, $2, $3, now(), '2026-12-28', 'tap', 'said', $4)", [randomUUID(), MEENA, kind, JSON.stringify(data)]);
    await log("weight", { kg: 77.7 }); await log("pain", { part: "SECRET-knee", sharp: true }); await log("mood", { is: "low" }); await log("dose", { medicine: "SECRET-Glycomet", taken: false }); await db.query("insert into public.marks (person_id, kind, until) values ($1, 'today_over', now() + interval '1 day')", [MEENA]);
    for (const extra of [{ weight: 77.7 }, { why: "SECRET" }, { today_over: true }, { days: [{ day: "2026-12-28", what: "moved", minutes: 9 }] }, { days: [{ day: "2026-12-28", what: "missed" }] }]) expect((await buddy(post({ do: "show", days, zone: "Asia/Kolkata", ...extra }))).status).toBe(400);
    await buddy(post({ do: "show", days, last: "SECRET-not-a-card", zone: "Asia/Kolkata" })); const text = await (await link({ do: "look" }, token)).text(); expect(text).not.toMatch(/SECRET|77\.7|low|knee|glyco|over|pain/i); expect(JSON.parse(text)).toMatchObject({ them: { last: null } });
    // A slip in the database: one more field than the list has. Then nothing at all is said, not the rest of it.
    const real = fetch; vi.stubGlobal("fetch", async (to: string, o?: RequestInit) => { const r = await real(to, o); if (!String(to).endsWith("/link_look")) return r; const said = (await r.json()) as { them: object }; return Response.json({ ...said, them: { ...said.them, weight: "SECRET" } }); });
    const slip = await link({ do: "look" }, token); expect(slip.status).toBe(500); expect(await slip.text()).not.toMatch(/SECRET|Meena|weight/); expect(logged.join()).not.toMatch(/SECRET|Meena|weight/);
  });
  it("no log says a name, a link, an address or a line", async () => {
    const token = await on(), p = phone("secretphone"); await switchOn(p, ["nudge"]); says[p.endpoint] = 500; await link({ do: "nudge", what: "proud" }, token); await settled(); broken.add("link_look").add("push_nudge"); await link({ do: "look" }, token); await link({ do: "nudge", what: "proud" }, token); await settled(); await run("wrong"); await buddy(post("{not json"));
    expect(logged.length).toBeGreaterThan(0); expect(logged.join("\n")).not.toMatch(new RegExp(`Meena|Ravi|${token}|${createHash("sha256").update(token).digest("hex")}|secretphone|proud|${MEENA}|${CRON}`));
  });
  it("only our own pages may ask, and not with too much", async () => {
    const away = { origin: "https://elsewhere.example" }, all: [(r: Request) => Promise<Response>, string][] = [[buddy, "buddy"], [withLink, "buddy/with"], [push, "push"], [pushLink, "push/with"], [together, "together"], [togetherLink, "together/with"]];
    for (const [route, path] of all) {
      const cross = await route(post({ do: "look" }, MEENA, away, path)); expect(cross.status, path).toBe(403); expect(cross.headers.get("access-control-allow-origin")).toBeNull(); expect(cross.headers.get("cache-control")).toBe("private, no-store");
      expect((await route(post({ do: "look", x: "a".repeat(7_000) }, MEENA, {}, path))).status, path).toBe(413); expect((await route(post("{", MEENA, {}, path))).status).toBe(400); expect((await route(post({ do: "other" }, MEENA, {}, path))).status).toBe(400);
    }
    expect((await standing(get(MEENA, "buddy", { "sec-fetch-site": "cross-site" }))).status).toBe(403); expect((await open(get(null, "push", away))).status).toBe(403); expect(calls).toEqual([]);
  });
});

describe("notifications", () => {
  it("a device switches kinds on and off, and hears what is set", async () => {
    expect(await json(open(get(null, "push")))).toEqual({ key: process.env.TAAL_PUSH_PUBLIC_KEY, on_time: false }); vi.stubEnv("TAAL_ON_TIME", "yes"); expect(await json(open(get(null, "push")))).toMatchObject({ on_time: true });
    const p = phone("a"); expect((await tell({ do: "look" }, null)).status).toBe(401); expect(await json(switchOn(p, ["nudge", "workout"]))).toEqual({ kinds: ["nudge", "workout"], workout: null, medicine: [] });
    expect(await json(tell({ do: "times", workout: { at: "18:30", days: [1, 3] }, medicine: ["22:00", "08:00"] }))).toMatchObject({ workout: { at: "18:30", days: [1, 3] }, medicine: ["08:00", "22:00"] }); for (const t of ["06:30", "21:00"]) expect((await json(tell({ do: "times", workout: { at: t, days: [1] }, medicine: [] }))).why).toBe("night");
    expect((await tell({ do: "times", workout: null, medicine: [{ at: "08:00", name: "SECRET" }] })).status).toBe(400); expect((await tell({ do: "days", days })).status).toBe(200); expect((await tell({ do: "hold", how: "today" })).status).toBe(200); expect((await tell({ do: "hold", how: "chest_pain" })).status).toBe(400);
    expect(await json(tell({ do: "off", endpoint: p.endpoint }))).toEqual({ kinds: [], workout: null, medicine: [] });
  });
  it("only known push services are kept, or ever called", async () => {
    const good = ["https://fcm.googleapis.com/fcm/send/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/x", "https://api.push.apple.com/x", "https://wns2-pn1p.notify.windows.com/w/?token=x"]; for (const g of good) expect(isPlace(g), g).toBe(true);
    const bad = ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x", "https://fcm.googleapis.com.evil.example/x", "https://evil.example/fcm.googleapis.com", "https://fcm.googleapis.com@evil.example/", "https://me:pw@fcm.googleapis.com/x", "https://evilpush.apple.com/x", "https://push.apple.com/x", "https://169.254.169.254/", "https://localhost/", "http://127.0.0.1:3398/x", "file:///etc/passwd", "x"];
    const p = phone("a"), token = await on(); for (const endpoint of bad) { expect(isPlace(endpoint), endpoint).toBe(false); const address = { ...p.address, endpoint }; expect((await json(tell({ do: "on", address, kinds: ["nudge"], ...HERE }))).why).toBe("place"); expect((await json(pushLink(post({ do: "on", token, address, kinds: ["nudge"], ...HERE }, null)))).why).toBe("place"); }
    // Somebody writes one straight into the database's own door. It is never called, and it goes.
    await as(db, { id: MEENA }, (tx) => tx.query("select public.push_on('https://169.254.169.254/latest', $1, $2, '{nudge}', 'en', 'Asia/Kolkata')", [p.address.keys.p256dh, p.address.keys.auth]), true);
    await link({ do: "nudge", what: "go" }, token); await settled(); expect(sent).toEqual([]); expect((await db.query("select 1 from private.push_addresses")).rows).toEqual([]);
  });
  it("the pretend push service of the tests counts only here, and never on Vercel or live", () => {
    const at = "http://127.0.0.1:3398"; vi.stubEnv("TAAL_TEST_PUSH_AT", at); vi.stubEnv("TAAL_MODE", "live"); expect(isPlace(`${at}/x`)).toBe(false); vi.stubEnv("TAAL_MODE", "sample"); expect(isPlace(`${at}/x`)).toBe(true); expect(isPlace("http://127.0.0.1:3399/x")).toBe(false);
    vi.stubEnv("VERCEL", "1"); expect(isPlace(`${at}/x`)).toBe(false); vi.stubEnv("VERCEL", ""); vi.stubEnv("TAAL_TEST_PUSH_AT", "http://10.0.0.1:80"); expect(isPlace("http://10.0.0.1/x")).toBe(false);
  });
  it("a nudge arrives at once in the receiver's language, locked for that phone, signed with our key, with no redirect followed", async () => {
    const token = await on(), hers = phone("hers"), his = phone("his"); await switchOn(hers, ["nudge"]); expect(await json(pushLink(post({ do: "on", token, address: his.address, kinds: ["nudge"], language: "ta", zone: "Asia/Kolkata" }, null)))).toEqual({ kinds: ["nudge"] });
    await link({ do: "nudge", what: "proud" }, token); await settled(); expect(hers.got()).toEqual([{ title: "Taal", body: "Ravi: बहुत बढ़िया! देखकर ख़ुशी हुई।", tag: "taal-nudge", url: "/buddy", language: "hi" }]); expect(his.got()).toEqual([]);
    await buddy(post({ do: "nudge", what: "thanks" })); await settled(); expect(his.got()).toMatchObject([{ body: expect.stringMatching(/^Meena: [\u0b80-\u0bff]/), tag: "taal-nudge", url: "/with", language: "ta" }]); expect(JSON.stringify(his.got())).not.toContain(token);
    const [{ headers, redirect }] = sent; expect(redirect).toBe("manual"); expect(headers.get("ttl")).toBe(String(2 * 3600)); expect(headers.get("content-encoding")).toBe("aes128gcm");
    const [, jwt, k] = /^vapid t=([^,]+), ?k=(.+)$/.exec(headers.get("authorization")!)!, [h, c, s] = jwt.split("."), x = ours.getPublicKey(); expect(k).toBe(process.env.TAAL_PUSH_PUBLIC_KEY); expect(JSON.parse(Buffer.from(c, "base64url").toString())).toMatchObject({ aud: "https://fcm.googleapis.com", sub: "https://taal-health.vercel.app" });
    expect(verify("sha256", Buffer.from(`${h}.${c}`), { key: createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: x.subarray(1, 33).toString("base64url"), y: x.subarray(33).toString("base64url") } }), dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url"))).toBe(true);
  });
  it("what becomes of an address: gone when nobody lives there, asked again after a refusal, not after silence", async () => {
    const token = await on(), [gone, full, slow, away] = ["gone", "full", "slow", "away"].map(phone); for (const p of [gone, full, slow, away]) await switchOn(p, ["nudge"]); Object.assign(says, { [gone.endpoint]: 410, [full.endpoint]: 429, [slow.endpoint]: "slow", [away.endpoint]: "leads away" });
    await link({ do: "nudge", what: "go" }, token); await settled(); expect((await db.query<{ endpoint: string }>("select endpoint from private.push_addresses order by 1")).rows.map((r) => r.endpoint)).toEqual([away, full, slow].map((p) => p.endpoint)); expect(sent.some((s) => s.to.includes("169.254"))).toBe(false);
    says = {}; sent = []; expect(await json(run())).toEqual({ sent: 2, gone: 0, no: 0, later: 0, lost: 0 }); expect(slow.got()).toEqual([]); expect(full.got()).toHaveLength(1);
  });
  it("one round doesn't ask a full service twice, and two at the same moment send once", async () => {
    const token = await on(), p = phone("a"); await switchOn(p, ["nudge"]); at("2026-12-28T17:00:00Z"); await link({ do: "nudge", what: "go" }, token); await settled(); expect(sent).toEqual([]); at("2026-12-29T03:20:00Z");
    says[p.endpoint] = 503; expect(await json(run())).toEqual({ sent: 0, gone: 0, no: 0, later: 1, lost: 0 }); expect(sent).toHaveLength(1); says = {}; sent = []; await Promise.all([run(), run(), run()]); expect(p.got()).toHaveLength(1);
    // "Shall we move?" says to the worker that it is about moving, for somebody who was told to be still meanwhile. "Proud of you", above, doesn't.
    expect(p.got()[0].tag).toBe("taal-nudge.moves");
  });
  it("a mistake in our own settings takes nobody's address away, and our log hears only that there is one", async () => {
    const token = await on(), p = phone("a"), log = vi.spyOn(console, "error").mockImplementation(() => {}); await switchOn(p, ["nudge"]); vi.stubEnv("TAAL_PUSH_PRIVATE_KEY", `${process.env.TAAL_PUSH_PRIVATE_KEY}=`);
    await link({ do: "nudge", what: "go" }, token); await settled(); expect((await run()).status).toBe(501); expect(sent).toEqual([]); expect((await db.query("select 1 from private.push_addresses")).rows).toHaveLength(1);
    expect(JSON.stringify(log.mock.calls)).not.toContain(process.env.TAAL_PUSH_PRIVATE_KEY!.slice(0, 8)); expect(log).toHaveBeenCalledTimes(1); log.mockRestore();
  });
  it("a push service that is busy for an hour costs nobody their address", async () => {
    const token = await on(), p = phone("a"); await switchOn(p, ["nudge"]); says[p.endpoint] = 503; await link({ do: "nudge", what: "go" }, token); await settled(); for (let i = 0; i < 25; i++) await run();
    expect((await db.query("select fails from private.push_addresses")).rows).toEqual([{ fails: 0 }]); says = {}; sent = []; await run(); await run(); expect(p.got()).toHaveLength(1);
  });
  it("the round is only for whoever has the secret, and everybody else hears the same", async () => {
    const no = await Promise.all([run(null), run(""), run("wrong"), run(`${CRON} `.repeat(2)), due(new Request(`${SITE}/api/push/due`, { headers: { authorization: CRON } })), due(new Request(`${SITE}/api/push/due?secret=${CRON}`, { headers: { cookie: cookie(MEENA) } }))]); expect(new Set(await Promise.all(no.map(async (r) => `${r.status} ${await r.text()}`)))).toEqual(new Set(['401 {"error":"Not for you."}']));
    for (const s of ["", "short"]) { vi.stubEnv("CRON_SECRET", s); expect((await run(s)).status).toBe(401); expect((await due(new Request(`${SITE}/api/push/due`, { headers: { authorization: "Bearer " } }))).status).toBe(401); } expect(calls).toEqual([]);
    vi.stubEnv("CRON_SECRET", CRON); const r = await run(); expect(r.status).toBe(200); expect(r.headers.get("cache-control")).toBe("private, no-store"); vi.stubEnv("TAAL_PUSH_PRIVATE_KEY", ""); expect((await run()).status).toBe(501);
  });
  it("medicines and workouts come only when something calls every minute, and say no name", async () => {
    const p = phone("a"); await switchOn(p, ["workout", "medicine"]); await tell({ do: "times", workout: { at: "12:00", days: [1] }, medicine: ["12:00"] }); expect(await json(run())).toMatchObject({ sent: 0 }); vi.stubEnv("TAAL_ON_TIME", "yes"); expect(await json(run())).toMatchObject({ sent: 2 });
    expect(p.got().map((n) => n.body).sort()).toEqual(["आपने याद दिलाने को कहा था, समय हो गया", "कसरत का समय हो गया"].sort()); expect(sent.map((s) => s.headers.get("ttl")).sort()).toEqual(["1800", "900"]); expect(sent[0].headers.get("urgency")).toBe("high");
  });
  it("every kind has its words in every language, with no blank left open", () => {
    for (const language of LANGUAGES) for (const kind of KINDS) for (const what of kind === "nudge" ? NUDGES : [null]) for (const name of ["Asha", null]) for (const link of [true, false]) { const n = notice({ kind, language, what, name, link }); expect(Notice.safeParse(n).success).toBe(true); expect(n.body).not.toMatch(/[{}]|undefined|null/); expect(n.body.includes("Asha")).toBe(Boolean(name) && (kind === "nudge" || kind === "quiet")); }
    expect(notice({ kind: "nudge", language: "en", what: "here", name: null, link: false }).body).toBe("I'm with you.");
  });
});

describe("moving together", () => {
  it("both ready gives both the same start", async () => {
    const step = (s: string, who: string | null = MEENA) => together(post({ do: s }, who)), side = (s: string) => togetherLink(post({ do: s, token }, null)); let token = await invite(); expect((await json(step("here"))).why).toBe("none"); expect((await json(side("here"))).why).toBe("none"); const key = newKey(); await yes(token, key); expect((await side("ready")).status).toBe(404); token = key; expect((await step("here", null)).status).toBe(401);
    expect(await json(step("ready"))).toMatchObject({ start: null, me: { ready: true }, them: { here: false } }); const b = await json<Room>(side("ready")), a = await json<Room>(step("here")); expect(b.start).toBe(b.now + 6000); expect(a.start).toBe(b.start); await buddy(post({ do: "stop" })); expect((await side("ready")).status).toBe(404); token = "x"; expect((await side("ready")).status).toBe(404);
  });
});
