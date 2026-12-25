import { LIMITS } from "./routes.ts";
import type { Limit } from "./types.ts";

const SHARE = 0.8;

/**
 * One token bucket for each account limit. In any minute a bucket can let through what it holds plus what it refills,
 * so those two together, not the refill alone, are kept at 80% of the documented limit.
 */
export class Limiter {
  private buckets = new Map<Limit, { tokens: number; at: number }>();
  constructor(private now: () => number = Date.now, private limits: Record<Limit, number> = LIMITS) {}

  size(limit: Limit) {
    const total = this.limits[limit] * SHARE;
    const burst = Math.max(1, Math.round(total / 8));
    return { burst, perMinute: total - burst };
  }

  /** Takes a token and returns how long to wait before using it. Returns null, and takes nothing, if that is longer than allowed. */
  take(limit: Limit, maxWaitMs: number): number | null {
    const { burst, perMinute } = this.size(limit);
    const now = this.now();
    const b = this.buckets.get(limit) ?? { tokens: burst, at: now };
    const tokens = Math.min(burst, b.tokens + ((now - b.at) / 60_000) * perMinute);
    const wait = tokens >= 1 ? 0 : ((1 - tokens) / perMinute) * 60_000;
    if (wait > maxWaitMs) { this.buckets.set(limit, { tokens, at: now }); return null; }
    this.buckets.set(limit, { tokens: tokens - 1, at: now });
    return Math.ceil(wait);
  }
}
