import "server-only";
import type { z } from "zod";
import { RouterError, whyResting, type LimitReached, type Reason } from "@taal/sarvam-router";

const STATUS: Partial<Record<Reason, number>> = { bad_request: 400, consent_needed: 403, cap_reached: 429, rate_limited: 429, not_available: 501, not_configured: 501 };
const RESTS: Record<LimitReached, string> = {
  visitor: "You've used today's live talk. It starts again tomorrow. Everything else works.",
  day: "Live talking rests until tomorrow. Everything else works.",
  all: "Live talking is resting. Everything else works.",
};

export function failed(e: unknown): Response {
  const resting = whyResting(e);
  if (resting) return Response.json({ error: RESTS[resting], resting }, { status: resting === "visitor" ? 429 : 503 });
  if (e instanceof RouterError) {
    const own = STATUS[e.reason];
    return Response.json({ error: own ? e.message : "Sarvam is not answering right now. Please try again in a minute." }, { status: own ?? 503 });
  }
  console.error(JSON.stringify({ at: "api", error: (e as Error)?.name ?? "unknown" }));
  return Response.json({ error: "Something went wrong on our side." }, { status: 500 });
}
export const refuse = (error: string, status = 400) => Response.json({ error }, { status });
/** True when the page that asks is one of ours. Keeps other sites from spending our credits through a visitor's browser. */
export function ours(req: Request): boolean {
  const from = req.headers.get("origin");
  if (!from) return req.headers.get("sec-fetch-site") !== "cross-site";
  try { return new URL(from).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host); } catch { return false; }
}

/** The body, or null when there is more of it than `most`. Counted as it comes in, because a sender can leave its size out, or lie about it. */
export async function within(req: Request, most: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(req.headers.get("content-length") ?? 0) > most) return null;
  const parts: Uint8Array[] = []; let size = 0;
  if (req.body) for (const from = req.body.getReader(); ; ) {
    const { value, done } = await from.read(); if (done) break;
    if ((size += value.length) > most) { void from.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
  const all = new Uint8Array(size); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}
/** The form in a body, or null when it isn't one. */
export const formOf = (req: Request, body: Uint8Array<ArrayBuffer>) => new Response(body, { headers: { "content-type": req.headers.get("content-type") ?? "" } }).formData().catch(() => null);

/** 25 seconds of sound, 16,000 a second, 16 bits, and a little room. */
const MOST = 900_000;
/** A form with `ask` (JSON) and, when they spoke, `sound` (WAV): one of words or sound, never both. Gives a refusal when it isn't that. */
export async function readTurn<T extends { words?: string }>(req: Request, shape: z.ZodType<T>): Promise<Response | { ask: T; said: { words: string } | { sound: { bytes: Uint8Array; mime: string } } }> {
  const body = await within(req, MOST + 60_000); if (!body) return refuse("That was too long. Say it in under 25 seconds.", 413);
  const form = await formOf(req, body), text = form?.get("ask"), sound = form?.get("sound");
  let read; try { read = shape.safeParse(JSON.parse(typeof text === "string" ? text : "")); } catch { return refuse("Send a form with `ask`."); }
  if (!read.success) return refuse("That request isn't in the right shape.");
  const ask = read.data, spoken = sound instanceof Blob ? sound : null;
  if (Boolean(ask.words) === Boolean(spoken)) return refuse("Send words or sound, one of the two.");
  if (spoken && (spoken.size > MOST || spoken.size < 100)) return refuse("That was too long. Say it in under 25 seconds.", 413);
  return { ask, said: spoken ? { sound: { bytes: new Uint8Array(await spoken.arrayBuffer()), mime: "audio/wav" } } : { words: ask.words! } };
}
/** A turn as lines of JSON, sent as they come. */
export function streamed(events: AsyncGenerator<object>): Response {
  const text = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async pull(out) {
      try { const { value, done } = await events.next(); if (done) out.close(); else out.enqueue(text.encode(`${JSON.stringify(value)}\n`)); }
      catch (e) { console.error(JSON.stringify({ at: "turn", error: (e as Error)?.name ?? "unknown" })); out.close(); }
    },
    cancel() { void events.return(undefined); },
  });
  return new Response(body, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" } });
}
