import { Breaker } from "./breaker.ts";
import { MemoryBudget, type Budget, type Cost, type Hold } from "./budget.ts";
import { Cache } from "./cache.ts";
import { canRetry, isOutage, RouterError } from "./errors.ts";
import { API, send, type Answer, type Call, type Fetch } from "./http.ts";
import { MemoryLimits, type RateLimits } from "./limiter.ts";
import { Pipe } from "./pipe.ts";
import { ROUTES } from "./routes.ts";
import { standIn, type Script } from "./standin.ts";
import type { Caller, CallOptions, Product, Result, Route, Step, Task, Trace } from "./types.ts";
import { outOfTime, until, Watch } from "./watch.ts";

/** `live` calls Sarvam. `sample` asks the stand-in, for building only. `resting` refuses every call. */
export type Mode = "live" | "sample" | "resting";

export interface Options {
  apiKey?: string;
  /** Live unless told otherwise. Without a key, live calls fail: they never turn into samples. */
  mode?: Mode;
  budget?: Budget;
  limits?: RateLimits;
  /** In place of the network, for tests. */
  fetch?: Fetch;
  /** What the stand-in does in sample mode. */
  standIn?: Script;
  /** For tests only. Without it, a danger check answered by the stand-in counts as no answer. */
  allowFakeSafety?: boolean;
  log?: (line: LogLine) => void;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

/** All that is ever logged about a call. There is no field for what the person said. `held`: more was counted than we know was used. */
export type LogLine = Pick<Trace, "task" | "product" | "model" | "ms" | "firstMs" | "credits" | "cached" | "fallback" | "sample" | "requestId"> & { ok: boolean; tries: number; held?: boolean; reason?: string; status?: number };

/** Sends one request. `path` is on api.sarvam.ai; `url` is for the products that live elsewhere. */
export type Http = (call: Omit<Call, "signal" | "url"> & { path?: string; url?: string }) => Promise<Answer>;

/** Starts at the most a call can use. The task lowers it as it learns what was really used. */
export interface Bill extends Cost { requestId?: string }

/** What a task has to know about its endpoint. */
export interface Job<T> {
  /** Goes into the cache key as a hash. */
  input?: unknown;
  /** The most it will cost, near enough. */
  credits: (step: Step) => number;
  /** The most talk it will use, in seconds. */
  seconds?: number;
  /** For something that goes on after the answer. Takes over what was set aside: whoever asked puts the real cost in its place later. */
  keep?: (hold: Hold) => void;
  /** For a step that can't do this one. */
  skip?: (step: Step) => boolean;
  /** Hands over each piece as it arrives. A plain answer is one piece. */
  run: (step: Step, http: Http, bill: Bill, give: (piece: T) => void) => Promise<void>;
}

/** The longest anyone waits for a place in the queue, or for one retry. After that the next step gets its turn. */
const MAX_WAIT = 8_000;
/** The longest silence inside a stream that has begun. */
const GAP = 3_000;
/** The longest an answer waits for its cost to be written down. The writing goes on after that. */
const SETTLE = 500;
/** How long live talk rests after Sarvam says the credits are gone. Then one call is let through to see. */
const REST = 10 * 60_000;

const goneQuiet = () => new RouterError("cut_off", "The answer stopped part way.");
const tooSlow = () => new RouterError("timeout", "Sarvam took too long.");
const resting = () => new RouterError("resting", "Live talk is resting.", { limit: "all" });

export class Core {
  readonly budget: Budget;
  private limits: RateLimits;
  private breaker: Breaker;
  private last = new Map<Task, LogLine & { at: string }>();
  private cache: Cache;
  private fetch: Fetch;
  private now: () => number;
  private sleep: (ms: number) => Promise<void>;
  private restUntil = 0;

  constructor(private o: Options = {}) {
    this.now = o.now ?? Date.now;
    this.sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.fetch = o.mode === "sample" ? standIn(o.standIn) : o.fetch ?? ((url, init) => fetch(url, init));
    this.budget = o.budget ?? new MemoryBudget();
    this.limits = o.limits ?? new MemoryLimits(this.now);
    this.breaker = new Breaker(this.now);
    this.cache = new Cache(this.now);
  }

  get mode(): Mode { return this.o.mode === "sample" ? "sample" : this.o.mode === "resting" || this.now() < this.restUntil ? "resting" : "live"; }

  /** One question, one answer. */
  async run<T>(task: Task, caller: Caller, job: Job<T>, o: CallOptions = {}): Promise<Result<T>> {
    const keep = this.o.mode === "sample" ? 0 : ROUTES[task].cacheSeconds;
    const key = keep ? Cache.key(task, job.input) : "";
    const hit = key ? this.cache.get<Result<T>>(key) : undefined;
    if (hit) return { value: hit.value, trace: this.note({ ...hit.trace, ms: 0, credits: 0, cached: true }, { ok: true, tries: 0 }) };
    let value!: T;
    const trace = await this.go(task, caller, job, o, (v) => { value = v; });
    if (key) this.cache.set(key, { value, trace }, keep);
    return { value, trace };
  }

