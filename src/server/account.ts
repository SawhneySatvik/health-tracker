import "server-only";
import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { PASS, PASS_MINUTES, passFor } from "./who.ts";

// Accounts, kept behind our own server: the browser never talks to Supabase, and no script on a page can read the sign-in.

type Env = Record<string, string | undefined>;
interface Record_ { url: string; key: string }
/** Where the record lives, and the key any browser may know. Null until both are set, and then nobody can sign in and nothing else changes. */
export function recordAt(env: Env): Record_ | null {
  // The second name is a slip that is in a real .env. Both work, and only here.
  const url = env.SUPABASE_URL?.replace(/\/$/, ""), key = env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_PUBLISHBLE_KEY;
  return url && key ? { url, key } : null;
}

export const COOKIE = "taal-account";
/** The sign-in goes only to our own routes, and no script can read it. */
const HELD = { path: "/api", httpOnly: true, sameSite: "lax" as const };
const PATIENCE = 8_000;
/** Supabase couldn't be reached. That is no reason to call someone signed out. */
export class Unreachable extends Error { constructor() { super("The record can't be reached."); } }
const away = (e: { name?: string; status?: number } | null) => Boolean(e) && (e!.name === "AuthRetryableFetchError" || (e!.status ?? 0) >= 500);

const looked = globalThis as unknown as { taalGoogle?: { url: string; until: number; on: boolean } };
/** Whether the Google switch is on, as Supabase says it. Asked once a minute at most. */
export async function googleOn({ url, key }: Record_, send: typeof fetch = fetch): Promise<boolean> {
  const old = looked.taalGoogle; if (old?.url === url && old.until > Date.now()) return old.on;
  const on = await send(`${url}/auth/v1/settings`, { headers: { apikey: key }, signal: AbortSignal.timeout(3_000), cache: "no-store" })
    .then(async (r) => (r.ok ? ((await r.json()) as { external?: { google?: unknown } }).external?.google === true : null), () => null);
  looked.taalGoogle = { url, until: Date.now() + (on === null ? 5_000 : 60_000), on: on === true };
  return on === true;
}

const PERSON = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Only a token signed with a published key can be checked here. Any other kind isn't ours, and isn't worth asking about. */
const checkable = (token: string) => { try { const h = JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString()) as { alg?: string; kid?: string }; return (h.alg === "ES256" || h.alg === "RS256") && Boolean(h.kid); } catch { return false; } };

export interface Person { id: string; name: string | null }
/** One request: who sent it, and the cookies that go back with the answer. Null when the server has no record at all. */
export function visit(req: Request, env: Env = process.env, send: typeof fetch = fetch) {
  const record = recordAt(env); if (!record) return null;
  const held = parseCookieHeader(req.headers.get("cookie") ?? "").map(({ name, value }) => ({ name, value: value ?? "" }));
  const secure = (req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol).startsWith("https"), back = new Map<string, string>();
  const put = (name: string, value: string, maxAge?: number) => { back.set(name, serializeCookieHeader(name, value, { ...HELD, secure, ...(maxAge !== undefined && { maxAge }) })); };
  const client = createServerClient(record.url, record.key, {
    cookieOptions: { ...HELD, secure, name: COOKIE },
    cookies: { encode: "tokens-only", getAll: () => held, setAll: (all) => { for (const { name, value, options } of all) put(name, value, options.maxAge); } },
    global: { fetch: (to, o) => send(to, { ...o, cache: "no-store", signal: AbortSignal.timeout(PATIENCE) }) },
  });

  return {
    record, client,
    /** Who is signed in. Supabase's own signature says so, checked here with its published keys. What the browser says about itself counts for nothing. */
    async who(): Promise<Person | null> {
      // Swaps an old token for a new one, too. When Supabase is down it would go on trying for half a minute, and nobody waits that long for a page.
      const { data, error } = await Promise.race([client.auth.getSession(), new Promise<never>((_, no) => { setTimeout(() => no(new Unreachable()), PATIENCE); })]);
      if (away(error)) throw new Unreachable();
      const token = data.session?.access_token; if (!token || !checkable(token)) return null;
      const read = await client.auth.getClaims(token);
      if (away(read.error)) throw new Unreachable();
      const c = read.data?.claims; if (!c || c.role !== "authenticated" || c.is_anonymous === true || !PERSON.test(c.sub)) return null;
      return { id: c.sub, name: typeof c.email === "string" && c.email ? c.email : null };
    },
    /** For the minutes of talk. Only once the record itself has answered for them. */
    pass(person: Person) { const p = passFor(person.id, env); if (p) put(PASS, p, PASS_MINUTES * 60); },
    /** Takes the sign-in out of this browser. The proof for Google's way back stays: another tab may be signing in right now. */
    forget() { for (const { name } of held) if (name === PASS || (name.startsWith(COOKIE) && !name.includes("code-verifier"))) put(name, "", 0); for (const name of back.keys()) put(name, "", 0); },
    answer(body: unknown, status = 200) { return this.carry(Response.json(body, { status })); },
    /** Sends someone on to one of our own pages. */
    go(to: string) { return this.carry(new Response(null, { status: 303, headers: { location: to } })); },
    carry(r: Response) { for (const c of back.values()) r.headers.append("set-cookie", c); r.headers.set("cache-control", "private, no-store"); return r; },
  };
}
export type Visit = NonNullable<ReturnType<typeof visit>>;

/** What the record said no with, in a word for the app and a line for the person. The message itself is never passed on: it could quote what was sent. */
const WHY: Record<string, [status: number, why: string, error: string]> = {
  TA001: [403, "no_yes", "There is no yes for keeping your data in the account, so nothing was sent."],
  "23503": [410, "gone", "This account was deleted."],
  PGRST301: [401, "out", "You are signed out."], PGRST303: [401, "out", "You are signed out."],
};
export function refusal(v: Visit, code: string | undefined): Response {
  const [status, why, error] = WHY[code ?? ""] ?? [503, "away", "Your account can't be reached right now. Nothing is lost."];
  if (why === "away") console.error(JSON.stringify({ at: "account", error: code || "no answer" }));
  return v.answer({ error, why }, status);
}
/** The address this request came to, for the way back from Google. Supabase only goes to the ones on its list. */
export const siteOf = (req: Request) => {
  const own = new URL(req.url), host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? own.host;
  return `${(req.headers.get("x-forwarded-proto") ?? own.protocol).replace(/:$/, "").split(",")[0]}://${host}`;
};
