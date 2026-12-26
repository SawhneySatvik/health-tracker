import "server-only";
import { danger } from "@taal/rules";
import type { Hold, TalkAgent } from "@taal/sarvam-router";
import { EveningCheck, type EveningFound, type EveningIs } from "@/evening/turn.ts";
import { database } from "@/server/db.ts";
import { failed, ours, refuse, within } from "@/server/http.ts";
import { callerOf, router } from "@/server/router.ts";
import { modelCheck } from "@/server/safety.ts";
import { signedInCode } from "@/server/who.ts";

// The evening check-in. The browser talks to Sarvam's agent itself. Our server gives out the address, once a day for each person,
// checks the person's words while the agent waits, and counts the minutes by its own clock. It keeps nothing anyone said.

type Env = Record<string, string | undefined>;
/** How long one talk may be, and what is set aside for it. */
export const TALK_SECONDS = 120;
/** Words are still checked for a little longer, so that the last answer isn't lost. */
const ROOM = 30;
/** More checks than this in one talk is not a person. */
const MOST_CHECKS = 60;
/** The browser gives up after 4 seconds. */
const CHECK_BY = 3_800;

/** The agent, or null when anything is missing. It stays shut until the owner has tried it and says `on`. */
export function agentFrom(env: Env): TalkAgent | null {
  const { TAAL_EVENING, TAAL_AGENT_ORG_ID: orgId, TAAL_AGENT_WORKSPACE_ID: workspaceId, TAAL_AGENT_APP_ID: appId, TAAL_AGENT_KEY: apiKey } = env;
  return TAAL_EVENING === "on" && orgId && workspaceId && appId && apiKey ? { orgId, workspaceId, appId, apiKey } : null;
}

/** Who has had their talk today. In the database on the live site, so that every copy of the server sees the same. */
export interface Evenings {
  done(who: string): Promise<boolean>;
  /** Takes today's place. False when it was taken. */ claim(who: string): Promise<boolean>;
  /** No address came. */ free(who: string): Promise<void>;
  start(who: string, hold: Hold | null): Promise<boolean>;
  mayCheck(who: string): Promise<boolean>;
  /** Null when there is nothing to end. */ end(who: string): Promise<{ hold: Hold | null; seconds: number } | null>;
}
export function eveningsIn(env: Env): Evenings | null {
  if (!env.VERCEL) return onThisComputer;
  const ask = database(env); if (!ask) return null;
  return {
    done: async (who) => (await ask("evening_done", { who })) === true, claim: async (who) => (await ask("claim_evening", { who })) === true,
    free: async (who) => { await ask("free_evening", { who }); }, start: async (who, hold) => (await ask("start_evening", { who, hold: hold?.id ?? null })) === true,
    mayCheck: async (who) => (await ask("check_evening", { who, seconds: TALK_SECONDS + ROOM, most: MOST_CHECKS })) === true,
    end: async (who) => (await ask("end_evening", { who })) as { hold: Hold | null; seconds: number } | null,
  };
}
interface One { day: string; began: number | null; ended: boolean; checks: number; hold: Hold | null }
const kept = globalThis as unknown as { taalEvenings?: Map<string, One> }, all = () => (kept.taalEvenings ??= new Map());
const today = () => new Date(Date.now() + 1.5 * 3_600_000).toISOString().slice(0, 10); // India's day, turning at 4 in the morning
const mine = (who: string) => { const e = all().get(who); return e?.day === today() ? e : undefined; };
/** While we work, in memory. The same rules as in supabase/migrations/20261227400000_evening.sql. */
const onThisComputer: Evenings = {
  async done(who) { return Boolean(mine(who)); },
  async claim(who) { if (mine(who)) return false; all().set(who, { day: today(), began: null, ended: false, checks: 0, hold: null }); return true; },
  async free(who) { if (mine(who)?.began === null) all().delete(who); },
  async start(who, hold) { const e = mine(who); if (!e || e.began !== null) return false; e.began = Date.now(); e.hold = hold; return true; },
  async mayCheck(who) { const e = all().get(who); if (!e || e.ended || e.began === null || Date.now() - e.began > (TALK_SECONDS + ROOM) * 1000 || e.checks >= MOST_CHECKS) return false; e.checks++; return true; },
  async end(who) { const e = all().get(who); if (!e || e.ended || e.began === null) return null; e.ended = true; return { hold: e.hold, seconds: (Date.now() - e.began) / 1000 }; },
};

