import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { RouterError } from "./errors.ts";
import type { Caller } from "./types.ts";

export interface Caps { total: number; perDay: number; perVisitor: number }
export const CAPS: Caps = { total: 800, perDay: 200, perVisitor: 10 };

interface Book { total: number; day: string; today: number; visitors: Record<string, number> }

/** Counts credits. Money is set aside before a call and corrected after it, so calls at the same moment cannot slip past a cap together. */
export class Ledger {
  protected book: Book = { total: 0, day: "", today: 0, visitors: {} };
  constructor(readonly caps: Caps = CAPS, private now: () => Date = () => new Date()) {}
  protected save() {}

  private turnDay() {
    // Days end at midnight in India.
    const day = new Date(this.now().getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
    if (day !== this.book.day) Object.assign(this.book, { day, today: 0, visitors: {} });
  }

  /** Sets the money aside, or refuses. Give the returned function the real cost once it is known, or 0 if nothing was billed. */
  reserve({ visitor, owner }: Caller, credits: number): (actual: number) => void {
    this.turnDay();
    const b = this.book, mine = b.visitors[visitor] ?? 0;
    if (b.total + credits > this.caps.total) throw new RouterError("cap_reached", "The credit limit for this project is reached.");
    if (b.today + credits > this.caps.perDay) throw new RouterError("cap_reached", "Today's credit limit is reached.");
    if (!owner && mine + credits > this.caps.perVisitor) throw new RouterError("cap_reached", "You have used today's share of live calls.");
    const add = (n: number) => { b.total += n; b.today += n; b.visitors[visitor] = (b.visitors[visitor] ?? 0) + n; this.save(); };
    add(credits);
    const day = b.day;
    let open = true;
    return (actual) => {
      if (!open) return;
      open = false;
      if (b.day === day) add(actual - credits);
      else { b.total += actual - credits; this.save(); }
    };
  }

  get spent() { return Math.max(0, this.book.total); }
}

/** The same book, kept in a file, so that a restart does not forget what was spent. One process only. */
export class FileLedger extends Ledger {
  constructor(private path: string, caps?: Caps, now?: () => Date) {
    super(caps, now);
    let text: string | undefined;
    try { text = readFileSync(path, "utf8"); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
    // A damaged file stops the app here. Starting again from zero would lift the cap.
    if (text !== undefined) this.book = JSON.parse(text) as Book;
  }
  protected override save() {
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(`${this.path}.tmp`, JSON.stringify(this.book));
    renameSync(`${this.path}.tmp`, this.path);
  }
}
