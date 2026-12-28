import { dayOf, type PlanItem } from "@taal/store";
import { planToday, type Held } from "@/device/person";
import { changes, type Changes } from "./pain";

/** What this pain changes: today, or else the next day in the plan that the rules still keep easy for it, which is tomorrow. `day` is null for today, and the rules made every change. */
export function changed(held: Held, plan: readonly PlanItem[], id: string | null, ahead: boolean): { c: Changes | null; why: string[]; day: string | null } {
  const entries = held.entries.filter((e) => e.id !== id), here = dayOf(held.now, held.zone);
  const on = (now: Date) => { const without = planToday({ ...held, now, entries }, plan), is = planToday({ ...held, now }, plan); return { c: changes(without.items, is.items), why: is.why.filter((w) => !without.why.includes(w)) }; };
  const today = on(held.now); if (today.c || !ahead) return { ...today, day: null };
  for (const day of [...new Set(plan.filter((i) => i.day > here && i.kind === "move" && i.state === "to_do").map((i) => i.day))].sort()) {
    const days = Math.round((Date.parse(day) - Date.parse(here)) / 86_400_000), then = on(new Date(held.now.getTime() + days * 86_400_000)); if (then.c) return { ...then, day };
  }
  return { ...today, day: null };
}
