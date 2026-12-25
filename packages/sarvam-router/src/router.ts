import { Breaker } from "./breaker.ts";
import { Cache } from "./cache.ts";
import { canRetry, isOutage, RouterError } from "./errors.ts";
import { fakeSarvam } from "./fake.ts";
import { API, send, type Answer, type Call, type Fetch } from "./http.ts";
import { Ledger } from "./ledger.ts";
import { Limiter } from "./limiter.ts";
import { ROUTES } from "./routes.ts";
import type { Caller, Product, Result, Step, Task, Trace } from "./types.ts";

export interface Options {
  apiKey?: string;
  mode?: "live" | "sample";
  ledger?: Ledger;
  fetch?: Fetch;
  log?: (line: LogLine) => void;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

/** All that is ever logged about a call. There is no field for what the person said. */
export type LogLine = Pick<Trace, "task" | "product" | "model" | "ms" | "credits" | "cached" | "fallback" | "sample" | "requestId"> & { ok: boolean; tries: number; reason?: string; status?: number };

/** Sends one request. `path` is on api.sarvam.ai; `url` is for the products that live elsewhere. */
export type Http = (call: Omit<Call, "signal" | "url"> & { path?: string; url?: string }) => Promise<Answer>;

/** What a task has to know about its endpoint. */
export interface Job<T> {
  /** What it will cost at most, near enough. */
  estimate: (step: Step) => number;
  /** Goes into the cache key as a hash. */
  input: unknown;
  run: (step: Step, http: Http) => Promise<{ value: T; credits: number; requestId?: string }>;
}

/** The longest anyone waits for a place in the queue, or for one retry. After that the next step gets its turn. */
const MAX_WAIT = 8_000;

export class Core {
  readonly ledger: Ledger;
  readonly limiter: Limiter;
  readonly breaker: Breaker;
  readonly last = new Map<Task, LogLine & { at: string }>();
  private cache: Cache;
  private live: Fetch;
  private now: () => number;
  private sleep: (ms: number) => Promise<void>;
  private outOfCredits = false;

  constructor(private o: Options = {}) {
    this.now = o.now ?? Date.now;
    this.sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.live = o.fetch ?? ((url, init) => fetch(url, init));
    this.ledger = o.ledger ?? new Ledger();
    this.limiter = new Limiter(this.now);
    this.breaker = new Breaker(this.now);
    this.cache = new Cache(this.now);
  }

  get mode(): "live" | "sample" { return this.o.mode === "sample" || !this.o.apiKey || this.outOfCredits ? "sample" : "live"; }

