// What the evening page and our server say to each other.
import { SIGNS } from "@taal/rules";
import { z } from "zod";

/** `closed`: nobody has opened it yet. `out`: nobody is signed in. `done`: today's talk has been used. */
export type EveningIs = "closed" | "out" | "done" | "ready";
export const EveningCheck = z.strictObject({ words: z.string().trim().min(1).max(2000) });
export const EveningFound = z.discriminatedUnion("found", [z.object({ found: z.literal("nothing") }), z.object({ found: z.literal("danger"), sign: z.enum(SIGNS) })]);
export type EveningFound = z.infer<typeof EveningFound>;