  /** Starts at once, whether or not anyone is reading yet. Leaving the loop, or the signal, stops the request and settles the money. */
  stream<T, E>(task: Task, caller: Caller, job: Job<T>, o: CallOptions, end: (trace: Trace) => E): AsyncIterableIterator<T | E, undefined> {
    const stop = new AbortController(), pipe = new Pipe<T | E>();
    const signal = o.signal ? AbortSignal.any([o.signal, stop.signal]) : stop.signal;
    const done = this.go(task, caller, job, { ...o, signal }, (piece) => pipe.put(piece)).then((trace) => { pipe.put(end(trace)); pipe.end(); }, (e) => pipe.end(e));
    const self: AsyncIterableIterator<T | E, undefined> = {
      [Symbol.asyncIterator]: () => self,
      next: () => pipe.next(),
      return: async () => { stop.abort(); await done; return { done: true, value: undefined }; },
    };
    return self;
  }

  /** The one path every call takes: time, limits, money, tries, fallbacks. */
  private async go<T>(task: Task, caller: Caller, job: Job<T>, o: CallOptions, give: (piece: T) => void): Promise<Trace> {
    if (this.mode === "resting") throw resting();
    if (this.mode === "live" && !this.o.apiKey) throw new RouterError("not_configured", "There is no key for Sarvam.");
    const route = ROUTES[task], started = this.now();
    let last = new RouterError("circuit_open", "This part of Sarvam is resting after repeated failures.");
    for (const [i, step] of route.steps.entries()) {
      if (job.skip?.(step)) continue;
      for (let tries = 1; tries <= route.attempts; tries++) {
        const watch = new Watch(this.now, o);
        let pieces = 0, through = false, firstMs: number | undefined;
        const trace = (credits: number, sample: boolean, requestId?: string): Trace => ({ task, product: step.product, model: step.model, ms: this.now() - started, ...(firstMs === undefined ? {} : { firstMs }), credits, cached: false, fallback: i > 0, sample, requestId });
        try {
          watch.check();
          if (watch.left() < step.usualMs) { last = outOfTime(); break; }
          if (!(through = this.breaker.allows(step.product))) break;
          const { bill, sample, held } = await this.attempt(route, step, caller, job, watch, (piece) => {
            if (!pieces++ && step.firstMs) firstMs = this.now() - started;
            give(piece);
          });
          this.breaker.success(step.product);
          return this.note(trace(this.o.mode === "sample" ? 0 : bill.credits, sample, bill.requestId), { ok: true, tries, held });
        } catch (error) {
          const { e, sent, waited, held } = error instanceof Failed ? error : { e: error as RouterError, sent: false, waited: 0, held: false };
          // Running out of time is Sarvam's doing only if it had a fair chance to answer.
          const ill = isOutage(e) || (e.reason === "out_of_time" && waited >= 3 * step.usualMs);
          if (ill && sent) this.breaker.failure(step.product); else if (through) this.breaker.unsure(step.product);
          this.note(trace(0, this.o.mode === "sample", e.info.requestId), { ok: false, tries, held }, e);
          if (e.reason === "resting" && (e.info.status || e.info.code)) this.restUntil = this.now() + REST;
          // Once a piece is out, another try would say it twice. And nobody gets a second phone call because the first answer was slow.
          const again = !pieces && (canRetry(e) || e.reason === "bad_answer") && (route.repeatable || !sent || e.info.status !== undefined);
          if (!again) throw e;
          last = e;
          // Our own queue is full, or the answer made no sense: the same step won't do better.
          if (!sent || e.reason === "bad_answer" || tries >= route.attempts || this.breaker.state(step.product) === "open") break;
          const pause = e.info.retryAfterMs ?? Math.min(MAX_WAIT, 400 * 2 ** tries) * (this.o.random ?? Math.random)();
          if (pause > MAX_WAIT) break;
          if (watch.left() < pause + step.usualMs) { last = outOfTime(); break; }
          await this.wait(pause, o);
        } finally { watch.close(); }
      }
    }
    throw last;
  }

