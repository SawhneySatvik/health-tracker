import { failed, formOf, ours, refuse, within } from "@/server/http.ts";
import { readPlate } from "@/server/log/plate.ts";
import { callerOf } from "@/server/router.ts";
import { MOST_PHOTO } from "@/plate-turn.ts";

export const maxDuration = 30;
const zoneOk = (zone: string) => { try { new Intl.DateTimeFormat("en", { timeZone: zone }); return true; } catch { return false; } };

/** A photo of a plate: a form with `photo` (JPEG) and `zone`. Answers with guesses to confirm. The photo is passed on, and kept nowhere here. */
export async function POST(req: Request) {
  try {
    if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    const body = await within(req, MOST_PHOTO + 10_000); if (!body) return refuse("That photo is too large.", 413);
    const form = await formOf(req, body), photo = form?.get("photo"), zone = form?.get("zone");
    if (!(photo instanceof Blob) || typeof zone !== "string" || !zoneOk(zone)) return refuse("Send a form with `photo` and `zone`.");
    if (photo.size > MOST_PHOTO) return refuse("That photo is too large.", 413);
    const bytes = Buffer.from(await photo.arrayBuffer());
    if (bytes.length < 100 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return refuse("Send a JPEG photo.");
    return Response.json(await readPlate({ base64: bytes.toString("base64"), mime: "image/jpeg" }, { now: new Date(), zone }, callerOf(req)), { headers: { "cache-control": "no-store" } });
  } catch (e) { return failed(e); }
}