const NONE = { headers: { "cache-control": "private, no-store" } }, say = (body: EveningFound | object, status = 200) => Response.json(body, { status, ...NONE });
const NOT_OPEN = "The evening talk isn't open yet.", OTHERS = "This only answers Taal's own pages.";
type Open = { agent: TalkAgent; evenings: Evenings; who: string };
/** Everything each of the four asks first: one of our pages, open, and somebody signed in. */
function enter(req: Request): Open | Response {
  if (!ours(req)) return refuse(OTHERS, 403);
  const agent = agentFrom(process.env), evenings = eveningsIn(process.env); if (!agent || !evenings) return refuse(NOT_OPEN, 501);
  const who = signedInCode(req, process.env); return who ? { agent, evenings, who } : refuse("Please sign in first.", 401);
}

/** How it stands for whoever asks. */
export async function standing(req: Request): Promise<Response> {
  try {
    if (!ours(req)) return refuse(OTHERS, 403);
    const is = (what: EveningIs) => say({ is: what }), e = enter(req);
    if (e instanceof Response) return is(e.status === 401 ? "out" : "closed");
    return is((await e.evenings.done(e.who)) ? "done" : "ready");
  } catch (e) { return failed(e); }
}

/** Gives out the address of one talk. The minutes are set aside before Sarvam is asked, and today's place is taken before that. */
export async function address(req: Request): Promise<Response> {
  try {
    const e = enter(req); if (e instanceof Response) return e;
    if (!(await e.evenings.claim(e.who))) return refuse("You've had today's talk.", 409);
    let talk;
    try { talk = await router().openTalk(e.agent, TALK_SECONDS, callerOf(req), { deadline: Date.now() + 10_000 }); }
    catch (no) { await e.evenings.free(e.who).catch(() => {}); throw no; }
    // Nobody could end a talk we have no note of, or check its words. So the address stays here, and what was set aside goes back.
    const began = await e.evenings.start(e.who, talk.hold).catch(() => false);
    if (!began) { if (talk.hold) await router().closeTalk(talk.hold, 0).catch(() => {}); return refuse("Something went wrong on our side.", 503); }
    return say({ url: talk.address, reference_id: crypto.randomUUID() });
  } catch (e) { return failed(e); }
}

/** The danger check of what they just said: the word lists, then the model, as for a day told at home. Anything but a clear answer is an error, and then the agent stays silent. */
export async function check(req: Request): Promise<Response> {
  try {
    const e = enter(req); if (e instanceof Response) return e;
    const body = await within(req, 10_000); let read; try { read = EveningCheck.safeParse(JSON.parse(new TextDecoder().decode(body ?? undefined))); } catch { return refuse("Send JSON."); }
    if (!read.success) return refuse("That request isn't in the right shape.");
    const { words } = read.data, listed = danger(words); if (listed) return say({ found: "danger", sign: listed });
    if (!(await e.evenings.mayCheck(e.who))) return refuse("There is no talk going on.", 409);
    const { sign } = await modelCheck(words, callerOf(req), { signal: req.signal, deadline: Date.now() + CHECK_BY }, "home");
    return say(sign ? { found: "danger", sign } : { found: "nothing" });
  } catch (e) { return failed(e); }
}

/** The talk is over. Counts the minutes that were begun. A talk nobody ends stays counted as two. */
export async function end(req: Request): Promise<Response> {
  try {
    const e = enter(req); if (e instanceof Response) return e;
    const over = await e.evenings.end(e.who);
    if (over?.hold) await router().closeTalk(over.hold, Math.min(TALK_SECONDS, over.seconds));
    return say({ ended: Boolean(over) });
  } catch (e) { return failed(e); }
}
