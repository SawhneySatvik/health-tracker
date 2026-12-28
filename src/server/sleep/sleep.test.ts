import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
vi.hoisted(() => { process.env.NEXT_PUBLIC_TAAL_SLEEP = "on"; });
import { GET as goBack } from "../../app/api/sleep/back/route.ts";
import { GET as leave } from "../../app/api/sleep/google/route.ts";
import { POST as tell } from "../../app/api/sleep/night/route.ts";
import { google, ID, night, SAYS, SCOPE, SECRET } from "../../../tests/sleep.google.mjs";
import { googleAt, newWay, nightIn, readOnce, same } from "./google.ts";
import { open, seal } from "./sealed.ts";

const SITE = "http://127.0.0.1:3310", BACK = `${SITE}/api/sleep/back`;
let g: Awaited<ReturnType<typeof google>>, log: ReturnType<typeof vi.spyOn>;
beforeAll(async () => { g = await google(); });
afterAll(() => g.stop());
beforeEach(() => {
  g.again(); log = vi.spyOn(console, "error").mockImplementation(() => {});
  for (const [k, v] of Object.entries({ TAAL_GOOGLE_HEALTH_ID: ID, TAAL_GOOGLE_HEALTH_SECRET: SECRET, TAAL_GOOGLE_HEALTH_AT: g.url, VERCEL: "" })) vi.stubEnv(k, v);
});
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); vi.restoreAllMocks(); });

