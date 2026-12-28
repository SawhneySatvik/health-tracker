import { Side } from "@taal/cards";
import { z } from "zod";

const between = (low: number, high: number) => z.number().min(low).max(high);
const range = z.tuple([z.number().min(0), z.number().min(0)]).refine(([a, b]) => a <= b, "Low first");
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "A time like 23:15");

/** One strict shape for each kind of log. Anything guessed is a range, never one false number. */
export const DATA = {
  meal: z.strictObject({ slot: z.enum(["breakfast", "lunch", "snack", "dinner", "other"]), items: z.array(z.strictObject({ dish: z.string().min(1), how_much: z.string().min(1), grams: range.optional(), kcal: range.optional(), protein_g: range.optional() })).min(1) }),
  water: z.strictObject({ ml: between(1, 5000) }),
  set: z.strictObject({ move: z.string(), card_version: z.number().int().positive(), reps: between(0, 500).optional(), seconds: between(0, 7200).optional(), kg: between(0, 300).optional(), side: Side.optional(), felt: z.enum(["easy", "right", "hard"]).optional() }),
  workout: z.strictObject({ name: z.string(), minutes: between(0, 600), sets: z.number().int().min(0) }),
  breath: z.strictObject({ which: z.string(), minutes: between(0, 180) }),
  sleep: z.strictObject({ hours: between(0, 24), from: clock.optional(), to: clock.optional(), felt: z.enum(["poor", "okay", "good"]).optional() }),
  mood: z.strictObject({ is: z.enum(["low", "okay", "good"]) }),
  weight: z.strictObject({ kg: between(20, 400) }),
  pressure: z.strictObject({ high: between(40, 300), low: between(20, 200), pulse: between(20, 250).optional() }),
  sugar: z.strictObject({ mg_dl: between(10, 1000), when: z.enum(["fasting", "before_food", "after_food", "other"]) }),
  dose: z.strictObject({ medicine: z.string(), taken: z.boolean() }),
  pain: z.strictObject({ part: z.string(), side: Side.optional(), how_bad: between(0, 10).optional(), sharp: z.boolean().optional() }),
  note: z.strictObject({ words: z.string().max(2000) }),
  /** Typed with no signal. Read later, after the danger words have been looked for on the device. */
  unread: z.strictObject({ words: z.string().max(2000) }),
} as const;

export type Kind = keyof typeof DATA;
export const KINDS = Object.keys(DATA) as Kind[];
export type DataOf = { [K in Kind]: z.infer<(typeof DATA)[K]> };

const shared = {
  id: z.uuid(), person_id: z.uuid(), happened_at: z.iso.datetime({ offset: true }), day: z.iso.date(),
  /** `google_health`: a night read from Google Health. The database has the same list, last changed in 20261228900000_sleep_source.sql. */
  source: z.enum(["voice", "photo", "tap", "usual", "coach", "google_health"]), sure: z.enum(["said", "confirmed", "guess"]),
  replaces: z.uuid().nullable(), gone: z.boolean(),
};
export type Entry<K extends Kind = Kind> = { [P in K]: { kind: P; data: DataOf[P] } & { [F in keyof typeof shared]: z.infer<(typeof shared)[F]> } }[K];
export const Entry = z.discriminatedUnion("kind", KINDS.map((kind) => z.strictObject({ ...shared, kind: z.literal(kind), data: DATA[kind] })) as never) as unknown as z.ZodType<Entry>;

export interface Store {
  /** Resolves once it is safe on the device. */
  add<K extends Kind>(e: { kind: K; data: DataOf[K]; source: Entry["source"]; sure: Entry["sure"]; happened_at?: string }): Promise<Entry<K>>;
  fix(id: string, data: Partial<DataOf[Kind]>): Promise<Entry>;
  remove(id: string): Promise<void>;
  day(day: string): Entry[];
  sync(): Promise<{ sent: number; got: number; waiting: number }>;
}
