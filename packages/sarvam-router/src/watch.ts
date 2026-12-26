import { RouterError } from "./errors.ts";
import type { CallOptions } from "./types.ts";

const cancelled = () => new RouterError("cancelled", "The call was cancelled.");
export const outOfTime = () => new RouterError("out_of_time", "There was no time left for this call.");
/** No timer can be set for longer than this. */
const LONGEST = 2 ** 31 - 1;

/** Waits for `p`, but not past the moment the signal fires. What the signal carries is what gets thrown. */
export async function until<T>(p: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) { p.catch(() => {}); throw signal.reason; }
  let stop = () => {};
  const fired = new Promise<never>((_, no) => { stop = () => no(signal.reason); signal.addEventListener("abort", stop, { once: true }); });
  try { return await Promise.race([p, fired]); } finally { signal.removeEventListener("abort", stop); }
}

/** Ends one attempt for one of three reasons: the caller cancelled, the turn's time is up, or Sarvam is too slow. */
export class Watch {
  private ctrl = new AbortController();
  private timer?: ReturnType<typeof setTimeout>;
  private ends = Infinity;
  private late: RouterError = outOfTime();
  private cancel = () => this.ctrl.abort(cancelled());

  constructor(private now: () => number, private o: CallOptions) {
    if (o.signal?.aborted) this.cancel(); else o.signal?.addEventListener("abort", this.cancel, { once: true });
  }
  get signal() { return this.ctrl.signal; }

  /** The turn's own limit: the first piece has a stricter one than the rest. */
  private turnEnds(first: boolean) { return Math.min(this.o.deadline ?? Infinity, first ? this.o.firstBy ?? Infinity : Infinity); }
  left(first = true) { return this.turnEnds(first) - this.now(); }

  /** Gives the next piece until `at`. If nothing comes, `late` is what went wrong, unless the turn ran out of time first. */
  allow(at: number, late: RouterError, first: boolean) {
    const turn = this.turnEnds(first);
    this.ends = Math.min(at, turn);
    this.late = turn <= at ? outOfTime() : late;
    clearTimeout(this.timer);
    if (this.ends !== Infinity) this.timer = setTimeout(() => this.ctrl.abort(this.late), Math.min(LONGEST, Math.max(0, this.ends - this.now())));
  }
  /** Called when something arrives. A piece that comes too late is as good as none. */
  check() {
    if (!this.signal.aborted && this.now() > this.ends) this.ctrl.abort(this.late);
    if (this.signal.aborted) throw this.signal.reason;
  }
  /** Ends the request if it is still going, and forgets the timers. */
  close() {
    clearTimeout(this.timer);
    this.o.signal?.removeEventListener("abort", this.cancel);
    if (!this.signal.aborted) this.ctrl.abort(cancelled());
  }
}
