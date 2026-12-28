import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Answer, Night, Why } from "@/screens/sleep/answer.ts";

// One night's sleep from the Google Health API, read once. The permission is given back right after, whatever happened, and nothing of it is kept.
// Built from Google's own pages of December 2026. No real Google account has been through it yet.

type Env = Record<string, string | undefined>;
type Send = typeof fetch;
/** Sleep, to read and nothing else. */
export const SCOPE = "https://www.googleapis.com/auth/googlehealth.sleep.readonly";
/** Sleep that ended in the last day and a half: last night, for whoever asks at any hour. */
const HOURS = 36;
/** What waits longest is this and two tries, which leaves room to give the permission back before the route is stopped. */
const PATIENCE = 6_000, SHORT = 4_000;

export interface Google { id: string; secret: string; asks: string; token: string; revoke: string; health: string }
/** Google's addresses and our two names for it, or null until both are set. */
export function googleAt(env: Env): Google | null {
  const { TAAL_GOOGLE_HEALTH_ID: id, TAAL_GOOGLE_HEALTH_SECRET: secret, TAAL_GOOGLE_HEALTH_AT: at } = env;
  if (!id || !secret) return null;
  if (!at) return { id, secret, asks: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token", revoke: "https://oauth2.googleapis.com/revoke", health: "https://health.googleapis.com" };
  // A stand-in on this very computer. With any other address nothing works, so that a slip never sends anyone's sleep, or our secret, to a stranger.
  const base = onThisComputer(at); if (!base || env.VERCEL) return null;
  return { id, secret, asks: `${base}/o/oauth2/v2/auth`, token: `${base}/token`, revoke: `${base}/revoke`, health: base };
}
function onThisComputer(at: string): string | null {
  try { const u = new URL(at); return u.protocol === "http:" && u.hostname === "127.0.0.1" && !u.username && !u.password && u.pathname === "/" && !u.search && !u.hash ? u.origin : null; } catch { return null; }
}

const code = () => randomBytes(32).toString("base64url"), sha = (text: string) => createHash("sha256").update(text).digest();
/** What leaves with the browser and has to come back with it. The verifier never goes to Google until the code does. */
export interface Way { state: string; verifier: string }
export const newWay = (): Way => ({ state: code(), verifier: code() });
export const isWay = (x: unknown): x is Way => z.strictObject({ state: z.string().length(43), verifier: z.string().length(43) }).safeParse(x).success;
/** The same time for a near miss as for a far one. */
export const same = (a: string, b: string) => timingSafeEqual(sha(a), sha(b));

/** Google's own page, where the person says yes or no. No lasting access is asked for, and nothing that was granted before is pulled in. */
export const askAddress = (g: Google, way: Way, back: string) => `${g.asks}?${new URLSearchParams({
  client_id: g.id, redirect_uri: back, response_type: "code", scope: SCOPE, access_type: "online", prompt: "select_account", state: way.state, code_challenge: sha(way.verifier).toString("base64url"), code_challenge_method: "S256",
})}`;

/** Our own log hears which step failed and Google's word for it. Never a token, a code, a time or a number of anyone's. */
function heard(step: string, status: number, reason: string) { console.error(JSON.stringify({ at: "sleep", step, status, reason: /^[A-Za-z_]{1,60}$/.test(reason) ? reason : "other" })); }
const read = async (r: Response): Promise<unknown> => r.json().catch(() => null);
const Refusal = z.object({ error: z.object({ status: z.string().optional(), details: z.array(z.object({ reason: z.string().optional() })).optional().catch(undefined) }) });

type Token = { token: string; sleep: boolean };
async function tokenFor(g: Google, given: string, way: Way, back: string, send: Send): Promise<Token | Why> {
  const r = await send(g.token, { method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(PATIENCE), body: new URLSearchParams({ code: given, client_id: g.id, client_secret: g.secret, redirect_uri: back, grant_type: "authorization_code", code_verifier: way.verifier }) }).catch(() => null);
  if (!r) return "away";
  const said = await read(r);
  const good = z.object({ access_token: z.string().min(1), scope: z.string().optional() }).safeParse(said);
  // The person may leave the box for sleep empty.
  if (r.ok && good.success) return { token: good.data.access_token, sleep: good.data.scope === undefined || good.data.scope.split(" ").includes(SCOPE) };
  const why = z.object({ error: z.string() }).safeParse(said).data?.error ?? "";
  heard("token", r.status, why);
  // A code that was used before, or waited too long.
  return why === "invalid_grant" ? "old" : r.status === 429 ? "busy" : "away";
}

const iso = z.iso.datetime({ offset: true });
/** Everything but the two times may be missing. */
const Session = z.object({
  interval: z.object({ startTime: iso, endTime: iso, endUtcOffset: z.string().regex(/^-?\d{1,6}s$/).optional().catch(undefined) }),
  metadata: z.object({ mainSleep: z.boolean().optional().catch(undefined), nap: z.boolean().optional().catch(undefined), processed: z.boolean().optional().catch(undefined) }).optional().catch(undefined),
  summary: z.object({ minutesAsleep: z.string().regex(/^\d{1,4}$/).optional().catch(undefined) }).optional().catch(undefined),
});
type Session = z.infer<typeof Session>;

/** The night among what Google sent: the newest day somebody woke up on, and that day's main sleep. */
export function nightIn(said: unknown): Night | "nothing" | "working" {
  const points = z.object({ dataPoints: z.array(z.object({ sleep: z.unknown() })).optional() }).safeParse(said).data?.dataPoints ?? [];
  const all = points.flatMap(({ sleep }) => { const s = Session.safeParse(sleep); return s.success && Date.parse(s.data.interval.endTime) > Date.parse(s.data.interval.startTime) ? [s.data] : []; }).filter((s) => s.metadata?.nap !== true);
  const day = ({ interval: i }: Session) => new Date(Date.parse(i.endTime) + Number(i.endUtcOffset?.slice(0, -1) ?? 0) * 1000).toISOString().slice(0, 10), long = ({ interval: i }: Session) => Date.parse(i.endTime) - Date.parse(i.startTime);
  // Google marks one main sleep a day, the longest. While it is still working on this morning only the day before has its mark, and that one must not pass for last night.
  const best = all.toSorted((a, b) => day(b).localeCompare(day(a)) || Number(b.metadata?.mainSleep === true) - Number(a.metadata?.mainSleep === true) || long(b) - long(a))[0];
  if (!best) return "nothing";
  const minutes = Number(best.summary?.minutesAsleep ?? NaN);
  if (best.metadata?.processed === false || Number.isNaN(minutes)) return "working";
  return minutes >= 1 && minutes <= 1440 ? { is: "night", minutes, from: best.interval.startTime, to: best.interval.endTime } : "nothing";
}

const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
async function lastSleep(g: Google, token: string, now: number, send: Send): Promise<Night | Why> {
  const time = (ms: number) => `"${new Date(ms).toISOString().slice(0, 19)}Z"`, filter = `sleep.interval.end_time >= ${time(now - HOURS * 3_600_000)} AND sleep.interval.end_time < ${time(now)}`;
  const once = () => send(`${g.health}/v4/users/me/dataTypes/sleep/dataPoints:reconcile?filter=${encodeURIComponent(filter)}&pageSize=25`, { headers: { authorization: `Bearer ${token}`, accept: "application/json" }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(PATIENCE) }).catch(() => null);
  let r = await once();
  // Google asks for one more try when it is only out of breath.
  if (r && [500, 503, 504].includes(r.status)) { await pause(300 + Math.random() * 400); r = await once(); }
  if (!r) return "away";
  const said = await read(r); if (r.ok) return said ? nightIn(said) : "away";
  const { status = "", details = [] } = Refusal.safeParse(said).data?.error ?? {}, reasons = details.map((d) => d.reason ?? "");
  if (reasons.includes("ACCOUNT_NOT_LINKED")) return "not_linked";
  heard("read", r.status, reasons.find(Boolean) ?? status);
  return r.status === 401 ? "old" : r.status === 403 ? (reasons.includes("MISSING_OAUTH_SCOPE") ? "unticked" : "kept_back") : r.status === 429 ? "busy" : "away";
}

/** Gives the whole permission back. True once Google has said so. */
async function giveBack(g: Google, token: string, send: Send): Promise<boolean> {
  for (let n = 0; n < 2; n++) {
    const r = await send(g.revoke, { method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(SHORT), body: new URLSearchParams({ token }) }).catch(() => null);
    if (r?.ok) return true;
    if (n) heard("revoke", r?.status ?? 0, z.object({ error: z.string() }).safeParse(r && (await read(r))).data?.error ?? "");
  }
  return false;
}

/** From the code to one night and out again. From the moment there is a token, it is given back before anything is answered, also when the reading failed. */
export async function readOnce(g: Google, given: string, way: Way, back: string, now = Date.now(), send: Send = fetch): Promise<Answer> {
  const got = await tokenFor(g, given, way, back, send); if (typeof got === "string") return { is: got, left: true }; // Google holds a yes, and without a token nobody but the person can end it.
  let found: Night | Why = "away", gone = false;
  try { found = got.sleep ? await lastSleep(g, got.token, now, send) : "unticked"; } catch { heard("read", 0, "threw"); } finally { gone = await giveBack(g, got.token, send); }
  return { ...(typeof found === "string" ? { is: found } : found), ...(!gone && { left: true as const }) };
}
