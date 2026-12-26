export type Reason =
  | "bad_request" | "bad_key" | "resting" | "rate_limited" | "overloaded" | "timeout" | "network" | "server" | "bad_answer" | "cut_off"
  | "cap_reached" | "circuit_open" | "out_of_time" | "cancelled" | "not_real" | "not_configured" | "not_available" | "consent_needed";

/** Which limit was reached: this visitor's, the day's, or the one for good. */
export type LimitReached = "visitor" | "day" | "all";

/** Every failure leaves the router as one of these. The message never repeats what the person said. */
export class RouterError extends Error {
  constructor(readonly reason: Reason, message: string, readonly info: { status?: number; code?: string; retryAfterMs?: number; requestId?: string; limit?: LimitReached } = {}) {
    super(message);
    this.name = "RouterError";
  }
}

/** Says whether live talk has to rest, and which limit made it so. Null for every other failure. */
export function whyResting(e: unknown): LimitReached | null {
  if (!(e instanceof RouterError)) return null;
  if (e.reason === "resting") return e.info.limit ?? "all";
  return e.reason === "cap_reached" ? e.info.limit ?? null : null;
}

/** Worth sending again, after a wait. 400, 401, 402 and 403 are never in here. */
export const canRetry = (e: RouterError) => ["rate_limited", "overloaded", "timeout", "network", "server", "cut_off"].includes(e.reason);

/** The other side is unwell. Being told to slow down is not illness, so it does not count towards the breaker. */
export const isOutage = (e: RouterError) => ["overloaded", "timeout", "network", "server", "bad_answer", "cut_off"].includes(e.reason);

export function fromStatus(status: number, code: string | undefined, retryAfterMs?: number, requestId?: string): RouterError {
  const info = { status, code, retryAfterMs, requestId };
  // A spent seat budget answers 429, but waiting does not refill it.
  if (status === 402 || code === "insufficient_quota_error" || code === "seat_budget_exhausted_error") return new RouterError("resting", "The Sarvam account is out of credits.", { ...info, limit: "all" });
  if (status === 401 || status === 403) return new RouterError("bad_key", "Sarvam refused the key.", info);
  // Sarvam also sends "slow down" as a 503, so the code is read first.
  if (status === 429 || code === "rate_limit_exceeded_error") return new RouterError("rate_limited", "Sarvam asked us to slow down.", info);
  if (status === 503) return new RouterError("overloaded", "Sarvam is overloaded.", info);
  if (status >= 500) return new RouterError("server", "Sarvam had a problem.", info);
  return new RouterError("bad_request", "Sarvam did not accept the request.", info);
}
