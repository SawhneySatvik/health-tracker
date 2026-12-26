import { LendAsk, type LendNow } from "@/lend-turn.ts";
import { visit } from "@/server/account.ts";
import { ours, refuse } from "@/server/http.ts";
import { asked, away, door } from "@/server/lend/door.ts";
import { later, lentOpen, shown, sweep, takeBack, voiceOf } from "@/server/lend/lend.ts";
import { numberFor } from "@/server/lend/ticket.ts";
import { router } from "@/server/router.ts";

export const maxDuration = 30;
const tell = (now: LendNow) => Response.json(now, { headers: { "cache-control": "private, no-store" } });

/** How it stands: whether this is open at all, who is signed in, and whose voice they may hear. */
export async function GET(req: Request) {
  try {
    if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    if (!lentOpen()) return tell({ open: false });
    const v = visit(req), person = v && (await v.who()); if (!v || !person) return tell({ open: true, in: false });
    const { voice, leaving } = await voiceOf(person.id); if (leaving) later(sweep);
    return v.carry(tell({ open: true, in: true, rests: router().mode === "resting", leaving, voice: voice && shown(voice) }));
  } catch (e) { return away(e); }
}

/** A sentence with a new number to read, or taking the voice back. */
export const POST = (req: Request) => door(req, async (v, person) => {
  const a = await asked(req, LendAsk); if (!a) return refuse("That request isn't in the right shape.");
  return v.answer(a.do === "number" ? numberFor(person.id, a) : await takeBack(person.id));
});
