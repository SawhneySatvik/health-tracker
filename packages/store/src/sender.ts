import type { Line } from "./line.ts";
import type { Settings } from "./settings.ts";

export type Rows = Record<string, Record<string, unknown>[]>;

/** One thing besides the logs, as it is sent and as it comes back. `data` is left out once it is gone. */
export interface Thing { kind: string; id: string; at: string; gone: boolean; data?: unknown }

/**
 * What the record can do for a device. The app passes one in, so this package knows no address and no key.
 * Each call matches one function in the database, named beside it. Each throws if it didn't get through.
 */
export interface Sender {
  /** `send_entries(lines)`. Answers for each line. Sending one twice changes nothing. */
  send(lines: Line[]): Promise<{ id: string; ok: boolean; why?: string }[]>;
  /** `entries_since(mark)`. The mark goes back exactly as it came. `now` is the record's own clock. */
  since(mark: string | null): Promise<{ lines: unknown[]; mark: string | null; more: boolean; now: string }>;
  /** `share_things(changes, mark)`. Everything that isn't a log: takes what changed here, and gives what is new, with what was sent as it now stands. */
  share(changes: Thing[], mark: string | null): Promise<{ answers: { kind: string; id: string; ok: boolean; why?: string }[]; things: Thing[]; mark: string | null; more: boolean }>;
  /** `my_settings(changed)`. Saves what changed, if anything, and gives back what the record holds. */
  settings(changed: Partial<Settings> | null): Promise<unknown>;
  /** `everything()`. */
  everything(): Promise<Rows>;
  /** `delete_everything()`. The sign-in goes too. */
  deleteEverything(): Promise<void>;
}

/** Tells when there is signal, and when it may be back. */
export interface Signal { online(): boolean; watch(back: () => void): () => void }

export const browserSignal: Signal = {
  online: () => typeof navigator === "undefined" || navigator.onLine !== false,
  watch(back) {
    if (typeof window === "undefined") return () => {};
    const seen = () => { if (document.visibilityState === "visible") back(); };
    window.addEventListener("online", back); document.addEventListener("visibilitychange", seen);
    return () => { window.removeEventListener("online", back); document.removeEventListener("visibilitychange", seen); };
  },
};
