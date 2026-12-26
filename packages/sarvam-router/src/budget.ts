import { randomUUID } from "node:crypto";
import { closeSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { RouterError, type LimitReached } from "./errors.ts";
import type { Caller, Purse } from "./types.ts";

/** Credits, and seconds of talk: sound heard plus sound spoken. */
export interface Cost { credits: number; seconds: number }

export interface Caps {
  /** Credits for good, over both purses. */
  total: number;
  /** Credits a day for each purse. */
  perDay: Record<Purse, number>;
  /** Credits a day for one visitor. Public purse only. */
  perVisitor: number;
  /** Seconds of talk a day for one visitor. Public purse only. */
  talk: { guest: number; signedIn: number };
}
export const CAPS: Caps = { total: 800, perDay: { public: 60, building: 150 }, perVisitor: 10, talk: { guest: 10 * 60, signedIn: 25 * 60 } };

/** What was set aside for one call. Plain data, so that any copy of the server could settle it. */
export interface Hold extends Cost { id: string; purse: Purse; visitor: string; day: string }

export interface Spent { total: number; today: Record<Purse, number>; mine: Cost }

/**
 * Money and talk time are set aside before a call and corrected after it.
 * A database version has to check the caps and add the hold in one step, or calls at the same moment slip past together.
 */
export interface Budget {
  readonly caps: Caps;
  /** Sets the most a call may use aside, or throws `cap_reached` and says which limit it was. */
  reserve(caller: Caller, atMost: Cost): Promise<Hold>;
  /** Puts what was really used in place of the hold. A second time does nothing. */
  settle(hold: Hold, real: Cost): Promise<void>;
  refund(hold: Hold): Promise<void>;
  spent(visitor?: string): Promise<Spent>;
}

interface Book { total: number; day: string; today: Record<Purse, number>; visitors: Record<string, Cost> }

const NONE: Cost = { credits: 0, seconds: 0 };
const sound = (c: Cost) => [c.credits, c.seconds].every((n) => Number.isFinite(n) && n >= 0);
const full = (limit: LimitReached, message: string) => new RouterError("cap_reached", message, { limit });

/** One server, counting in memory. */
export class MemoryBudget implements Budget {
  protected book: Book = { total: 0, day: "", today: { public: 0, building: 0 }, visitors: {} };
  private open = new Set<string>();
  constructor(readonly caps: Caps = CAPS, private now: () => Date = () => new Date()) {}
  protected load() {}
  protected save() {}
  /** Reading the book, changing it and writing it again happen as one step. In memory they already do. */
  protected alone<T>(change: () => T): T { return change(); }

  private begin() {
    this.load();
    // Days end at midnight in India.
    const day = new Date(this.now().getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
    if (day !== this.book.day) Object.assign(this.book, { day, today: { public: 0, building: 0 }, visitors: {} });
    return this.book;
  }

  async reserve({ visitor, purse = "public", signedIn }: Caller, { credits, seconds }: Cost): Promise<Hold> {
    // Nothing is larger than NaN, so a broken number would pass every cap below.
    if (!sound({ credits, seconds })) throw new RouterError("bad_request", "The cost of that call could not be worked out.");
    return this.alone(() => {
      const b = this.begin(), mine = b.visitors[visitor] ?? NONE;
      if (b.total + credits > this.caps.total) throw full("all", "The credit limit for this project is reached.");
      if (b.today[purse] + credits > this.caps.perDay[purse]) throw full("day", "Today's credit limit is reached.");
      if (purse === "public") {
        if (mine.credits + credits > this.caps.perVisitor) throw full("visitor", "You have used today's share of live calls.");
        if (seconds > 0 && mine.seconds + seconds > (signedIn ? this.caps.talk.signedIn : this.caps.talk.guest)) throw full("visitor", "You have used today's minutes of live talk.");
      }
      const hold: Hold = { id: randomUUID(), purse, visitor, day: b.day, credits, seconds };
      this.open.add(hold.id);
      this.add(hold, { credits, seconds });
      return hold;
    });
  }

  async settle(hold: Hold, real: Cost) {
    // A number we can't trust leaves the hold as it is: too much counted, never too little.
    if (!sound(real) || !this.open.delete(hold.id)) return;
    this.alone(() => { this.begin(); this.add(hold, { credits: real.credits - hold.credits, seconds: real.seconds - hold.seconds }); });
  }
  refund(hold: Hold) { return this.settle(hold, NONE); }

  private add(hold: Hold, { credits, seconds }: Cost) {
    const b = this.book;
    b.total += credits;
    if (b.day === hold.day) {
      const mine = b.visitors[hold.visitor] ?? NONE;
      b.today[hold.purse] += credits;
      b.visitors[hold.visitor] = { credits: mine.credits + credits, seconds: mine.seconds + seconds };
    }
    this.save();
  }

  async spent(visitor?: string): Promise<Spent> {
    const b = this.begin();
    return { total: b.total, today: { ...b.today }, mine: { ...((visitor && b.visitors[visitor]) || NONE) } };
  }
}

/** The same book in a file, so that a restart forgets nothing. It is read again before every change, since a script may be spending too. */
export class FileBudget extends MemoryBudget {
  constructor(private path: string, caps?: Caps, now?: () => Date) {
    super(caps, now);
    this.load();
  }
  protected override load() {
    let text: string;
    try { text = readFileSync(this.path, "utf8"); } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return; throw e; }
    const b = JSON.parse(text) as Omit<Book, "today" | "visitors"> & { today: number | Book["today"]; visitors: Record<string, number | Cost> };
    // A damaged file stops the app here. Starting again from zero would lift the cap.
    if (typeof b.total !== "number") throw new Error(`${this.path} is damaged. Repair it by hand: it holds what has been spent.`);
    this.book = {
      total: b.total, day: b.day,
      // The older book had one number a day and one for each visitor, all of it spent while building.
      today: typeof b.today === "number" ? { public: 0, building: b.today } : b.today,
      visitors: Object.fromEntries(Object.entries(b.visitors).map(([id, v]) => [id, typeof v === "number" ? { credits: v, seconds: 0 } : v])),
    };
  }
  protected override save() {
    mkdirSync(dirname(this.path), { recursive: true });
    const draft = `${this.path}.${process.pid}.tmp`;
    writeFileSync(draft, JSON.stringify(this.book));
    renameSync(draft, this.path);
  }
  /** Only one program at a time may change the book. A lock older than two seconds was left behind by one that stopped. */
  protected override alone<T>(change: () => T): T {
    const lock = `${this.path}.lock`; mkdirSync(dirname(this.path), { recursive: true });
    for (;;) {
      try { closeSync(openSync(lock, "wx")); break; } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
        try { if (Date.now() - statSync(lock).mtimeMs > 2_000) rmSync(lock, { force: true }); } catch { /* it was just let go */ }
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
      }
    }
    try { return change(); } finally { rmSync(lock, { force: true }); }
  }
}

/** Reads the caps from settings. A value that isn't a plain number stops the app: running with no limit would be worse. */
export function capsFrom(env: Record<string, string | undefined>): Caps {
  const read = (name: string, usual: number) => {
    const text = env[name]?.trim();
    if (!text) return usual;
    const n = Number(text);
    if (!Number.isFinite(n) || n < 0) throw new Error(`${name} has to be a number, 0 or more.`);
    return n;
  };
  return {
    total: read("TAAL_CREDITS_TOTAL", CAPS.total),
    perDay: { public: read("TAAL_CREDITS_PUBLIC_DAY", CAPS.perDay.public), building: read("TAAL_CREDITS_BUILDING_DAY", CAPS.perDay.building) },
    perVisitor: read("TAAL_CREDITS_VISITOR", CAPS.perVisitor),
    talk: { guest: read("TAAL_TALK_GUEST_MINUTES", CAPS.talk.guest / 60) * 60, signedIn: read("TAAL_TALK_SIGNED_IN_MINUTES", CAPS.talk.signedIn / 60) * 60 },
  };
}
