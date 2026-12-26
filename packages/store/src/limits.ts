/**
 * The limits on calls, kept in the database so that every copy of the server shares them. For the server only.
 * Fits the router's `Budget` and `RateLimits`, without knowing the router, an address or a key: the server passes in how to ask.
 */
type Purse = "public" | "building";
interface Cost { credits: number; seconds: number }
export interface Caps { total: number; perDay: Record<Purse, number>; perVisitor: number; talk: { guest: number; signedIn: number } }
interface Caller { visitor: string; signedIn?: boolean; purse?: Purse }
interface Hold extends Cost { id: string; purse: Purse; visitor: string; day: string }
interface Spent { total: number; today: Record<Purse, number>; mine: Cost }
export type LimitReached = "visitor" | "day" | "all";

/** Runs one of the database's functions, as our server's own role, and gives back its answer. Throws if it can't. */
export type Ask = (name: string, args: Record<string, unknown>) => Promise<unknown>;

export function sharedLimits(o: {
  ask: Ask; caps: Caps;
  /** The error to throw when a limit is reached. In the app: the router's own `cap_reached`. */
  refuse: (limit: LimitReached) => Error;
  /** How big each bucket is. In the app: the router's `MemoryLimits.size`. */
  bucket: (limit: string) => { burst: number; perMinute: number };
}) {
  const settle = async (hold: Hold, real: Cost) => { await o.ask("settle_call", { hold: hold.id, credits: real.credits, seconds: real.seconds }); };
  return {
    caps: o.caps,
    async reserve({ visitor, purse = "public", signedIn = false }: Caller, { credits, seconds }: Cost): Promise<Hold> {
      const answer = await o.ask("reserve_call", { visitor, purse, signed_in: signedIn, credits, seconds, caps: o.caps }) as { ok: true; hold: Hold } | { ok: false; limit: LimitReached };
      if (!answer.ok) throw o.refuse(answer.limit);
      return answer.hold;
    },
    settle,
    refund: (hold: Hold) => settle(hold, { credits: 0, seconds: 0 }),
    spent: async (visitor?: string) => await o.ask("spent_on_calls", { visitor: visitor ?? null }) as Spent,
    async take(limit: string, maxWaitMs: number): Promise<number | null> {
      const { burst, perMinute } = o.bucket(limit);
      return await o.ask("take_place", { name: limit, max_wait_ms: maxWaitMs, burst, per_minute: perMinute }) as number | null;
    },
  };
}
