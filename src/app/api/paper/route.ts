import { failed, formOf, ours, refuse, within } from "@/server/http.ts";
import { startPaper } from "@/server/paper/read.ts";
import { ticketFor } from "@/server/paper/ticket.ts";
import { callerOf } from "@/server/router.ts";
import { MOST_PAPER, type PaperTicket } from "@/paper-turn.ts";

export const maxDuration = 30;

/** A photo of a prescription or a diet chart: a form with `photo` (JPEG). Answers with a ticket to ask about it. The photo is passed on, and kept nowhere here. */
export async function POST(req: Request) {
  try {
    if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    const body = await within(req, MOST_PAPER + 10_000); if (!body) return refuse("That photo is too large.", 413);
    const photo = (await formOf(req, body))?.get("photo");
    if (!(photo instanceof Blob)) return refuse("Send a form with `photo`.");
    if (photo.size > MOST_PAPER) return refuse("That photo is too large.", 413);
    const bytes = new Uint8Array(await photo.arrayBuffer());
    if (bytes.length < 100 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return refuse("Send a JPEG photo.");
    return Response.json({ paper: ticketFor(await startPaper(bytes, callerOf(req), req.signal), req) } satisfies PaperTicket, { headers: { "cache-control": "no-store" } });
  } catch (e) { return failed(e); }
}
