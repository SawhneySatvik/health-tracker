import { failed, refuse } from "@/server/http";
import { callerOf, router } from "@/server/router";

export const maxDuration = 60;
const TYPES = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav"];
/** Words that are easy to mishear in a gym or a kitchen. */
const WORDS = ["bench press", "squat", "deadlift", "reps", "sets", "kilo", "dal", "roti", "paneer", "dahi", "protein"];

export async function POST(req: Request) {
  // The sample provider would answer with words nobody said.
  if (router().mode === "sample") return refuse("The microphone needs the live coach, which is off here right now.", 503);
  if (Number(req.headers.get("content-length") ?? 0) > 3_000_000) return refuse("That recording is too long.", 413);
  const file = (await req.formData().catch(() => null))?.get("audio");
  if (!(file instanceof File) || file.size === 0) return refuse("No sound arrived.");
  const mime = file.type.split(";")[0]!;
  if (!TYPES.includes(mime) || file.size > 3_000_000) return refuse("That kind of recording is not supported.", 415);
  try {
    const { value, trace } = await router().hear({ bytes: new Uint8Array(await file.arrayBuffer()), mime }, callerOf(req), { words: WORDS });
    if (trace.sample) return refuse("The live coach has just gone off. Please type instead.", 503);
    return Response.json({ text: value.text, language: value.language, sample: trace.sample, trace: [trace] }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return failed(e); }
}
