import { allowed, noFacts } from "@taal/rules";
import { TurnAsk } from "@/turn.ts";
import { card } from "@/server/cards.ts";
import type { Brief } from "@/server/coach/brief.ts";
import { turn } from "@/server/coach/turn.ts";
import { voices } from "@/server/coach/voices.ts";
import { failed, ours, readTurn, refuse, streamed } from "@/server/http.ts";
import { callerOf } from "@/server/router.ts";
import { SWITCHES } from "@/switches.ts";

export const maxDuration = 30;
/** Said to the model when the health question got a yes. */
const WATCH_ONLY = "They answered yes to a health question. Show and explain the movement, but never ask them to do it or tell them to start.";

/** One turn with the coach: a form with `ask` (JSON) and, when they spoke, `sound` (WAV). Answers with lines of JSON. */
export async function POST(req: Request) {
  try {
    if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    const got = await readTurn(req, TurnAsk);
    if (got instanceof Response) return got;
    const { ask, said } = got;
    const move = card(ask.card, ask.language);
    if (!move) return refuse("Nobody has written that movement yet.", 404);

    const { who } = ask, facts = { ...noFacts(new Date().toISOString().slice(0, 10), who.gate), pain: who.conditions.map((part) => ({ part })) };
    const brief: Brief = { card: move, now: ask.now, reps: ask.reps, tried: ask.tried, language: ask.language, name: who.name, goal: who.goal, careful: who.gate === "go" ? who.careful : [WATCH_ONLY, ...who.careful], facts: [], today: [], said: ask.said, ...(SWITCHES.camera && ask.eyes && { eyes: ask.eyes }) };
    const events = turn({
      said,
      language: ask.language, card: move, now: ask.now, tried: ask.tried, lowersSugar: who.lowersSugar, saying: ask.saying, aloud: ask.aloud, gone: req.signal,
      mayChange: (id) => { const c = card(id); return c !== null && allowed(c, { facts, concerns: [], medicines: [] }).ok; },
    }, voices(callerOf(req), brief));
    return streamed(events);
  } catch (e) { return failed(e); }
}
