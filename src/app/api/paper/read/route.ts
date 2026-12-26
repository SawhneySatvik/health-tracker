import { failed, ours, refuse, within } from "@/server/http.ts";
import { lookAtPaper } from "@/server/paper/read.ts";
import { jobOf } from "@/server/paper/ticket.ts";
import { callerOf } from "@/server/router.ts";
import { PaperTicket } from "@/paper-turn.ts";

export const maxDuration = 30;

/** Is the paper read yet? JSON with `paper`, the ticket. It comes in the body, so that it is in no list of addresses. Only the visitor who sent the photo gets an answer. */
export async function POST(req: Request) {
  try {
    if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    const body = await within(req, 1_000); if (!body) return refuse("That request is too large.", 413);
    let read; try { read = PaperTicket.safeParse(JSON.parse(new TextDecoder().decode(body))); } catch { return refuse("Send JSON with `paper`."); }
    if (!read.success) return refuse("Send JSON with `paper`.");
    const job = jobOf(read.data.paper, req); if (!job) return refuse("That paper isn't yours, or it was too long ago.", 403);
    return Response.json(await lookAtPaper(job, callerOf(req), req.signal), { headers: { "cache-control": "no-store" } });
  } catch (e) { return failed(e); }
}
