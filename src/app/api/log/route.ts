import { Language } from "@taal/cards";
import { Medicine } from "@taal/store";
import { z } from "zod";
import { failed, ours, refuse, within } from "@/server/http.ts";
import { readLog } from "@/server/log/read.ts";
import { callerOf } from "@/server/router.ts";

export const maxDuration = 30;
/** Words, a medicine list and what someone usually eats. Nothing here needs more. */
const MOST = 60_000;

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const zone = z.string().max(60).refine((z) => { try { new Intl.DateTimeFormat("en", { timeZone: z }); return true; } catch { return false; } });
const plate = z.array(z.strictObject({ dish: z.string().min(1).max(80), how_much: z.string().min(1).max(40).optional() })).max(12);
const LogAsk = z.strictObject({
  words: z.string().trim().min(1).max(2000), language: Language,
  /** When it was said, which may be earlier than now: a note typed without a signal. */ now: z.iso.datetime({ offset: true }), zone,
  /** The stored list is welcome as it is. Its ids and strengths go no further than here. */
  medicines: z.array(Medicine.partial({ id: true, strength: true }).transform(({ name, ingredient, times, food, active }) => ({ name, ingredient, times, food, active }))).max(40),
  usual: z.strictObject({ breakfast: plate.optional(), lunch: plate.optional(), snack: plate.optional(), dinner: plate.optional() }).optional(),
  meals: z.strictObject({ breakfast: clock.optional(), lunch: clock.optional(), dinner: clock.optional() }).nullish(),
});

/** Turns what someone said into log lines. Keeps nothing, and writes none of it to the server's log. */
export async function POST(req: Request) {
  try {
    if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    const body = await within(req, MOST); if (!body) return refuse("That was too long. Tell it in smaller pieces.", 413);
    const text = new TextDecoder().decode(body);
    let read; try { read = LogAsk.safeParse(JSON.parse(text)); } catch { return refuse("Send JSON."); }
    if (!read.success) return refuse("That request isn't in the right shape.");
    const { now, meals, ...ask } = read.data;
    return Response.json(await readLog({ ...ask, now: new Date(now), ...(meals && { meals }) }, callerOf(req)), { headers: { "cache-control": "no-store" } });
  } catch (e) { return failed(e); }
}