  async run<T>(task: Task, caller: Caller, job: Job<T>): Promise<Result<T>> {
    const route = ROUTES[task];
    if (this.mode === "sample") return this.sample(task, job);

    const key = route.cacheSeconds ? Cache.key(task, job.input) : "";
    const hit = key ? this.cache.get<{ value: T; trace: Trace }>(key) : undefined;
    if (hit) return { value: hit.value, trace: this.note({ ...hit.trace, ms: 0, credits: 0, cached: true }, true, 0) };

    let lastError = new RouterError("circuit_open", "This part of Sarvam is resting after repeated failures.");
    for (const [i, step] of route.steps.entries()) {
      if (!this.breaker.allows(step.product)) continue;
      const base = { task, product: step.product, model: step.model, cached: false, fallback: i > 0, sample: false };
      const started = this.now();
      let tries = 0;
      while (tries < route.attempts) {
        tries++;
        let settle: ((n: number) => void) | undefined;
        try {
          const estimate = job.estimate(step);
          if (estimate > route.maxCredits) throw new RouterError("cap_reached", "That request is too large.");
          const wait = this.limiter.take(step.limit, MAX_WAIT);
          if (wait === null) throw new RouterError("rate_limited", "Too many people are using this at once.");
          settle = this.ledger.reserve(caller, estimate);
          if (wait) await this.sleep(wait);
          const signal = AbortSignal.timeout(step.timeoutMs);
          const out = await job.run(step, ({ path, url, ...call }) =>
            send(this.live, { ...call, url: url ?? API + path, headers: { "api-subscription-key": this.o.apiKey!, ...call.headers }, signal }));
          settle(out.credits);
          this.breaker.success(step.product);
          const trace: Trace = { ...base, ms: this.now() - started, credits: out.credits, requestId: out.requestId };
          if (key) this.cache.set(key, { value: out.value, trace }, route.cacheSeconds);
          return { value: out.value, trace: this.note(trace, true, tries) };
        } catch (e) {
          if (!(e instanceof RouterError)) { settle?.(0); this.breaker.unsure(step.product); throw e; }
          lastError = e;
          // After a timeout or a broken answer the work may have been done and billed, so the money stays set aside.
          const maybeBilled = e.reason === "timeout" || e.reason === "bad_answer" || e.reason === "network";
          if (!maybeBilled) settle?.(0);
          if (isOutage(e)) this.breaker.failure(step.product); else this.breaker.unsure(step.product);
          this.note({ ...base, ms: this.now() - started, credits: 0, requestId: e.info.requestId }, false, tries, e);

          if (e.reason === "out_of_credits") { this.outOfCredits = true; return this.sample(task, job); }
          // Nobody gets a second phone call because the first answer was slow.
          if (!route.repeatable && maybeBilled) throw e;
          if (!canRetry(e) && e.reason !== "bad_answer") throw e;
          if (tries >= route.attempts || e.reason === "bad_answer" || this.breaker.state(step.product) === "open") break;
          const pause = e.info.retryAfterMs ?? Math.min(MAX_WAIT, 400 * 2 ** tries) * (this.o.random ?? Math.random)();
          if (pause > MAX_WAIT) break;
          await this.sleep(pause);
        }
      }
    }
    throw lastError;
  }

  /** The same path through the same code, answered by the fake provider. Always marked as a sample, and never cached or charged. */
  private async sample<T>(task: Task, job: Job<T>): Promise<Result<T>> {
    const step = ROUTES[task].steps[0];
    const started = this.now();
    const out = await job.run(step, ({ path, url, ...call }) => send(fakeSarvam, { ...call, url: url ?? API + path, signal: AbortSignal.timeout(5_000) }));
    return { value: out.value, trace: this.note({ task, product: step.product, model: step.model, ms: this.now() - started, credits: 0, cached: false, fallback: false, sample: true }, true, 1) };
  }

  private note(trace: Trace, ok: boolean, tries: number, e?: RouterError): Trace {
    const line: LogLine = {
      task: trace.task, product: trace.product, model: trace.model, ms: trace.ms, credits: trace.credits, cached: trace.cached,
      fallback: trace.fallback, sample: trace.sample, requestId: trace.requestId, ok, tries, reason: e?.reason, status: e?.info.status,
    };
    this.last.set(trace.task, { ...line, at: new Date(this.now()).toISOString() });
    this.o.log?.(line);
    return trace;
  }

  status() {
    const products = new Map<Product, { name: Product; tasks: Task[]; model: string; state: "ready" | "untested" | "open" | "unavailable"; lastCall?: string; ms?: number; credits?: number; note?: string }>();
    for (const [task, route] of Object.entries(ROUTES) as [Task, (typeof ROUTES)[Task]][]) {
      const step = route.steps[0];
      const row = products.get(step.product) ?? { name: step.product, tasks: [], model: step.model, state: "untested" as const };
      row.tasks.push(task);
      const l = this.last.get(task);
      if (l && !l.sample && (!row.lastCall || l.at > row.lastCall)) Object.assign(row, { lastCall: l.at, ms: l.ms, credits: l.credits, state: l.ok ? "ready" : row.state });
      if (this.breaker.state(step.product) === "open") row.state = "open";
      products.set(step.product, row);
    }
    Object.assign(products.get("Cowork")!, { state: "unavailable", model: "none", note: "No public API found." });
    return { mode: this.mode, products: [...products.values()], ledger: { spent: Math.round(this.ledger.spent * 1000) / 1000, cap: this.ledger.caps.total } };
  }
}
