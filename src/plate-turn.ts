// What the page and our server say to each other about a photo of a plate.
import { z } from "zod";
import { LogLine } from "./home-turn.ts";

/** A photo is made small on the device before it leaves. Anything larger than this was not. */
export const MOST_PHOTO = 1_500_000;
export const PlateBack = z.union([z.strictObject({ unread: z.literal(true) }), z.strictObject({ lines: z.array(LogLine).max(10), others: z.number().int().min(0) })]);
export type PlateBack = z.infer<typeof PlateBack>;
