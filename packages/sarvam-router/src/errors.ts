export type Reason =
  | "bad_request" | "bad_key" | "out_of_credits" | "rate_limited" | "overloaded" | "timeout" | "network"
  | "server" | "bad_answer" | "cap_reached" | "circuit_open" | "not_configured" | "not_available" | "consent_needed";

/** Every failure leaves the router as one of these. The message never repeats what the person said. */
export class RouterError extends Error {
  constructor(readonly reason: Reason, message: string, readonly info: { status?: number; code?: string; retryAfterMs?: number; requestId?: string } = {}) {
    super(message);
    this.name = "RouterError";
  }
}

/** Worth sending again, after a wait. 400, 401, 402 and 403 are never in here. */
export const canRetry = (e: RouterError) => ["rate_limited", "overloaded", "timeout", "network", "server"].includes(e.reason);

/** The other side is unwell. Being told to slow down is not illness, so it does not count towards the breaker. */
export const isOutage = (e: RouterError) => ["overloaded", "timeout", "network", "server", "bad_answer"].includes(e.reason);

export function fromStatus(status: number, code: string | undefined, retryAfterMs?: number, requestId?: string): RouterError {
  const info = { status, code, retryAfterMs, requestId };
  if (status === 402) return new RouterError("out_of_credits", "The Sarvam account is out of credits.", info);
  if (status === 401 || status === 403) return new RouterError("bad_key", "Sarvam refused the key.", info);
  // A spent seat budget answers 429 too, but waiting does not refill it.
  if (status === 429 && code === "seat_budget_exhausted_error") return new RouterError("out_of_credits", "This seat's budget is spent.", info);
  if (status === 429) return new RouterError("rate_limited", "Sarvam asked us to slow down.", info);
  if (status === 503) return new RouterError("overloaded", "Sarvam is overloaded.", info);
  if (status >= 500) return new RouterError("server", "Sarvam had a problem.", info);
  return new RouterError("bad_request", "Sarvam did not accept the request.", info);
}
