import type { PGlite } from "@electric-sql/pglite";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { openStore, type DeviceStore, type Options, type Sender } from "../src/index.ts";
import type { Engine } from "../src/tables.ts";
import { as, MEENA } from "./database.ts";

/** A phone of its own: storage that outlives the app, a signal that can go, and a clock for waiting that only moves when told to. */
export class Phone {
  engine: Engine = { indexedDB: new IDBFactory(), IDBKeyRange };
  signal = true;
  pauses: number[] = [];
  trouble: unknown[] = [];
  /** How far this phone's clock is from the real one. */
  off = 0;
  zone = "Asia/Kolkata";
  private back = new Set<() => void>();
  private waiting = new Map<number, { ms: number; run: () => void }>();
  private n = 0;

  open(o: Options = {}): Promise<DeviceStore> {
    return openStore({
      engine: this.engine, now: () => Date.now() + this.off, zone: () => this.zone, trouble: (e) => this.trouble.push(e),
      signal: { online: () => this.signal, watch: (f) => { this.back.add(f); return () => this.back.delete(f); } },
      later: (ms, run) => { const id = ++this.n; if (ms !== 30_000) this.pauses.push(ms); this.waiting.set(id, { ms, run }); return () => this.waiting.delete(id); },
      ...o,
    });
  }
  setSignal(on: boolean) { this.signal = on; if (on) for (const f of [...this.back]) f(); }
  /** Lets everything run that was waiting this long or less. */
  pass(ms: number) { for (const [id, w] of [...this.waiting]) if (w.ms <= ms) { this.waiting.delete(id); w.run(); } }
}

/** The real functions in the database, asked as the API would ask them. Can lose a call on the way there, or the answer on the way back. */
export function record(db: PGlite, person = MEENA) {
  const calls: string[] = [];
  const it = {
    calls, lose: null as "call" | "answer" | null,
    async ask<T>(sql: string, values: unknown[] = []): Promise<T> {
      calls.push(sql.match(/select (\w+)/)![1]);
      if (it.lose === "call") throw new Error("No signal");
      const out = await as(db, { id: person }, async (tx) => (await tx.query<{ out: T }>(sql, values)).rows[0].out, true);
      if (it.lose === "answer") throw new Error("The answer was lost");
      return out;
    },
    sender: null as unknown as Sender,
  };
  it.sender = {
    send: (lines) => it.ask("select send_entries($1::jsonb) as out", [JSON.stringify(lines)]),
    share: (changes, mark) => it.ask("select share_things($1::jsonb, $2::text::timestamptz) as out", [JSON.stringify(changes), mark]),
    since: (mark) => it.ask("select entries_since($1::text::timestamptz) as out", [mark]),
    settings: (changed) => it.ask("select my_settings($1::jsonb) as out", [changed && JSON.stringify(changed)]),
    everything: () => it.ask("select everything() as out"),
    deleteEverything: () => it.ask("select delete_everything() as out"),
  };
  return it;
}

/** Waits until a store has nothing more to do for now. */
export const settled = async (s: DeviceStore) => { await s.sync(); return s.sync(); };
