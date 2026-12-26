// What the page and our server say to each other about a photo of a prescription or a diet chart. All of it is a draft: the person says yes to each part, or it is gone.
import { z } from "zod";

/** A photo is made smaller on the device before it leaves. Anything larger than this was not. */
export const MOST_PAPER = 3_000_000;
/** One line as it stands on the paper. Shown to the person, and never given to a model. */
const line = z.string().min(1).max(240), clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const PaperMedicine = z.strictObject({
  /** As it was read, without any number. There is no field here for a dose or a time: those are only in `words`. */
  name: z.string().min(3).max(60),
  /** What is in it, when the paper says so, or the same name in our table's letters. */
  ingredient: z.string().max(120),
  /** The row of our table it belongs to. Null when we don't know it. */
  row: z.string().max(40).nullable(),
  words: line,
});
export type PaperMedicine = z.infer<typeof PaperMedicine>;
export const PaperMeals = z.strictObject({ breakfast: clock, lunch: clock, dinner: clock });
export type PaperMeals = z.infer<typeof PaperMeals>;

export const PaperRead = z.strictObject({
  is: z.literal("read"), medicines: z.array(PaperMedicine).max(12),
  /** Lines about a medicine whose name could not be read for sure. */
  unsure: z.array(line).max(12),
  /** Lines that say to stop or avoid a medicine. */
  stop: z.array(line).max(12),
  /** Only when all three are on the paper. */
  meals: PaperMeals.nullable(),
  /** What a diet chart says, to look at. */
  chart: z.array(line).max(40),
  /** A part of the page could not be read. */
  part: z.boolean(),
  /** The stand-in answered, so this is not the person's paper. */
  sample: z.boolean(),
});
export type PaperRead = z.infer<typeof PaperRead>;
export const PaperBack = z.discriminatedUnion("is", [z.strictObject({ is: z.literal("reading") }), z.strictObject({ is: z.literal("unread") }), z.strictObject({ is: z.literal("other") }), PaperRead]);
export type PaperBack = z.infer<typeof PaperBack>;

/** Names the paper that is being read, signed so that it opens for nobody else. */
export const PaperTicket = z.strictObject({ paper: z.string().min(20).max(400) });
export type PaperTicket = z.infer<typeof PaperTicket>;
