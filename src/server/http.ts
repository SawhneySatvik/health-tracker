import "server-only";
import { RouterError, type Reason } from "@resha/sarvam-router";

const STATUS: Partial<Record<Reason, number>> = { bad_request: 400, consent_needed: 403, cap_reached: 429, rate_limited: 429, not_available: 501, not_configured: 501 };

export function failed(e: unknown): Response {
  if (e instanceof RouterError) {
    const own = STATUS[e.reason];
    return Response.json({ error: own ? e.message : "Sarvam is not answering right now. Please try again in a minute." }, { status: own ?? 503 });
  }
  console.error(JSON.stringify({ at: "api", error: (e as Error)?.name ?? "unknown" }));
  return Response.json({ error: "Something went wrong on our side." }, { status: 500 });
}
export const refuse = (error: string, status = 400) => Response.json({ error }, { status });
