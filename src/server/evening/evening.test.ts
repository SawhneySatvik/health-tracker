import { createRouter, MemoryBudget, standIn, type Script } from "@taal/sarvam-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { as, database, MEENA } from "../../../packages/store/test/database.ts";
import { replaceRouter } from "../router.ts";
import { PASS, passFor } from "../who.ts";
import { GET as standing } from "@/app/api/evening/route.ts";
import { POST as check } from "@/app/api/evening/check/route.ts";
import { POST as end } from "@/app/api/evening/end/route.ts";
import { GET as address } from "@/app/api/evening/orgs/[...place]/route.ts";
import { agentFrom, TALK_SECONDS } from "./evening.ts";

const OPEN = { TAAL_EVENING: "on", TAAL_AGENT_ORG_ID: "org", TAAL_AGENT_WORKSPACE_ID: "ws", TAAL_AGENT_APP_ID: "app", TAAL_AGENT_KEY: "AGENT-SECRET" }, SECRET = "s".repeat(40);
let budget: MemoryBudget, asked: string[] = [], person = 0, me = "";
const set = (more: Record<string, string>) => { for (const [k, v] of Object.entries(more)) vi.stubEnv(k, v); };
/** Sarvam as it would be: a real address for the agent, and the stand-in for everything else, whose danger check counts. */
function sarvam(script: Script = {}, agent: () => Response | Promise<Response> = () => new Response(JSON.stringify({ url: "wss://apps.sarvam.ai/t?token=ONCE", reference_id: "r" })), own = budget) {
  const other = standIn(script);
  replaceRouter(createRouter({ apiKey: "KEY", budget: own, allowFakeSafety: true, fetch: async (url, init) => { asked.push(url); return url.includes("/apps/") ? agent() : other(url, init); } }));
}
beforeEach(() => { vi.unstubAllEnvs(); set({ ...OPEN, SUPABASE_SECRET_KEY: SECRET, SUPABASE_URL: "", VERCEL: "" }); budget = new MemoryBudget(); asked = []; me = `0198f1de-7c1a-7000-8000-${String(++person).padStart(12, "0")}`; sarvam(); });
afterEach(() => { replaceRouter(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); });

const req = (path: string, o: { who?: string | null; body?: object; origin?: string } = {}) => {
  const id = o.who === undefined ? me : o.who, pass = id && passFor(id, { SUPABASE_SECRET_KEY: SECRET });
  return new Request(`http://taal.test/api/evening${path}`, { method: o.body ? "POST" : "GET", headers: { host: "taal.test", ...(pass && { cookie: `${PASS}=${pass}` }), ...(o.origin && { origin: o.origin }) }, ...(o.body && { body: JSON.stringify(o.body) }) });
};
const is = async (o = {}) => ((await (await standing(req("", o))).json()) as { is: string }).is;
const ask = (o = {}) => address(req("/orgs/x/workspaces/y/apps/z/url?interaction_type=call", o)), told = (words: string, o = {}) => check(req("/check", { body: { words }, ...o })), over = (o = {}) => end(req("/end", { body: {}, ...o }));
const spent = async () => { const { total } = await budget.spent(); return total; };

describe("when it isn't open", () => {
  it("any one setting missing keeps it shut, for the page and for every route", async () => {
    for (const k of Object.keys(OPEN)) {
      set({ ...OPEN, [k]: "" }); expect(await is(), k).toBe("closed"); for (const r of [await ask(), await told("I walked"), await over()]) expect(r.status).toBe(501);
    }
    set({ ...OPEN, TAAL_EVENING: "yes" }); expect(await is()).toBe("closed"); expect(agentFrom({ ...OPEN })).toEqual({ orgId: "org", workspaceId: "ws", appId: "app", apiKey: "AGENT-SECRET" }); expect(asked).toEqual([]);
  });
  it("on the live site without a database it stays shut", async () => { set({ VERCEL: "1" }); expect(await is()).toBe("closed"); expect((await ask()).status).toBe(501); });
  it("nobody signed in gets nothing, with a made-up pass either", async () => {
    expect(await is({ who: null })).toBe("out"); for (const r of [await ask({ who: null }), await told("I walked", { who: null }), await over({ who: null })]) expect(r.status).toBe(401);
    expect((await address(new Request("http://taal.test/api/evening/orgs/x/url", { headers: { host: "taal.test", cookie: `${PASS}=0123456789abcdef.1999999999999.${"a".repeat(43)}` } }))).status).toBe(401); expect(asked).toEqual([]);
  });
  it("another site can't spend anyone's talk", async () => { for (const r of [await standing(req("", { origin: "https://evil.example" })), await ask({ origin: "https://evil.example" }), await told("x", { origin: "https://evil.example" }), await over({ origin: "https://evil.example" })]) expect(r.status).toBe(403); expect(await is()).toBe("ready"); });
});

