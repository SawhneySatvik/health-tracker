import { failed, ours, readTurn, refuse, streamed } from "@/server/http.ts";
import { callerOf } from "@/server/router.ts";
import { setupTurn } from "@/server/setup/turn.ts";
import { setupVoices } from "@/server/setup/voices.ts";
import { SetupAsk } from "@/setup-turn.ts";

export const maxDuration = 30;

/** One answer to a setup question: a form with `ask` (JSON) and, when they spoke, `sound` (WAV). Answers with lines of JSON. Nothing is kept here. */
export async function POST(req: Request) {
  try {
    if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    const got = await readTurn(req, SetupAsk);
    if (got instanceof Response) return got;
    return streamed(setupTurn({ ...got, gone: req.signal }, setupVoices(callerOf(req), got.ask.asking)));
  } catch (e) { return failed(e); }
}
