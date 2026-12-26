import { Condition, Kit, Language } from "@taal/cards";
import { z } from "zod";
import { LONGEST } from "./turn.ts";

// One answer to a setup question, spoken, typed or tapped. All three end in the same `Fill`. Shared by the server and the page.
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), short = z.string().trim().min(1).max(80);

/** What the coach is asking right now. */
export const ASKING = ["goal", "time", "place", "food", "allergy", "health", "health_more", "which", "where", "doctor", "active", "medicines", "medicine_time", "medicines_more", "about", "person"] as const;
export type Asking = (typeof ASKING)[number];
export const WHICH = ["heart", "type_1_diabetes", "type_2_diabetes", "kidney"] as const;
export const WHERE = ["neck", "shoulder", "elbow", "wrist", "upper_back", "lower_back", "hip", "knee", "ankle"] as const satisfies readonly Condition[];
/** The kit that setup asks about. */
export const KIT = ["dumbbells", "step", "bench"] as const satisfies readonly Kit[];

/** What somebody told us. Only what they said is in it: a question that was not answered is not here. */
export const Fill = z.strictObject({
  goal: z.enum(["move", "stronger", "lose", "calm", "manage"]), days: z.number().int().min(1).max(7), minutes: z.number().int().min(5).max(180),
  place: z.enum(["home", "gym", "outside"]), kit: z.array(z.enum(KIT)).max(3), food_type: z.enum(["veg", "egg", "all", "jain", "vegan"]),
  allergies: z.array(short).max(8),
  /** The health questions that got a yes, counted from 0. */
  health: z.array(z.number().int().min(0).max(5)).max(6), /** "None", or "that's all": every question they didn't name is a no. */ health_done: z.literal(true),
  which: z.array(z.enum(WHICH)).max(4), where: z.array(z.enum(WHERE)).max(9), operation: z.literal(true), /** An illness that is not on our list, in their words. */ other: z.array(short).max(4),
  doctor_agreed: z.boolean(), active: z.boolean(),
  medicines: z.array(z.strictObject({ name: z.string().trim().min(1).max(120), times: z.array(clock).max(8), food: z.enum(["any", "before", "with", "after"]) })).max(6), times: z.array(clock).min(1).max(8), medicines_done: z.literal(true),
  name: short, birth_year: z.number().int().min(1900).max(2100), body: z.enum(["woman", "man"]),
  /** Not now. */ skip: z.literal(true), /** What was written down last is wrong. */ wrong: z.literal(true),
}).partial();
export type Fill = z.infer<typeof Fill>;

export const SetupAsk = z.strictObject({
  words: z.string().trim().min(1).max(LONGEST).optional(), language: Language, asking: z.enum(ASKING), now: z.iso.datetime({ offset: true }),
  said: z.array(z.strictObject({ who: z.enum(["person", "coach"]), words: z.string().max(600) })).max(8), saying: z.string().max(1200).optional(),
  /** They have something, or take something, that can bring sugar down. */
  lowers_sugar: z.boolean(),
});
export type SetupAsk = z.infer<typeof SetupAsk>;
