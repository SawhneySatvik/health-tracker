import { PlanAsk } from "@/plan-turn.ts";
import { failed, ours, refuse, within } from "@/server/http.ts";
import { KNOWN_SMALL } from "@/server/plan/brain.ts";
import { council, sarvam } from "@/server/plan/council.ts";
import { callerOf } from "@/server/router.ts";

export const maxDuration = 30;
/** A week of ids and a few facts. Nothing here needs more. */
const MOST = 20_000;

/** The four specialists look at a plan and suggest. They decide nothing: the rules on the person's device do. Nothing is kept here. */
export async function POST(req: Request) {
  try {
    if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    const body = await within(req, MOST); if (!body) return refuse("That is too much for one plan.", 413);
    const text = new TextDecoder().decode(body);
    let read; try { read = PlanAsk.safeParse(JSON.parse(text)); } catch { return refuse("Send JSON."); }
    if (!read.success || [...read.data.small, ...(read.data.food ? [read.data.food] : [])].some((id) => !KNOWN_SMALL.has(id))) return refuse("That request isn't in the right shape.");
    const { ideas } = await council(read.data, sarvam(callerOf(req)), { signal: req.signal });
    return Response.json({ ideas }, { headers: { "cache-control": "no-store" } });
  } catch (e) { return failed(e); }
}
