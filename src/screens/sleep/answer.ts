import { z } from "zod";

/** Why there is no night to show. Each one has its own plain words on the page, and a way on. */
export const WHY = ["not_linked", "nothing", "working", "said_no", "unticked", "old", "wrong", "away", "busy", "kept_back"] as const;
export type Why = (typeof WHY)[number];

const at = z.iso.datetime({ offset: true });
/** What our server says once about a read at Google. `left`: the permission could not be given back, so the person has to know. */
export const Answer = z.discriminatedUnion("is", [
  z.strictObject({ is: z.literal("night"), minutes: z.number().int().min(1).max(1440), from: at, to: at, left: z.literal(true).optional() }),
  z.strictObject({ is: z.enum(WHY), left: z.literal(true).optional() }),
]);
export type Answer = z.infer<typeof Answer>;
export type Night = Extract<Answer, { is: "night" }>;
