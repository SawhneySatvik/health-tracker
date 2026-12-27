import { z } from "zod";
import { recordAt, refusal, Unreachable, visit, waysIn, type Visit } from "@/server/account.ts";
import { failed, ours, refuse, within } from "@/server/http.ts";
import { goWithAccount, sweepNowAndThen } from "@/server/lend/lend.ts";

export const maxDuration = 30;
const NONE = { headers: { "cache-control": "private, no-store" } };
const away = (e: unknown) => (e instanceof Unreachable ? Response.json({ error: e.message, why: "away" }, { status: 503, ...NONE }) : failed(e));

/** How the account stands: whether signing in works at all, who is signed in, whether they said yes, and how much their record holds. */
async function standing(v: Visit): Promise<Response> {
  const person = await v.who(), out = async (more = {}) => { v.forget(); const ways = await waysIn(v.record); return v.answer({ ready: ways.google || ways.email, ...ways, in: false, ...more }); };
  if (!person) return out();
  const [{ data, error }, ways] = await Promise.all([v.client.rpc("my_account"), waysIn(v.record)]); if (error) return refusal(v, error.code);
  const { here, ...held } = data as { here: boolean; agreed: boolean; logs: number; things: number };
  // The sign-in was deleted on another device. Its token would live on for a while, so it goes now.
  if (!here) return out({ gone: true });
  v.pass(person);
  return v.answer({ ready: true, ...ways, in: true, ...person, ...held });
}

export async function GET(req: Request) {
  try {
    const v = visit(req); if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    if (v) sweepNowAndThen();
    return v ? await standing(v) : Response.json({ ready: false, in: false }, NONE);
  } catch (e) { return away(e); }
}

const Ask = z.discriminatedUnion("do", [
  /** Yes to keeping health data in the account. `words` is which text they said yes to. */
  z.strictObject({ do: z.literal("yes"), words: z.string().min(1).max(40) }),
  z.strictObject({ do: z.literal("no") }), z.strictObject({ do: z.literal("out") }),
  /** An email address and a password. Supabase uses no more than 72 letters of a password. */
  z.strictObject({ do: z.literal("in"), email: z.email().max(254), password: z.string().min(1).max(72) }),
  z.strictObject({ do: z.literal("new"), email: z.email().max(254), password: z.string().min(8).max(72) }),
]);
export async function POST(req: Request) {
  try {
    if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    const v = visit(req), body = await within(req, 1_000); if (!v || !recordAt(process.env)) return refuse("There are no accounts here yet.", 501);
    let ask; try { ask = Ask.safeParse(JSON.parse(new TextDecoder().decode(body ?? undefined))); } catch { return refuse("Send JSON."); }
    if (!ask.success) return refuse("That request isn't in the right shape.");
    if (ask.data.do === "in" || ask.data.do === "new") {
      if (!(await waysIn(v.record)).email) return v.answer({ error: "Signing in with email isn't on.", why: "off" }, 409);
      const why = await v.enter(ask.data.do, ask.data.email, ask.data.password);
      return why ? v.answer({ error: "That didn't work.", why }, why === "often" ? 429 : 409) : await standing(v);
    }
    if (ask.data.do === "out") {
      // Only this browser. If Supabase can't be told, its half of the sign-in is worth nothing without the cookie that goes here.
      await v.client.auth.signOut({ scope: "local" }).catch(() => {});
      v.forget(); return v.answer({ in: false });
    }
    const person = await v.who(); if (!person) { v.forget(); return v.answer({ error: "You are signed out.", why: "out" }, 401); }
    const mine = () => v.client.from("consents");
    if (ask.data.do === "no") {
      const { error } = await mine().update({ withdrawn_at: new Date().toISOString() }).eq("what", "health").is("withdrawn_at", null); if (error) return refusal(v, error.code);
      await goWithAccount(person.id);
    } else {
      const { data, error } = await mine().select("id").eq("what", "health").is("withdrawn_at", null).limit(1); if (error) return refusal(v, error.code);
      if (!data.length) { const said = await mine().insert({ what: "health", words_version: ask.data.words }); if (said.error) return refusal(v, said.error.code); }
    }
    return await standing(v);
  } catch (e) { return away(e); }
}
