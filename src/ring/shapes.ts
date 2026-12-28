import { z } from "zod";
import { Clock, Language } from "@/buddy/shapes.ts";

// What the page and our server say to each other about the reminder call. There is no place for a telephone number in any of it, on purpose.

export const RingAsk = z.discriminatedUnion("do", [
  z.strictObject({ do: z.literal("on"), at: Clock, language: Language, zone: z.string().min(1).max(60) }),
  z.strictObject({ do: z.literal("off") }),
  /** No call today: they moved, they rest, or something hurt. Which of these it was isn't said. */
  z.strictObject({ do: z.literal("spare") }),
]);
export type RingAsk = z.infer<typeof RingAsk>;
/** `open`: something could place a call. Today that is only ever a stand-in on this computer. */
export const RingStanding = z.strictObject({ open: z.boolean(), on: z.strictObject({ at: Clock, language: Language }).nullable() });
export type RingStanding = z.infer<typeof RingStanding>;

/** What came back from the other end: words, a key, or nothing at all. */
export const Heard = z.strictObject({ answered: z.boolean().optional(), words: z.string().max(2000).optional(), key: z.string().max(4).optional() });
export type Heard = z.infer<typeof Heard>;
