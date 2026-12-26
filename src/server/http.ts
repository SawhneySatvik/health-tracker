import "server-only";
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