  /** One request on one step, with its place in the queue and its money. */
  private async attempt<T>(route: Route, step: Step, caller: Caller, job: Job<T>, watch: Watch, give: (piece: T) => void): Promise<{ bill: Bill; sample: boolean; held: boolean }> {
    let sample = this.o.mode === "sample", hold: Hold | undefined, sentAt: number | undefined;
    const bill: Bill = { credits: job.credits(step), seconds: job.seconds ?? 0 };
    try {
      if (bill.credits > route.maxCredits) throw new RouterError("cap_reached", "That request is too large.");
      if (!sample) {
        watch.allow(Infinity, tooSlow(), true);
        const wait = await this.counted(this.limits.take(step.limit, Math.min(MAX_WAIT, watch.left() - step.usualMs)), watch);
        if (wait === null) throw new RouterError("rate_limited", "Too many people are using this at once.");
        const asked = this.budget.reserve(caller, { credits: bill.credits, seconds: bill.seconds });
        // If we stop waiting for the answer, whatever was set aside goes back when it comes.
        hold = await this.counted(asked, watch).catch((e) => { asked.then((h) => this.budget.refund(h)).catch(() => {}); throw e; });
        if (wait) await until(this.sleep(wait), watch.signal);
      }
      const began = this.now(), ends = began + step.timeoutMs;
      watch.allow(Math.min(ends, began + (step.firstMs ?? Infinity)), tooSlow(), true);
      watch.check();
      const http: Http = async ({ path, url, ...call }) => {
        sentAt ??= this.now();
        const a = await send(this.fetch, { ...call, url: url ?? API + path, headers: { ...(this.o.apiKey ? { "api-subscription-key": this.o.apiKey } : {}), ...call.headers }, signal: watch.signal });
        if (a.standIn) sample = true;
        if (a.requestId) bill.requestId = a.requestId;
        return a;
      };
      await job.run(step, http, bill, (piece) => {
        watch.check();
        give(piece);
        watch.allow(Math.min(ends, this.now() + GAP), goneQuiet(), false);
      });
      if (hold && job.keep) { job.keep(hold); return { bill, sample, held: true }; }
      return { bill, sample, held: await this.settle(hold, bill) };
    } catch (error) {
      const e = error instanceof RouterError ? error : new RouterError("bad_answer", `Sarvam's answer had an unexpected shape (${(error as Error)?.name}).`, { requestId: bill.requestId });
      // Nothing was sent, or Sarvam said no: nothing was billed. In every other case it may have been.
      const free = sentAt === undefined || e.info.status !== undefined;
      const kept = await this.settle(hold, free ? { credits: 0, seconds: 0 } : bill);
      throw new Failed(e, sentAt !== undefined, sentAt === undefined ? 0 : this.now() - sentAt, kept || (!!hold && !free));
    }
  }

  /** If the counts can't be read, nothing is sent. A call nobody counts could empty the account. */
  private async counted<R>(p: Promise<R>, watch: Watch): Promise<R> {
    try { return await until(p, watch.signal); }
    catch (e) { throw e instanceof RouterError ? e : resting(); }
  }
  /** Returns true if the money was still set aside when we stopped waiting. An answer that is ready is never lost, or late, because of it. */
  private async settle(hold: Hold | undefined, real: Cost): Promise<boolean> {
    if (!hold) return false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const slow = new Promise<true>((r) => { timer = setTimeout(() => r(true), SETTLE); });
    try { return await Promise.race([this.budget.settle(hold, { credits: real.credits, seconds: real.seconds }).then(() => false), slow]); }
    catch { return true; } finally { clearTimeout(timer); }
  }
  private async wait(ms: number, o: CallOptions) {
    const watch = new Watch(this.now, o);
    try { await until(this.sleep(ms), watch.signal); } finally { watch.close(); }
  }

  private note(trace: Trace, how: { ok: boolean; tries: number; held?: boolean }, e?: RouterError): Trace {
    const line: LogLine = {
      task: trace.task, product: trace.product, model: trace.model, ms: trace.ms, firstMs: trace.firstMs, credits: trace.credits, cached: trace.cached,
      fallback: trace.fallback, sample: trace.sample, requestId: trace.requestId, ...how, reason: e?.reason, status: e?.info.status,
    };
    this.last.set(trace.task, { ...line, at: new Date(this.now()).toISOString() });
    this.o.log?.(line);
    return trace;
  }

  async status() {
    const products = new Map<Product, { name: Product; tasks: Task[]; model: string; state: "ready" | "untested" | "open" | "unavailable"; lastCall?: string; ms?: number; credits?: number; note?: string }>();
    for (const [task, route] of Object.entries(ROUTES) as [Task, Route][]) {
      const step = route.steps[0];
      const row = products.get(step.product) ?? { name: step.product, tasks: [], model: step.model, state: "untested" as const };
      row.tasks.push(task);
      const l = this.last.get(task);
      if (l && !l.sample && (!row.lastCall || l.at > row.lastCall)) Object.assign(row, { lastCall: l.at, ms: l.ms, credits: l.credits, state: l.ok ? "ready" : row.state });
      if (this.breaker.state(step.product) === "open") row.state = "open";
      products.set(step.product, row);
    }
    Object.assign(products.get("Cowork")!, { state: "unavailable", model: "none", note: "No public API found." });
    const { total, today } = await this.budget.spent();
    return { mode: this.mode, products: [...products.values()], spent: { total, today, caps: this.budget.caps } };
  }
}

/** A failed attempt, with what the next decision needs to know about it. Never leaves this file. */
class Failed {
  constructor(readonly e: RouterError, readonly sent: boolean, readonly waited: number, readonly held: boolean) {}
}
