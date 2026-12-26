import { Dexie, type Table, type Transaction } from "dexie";
import type { Council, PlannedMeal } from "./council.ts";
import type { Drift } from "./day.ts";
import type { Line } from "./line.ts";
import type { Fact } from "./facts.ts";
import type { PlanItem } from "./plan.ts";
import type { Medicine, Profile } from "./profile.ts";
import type { Thing } from "./sender.ts";
import type { Settings } from "./settings.ts";

/** A log not yet in the record. `n` is the order they were made in. `why` is set when the record refused it. */
export interface Waiting { n?: number; id: string; why?: string }
/** When a thing changed (see items.ts). `waiting`: the record hasn't heard. `why`: it refused. A stamp with no thing beside it is one that was taken away. */
export interface Stamp { at: string; waiting?: true; why?: string }
/** What another device did to a medicine that was on this one. Shown until the person has seen it. */
export interface News { id: string; what: "gone" | "changed" | "twice"; medicine: Medicine }
export interface Kept {
  /** `local`: made up on this device, and no record knows it yet. */
  person: { id: string; local: boolean };
  settings: Settings;
  /** Settings the record hasn't heard about. `n` goes up with each change. */
  changed: { n: number; set: Partial<Settings> };
  profile: Profile;
  /** What the coach remembers, as one line each. */
  facts: Fact[];
  /** What the four specialists said, and what became of it. */
  council: Council;
  /** The later questions that were put off or answered, each with the days. */ later: Record<string, string[]>;
  /** A week of meals, for someone who asked for one. */
  meals: PlannedMeal[];
  /** How far into the record this device has read. */
  mark: string | null;
  drift: Drift;
  /** One for each thing that isn't a log, by its key. */
  stamps: Record<string, Stamp>;
  thingsMark: string | null;
  /** Things from a newer app, for after an update. */
  unread: Record<string, Thing>;
  news: News[];
  /** Someone is signed in here. Whether they said yes to keeping anything is asked of the record. `gone`: the account was deleted from another device. */
  account: { name: string | null; gone?: true };
}

export interface Step { version: number; stores: Record<string, string>; change?: (tx: Transaction) => PromiseLike<unknown> | void }
/** How the tables on a device came to be, oldest first. Once people have a step, never edit it: add another, with a test on old data. */
export const STEPS: Step[] = [
  { version: 1, stores: { lines: "id, day, replaces", waiting: "++n, &id", plan: "id, day", kept: "key" } },
];

export interface Engine { indexedDB: IDBFactory; IDBKeyRange: typeof IDBKeyRange }

export class Tables extends Dexie {
  declare lines: Table<Line, string>;
  declare waiting: Table<Waiting, number>;
  declare plan: Table<PlanItem & { n: number }, string>;
  declare kept: Table<{ key: string; value: unknown }, string>;

  constructor(name: string, engine?: Engine, steps = STEPS) {
    // "Strict" waits until the phone has really written it down. A log is worth the few milliseconds.
    super(name, { ...engine, chromeTransactionDurability: "strict" });
    for (const s of steps) { const v = this.version(s.version).stores(s.stores); if (s.change) v.upgrade(s.change); }
  }
  async look<K extends keyof Kept>(key: K) { return (await this.kept.get(key))?.value as Kept[K] | undefined; }
  keep<K extends keyof Kept>(key: K, value: Kept[K]) { return this.kept.put({ key, value }); }
  /** Every version of a log, before and after, even if one was moved to another day or never came. */
  async versionsOf(id: string): Promise<Line[]> {
    const found = new Map<string, Line>();
    for (let ids = [id]; ids.length;) {
      const near = [...await this.lines.bulkGet(ids), ...await this.lines.where("replaces").anyOf(ids).toArray()].filter((l) => l !== undefined).filter((l) => !found.has(l.id));
      for (const l of near) found.set(l.id, l);
      ids = [...new Set(near.flatMap((l) => (l.replaces ? [l.id, l.replaces] : [l.id])))];
    }
    return [...found.values()];
  }
  /** Everything at once, or nothing: a phone that dies half way leaves no half-saved log. */
  all<T>(run: () => Promise<T>) { return this.transaction("rw", [this.lines, this.waiting, this.plan, this.kept], run); }
}