describe("the address", () => {
  it("comes from our own agent, whatever the browser asked for, and holds no key", async () => {
    const r = await address(req("/orgs/other-org/workspaces/other/apps/other/url?version=9")), text = await r.text(); expect(r.status).toBe(200);
    expect(JSON.parse(text)).toEqual({ url: "wss://apps.sarvam.ai/t?token=ONCE", reference_id: expect.any(String) }); expect(asked).toEqual(["https://apps.sarvam.ai/api/app-runtime/orgs/org/workspaces/ws/apps/app/url?interaction_type=call"]); expect(text).not.toMatch(/KEY|SECRET|org/); expect(r.headers.get("cache-control")).toContain("no-store");
  });
  it("comes once a day, also when ten ask at once", async () => { const all = await Promise.all(Array.from({ length: 10 }, () => ask())); expect(all.filter((r) => r.status === 200)).toHaveLength(1); expect(all.filter((r) => r.status === 409)).toHaveLength(9); expect(asked).toHaveLength(1); expect(await is()).toBe("done"); expect(await spent()).toBe(7); await over(); expect((await ask()).status).toBe(409); });
  it("the next day it comes again, from 4 in the morning in India", async () => {
    const day = Date.now() + 86_400_000, at = (h: number, m: number) => new Date(day).setUTCHours(h, m, 0, 0); // tomorrow, always ahead of the real clock
    vi.useFakeTimers({ toFake: ["Date"], now: at(17, 0) }); expect((await ask()).status).toBe(200);
    vi.setSystemTime(at(22, 20)); expect(await is()).toBe("done"); vi.setSystemTime(at(22, 31)); expect(await is()).toBe("ready"); sarvam(); expect((await ask()).status).toBe(200);
  });
  it("Sarvam says no: nothing is spent, and today's talk isn't used up", async () => { for (const status of [401, 404, 500]) { sarvam({}, () => new Response("{}", { status })); expect((await ask()).ok, String(status)).toBe(false); expect(await is()).toBe("ready"); } expect(await spent()).toBe(0); });
  it("a limit is reached: refused before Sarvam is asked, and today's talk isn't used up", async () => {
    sarvam({}, undefined, new MemoryBudget({ total: 6.9, perDay: { public: 60, building: 60 }, perVisitor: 10, talk: { guest: 600, signedIn: 1500 } }));
    const r = await ask(); expect(r.status).toBe(503); expect(await r.json()).toMatchObject({ resting: "all" }); expect(asked).toEqual([]); expect(await is()).toBe("ready");
  });
});

describe("the check of their words", () => {
  it("lets a day pass, and finds danger by the lists without asking anyone", async () => { await ask(); asked = []; expect(await (await told("I walked for twenty minutes")).json()).toEqual({ found: "nothing" }); expect(asked).toHaveLength(2); asked = []; for (const w of ["my chest hurts and I can't breathe", "मेरे सीने में बहुत दर्द है"]) expect(await (await told(w)).json()).toMatchObject({ found: "danger", sign: "emergency" }); expect(asked).toEqual([]); });
  it("finds by the model what the lists don't know", async () => { sarvam({ safety: { yes: ["despair"] } }); await ask(); expect(await (await told("there is a grey fog over all of it")).json()).toEqual({ found: "danger", sign: "despair" }); });
  it("gives an error, never a pass, when the model can't tell", async () => { for (const safety of ["down", "garbled", "wrong", "out_of_credits"] as const) { sarvam({ safety }); const r = await told("I walked"); expect(r.ok, safety).toBe(false); expect(await r.text()).not.toContain("nothing"); } await ask(); for (const safety of ["down", "garbled", "wrong"] as const) { sarvam({ safety }); const r = await told("I walked"); expect(r.ok, safety).toBe(false); expect(await r.text()).not.toContain("nothing"); } });
  it("a day's limit that is reached is an error too, never a pass", async () => { await ask(); sarvam({}, undefined, new MemoryBudget({ total: 0, perDay: { public: 0, building: 0 }, perVisitor: 0, talk: { guest: 0, signedIn: 0 } })); const r = await told("I walked"); expect(r.ok).toBe(false); });
  it("only while a talk goes on, and only for so long; danger is found even then", async () => {
    expect((await told("I walked")).status).toBe(409); expect(await (await told("my chest hurts")).json()).toMatchObject({ found: "danger" });
    // Noon tomorrow, always ahead of the real clock: the limits don't refill when time runs backwards.
    const noon = new Date(Date.now() + 86_400_000).setUTCHours(6, 30, 0, 0); vi.useFakeTimers({ toFake: ["Date"], now: noon }); await ask(); vi.setSystemTime(noon + 140_000); expect((await told("I walked")).status).toBe(200); vi.setSystemTime(noon + 151_000); expect((await told("I walked")).status).toBe(409);
  });
  it("a program that asks and asks is stopped", async () => { await ask(); let ok = 0; for (let n = 0; n < 80; n++) ok += Number((await told("I walked")).ok); expect(ok).toBe(60); });
  it("refuses what isn't words", async () => { await ask(); for (const body of [{}, { words: "" }, { words: "x".repeat(2001) }, { words: "a", more: 1 }]) expect((await check(req("/check", { body }))).status).toBe(400); });
});

