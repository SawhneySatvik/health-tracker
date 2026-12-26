import { z } from "zod";
import type { Entry } from "./entry.ts";

/** One thing planned for a day. The same as a row in `plan_items`. */
export const PlanItem = z.object({
  id: z.uuid(), day: z.iso.date(), slot: z.string().min(1), kind: z.string().min(1), what: z.string().min(1), why: z.array(z.string()),
  state: z.enum(["to_do", "done", "moved", "let_go"]),
  /** The log that ticked it off. */
  entry_id: z.uuid().nullable(),
});
export type PlanItem = z.infer<typeof PlanItem>;

export interface Today { day: string; done: Entry[]; next: PlanItem | null; later: PlanItem[] }
