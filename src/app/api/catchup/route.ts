import { HearAsk, PIECE, ReadAsk } from "@/catchup-turn.ts";
import { failed, formOf, ours, refuse, within } from "@/server/http.ts";
import { hear, readDays } from "@/server/log/catchup-read.ts";
import { callerOf } from "@/server/router.ts";

export const maxDuration = 30;
/** One channel, 16 bits, 16,000 a second: 32,000 bytes for each second, after a head of 44. */
const HEAD = 44, SECOND = 32_000, SOUND = HEAD + (PIECE + 1) * SECOND, WORDS = 60_000;

/** How long a piece of sound really is, read from the file itself, because it is what we pay for. Null when it isn't the kind our own page makes. */
function secondsOf(b: Uint8Array<ArrayBuffer>): number | null {
  if (b.length <= HEAD) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.length), word = (at: number) => String.fromCharCode(...b.subarray(at, at + 4));
  return word(0) === "RIFF" && word(8) === "WAVE" && v.getUint16(20, true) === 1 && v.getUint16(22, true) === 1 && v.getUint32(24, true) === 16_000 && v.getUint16(34, true) === 16 ? (b.length - HEAD) / SECOND : null;
}
const parsed = (text: unknown) => { try { return JSON.parse(typeof text === "string" ? text : "") as unknown; } catch { return undefined; } };

/**
 * Catching up on missed days. A form with `ask` and `sound` is one piece of talk, and comes back as words. JSON is all the words, and comes back as drafts, day by day.
 * Both answer with danger alone when there is any. Keeps nothing, and writes none of it to the server's log.
 */
export async function POST(req: Request) {
  try {
    if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    const spoken = /^multipart\/form-data/i.test(req.headers.get("content-type") ?? ""), body = await within(req, spoken ? SOUND + WORDS : WORDS); if (!body) return refuse("That was too long. Tell it in smaller pieces.", 413);
    if (!spoken) {
      const read = ReadAsk.safeParse(parsed(new TextDecoder().decode(body))); if (!read.success) return refuse("That request isn't in the right shape.");
      return answer(await readDays({ ...read.data, now: new Date(read.data.now) }, callerOf(req), req.signal));
    }
    const form = await formOf(req, body), read = HearAsk.safeParse(parsed(form?.get("ask"))), sound = form?.get("sound"); if (!read.success || !(sound instanceof Blob)) return refuse("That request isn't in the right shape.");
    const bytes = new Uint8Array(await sound.arrayBuffer()), seconds = secondsOf(bytes); if (seconds === null) return refuse("Send sound as WAV: one channel, 16 bits, 16,000 a second.");
    if (seconds > PIECE + 1) return refuse("That was too long. Say it in smaller pieces.", 413);
    return answer(await hear({ bytes, mime: "audio/wav", seconds }, read.data, callerOf(req), req.signal));
  } catch (e) { return failed(e); }
}
const answer = (x: object) => Response.json(x, { headers: { "cache-control": "no-store" } });
