import { LIMITS } from "./routes.ts";
import type { Limit } from "./types.ts";

const SHARE = 0.8;

/** Places in the queue for each of Sarvam's limits. They belong to the account, so every copy of the server has to share them. */
export interface RateLimits {
  /** Takes a place and says how long to wait before using it. Null, with nothing taken, if that is longer than allowed. */
  take(limit: Limit, maxWaitMs: number): Promise<number | null>;
}

/**
 * One token bucket for each account limit. In any minute a bucket can let through what it holds plus what it refills,
 * so those two together, not the refill alone, are kept at 80% of the documented limit.
 */
export class MemoryLimits implements RateLimits {
  private buckets = new Map<Limit, { tokens: number; at: number }>();
  constructor(private now: () => number = Date.now, private limits: Record<Limit, number> = LIMITS) {}

  size(limit: Limit) {
    const total = this.limits[limit] * SHARE;
    const burst = Math.max(1, Math.round(total / 8));
    return { burst, perMinute: total - burst };
  }

  async take(limit: Limit, maxWaitMs: number): Promise<number | null> {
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
