import { LIBRARY } from "@taal/rules";
import { z } from "zod";

// What the four specialists are told, and what they may answer. Shared by the server and the page.
// Every field is a number, a date or a word from a fixed list. Nothing a person said, and no medicine, has a way in.
/** In the order of whose word weighs more. */
export const WHO = ["health", "mind", "move", "food"] as const;
export type Who = (typeof WHO)[number];
export const PARTS = ["neck", "shoulder", "elbow", "wrist", "upper_back", "lower_back", "hip", "knee", "ankle", "elsewhere"] as const;
export const MUSCLES = ["thigh_front", "thigh_back", "thigh_inner", "thigh_outer", "buttocks", "calf", "chest", "back", "upper_back", "lower_back", "belly", "side_belly", "shoulders", "arm_front", "arm_back", "forearm", "hips", "feet"] as const;
/** The only things an idea may rest on. The device sends the ones that are true. */
export const REASONS = ["sleep", "pain", "worked", "mood", "gentle", "goal", "protein_low"] as const;
export type Reason = (typeof REASONS)[number];

const day = z.iso.date(), move = z.enum(Object.keys(LIBRARY) as [string, ...string[]]), small = z.string().regex(/^[a-z0-9_]{1,40}$/), clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const PlanAsk = z.strictObject({
  language: z.enum(["en", "hi"]),
  /** A day's ideas are for today only. The days after it are there to be read. */
  about: z.enum(["day", "week"]),
  facts: z.strictObject({
    goal: z.enum(["move", "stronger", "lose", "calm", "manage"]), used_to_it: z.boolean(), minutes: z.number().int().min(1).max(240), gate: z.enum(["go", "gentle", "doctor"]),
    slept: z.number().min(0).max(24).nullable(), /** All that ever leaves Mind. */ mood: z.enum(["low", "okay", "good"]).nullable(),
    pain: z.array(z.enum(PARTS)).max(10), /** Worked hard in the last two days. */ worked: z.array(z.enum(MUSCLES)).max(18), days_active: z.number().int().min(0).max(7),
  }),
  reasons: z.array(z.enum(REASONS)).max(REASONS.length),
  /** From today to the end of the week. `kept`: the person's own wish, or already changed for today. It stays. */
  days: z.array(z.strictObject({ day, lines: z.array(z.strictObject({ kind: z.enum(["move", "breath"]), id: move, sets: z.number().int().min(1).max(12), at: clock, kept: z.boolean() })).max(20), /** Minutes of their time not yet filled. */ left: z.number().int().min(0).max(240) })).min(1).max(7),
  /** The one small food change of the week. */
  food: small.nullable(),
  /** What this person may do, and what suits how they eat. */
  moves: z.array(move).max(120), breaths: z.array(move).max(10), small: z.array(small).max(40),
});
export type PlanAsk = z.infer<typeof PlanAsk>;

export const PlanIdea = z.strictObject({
  from: z.enum(WHO), round: z.union([z.literal(1), z.literal(2)]), day,
  change: z.strictObject({ on: z.enum(["move", "breath", "meal"]), do: z.enum(["add", "remove", "swap", "shift", "lighten"]), what: small, to: z.union([small, day]).optional() }),
  why: z.enum(REASONS), /** One sentence for the person, with [what] and [to] where the page puts the names. */ words: z.string().min(1).max(400),
  /** Who spoke against it, and because of what. */
  against: z.array(z.strictObject({ by: z.enum(WHO), why: z.enum(REASONS) })).max(3),
});
export type PlanIdea = z.infer<typeof PlanIdea>;
export const PlanAnswer = z.strictObject({ ideas: z.array(PlanIdea).max(4) });
