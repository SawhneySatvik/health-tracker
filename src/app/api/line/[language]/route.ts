import { taught } from "@/coach/lines.ts";
import type { Language } from "@taal/cards";
import { failed, ours, refuse } from "@/server/http.ts";
import { isOurs, lineSound } from "@/server/lines.ts";
import { callerOf } from "@/server/router.ts";

export const maxDuration = 30;

/** One of the coach's own lines as sound: `/api/line/en?w=One more.` The words are ours and the same for everyone, so it is made once and kept. */
export async function GET(req: Request, { params }: { params: Promise<{ language: string }> }) {
  try {
    if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    const { language } = await params, words = new URL(req.url).searchParams.get("w") ?? "";
    if (!taught(language as Language)) return refuse("The coach only has lines in English and Hindi.", 404);
    if (!words || words.length > 300 || !isOurs(words, language as "en")) return refuse("That isn't one of the coach's lines.", 404);
    return new Response(await lineSound(words, language as "en", callerOf(req)), { headers: { "content-type": "audio/wav", "cache-control": "public, max-age=2592000, s-maxage=31536000, immutable" } });
  } catch (e) { return failed(e); }
}
