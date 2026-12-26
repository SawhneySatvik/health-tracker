import { DoctorAsk, type DoctorBack } from "@/doctor-turn.ts";
import { translateLines } from "@/server/doctor/translate.ts";
import { failed, ours, refuse, within } from "@/server/http.ts";
import { callerOf } from "@/server/router.ts";

export const maxDuration = 30;
/** A page's worth of someone's own words, in any script. */
const MOST = 12_000;

/** The person's own words for the doctor's page, in another language. Names, medicines and numbers were left on the device: a line that holds a digit is refused. Nothing is kept here. */
export async function POST(req: Request) {
  try {
    if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    const body = await within(req, MOST); if (!body) return refuse("That was too long.", 413);
    let read; try { read = DoctorAsk.safeParse(JSON.parse(new TextDecoder().decode(body))); } catch { return refuse("Send JSON."); }
    if (!read.success) return refuse("That request isn't in the right shape.");
    const back: DoctorBack = { lines: await translateLines(read.data.lines, read.data.to, callerOf(req), req.signal) };
    return Response.json(back, { headers: { "cache-control": "no-store" } });
  } catch (e) { return failed(e); }
}
