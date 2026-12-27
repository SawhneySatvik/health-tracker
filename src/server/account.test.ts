import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as back } from "../app/api/account/back/route.ts";
import { GET as google } from "../app/api/account/google/route.ts";
import { GET as account, POST as tell } from "../app/api/account/route.ts";
import { POST as sync } from "../app/api/sync/route.ts";
import { COOKIE, recordAt } from "./account.ts";
import { codeOf, PASS, signedInCode } from "./who.ts";

const ME = "11111111-1111-4111-8111-111111111111", OTHER = "22222222-2222-4222-8222-222222222222", URL_ = "https://db.example";
const pair = generateKeyPairSync("ec", { namedCurve: "P-256" }), stranger = generateKeyPairSync("ec", { namedCurve: "P-256" });
const b64 = (x: unknown) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url"), inAnHour = () => Math.floor(Date.now() / 1000) + 3600;
function token(claims = {}, head = {}, key: KeyObject = pair.privateKey) {
  const text = `${b64({ alg: "ES256", kid: "one", typ: "JWT", ...head })}.${b64({ sub: ME, role: "authenticated", email: "meena@example.com", is_anonymous: false, exp: inAnHour(), aud: "authenticated", ...claims })}`;
  return `${text}.${sign("sha256", Buffer.from(text), { key, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
}
const cookie = (access_token: string, expires_at = inAnHour()) => `${COOKIE}=base64-${b64({ access_token, refresh_token: "r1", expires_at, expires_in: 3600, token_type: "bearer" })}`;
const ask = (c?: string, o: RequestInit = {}, to = "/api/account") => new Request(`http://localhost:3000${to}`, { ...o, headers: { host: "localhost:3000", ...(c && { cookie: c }), ...(o.headers as object) } });
const post = (body: unknown, c?: string, to = "/api/account", headers = {}) => ask(c, { method: "POST", body: JSON.stringify(body), headers: { origin: "http://localhost:3000", ...headers } }, to);

/** Supabase, as far as these routes see it. */
let calls: { to: string; body: unknown; auth: string | null }[] = [], answers: Record<string, () => Response> = {};
const standing = { here: true, agreed: false, logs: 0, things: 0 }, tos = () => calls.map((c) => c.to);
beforeEach(() => {
  calls = []; delete (globalThis as { taalGoogle?: unknown }).taalGoogle;
  answers = { "/auth/v1/settings": () => Response.json({ external: { google: true } }), "/auth/v1/.well-known/jwks.json": () => Response.json({ keys: [{ ...pair.publicKey.export({ format: "jwk" }), kid: "one", alg: "ES256", use: "sig" }] }), "/rest/v1/rpc/my_account": () => Response.json(standing) };
  vi.stubGlobal("fetch", async (to: string | URL, o: RequestInit = {}) => {
    const path = String(to).replace(URL_, "").split("?")[0]; calls.push({ to: path, body: o.body ? JSON.parse(String(o.body)) : null, auth: new Headers(o.headers).get("authorization") });
    return answers[path]?.() ?? Response.json({ message: "no such thing" }, { status: 404 });
  });
  for (const [k, v] of Object.entries({ SUPABASE_URL: `${URL_}/`, SUPABASE_PUBLISHABLE_KEY: "pub", SUPABASE_SECRET_KEY: "secret" })) vi.stubEnv(k, v);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const read = async (r: Response) => ({ status: r.status, ...(await r.json()) as Record<string, unknown> }), cookiesOf = (r: Response) => r.headers.getSetCookie();

describe("the settings", () => {
  it("are read under both names of the key", () => {
    expect(recordAt({ SUPABASE_URL: "https://a/", SUPABASE_PUBLISHBLE_KEY: "p" })).toEqual({ url: "https://a", key: "p" });
    expect(recordAt({ SUPABASE_URL: "https://a", SUPABASE_PUBLISHABLE_KEY: "right", SUPABASE_PUBLISHBLE_KEY: "slip" })).toEqual({ url: "https://a", key: "right" });
    expect(recordAt({ SUPABASE_URL: "https://a" })).toBeNull(); expect(recordAt({ SUPABASE_PUBLISHABLE_KEY: "p" })).toBeNull();
  });
  it("without them nothing breaks: signing in isn't ready, and nobody is called", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    expect(await read(await account(ask()))).toEqual({ status: 200, ready: false, in: false });
    expect((await google(ask(undefined, {}, "/api/account/google"))).headers.get("location")).toBe("/account");
    expect((await sync(post({ do: "since", person: ME, mark: null }, undefined, "/api/sync"))).status).toBe(501);
    expect(calls).toEqual([]);
  });
  it("Google off, or no answer about it, means not ready", async () => {
    answers["/auth/v1/settings"] = () => Response.json({ external: { google: false } });
    expect(await read(await account(ask()))).toMatchObject({ ready: false, in: false });
    expect((await google(ask(undefined, {}, "/api/account/google"))).headers.get("location")).toBe("/account");
    delete (globalThis as { taalGoogle?: unknown }).taalGoogle; answers["/auth/v1/settings"] = () => { throw new TypeError("no signal"); };
    expect(await read(await account(ask()))).toMatchObject({ ready: false, in: false });
  });
});

describe("who is signed in", () => {
  it("is whoever Supabase signed for, checked with its published keys", async () => {
    const r = await account(ask(cookie(token())));
    const pass = cookiesOf(r).find((c) => c.startsWith(PASS))!;
    expect(await read(r)).toEqual({ status: 200, ready: true, google: true, email: false, in: true, id: ME, name: "meena@example.com", agreed: false, logs: 0, things: 0 });
    expect(pass).toMatch(/HttpOnly/i); expect(pass).toMatch(/SameSite=Lax/i); expect(pass).toMatch(/Path=\/api/i); expect(pass).not.toMatch(/Secure/i);
    expect(signedInCode(new Request("http://x", { headers: { cookie: pass.split(";")[0] } }), process.env)).toBe(codeOf(ME));
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(tos()).not.toContain("/auth/v1/user");
  });
  it("is nobody with a forged, changed, unsigned, old or guest token, and those cookies are taken out", async () => {
    const good = token(), [h, , s] = good.split("."), hmac = token({}, { alg: "HS256" }), none = `${b64({ alg: "none", kid: "one" })}.${good.split(".")[1]}.`;
    for (const [what, bad] of Object.entries({ "another key": token({}, {}, stranger.privateKey), "someone else's name put in": `${h}.${b64({ sub: OTHER, role: "authenticated", exp: inAnHour() })}.${s}`, HS256: hmac, none, words: "a.b.c", old: token({ exp: 1_700_000_000 }), "a guest": token({ is_anonymous: true }), "our server's role": token({ role: "service_role" }), "no real id": token({ sub: "x' or 1=1" }) })) {
      const r = await account(ask(cookie(bad)));
      expect(await read(r), what).toMatchObject({ status: 200, in: false });
      expect(cookiesOf(r).some((c) => c.startsWith(`${COOKIE}=;`) && /Max-Age=0/i.test(c)), what).toBe(true);
      expect(cookiesOf(r).some((c) => c.startsWith(PASS) && !/Max-Age=0/i.test(c)), what).toBe(false);
      expect((await sync(post({ do: "everything", person: ME }, cookie(bad), "/api/sync"))).status, what).toBe(401);
    }
    expect(tos().filter((t) => t.startsWith("/rest"))).toEqual([]);
  });
  it("an old token is swapped for a new one, and a refused swap is nobody", async () => {
    const swap = () => Response.json({ access_token: token(), refresh_token: "r2", expires_in: 3600, token_type: "bearer", user: { id: ME } }), was = cookie(token({ exp: 1_700_000_000 }), 1_700_000_000);
    answers["/auth/v1/token"] = swap;
    const r = await account(ask(was)); expect(await read(r)).toMatchObject({ in: true, id: ME });
    expect(cookiesOf(r).find((c) => c.startsWith(COOKIE))).toMatch(/HttpOnly/i);
    answers["/auth/v1/token"] = () => Response.json({ error_code: "refresh_token_not_found", msg: "gone" }, { status: 400 });
    expect(await read(await account(ask(was)))).toMatchObject({ in: false });
  });
  it("nobody is called signed out because Supabase can't be reached", async () => {
    answers["/auth/v1/token"] = () => new Response("", { status: 503 });
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const asked = account(ask(cookie(token({ exp: 1_700_000_000 }), 1_700_000_000))); await vi.advanceTimersByTimeAsync(9_000); vi.useRealTimers();
    const r = await asked; expect(await read(r)).toMatchObject({ status: 503, why: "away" }); expect(cookiesOf(r)).toEqual([]);
    answers["/rest/v1/rpc/my_account"] = () => new Response("", { status: 500 });
    expect(await read(await account(ask(cookie(token()))))).toMatchObject({ status: 503, why: "away" });
  });
  it("someone deleted is told so, and gets no more minutes", async () => {
    answers["/rest/v1/rpc/my_account"] = () => Response.json({ ...standing, here: false });
    const r = await account(ask(cookie(token()))); expect(await read(r)).toEqual({ status: 200, ready: true, google: true, email: false, in: false, gone: true });
    expect(cookiesOf(r).every((c) => /Max-Age=0/i.test(c))).toBe(true);
  });
});

describe("what a page may ask for", () => {
  it("works for our own pages only", async () => {
    const from = { origin: "https://bad.example" };
    expect((await tell(post({ do: "yes", words: "1" }, cookie(token()), "/api/account", from))).status).toBe(403);
    expect((await sync(post({ do: "delete", person: ME }, cookie(token()), "/api/sync", from))).status).toBe(403);
    expect((await account(ask(cookie(token()), { headers: { "sec-fetch-site": "cross-site" } }))).status).toBe(403);
    expect(calls).toEqual([]);
  });
  it("passes a call on with the person's own token, never our server's key", async () => {
    const t = token(); answers["/rest/v1/rpc/share_things"] = () => Response.json({ answers: [], things: [], mark: null, more: false });
    const r = await sync(post({ do: "share", person: ME, changes: [], mark: null }, cookie(t), "/api/sync"));
    expect(await read(r)).toMatchObject({ status: 200, things: [] });
    expect(calls.at(-1)).toMatchObject({ to: "/rest/v1/rpc/share_things", body: { changes: [] }, auth: `Bearer ${t}` });
    expect(JSON.stringify(calls)).not.toContain("secret");
  });
  it("never writes one person's days into another's record, when another tab signed in as someone else", async () => {
    expect(await read(await sync(post({ do: "send", person: OTHER, lines: [{ a: 1 }] }, cookie(token()), "/api/sync")))).toMatchObject({ status: 409, why: "other" });
    expect(tos().filter((t) => t.startsWith("/rest"))).toEqual([]);
  });
  it("says why the record said no, and never repeats what was sent", async () => {
    for (const [code, status, why] of [["TA001", 403, "no_yes"], ["23503", 410, "gone"], ["PGRST301", 401, "out"], ["XX000", 503, "away"]] as const) {
      answers["/rest/v1/rpc/send_entries"] = () => Response.json({ code, message: "SECRET words" }, { status: 400 });
      const r = await read(await sync(post({ do: "send", person: ME, lines: [] }, cookie(token()), "/api/sync")));
      expect(r).toMatchObject({ status, why }); expect(JSON.stringify(r)).not.toContain("SECRET");
    }
  });
  it("refuses other shapes and too much at once", async () => {
    for (const bad of [{ do: "read_all" }, { do: "send", person: ME }, { do: "send", person: ME, lines: [], more: 1 }, { do: "since", person: "x", mark: null }]) expect((await sync(post(bad, cookie(token()), "/api/sync"))).status).toBe(400);
    expect((await sync(post({ do: "send", person: ME, lines: ["x".repeat(3_100_000)] }, cookie(token()), "/api/sync"))).status).toBe(413);
    expect((await tell(post({ do: "yes" }, cookie(token())))).status).toBe(400);
  });
  it("the cookies go only over https on the live site", async () => {
    const r = await account(ask(cookie(token()), { headers: { "x-forwarded-proto": "https" } }));
    expect(cookiesOf(r).every((c) => /Secure/i.test(c))).toBe(true);
  });
  it("signs out in this browser even when Supabase can't be told", async () => {
    answers["/auth/v1/logout"] = () => { throw new TypeError("no signal"); };
    const r = await tell(post({ do: "out" }, `${cookie(token())}; ${PASS}=x`)), names = cookiesOf(r).filter((c) => /Max-Age=0/i.test(c)).map((c) => c.split("=")[0]);
    expect(new Set(names)).toEqual(new Set([COOKIE, PASS]));
  });
});

describe("signing in with Google", () => {
  it("goes to Google by way of Supabase, comes back here, and leaves its proof in a cookie", async () => {
    const r = await google(ask(undefined, {}, "/api/account/google")), to = new URL(r.headers.get("location")!);
    expect([r.status, to.origin, to.pathname, to.searchParams.get("provider"), to.searchParams.get("redirect_to"), to.searchParams.get("code_challenge_method")]).toEqual([303, URL_, "/auth/v1/authorize", "google", "http://localhost:3000/api/account/back", "s256"]);
    expect(cookiesOf(r).find((c) => c.includes("code-verifier"))).toMatch(/HttpOnly/i);
  });
  it("a code without this browser's proof signs nobody in", async () => {
    const r = await back(ask(undefined, {}, "/api/account/back?code=stolen")); expect(r.headers.get("location")).toBe("/account?again");
    expect(cookiesOf(r).some((c) => c.startsWith(`${COOKIE}=base64`))).toBe(false); expect(tos()).toEqual([]);
    expect((await back(ask(undefined, {}, "/api/account/back?error=access_denied"))).headers.get("location")).toBe("/account?again");
  });
  it("another tab that looks at the account meanwhile doesn't take the proof away", async () => {
    const proof = cookiesOf(await google(ask(undefined, {}, "/api/account/google"))).map((c) => c.split(";")[0]).join("; ");
    expect(cookiesOf(await account(ask(proof)))).toEqual([]);
  });
  it("the whole way round ends on our own page, signed in", async () => {
    const proof = cookiesOf(await google(ask(undefined, {}, "/api/account/google"))).map((c) => c.split(";")[0]).join("; ");
    answers["/auth/v1/token"] = () => Response.json({ access_token: token(), refresh_token: "r1", expires_in: 3600, token_type: "bearer", user: { id: ME, email: "meena@example.com" } });
    const r = await back(ask(proof, {}, "/api/account/back?code=good&next=https://bad.example")); expect(r.headers.get("location")).toBe("/account");
    const signed = cookiesOf(r).filter((c) => !/Max-Age=0/i.test(c)).map((c) => c.split(";")[0]).join("; ");
    expect(await read(await account(ask(signed)))).toMatchObject({ in: true, id: ME });
  });
});

describe("in with an email address and a password", () => {
  const open = () => { answers["/auth/v1/settings"] = () => Response.json({ external: { google: false, email: true }, mailer_autoconfirm: true, disable_signup: false }); };
  const session = () => Response.json({ access_token: token(), refresh_token: "r2", expires_in: 3600, expires_at: inAnHour(), token_type: "bearer", user: { id: ME, email: "meena@example.com" } });
  const enter = (how: "in" | "new", more = {}, headers = {}) => tell(post({ do: how, email: "meena@example.com", password: "a-long-secret", ...more }, undefined, "/api/account", headers));
  it("is offered only while Supabase asks for no proof by mail, because that mail wouldn't come", async () => {
    open(); expect(await read(await account(ask()))).toEqual({ status: 200, ready: true, google: false, email: true, in: false });
    for (const no of [{ mailer_autoconfirm: false }, { disable_signup: true }, { external: { google: false, email: false } }]) {
      delete (globalThis as { taalGoogle?: unknown }).taalGoogle; answers["/auth/v1/settings"] = () => Response.json({ external: { google: false, email: true }, mailer_autoconfirm: true, disable_signup: false, ...no });
      expect(await read(await account(ask())), JSON.stringify(no)).toMatchObject({ ready: false, email: false }); calls = [];
      expect(await read(await enter("new"))).toMatchObject({ status: 409, why: "off" }); expect(tos().filter((t) => /signup|token/.test(t))).toEqual([]);
    }
  });
  it("a new account, and coming back to it: signed in at once, in cookies no script can read", async () => {
    open(); answers["/auth/v1/signup"] = session; answers["/auth/v1/token"] = session;
    for (const [how, to] of [["new", "/auth/v1/signup"], ["in", "/auth/v1/token"]] as const) {
      calls = []; const r = await enter(how), said = JSON.stringify([...cookiesOf(r)]), body = await read(r);
      expect(body).toMatchObject({ status: 200, in: true, id: ME, name: "meena@example.com", agreed: false }); expect(tos()).toContain(to);
      const held = cookiesOf(r).filter((c) => c.startsWith(COOKIE) && !c.includes("code-verifier")); expect(held.length).toBeGreaterThan(0); for (const c of held) { expect(c).toMatch(/HttpOnly/i); expect(c).toMatch(/Path=\/api/i); }
      expect(said + JSON.stringify(body)).not.toContain("a-long-secret");
      expect(await read(await account(ask(held.map((c) => c.split(";")[0]).join("; "))))).toMatchObject({ in: true, id: ME });
    }
  });
  it("says why it didn't work, in a word, and writes neither the address nor the password down", async () => {
    open(); const seen: string[] = [], logs = (["log", "error", "warn", "info"] as const).map((k) => vi.spyOn(console, k).mockImplementation((...a) => { seen.push(a.map(String).join(" ")); }));
    const no = (status: number, error_code: string) => () => Response.json({ error_code, msg: `meena@example.com ${error_code}` }, { status });
    for (const [how, status, code, why] of [["in", 400, "invalid_credentials", "wrong"], ["new", 422, "user_already_exists", "taken"], ["new", 422, "weak_password", "check"], ["new", 400, "email_address_invalid", "check"], ["in", 429, "over_request_rate_limit", "often"], ["new", 503, "down", "away"]] as const) {
      answers["/auth/v1/signup"] = answers["/auth/v1/token"] = no(status, code);
      const r = await enter(how), text = await r.clone().text(); expect(await read(r), code).toMatchObject({ why }); expect(r.ok, code).toBe(false); expect(text, code).not.toMatch(/meena|a-long-secret/); expect(cookiesOf(r).filter((c) => c.startsWith(`${COOKIE}=`) && !/Max-Age=0/i.test(c)), code).toEqual([]);
    }
    expect(seen.join(" ")).not.toMatch(/meena|a-long-secret/); logs.forEach((l) => l.mockRestore());
  });
  it("an account that still waits for proof by mail isn't in", async () => { open(); answers["/auth/v1/signup"] = () => Response.json({ id: ME, email: "meena@example.com", identities: [] }); expect(await read(await enter("new"))).toMatchObject({ status: 409, why: "taken" }); });
  it("another site can't sign anyone in, and what isn't an address or a password is refused before Supabase is asked", async () => {
    open(); expect((await enter("in", {}, { origin: "https://evil.example" })).status).toBe(403);
    for (const bad of [{ email: "meena" }, { email: "" }, { password: "short" }, { password: "x".repeat(73) }, { more: 1 }]) expect((await enter("new", bad)).status, JSON.stringify(bad)).toBe(400);
    expect(tos().filter((t) => /signup|token/.test(t))).toEqual([]);
  });
});
