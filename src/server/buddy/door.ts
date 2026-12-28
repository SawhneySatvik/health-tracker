import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import type { z } from "zod";
import type { Why } from "@/buddy/shapes.ts";
import { refusal, Unreachable, visit, type Person, type Visit } from "@/server/account.ts";
import { database } from "@/server/db.ts";
import { failed, ours, refuse, within } from "@/server/http.ts";
import type { Ask } from "@taal/store/limits";

// What every route of the buddy, the notifications and moving together does first. None of them writes down a name, a line or a link.

const NONE = { headers: { "cache-control": "private, no-store" } };
export const say = (body: unknown, status = 200) => Response.json(body, { status, ...NONE });

const SAYS: Record<Why, [status: number, error: string]> = {
  nothing: [404, "This link doesn't open anything."], answered: [410, "This invitation has been answered."], often: [429, "This link was used a lot just now. Wait a minute."],
  out: [401, "You are signed out."], no_yes: [403, "There is no yes for keeping your data in the account."], gone: [410, "This account was deleted."], away: [503, "This can't be reached right now."],
  none: [404, "There is no buddy right now."], busy: [409, "There is a buddy already."], own: [409, "This is your own invitation."], enough: [429, "That is enough for today."],
  name: [400, "There is no name in that."], closed: [501, "This isn't open yet."], place: [400, "That isn't a place we can send to."], night: [400, "Not between nine at night and eight in the morning."],
};
export const no = (why: Why) => { const [status, error] = SAYS[why]; return say({ error, why }, status); };

/** With its switch off a route isn't there. With it on, it answers our own pages only, and a slip on our side never says what was sent. */
export const door = (on: boolean, run: (req: Request) => Promise<Response>) => async (req: Request): Promise<Response> => {
  if (!on) return say({ error: "Not here." }, 404);
  if (!ours(req)) return say({ error: "This only answers Taal's own pages." }, 403);
  let r; try { r = await run(req); } catch (e) { r = e instanceof Unreachable || e instanceof Unanswered ? no("away") : failed(e); }
  r.headers.set("cache-control", "private, no-store"); return r;
};
/** What was asked, in its strict shape, or the refusal. */
export async function read<T>(req: Request, shape: z.ZodType<T>, most = 6_000): Promise<T | Response> {
  const body = await within(req, most); if (!body) return refuse("That is too much at once.", 413);
  try { const got = shape.safeParse(JSON.parse(new TextDecoder().decode(body))); return got.success ? got.data : refuse("That request isn't in the right shape."); } catch { return refuse("Send JSON."); }
}

export interface Here { v: Visit; person: Person; /** One function in the database, with the person's own token. A refusal is thrown as an answer. */ ask: <A>(name: string, args?: Record<string, unknown>) => Promise<A> }
class Refused extends Error { constructor(readonly answer: Response) { super("refused"); } }
/** For somebody who is signed in. Anybody else gets `out`. */
export async function signedIn(req: Request, run: (h: Here) => Promise<Response>, out: (v: Visit) => Response = (v) => { v.forget(); const [status, error] = SAYS.out; return v.answer({ error, why: "out" }, status); }): Promise<Response> {
  const v = visit(req); if (!v) return no("closed");
  const person = await v.who(); if (!person) return out(v);
  try {
    return v.carry(await run({ v, person, ask: async <A>(name: string, args?: Record<string, unknown>) => { const { data, error } = await v.client.rpc(name, args); if (error) throw new Refused(refusal(v, error.code)); return data as A; } }));
  } catch (e) { if (e instanceof Refused) return e.answer; throw e; }
}

/** The database didn't answer our server. */
class Unanswered extends Error {}
/** For whoever holds a link, and for our own rounds. Null without a database. */
export const server = (): Ask | null => { const ask = database(process.env); return ask && (async (name, args) => { try { return await ask(name, args); } catch { console.error(JSON.stringify({ at: "buddy", error: "no answer", name })); throw new Unanswered("The database didn't answer."); } }); };

/** What the database keeps of a token. Anything that can't be one becomes a code no link has, so it takes the same way and gets the same answer. */
export const codeOf = (token: string) => createHash("sha256").update(/^[\w-]{43}$/.test(token) ? token : `not a link: ${token}`).digest("hex");

/** After the answer has gone out. The person never waits for it, and nothing it does can spoil their answer. */
export function later(run: () => Promise<unknown>) { const quietly = () => run().then(() => {}, () => {}); try { after(quietly); } catch { void quietly(); } }

/** Both sides are hashed first, so that neither what is in it nor how long it is can be told from the time this takes. With no secret set, nobody gets in. */
export function mayRun(req: Request): boolean {
  const secret = process.env.CRON_SECRET, one = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(one(req.headers.get("authorization") ?? ""), one(`Bearer ${secret ?? ""}`)) && Boolean(secret && secret.length >= 16);
}