describe("the bill", () => {
  it("is the minutes that were begun, by our own clock", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (const [seconds, credits] of [[20, 3.5], [60, 3.5], [75, 7], [600, 7]]) { vi.setSystemTime(new Date("2026-12-27T14:00:00Z")); sarvam(); const who = `0198f1de-7c1a-7000-8000-1${String(seconds).padStart(11, "0")}`, before = await spent(); await ask({ who }); expect((await spent()) - before).toBe(7); vi.setSystemTime(new Date(Date.parse("2026-12-27T14:00:00Z") + seconds! * 1000)); expect(await (await over({ who })).json()).toEqual({ ended: true }); expect((await spent()) - before, `${seconds} seconds`).toBe(credits); expect(await (await over({ who })).json()).toEqual({ ended: false }); expect((await spent()) - before).toBe(credits); }
  });
  it("a talk nobody ends stays counted as two minutes", async () => { await ask(); expect(await spent()).toBe(7); expect((await budget.spent()).total).toBe((TALK_SECONDS / 60) * 3.5); });
});

describe("on the live site, with the real functions in a database", () => {
  it("one talk from beginning to end: taken, begun, checked, ended and paid", async () => {
    const db = await database(), calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => { const name = url.split("/rpc/")[1], args = JSON.parse(String(init.body)) as Record<string, unknown>; calls.push(name); const out = await as(db, "server", async (tx) => (await tx.query<{ a: unknown }>(`select public.${name}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join()}) a`, Object.values(args))).rows[0].a, true); return new Response(JSON.stringify(out ?? null)); });
    set({ VERCEL: "1", SUPABASE_URL: "http://db.test", TAAL_MODE: "live", SARVAM_API_KEY: "KEY" });
    const { settings } = await import("../router.ts"), other = standIn();
    replaceRouter(createRouter({ ...settings(process.env), allowFakeSafety: true, fetch: async (url, init) => (url.includes("/apps/") ? new Response(JSON.stringify({ url: "wss://apps.sarvam.ai/t", reference_id: "r" })) : other(url, init)) }));
    const total = async () => Number((await db.query<{ credits: string }>("select credits from private.call_counts where scope = 'all'")).rows[0].credits), who = MEENA;
    expect(await is({ who })).toBe("ready"); expect((await told("I walked", { who })).status).toBe(409); expect((await ask({ who })).status).toBe(200); expect(await total()).toBe(7); expect(await is({ who })).toBe("done"); expect((await ask({ who })).status).toBe(409);
    expect(await (await told("I walked", { who })).json()).toEqual({ found: "nothing" }); await db.exec("update private.evenings set began_at = began_at - interval '45 seconds'"); const before = await total();
    expect(await (await over({ who })).json()).toEqual({ ended: true }); expect(before - (await total())).toBeCloseTo(3.5, 5); expect(await (await over({ who })).json()).toEqual({ ended: false }); expect(calls).toContain("reserve_call"); expect((await db.query("select 1 from private.call_holds")).rows).toEqual([]);
  });
  it("the record can't be reached: nothing is given out", async () => { vi.spyOn(console, "error").mockImplementation(() => {}); vi.stubGlobal("fetch", async () => new Response("no", { status: 500 })); set({ VERCEL: "1", SUPABASE_URL: "http://db.test", TAAL_MODE: "live", SARVAM_API_KEY: "KEY" }); for (const r of [await standing(req("")), await ask(), await told("I walked")]) expect(r.ok).toBe(false); expect(asked).toEqual([]); });
});

it("the server's log holds no word, no address and no key", async () => {
  const lines: unknown[] = []; for (const k of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, k).mockImplementation((...a) => { lines.push(a); });
  const other = standIn(); replaceRouter(createRouter({ apiKey: "KEY", budget, allowFakeSafety: true, log: (l) => console.log(JSON.stringify(l)), fetch: async (url, init) => (url.includes("/apps/") ? new Response(JSON.stringify({ url: "wss://apps.sarvam.ai/t?token=ONCE", reference_id: "r" })) : other(url, init)) }));
  await ask(); await told("marigold and two rotis"); await over(); replaceRouter(createRouter({ apiKey: "KEY", budget, fetch: async () => { throw new Error("socket closed at marigold wss://x"); } })); await told("marigold"); const text = JSON.stringify(lines); expect(text).toContain("evening_talk"); expect(text).not.toMatch(/marigold|rotis|wss:|ONCE|SECRET/);
});
