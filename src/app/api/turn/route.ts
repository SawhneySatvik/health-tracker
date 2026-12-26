import { allowed, noFacts } from "@taal/rules";
import { TurnAsk, type TurnEvent } from "@/turn.ts";
import { card } from "@/server/cards.ts";
import type { Brief } from "@/server/coach/brief.ts";
import { turn } from "@/server/coach/turn.ts";
import { voices } from "@/server/coach/voices.ts";
import { failed, ours, refuse } from "@/server/http.ts";
import { callerOf } from "@/server/router.ts";

export const maxDuration = 30;
/** 25 seconds of sound, 16,000 a second, 16 bits, and a little room. */
const MOST = 900_000;
/** Said to the model when the health question got a yes. */
const WATCH_ONLY = "They answered yes to a health question. Show and explain the movement, but never ask them to do it or tell them to start.";

/** One turn with the coach: a form with `ask` (JSON) and, when they spoke, `sound` (WAV). Answers with lines of JSON. */
export async function POST(req: Request) {
  try {
    if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    if (Number(req.headers.get("content-length") ?? 0) > MOST + 40_000) return refuse("That was too long. Say it in under 25 seconds.", 413);
    const form = await req.formData().catch(() => null), text = form?.get("ask"), sound = form?.get("sound");
    let read; try { read = TurnAsk.safeParse(JSON.parse(typeof text === "string" ? text : "")); } catch { return refuse("Send a form with `ask`."); }
    if (!read.success) return refuse("That request isn't in the right shape.");
    const ask = read.data, spoken = sound instanceof Blob ? sound : null;
    if (Boolean(ask.words) === Boolean(spoken)) return refuse("Send words or sound, one of the two.");
    if (spoken && (spoken.size > MOST || spoken.size < 100)) return refuse("That was too long. Say it in under 25 seconds.", 413);
    const move = card(ask.card, ask.language);
    if (!move) return refuse("Nobody has written that movement yet.", 404);

    const { who } = ask, facts = { ...noFacts(new Date().toISOString().slice(0, 10), who.gate), pain: who.conditions.map((part) => ({ part })) };
    const brief: Brief = { card: move, now: ask.now, reps: ask.reps, tried: ask.tried, language: ask.language, name: who.name, goal: who.goal, careful: who.gate === "go" ? who.careful : [WATCH_ONLY, ...who.careful], facts: [], today: [], said: ask.said };
    const events = turn({
      said: spoken ? { sound: { bytes: new Uint8Array(await spoken.arrayBuffer()), mime: "audio/wav" } } : { words: ask.words! },
      language: ask.language, card: move, now: ask.now, tried: ask.tried, lowersSugar: who.lowersSugar, saying: ask.saying, aloud: ask.aloud, gone: req.signal,
      mayChange: (id) => { const c = card(id); return c !== null && allowed(c, { facts, concerns: [], medicines: [] }).ok; },
    }, voices(callerOf(req), brief));
    return new Response(lines(events), { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" } });
  } catch (e) { return failed(e); }
}

function lines(events: AsyncGenerator<TurnEvent>): ReadableStream<Uint8Array> {
  const text = new TextEncoder();
  return new ReadableStream({
    async pull(out) {
      try { const { value, done } = await events.next(); if (done) out.close(); else out.enqueue(text.encode(`${JSON.stringify(value)}\n`)); }
      catch (e) { console.error(JSON.stringify({ at: "turn", error: (e as Error)?.name ?? "unknown" })); out.close(); }
    },
    cancel() { void events.return(undefined); },
  });
}
