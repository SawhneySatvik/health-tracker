import { generateKeyPairSync, sign } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, database, MEENA } from "../../../packages/store/test/database.ts";
import { phone } from "../../../tests/ring.phone.mjs";
import words from "../../../content/words/new/ring.json" with { type: "json" };

vi.hoisted(() => { process.env.NEXT_PUBLIC_TAAL_RING = "on"; });
import { GET as look, POST as tell } from "@/app/api/ring/route.ts";
import { GET as due } from "@/app/api/ring/due/route.ts";
import { COOKIE } from "@/server/account.ts";
import { line } from "./line.ts";

const SITE = "http://localhost:3000", DB = "https://db.example", CRON = "a-secret-for-every-minute", PORT = 3391, pair = generateKeyPairSync("ec", { namedCurve: "P-256" });
const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString("base64url"), later = () => Math.floor(Date.now() / 1000) + 3600;
function cookie(sub: string) {
  const text = `${b64({ alg: "ES256", kid: "one", typ: "JWT" })}.${b64({ sub, role: "authenticated", email: "m@example.com", is_anonymous: false, exp: later(), aud: "authenticated" })}`;
  return `${COOKIE}=base64-${b64({ access_token: `${text}.${sign("sha256", Buffer.from(text), { key: pair.privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`, refresh_token: "r1", expires_at: later(), expires_in: 3600, token_type: "bearer" })}`;
}
/** The real migrations behind a pretend Supabase, and a pretend telephone on this machine. */
let db: PGlite, desk: Awaited<ReturnType<typeof phone>>, places: string[], broken: Set<string>;
const real = globalThis.fetch;
beforeAll(async () => { [db, desk] = await Promise.all([database(), phone(PORT)]); }); afterAll(() => desk.close());
beforeEach(async () => {
  india(28, "12:00"); await db.exec("delete from private.ring_people; delete from private.ring_calls; delete from public.consents"); await db.query("insert into public.consents (person_id, what, words_version) values ($1, 'health', '1')", [MEENA]);
  places = []; broken = new Set(); desk.plays([{ words: "yes" }]);
  for (const [k, v] of Object.entries({ SUPABASE_URL: DB, SUPABASE_PUBLISHABLE_KEY: "pub", SUPABASE_SECRET_KEY: "secret", CRON_SECRET: CRON, VERCEL: "", TAAL_MODE: "sample", TAAL_TEST_RING_AT: `http://127.0.0.1:${PORT}` })) vi.stubEnv(k, v);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (to: string | URL, o: RequestInit = {}) => {
    const url = String(to); if (!url.startsWith(DB)) { places.push(new URL(url).origin); return real(url, o); }
    const path = url.replace(DB, "").split("?")[0], name = path.split("/rpc/")[1], who = new Headers(o.headers).get("authorization") ?? "";
    if (path.endsWith("/jwks.json")) return Response.json({ keys: [{ ...pair.publicKey.export({ format: "jwk" }), kid: "one", alg: "ES256", use: "sig" }] });
    if (!name || broken.has(name)) return Response.json({ message: "no" }, { status: 500 });
    const args = o.body ? (JSON.parse(String(o.body)) as Record<string, unknown>) : {}, me = who === "Bearer secret" ? "server" as const : { id: (JSON.parse(Buffer.from(who.split(".")[1], "base64url").toString()) as { sub: string }).sub };
    try { const { a } = await as(db, me, async (tx) => (await tx.query<{ a: unknown }>(`select public.${name}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join()}) a`, Object.values(args))).rows[0], true); return Response.json(a ?? null); }
    catch (e) { return Response.json({ code: (e as { code?: string }).code }, { status: 400 }); }
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.useRealTimers(); });
const india = (day: number, time: string) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(`2026-12-${day}T${time}:00+05:30`)); };
const post = (body: object, who = true) => new Request(`${SITE}/api/ring`, { method: "POST", body: JSON.stringify(body), headers: { host: "localhost:3000", origin: SITE, ...(who && { cookie: cookie(MEENA) }) } });
const say = async (r: Promise<Response>) => { const a = await r; return { status: a.status, ...((await a.json()) as { on?: { at: string } | null; open?: boolean; why?: string; calls?: number }) }; };
const on = (at = "18:00", more = {}) => say(tell(post({ do: "on", at, language: "en", zone: "Asia/Kolkata", ...more }))), standing = () => say(look(new Request(`${SITE}/api/ring`, { headers: { host: "localhost:3000", cookie: cookie(MEENA) } })));
const round = (secret = CRON) => say(due(new Request(`${SITE}/api/ring/due`, { headers: { authorization: `Bearer ${secret}` } })));
const en = (k: keyof typeof words) => words[k].en;

describe("the reminder call, from the yes to the goodbye", () => {
  it("rings once at the agreed time, says it is a machine, and reaches nothing but this computer", async () => {
    expect(await on()).toMatchObject({ status: 200, open: true, on: { at: "18:00" } }); expect(await round()).toEqual({ status: 200, calls: 0 });
    india(28, "18:01"); expect(await round()).toEqual({ status: 200, calls: 1, talked: 1 }); for (let i = 0; i < 3; i++) expect(await round()).toEqual({ status: 200, calls: 0 });
    const [c, ...more] = desk.calls(); expect(more).toEqual([]); expect(c.say).toEqual([en("ring.c.hello"), en("ring.c.time"), en("ring.c.ask"), en("ring.c.yes")]); expect(c.ends).toBe(1); expect(c.more).toEqual([]);
    expect(new Set(places)).toEqual(new Set([`http://127.0.0.1:${PORT}`]));
  });
  it("ends for good with the words, and with a 9", async () => {
    for (const [i, h] of [{ words: "stop calling me" }, { key: "9" }].entries()) {
      desk.plays([h]); india(28 + i, "12:00"); await on(); india(28 + i, "18:00"); expect(await round()).toMatchObject({ calls: 1, stop: 1 }); expect(desk.calls()[0].say.at(-1)).toBe(en("ring.c.stop")); expect((await standing()).on).toBeNull();
      india(29 + i, "18:00"); expect(await round()).toEqual({ status: 200, calls: 0 });
    }
  });
  it("keeps its word even when the database can't be reached at that moment", async () => {
    await on(); india(28, "18:00"); desk.plays([{ words: "stop calling me" }]); broken.add("ring_done"); expect(await round()).toMatchObject({ calls: 1, broken: 1 }); expect(desk.calls()[0].say.at(-1)).toBe(en("ring.c.stop"));
    broken.clear(); for (const d of [29, 30, 31]) { india(d, "18:00"); expect(await round(), String(d)).toEqual({ status: 200, calls: 0 }); } expect((await standing()).on).toBeNull();
  });
  it("answers chest pain with 112, calls nobody, and doesn't ring the next day", async () => {
    await on(); india(28, "18:00"); desk.plays([{ words: "I have chest pain, but yes" }]); await round(); const said = desk.calls()[0].say; expect(said.at(-2)).toContain("112"); expect(said.at(-1)).toBe(en("ring.c.machine")); expect(desk.calls()).toHaveLength(1);
    expect(places.length).toBe(2); india(29, "18:00"); expect(await round()).toEqual({ status: 200, calls: 0 });
  });
  it("no answer, a broken wire, and somebody it can't understand", async () => {
    const plays: [unknown, object][] = [[null, { no_answer: 1 }], [["break"], { lost: 1 }], [[{ words: "xqz" }, "break"], { talked: 1 }], [[{}, {}, {}], { talked: 1 }]];
    await on(); for (const [i, [play, how]] of plays.entries()) { if (i === 3) break; india(28 + i, "18:00"); desk.plays(play); expect(await round(), String(i)).toEqual({ status: 200, calls: 1, ...how }); expect(await round()).toEqual({ status: 200, calls: 0 }); }
    india(31, "18:00"); desk.plays(plays[3][0]); expect(await round()).toMatchObject({ talked: 1 }); expect(desk.calls()[0].say.filter((s: string) => s === en("ring.c.ask"))).toHaveLength(2); expect(desk.calls()[0].say.at(-1)).toBe(en("ring.c.bye"));
  });
  it("spares a day without being told why, and stops with one tap", async () => {
    await on(); expect(await say(tell(post({ do: "spare" })))).toMatchObject({ on: { at: "18:00" } }); india(28, "18:00"); expect(await round()).toEqual({ status: 200, calls: 0 });
    expect(await say(tell(post({ do: "off" })))).toMatchObject({ on: null }); india(29, "18:00"); expect(await round()).toEqual({ status: 200, calls: 0 });
  });
  it("takes no number, no night, nobody signed out, and no round without the secret", async () => {
    expect((await on("18:00", { number: "112" })).status).toBe(400); expect((await on("18:00", { phone: "9999999999" })).status).toBe(400); for (const at of ["07:59", "21:00", "02:00"]) expect(await on(at)).toMatchObject({ status: 400, why: "night" });
    expect(await say(tell(post({ do: "off" }, false)))).toMatchObject({ status: 401 }); expect((await round("a guess that is long enough")).status).toBe(401);
  });
  it("has no line on Vercel, outside sample mode, or anywhere but this computer", async () => {
    await on(); expect(line()).not.toBeNull();
    for (const [k, v] of [["VERCEL", "1"], ["TAAL_MODE", "live"], ["TAAL_MODE", ""], ["TAAL_TEST_RING_AT", ""], ["TAAL_TEST_RING_AT", "https://127.0.0.1"], ["TAAL_TEST_RING_AT", "http://api.telephone.example"], ["TAAL_TEST_RING_AT", "tel:112"]]) {
      const was = process.env[k]; vi.stubEnv(k, v); expect(line(), `${k}=${v}`).toBeNull(); vi.stubEnv(k, was);
    }
    vi.stubEnv("VERCEL", "1"); india(28, "18:00"); expect(await round()).toMatchObject({ status: 501 }); expect(await on()).toMatchObject({ status: 501, why: "closed" }); expect(await standing()).toMatchObject({ open: false, on: { at: "18:00" } }); expect(places).toEqual([]);
    expect(await say(tell(post({ do: "off" })))).toMatchObject({ on: null }); // stopping works also then
  });
  it("isn't there with its switch off", async () => {
    vi.resetModules(); vi.stubEnv("NEXT_PUBLIC_TAAL_RING", ""); const [a, b] = await Promise.all([import("@/app/api/ring/route.ts"), import("@/app/api/ring/due/route.ts")]);
    expect([(await a.GET(new Request(SITE))).status, (await a.POST(post({ do: "off" }))).status, (await b.GET(new Request(SITE))).status]).toEqual([404, 404, 404]);
    const { default: Page } = await import("@/app/ring/page.tsx"); expect(() => Page()).toThrow(/404/);
  });
});
