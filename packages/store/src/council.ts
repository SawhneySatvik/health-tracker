import { z } from "zod";

/** One specialist's idea, what became of it, and the rule that decided. The same as a row of `ideas`. */
export const KeptIdea = z.strictObject({
  id: z.uuid(), day: z.iso.date(), from: z.enum(["move", "food", "mind", "health"]), round: z.union([z.literal(1), z.literal(2)]),
  /** The one sentence written for the person. */
  words: z.string().max(400),
  change: z.strictObject({ on: z.enum(["set", "move", "meal", "breath", "sleep"]), do: z.enum(["add", "remove", "swap", "shift", "lighten"]), what: z.string(), to: z.string().optional() }),
  why: z.array(z.string()), outcome: z.enum(["taken", "trimmed", "dropped"]), rule: z.string().nullable(),
});
export type KeptIdea = z.infer<typeof KeptIdea>;
/** `tried`: the days, weeks and big things they were already asked about. `seen`: what the plan held when they were done, so that what the person takes out later stays out. */
export const Council = z.strictObject({ tried: z.array(z.string()), seen: z.array(z.string()), ideas: z.array(KeptIdea) });
export type Council = z.infer<typeof Council>;
export const QUIET: Council = { tried: [], seen: [], ideas: [] };

/** One meal of a week that the person asked for. `entry_id` is the log that says it was eaten. */
export const PlannedMeal = z.strictObject({
  day: z.iso.date(), slot: z.enum(["breakfast", "lunch", "snack", "dinner"]), parts: z.array(z.strictObject({ dish: z.string().min(1), n: z.number().int().positive() })).min(1),
  tried: z.array(z.string()).optional(), entry_id: z.uuid().nullable(),
});
export type PlannedMeal = z.infer<typeof PlannedMeal>;
