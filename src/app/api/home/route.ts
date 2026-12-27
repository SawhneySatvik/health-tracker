import { dayOf } from "@taal/store";
import { HomeAsk } from "@/home-turn.ts";
import { orEnglish } from "@/screens/shell/languages.ts";
import { cards } from "@/server/cards.ts";
import { homeTurn } from "@/server/home/turn.ts";
import { homeVoices } from "@/server/home/voices.ts";
import { failed, ours, readTurn, refuse, streamed } from "@/server/http.ts";
import { callerOf } from "@/server/router.ts";

export const maxDuration = 30;

/** One turn of talk outside a workout: a form with `ask` (JSON) and, when they spoke, `sound` (WAV). Answers with lines of JSON. Nothing is kept here. */
export async function POST(req: Request) {
  try {
    if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    const got = await readTurn(req, HomeAsk);
    if (got instanceof Response) return got;
    const { ask, said } = got;
    let today: string;
    try { today = dayOf(new Date(ask.now), ask.zone); } catch { return refuse("That time zone isn't one we know."); }
    const events = homeTurn({ ask, said, cards: cards(orEnglish(ask.language)), today, gone: req.signal }, homeVoices(callerOf(req), ask));
    return streamed(events);
  } catch (e) { return failed(e); }
}
