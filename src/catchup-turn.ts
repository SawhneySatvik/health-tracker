import { Language } from "@taal/cards";
import { Medicine } from "@taal/store";
import { z } from "zod";
import { LogLine } from "./home-turn.ts";

// Catching up on missed days by talking. Shared by the server and the page.
/** Sarvam takes 30 seconds in one go. A piece is cut a second before that. */
export const PIECE = 29;
/** Two minutes in all. */
export const LONGEST_TALK = 120;
/** How many days back something can be written down. */
export const BACK = 7;
export const MOST_WORDS = 3_000;

/** Why we can't tell the day: none was named, two were, this Sunday or the last, a range, every day, "the other day", or too long ago. */
export const WHYS = ["no_day", "two_days", "which_week", "range", "every", "some", "too_old"] as const;
export type Why = (typeof WHYS)[number];

const zone = z.string().max(60).refine((z) => { try { new Intl.DateTimeFormat("en", { timeZone: z }); return true; } catch { return false; } });
const who = {
  language: Language,
  /** The stored list is welcome as it is. Its ids and strengths go no further than here. */
  medicines: z.array(Medicine.partial({ id: true, strength: true }).transform(({ name, ingredient, times, food, active }) => ({ name, ingredient, times, food, active }))).max(40),
  /** They have something, or take something, that can bring sugar down. */ lowers_sugar: z.boolean().default(false),
};
/** One piece of sound. `before` is the end of what was said just before it, so that a sentence that was cut in two is still checked whole. */
export const HearAsk = z.strictObject({ ...who, before: z.string().max(300).default("") });
export type HearAsk = z.input<typeof HearAsk>;

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), dish = z.array(z.strictObject({ dish: z.string().min(1).max(80), how_much: z.string().min(1).max(40).optional() })).max(12);
export const ReadAsk = z.strictObject({
  ...who, words: z.string().trim().min(1).max(MOST_WORDS), now: z.iso.datetime({ offset: true }), zone,
  /** Set when the person has just said which day these words are about. */ day: z.iso.date().optional(),
  usual: z.strictObject({ breakfast: dish.optional(), lunch: dish.optional(), snack: dish.optional(), dinner: dish.optional() }).optional(),
  meals: z.strictObject({ breakfast: clock.optional(), lunch: clock.optional(), dinner: clock.optional() }).nullish(),
});
export type ReadAsk = z.input<typeof ReadAsk>;

const Danger = z.strictObject({ is: z.literal("danger"), sign: z.string() });
/** `held`: the danger check couldn't be made, so nothing is done with it. */
const Held = z.strictObject({ is: z.literal("held"), words: z.string().optional() }), Resting = z.strictObject({ is: z.literal("resting") });
export const HearBack = z.discriminatedUnion("is", [Danger, Held, Resting, z.strictObject({ is: z.literal("heard"), words: z.string() })]);
export type HearBack = z.infer<typeof HearBack>;

const Rest = z.union([z.strictObject({ kind: z.literal("workout"), name: z.string(), happened_at: z.iso.datetime({ offset: true }) }), z.strictObject({ kind: z.literal("sleep"), happened_at: z.iso.datetime({ offset: true }) }), z.strictObject({ kind: z.literal("meal"), slot: z.string(), happened_at: z.iso.datetime({ offset: true }) })]);
export const DayAsk = z.object({ about: z.string(), words: z.string(), piece: z.string(), choices: z.array(z.strictObject({ words: z.string(), lines: z.array(LogLine) })).optional(), rest: Rest.optional() });
export type DayAsk = z.infer<typeof DayAsk>;
/** One day as it was told. `lines` are drafts: nothing is written down before a yes for that day. */
export const ToldDay = z.strictObject({ day: z.iso.date(), lines: z.array(LogLine), ask: DayAsk.nullable(), left: z.array(z.string()) });
export type ToldDay = z.infer<typeof ToldDay>;
export const ReadBack = z.discriminatedUnion("is", [Danger, Held, Resting, z.strictObject({
  is: z.literal("days"), days: z.array(ToldDay),
  /** Asked, never guessed. `maybe` is left out when it could be any day, and empty when it is too long ago. */
  unclear: z.array(z.strictObject({ why: z.enum(WHYS), words: z.string(), maybe: z.array(z.iso.date()).optional() })),
  /** Still to come, so there is nothing to write down. */ left: z.array(z.string()), /** Named no day and held nothing we could read. */ unread: z.array(z.string()),
})]);
export type ReadBack = z.infer<typeof ReadBack>;