/** A browser with its cookies, as far as these routes see it. */
function browser() {
  const jar = new Map<string, string>(), seen: string[] = [];
  const ask = async (route: (r: Request) => Promise<Response>, to: string, o: RequestInit = {}) => {
    const r = await route(new Request(new URL(to, SITE), { ...o, headers: { host: "127.0.0.1:3310", "sec-fetch-site": "same-origin", ...(jar.size && { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") }), ...(o.headers as object) } }));
    for (const c of r.headers.getSetCookie()) { seen.push(c); const [, name, value] = /^([^=]+)=([^;]*)/.exec(c)!; if (value) jar.set(name, value); else jar.delete(name); }
    return r;
  };
  return {
    jar, seen, leave: (o?: RequestInit) => ask(leave, "/api/sleep/google", o), back: (q: Record<string, string>, o?: RequestInit) => ask(goBack, `/api/sleep/back?${new URLSearchParams(q)}`, o),
    tell: async (o?: RequestInit) => { const r = await ask(tell, "/api/sleep/night", { method: "POST", headers: { origin: SITE }, ...o }); return { status: r.status, said: (await r.json()) as Record<string, unknown> }; },
  };
}
const to = (r: Response) => r.headers.get("location")!;
/** The whole way, from the tap to what the page is told. */
async function walk(says: keyof typeof SAYS = "usual", ticked = true) {
  g.says = says; const b = browser(), { code, state } = g.yes(to(await b.leave()), ticked), r = await b.back({ code, state });
  return { b, r, code, state, said: (await b.tell()).said };
}
const logged = () => log.mock.calls.flat().join("\n");

describe("the settings", () => {
  it("nothing without both, and a stand-in only on this computer", () => {
    const both = { TAAL_GOOGLE_HEALTH_ID: "i", TAAL_GOOGLE_HEALTH_SECRET: "s" }, at = (TAAL_GOOGLE_HEALTH_AT: string, more = {}) => googleAt({ ...both, TAAL_GOOGLE_HEALTH_AT, ...more });
    expect(googleAt({})).toBeNull(); expect(googleAt({ TAAL_GOOGLE_HEALTH_ID: "i" })).toBeNull(); expect(googleAt({ TAAL_GOOGLE_HEALTH_SECRET: "s" })).toBeNull();
    expect(googleAt(both)).toMatchObject({ asks: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token", revoke: "https://oauth2.googleapis.com/revoke", health: "https://health.googleapis.com" });
    expect(at("http://127.0.0.1:3397")).toMatchObject({ asks: "http://127.0.0.1:3397/o/oauth2/v2/auth", health: "http://127.0.0.1:3397" });
    for (const bad of ["https://127.0.0.1:3397", "http://127.0.0.1.evil.example", "http://127.0.0.1@evil.example", "http://user:x@127.0.0.1", "http://localhost:3397", "http://evil.example", "http://127.0.0.1/path", "nonsense"]) expect(at(bad), bad).toBeNull();
    expect(at("http://127.0.0.1:3397", { VERCEL: "1" })).toBeNull();
  });
  it("without them nobody is sent anywhere, and nothing is asked", async () => {
    vi.stubEnv("TAAL_GOOGLE_HEALTH_ID", ""); const b = browser();
    expect(to(await b.leave())).toBe("/sleep"); expect(to(await b.back({ code: "x", state: "y" }))).toBe("/sleep"); expect((await b.tell()).said).toEqual({ is: "old" }); expect(g.calls).toEqual([]);
  });
  it("with the switch off there is no such address", async () => {
    vi.resetModules(); vi.stubEnv("NEXT_PUBLIC_TAAL_SLEEP", undefined);
    const [a, b, c] = await Promise.all([import("../../app/api/sleep/google/route.ts"), import("../../app/api/sleep/back/route.ts"), import("../../app/api/sleep/night/route.ts")]), ask = new Request(`${SITE}/x`);
    expect([(await a.GET(ask)).status, (await b.GET(ask)).status, (await c.POST(ask)).status]).toEqual([404, 404, 404]); expect(g.calls).toEqual([]);
  });
});

describe("the page", () => {
  const drawn = async () => { vi.resetModules(); vi.doMock("next/server", () => ({ connection: async () => {} })); vi.doMock("@/screens/sleep/SleepPage", () => ({ SleepPage: () => null })); return (await import("../../app/sleep/page.tsx")).default(); };
  it("isn't there with the switch off", async () => { vi.stubEnv("NEXT_PUBLIC_TAAL_SLEEP", undefined); await expect(drawn()).rejects.toMatchObject({ digest: expect.stringContaining("404") }); });
  it("knows whether Google can be asked, and is told no secret", async () => {
    expect((await drawn()).props).toEqual({ open: true }); vi.stubEnv("TAAL_GOOGLE_HEALTH_SECRET", ""); expect((await drawn()).props).toEqual({ open: false });
  });
});

describe("leaving for Google", () => {
  it("asks for sleep to read and nothing else, once, with a state and a proof", async () => {
    const b = browser(), r = await b.leave(), u = new URL(to(r)), q = Object.fromEntries(u.searchParams);
    expect(r.status).toBe(303); expect(u.origin).toBe(g.url); expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(q).toEqual({ client_id: ID, redirect_uri: BACK, response_type: "code", scope: SCOPE, access_type: "online", prompt: "select_account", state: expect.stringMatching(/^[\w-]{43}$/), code_challenge: expect.stringMatching(/^[\w-]{43}$/), code_challenge_method: "S256" });
    expect(to(r)).not.toContain(SECRET); expect(q.include_granted_scopes).toBeUndefined();
    const way = b.seen.find((c) => c.startsWith("taal-sleep-way="))!;
    expect(way).toMatch(/; Path=\/api\/sleep; HttpOnly; SameSite=Lax; Max-Age=600$/); expect(way).not.toContain(q.state);
    expect(new URL(to(await b.leave())).searchParams.get("state")).not.toBe(q.state);
  });
  it("sends its cookies only over https on a real site, and names that site's own address", async () => {
    const b = browser(), r = await b.leave({ headers: { "x-forwarded-proto": "https", "x-forwarded-host": "taal.example" } });
    expect(new URL(to(r)).searchParams.get("redirect_uri")).toBe("https://taal.example/api/sleep/back"); expect(b.seen.every((c) => c.endsWith("; Secure"))).toBe(true);
  });
  it("only from our own page, where the notice stands", async () => {
    for (const from of ["cross-site", "none"]) { const b = browser(); expect(to(await b.leave({ headers: { "sec-fetch-site": from } }))).toBe("/sleep"); expect(b.seen).toEqual([]); }
    // An older browser doesn't say where a tap came from. It isn't locked out: Google still asks the person, and nothing is written down without a yes.
    const r = await leave(new Request(`${SITE}/api/sleep/google`, { headers: { host: "127.0.0.1:3310" } })); expect(to(r)).toContain(`${g.url}/o/oauth2/v2/auth`);
  });
});

describe("the way back", () => {
  it("gives one night, takes the permission back, and leaves nothing behind", async () => {
    const { b, r, code, said } = await walk();
    expect(r.status).toBe(303); expect(to(r)).toBe("/sleep?back"); expect(said).toEqual({ is: "night", minutes: 430, from: expect.any(String), to: expect.any(String) });
    expect(g.calls).toEqual(["POST /token", "GET /v4/users/me/dataTypes/sleep/dataPoints:reconcile", "POST /revoke"]); expect(g.open()).toBe(0); expect(g.problems).toEqual([]);
    // The number, the token and the code are in no address, in no cookie anyone could read, and in no log.
    const token = [...g.tokens.keys()][0], left = [...b.seen, to(r)].join("\n"); expect(left).not.toMatch(/430|minutes|night"/); for (const secret of [token, code, SECRET]) { expect(left).not.toContain(secret); expect(logged()).not.toContain(secret); }
    expect(b.jar.size).toBe(0); expect((await b.tell()).said).toEqual({ is: "old" });
  });
  it("takes someone who comes from Google's own site, which is another site than ours", async () => {
    const b = browser(), { code, state } = g.yes(to(await b.leave())); expect(to(await b.back({ code, state }, { headers: { "sec-fetch-site": "cross-site" } }))).toBe("/sleep?back"); expect((await b.tell()).said.is).toBe("night");
  });
  it("a no at Google reads nothing", async () => {
    const b = browser(), state = new URL(to(await b.leave())).searchParams.get("state")!; expect(to(await b.back({ error: "access_denied", state }))).toBe("/sleep?back");
    expect((await b.tell()).said).toEqual({ is: "said_no" }); expect(g.calls).toEqual([]);
  });
  it("a forged state is refused before Google is asked, and so is one that is missing or from another browser", async () => {
    const other = browser(), theirs = new URL(to(await other.leave())).searchParams.get("state")!;
    for (const state of ["x".repeat(43), "", theirs]) { const b = browser(), { code } = g.yes(to(await b.leave())); await b.back({ code, state }); expect((await b.tell()).said, state).toEqual({ is: "wrong", left: true }); }
    const b = browser(); await b.leave(); await b.back({ error: "access_denied", state: "forged" }); expect((await b.tell()).said).toEqual({ is: "wrong" });
    expect(g.calls).toEqual([]);
  });
  it("counts once: the same address again, with or without its old cookie, reads nothing", async () => {
    const b = browser(), { code, state } = g.yes(to(await b.leave())), way = b.jar.get("taal-sleep-way")!; await b.back({ code, state }); expect((await b.tell()).said.is).toBe("night"); g.calls.length = 0;
    await b.back({ code, state }); expect((await b.tell()).said).toEqual({ is: "old", left: true }); expect(g.calls).toEqual([]);
    // Somebody who kept the cookie as well: Google takes a code only once.
    b.jar.set("taal-sleep-way", way); await b.back({ code, state }); expect((await b.tell()).said).toEqual({ is: "old", left: true }); expect(g.calls).toEqual(["POST /token"]); expect(g.open()).toBe(0);
  });
  it("is too late after ten minutes, whatever the browser does with its cookies", async () => {
    vi.useFakeTimers({ toFake: ["Date"] }); const b = browser(), { code, state } = g.yes(to(await b.leave())); vi.setSystemTime(Date.now() + 10 * 60_000 + 1);
    await b.back({ code, state }); expect((await b.tell()).said).toEqual({ is: "old", left: true }); expect(g.calls).toEqual([]);
  });
  it("another person's code doesn't fit this browser's proof", async () => {
    const a = browser(), theirs = g.yes(to(await a.leave())), b = browser(), mine = g.yes(to(await b.leave()));
    await b.back({ code: theirs.code, state: mine.state }); expect((await b.tell()).said).toEqual({ is: "old", left: true }); expect(g.tokens.size).toBe(0);
  });
});

describe("what Google may answer", () => {
  it.each([["not_linked", "not_linked"], ["none", "nothing"], ["missing", "nothing"], ["working", "working"], ["no_scope", "unticked"], ["denied", "kept_back"], ["quota", "busy"], ["away", "away"], ["expired", "old"]] as const)("%s is told as %s, and the permission still goes back", async (says, is) => {
    const { said } = await walk(says); expect(said).toEqual({ is }); expect(g.calls.at(-1)).toBe("POST /revoke"); expect(g.open()).toBe(0);
    expect(logged()).not.toMatch(/stand-in says|ya29|stand-in\.invalid/);
  });
  it("an empty box for sleep: nothing is read, and the permission goes back", async () => {
    const { said } = await walk("usual", false); expect(said).toEqual({ is: "unticked" }); expect(g.calls).toEqual(["POST /token", "POST /revoke"]); expect(g.open()).toBe(0);
  });
  it("tries once more when Google is out of breath, and not a third time", async () => {
    g.hiccup = 1; expect((await walk()).said.is).toBe("night"); g.again(); await walk("away"); expect(g.calls.filter((c) => c.includes("reconcile"))).toHaveLength(2);
  });
  it("says so when the permission can't be given back, after a second try", async () => {
    g.keeps = true; const { said } = await walk(); expect(said).toMatchObject({ is: "night", left: true }); expect(g.calls.filter((c) => c === "POST /revoke")).toHaveLength(2); expect(logged()).not.toContain([...g.tokens.keys()][0]);
  });
  it("gives the permission back when the reading breaks off, and says Google is away when it can't be reached at all", async () => {
    const at = googleAt(process.env)!, way = newWay(), tried: string[] = [];
    const send = (cut: string) => (async (to: string) => { tried.push(new URL(to).pathname); if (to.includes(cut)) throw new TypeError("no signal"); return to.includes("/token") ? Response.json({ access_token: "t", scope: SCOPE }) : new Response("{}"); }) as unknown as typeof fetch;
    expect(await readOnce(at, "c", way, BACK, Date.now(), send("reconcile"))).toEqual({ is: "away" }); expect(tried).toEqual(["/token", "/v4/users/me/dataTypes/sleep/dataPoints:reconcile", "/revoke"]);
    tried.length = 0; expect(await readOnce(at, "c", way, BACK, Date.now(), send("/token"))).toEqual({ is: "away", left: true }); expect(tried).toEqual(["/token"]);
  });
  it("a wrong secret of ours is our fault and not the person's", async () => { vi.stubEnv("TAAL_GOOGLE_HEALTH_SECRET", "typo"); expect((await walk()).said).toEqual({ is: "away", left: true }); expect(logged()).toContain("invalid_client"); });
});

describe("which night it is", () => {
  const now = Date.parse("2026-12-28T03:00:00Z"), points = (...p: object[]) => nightIn({ dataPoints: p.map((o) => night({ now, ...o })) });
  it("is the main sleep of the newest day, in whatever order they come", () => {
    const days = [{ ago: 60, asleep: 400 }, { ago: 1500, asleep: 300 }, { ago: 5, asleep: 25, main: false, nap: true }];
    for (const order of [days, days.toReversed()]) expect(points(...order)).toEqual({ is: "night", minutes: 400, from: "2026-12-27T18:38:00Z", to: "2026-12-28T02:00:00Z" });
  });
  it("never passes the night before off as last night while this one is being worked out", () => expect(points({ ago: 60, processed: false, main: false, summary: false }, { ago: 1500 })).toBe("working"));
  it("takes the longest when Google marked none, and never a nap", () => { expect(points({ ago: 20, asleep: 60, main: false }, { ago: 240, asleep: 380, main: false })).toMatchObject({ minutes: 380 }); expect(points({ main: false, nap: true })).toBe("nothing"); });
  it("goes by the day where the person was", () => { const usa = { offset: -480 }; expect(points({ ago: 60, asleep: 200, main: false, ...usa }, { ago: 720, asleep: 420, ...usa })).toMatchObject({ minutes: 420 }); });
  it("reads only what is there, and passes over what makes no sense", () => {
    for (const odd of [null, "x", [], {}, { dataPoints: "x" }, { dataPoints: [{}] }, { dataPoints: [{ sleep: { interval: {} } }] }]) expect(nightIn(odd)).toBe("nothing");
    const p = night({ now }) as { sleep: Record<string, unknown> }; expect(nightIn({ dataPoints: [{ sleep: { interval: p.sleep.interval } }] })).toBe("working");
    expect(nightIn({ dataPoints: [{ sleep: { ...p.sleep, summary: { minutesAsleep: "0" } } }] })).toBe("nothing"); expect(nightIn({ dataPoints: [{ sleep: { ...p.sleep, summary: { minutesAsleep: "many" } } }] })).toBe("working");
    expect(nightIn({ dataPoints: [{ sleep: 5 }, { dataPointName: "a new thing", sleep: { ...p.sleep, new: true } }] })).toMatchObject({ minutes: 430 });
  });
});

describe("the sealed notes", () => {
  it("open only with our key, for their own purpose, in time and unchanged", () => {
    const what = { minutes: 348 }, note = seal("night", what, "k", 1000); expect(open("night", note, "k", 1000)).toEqual(what); expect(Buffer.from(note, "base64url").toString("latin1")).not.toContain("348");
    expect(open("way", note, "k", 1000)).toBeNull(); expect(open("night", note, "other", 1000)).toBeNull(); expect(open("night", note, "k", 121_000)).toBeNull();
    for (const bad of [null, "", "x", note.slice(0, 40), `${note.slice(0, -4)}AAAA`, `${note[0] === "A" ? "B" : "A"}${note.slice(1)}`]) expect(open("night", bad, "k", 1000)).toBeNull();
    expect(seal("night", what, "k", 1000)).not.toBe(note);
  });
  it("are told only to our own page, and compared without a hint", async () => {
    const b = browser(); const { code, state } = g.yes(to(await b.leave())); await b.back({ code, state });
    expect((await b.tell({ headers: { origin: "https://evil.example" } })).status).toBe(403); expect((await b.tell()).said.is).toBe("night");
    expect(same("abc", "abc")).toBe(true); expect(same("abc", "abd")).toBe(false); expect(same("", "a much longer one")).toBe(false);
  });
});
