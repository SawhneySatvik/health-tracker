import "server-only";
import type { Language } from "@taal/cards";
import type { MealTimes, Medicine, Sign } from "@taal/rules";
import type { LimitReached } from "@taal/sarvam-router";
import type { DataOf } from "@taal/store";
import type { Slot, When } from "./times.ts";

export const LOGGED = ["meal", "water", "sleep", "mood", "weight", "pressure", "sugar", "dose", "pain", "workout"] as const;
export type Logged = (typeof LOGGED)[number];
/** One line, ready for `store.add`. `time` says where `happened_at` comes from: said, only the part of the day, or nobody said and it is now. */
export type Draft = { [K in Logged]: { kind: K; data: DataOf[K]; happened_at: string; time: When["how"]; sure: "said" | "guess"; piece: string } }[Logged];
export interface Ask {
  about: "medicine" | "medicine_new" | "sugar" | "usual" | "minutes" | "sleep";
  /** Said or shown, in the person's language. */ words: string;
  /** The words it is about. */ piece: string;
  /** Answers to tap. Each one brings its own lines. */ choices?: { words: string; lines: Draft[] }[];
  /** What is known already, when only a number is missing. */ rest?: { kind: "workout"; name: string; happened_at: string } | { kind: "sleep"; happened_at: string } | { kind: "meal"; slot: Slot; happened_at: string };
}
export interface Lines { lines: Draft[]; ask?: Ask; /** Pieces that sounded like a log, and that we couldn't read for certain. */ left?: string[] }
export type Read =
  | { danger: { sign: Sign; words: string; call: { name: string; number: string }[] } }
  /** Nothing was read. `checked` is false when the danger check couldn't be made either: then show `words`, and act on nothing. */
  | { unread: true; checked: boolean; words?: string; resting?: LimitReached }
  | Lines;
/** What someone has most days, by meal. A dish is an id from our table or a spoken name; an amount is like "2 piece". */
export type Usual = Partial<Record<Slot, { dish: string; how_much?: string }[]>>;
export interface Asked { words: string; language: Language; now: Date; zone: string; medicines: Medicine[]; usual?: Usual; meals?: Partial<MealTimes> }

/** What the model may mark. Only words copied from the sentence: no number, no dish and no time of its own. */
export const KINDS = ["meal", "usual", "water", "sleep", "mood", "weight", "pressure", "sugar", "medicine", "pain", "workout"] as const;
export const HOWS = ["done", "not_done", "plan", "someone_else"] as const;
export interface Thing { kind: (typeof KINDS)[number]; what: string; amount: string; time: string; how: (typeof HOWS)[number] }
