// What stands on the page after a workout: one good thing, taken from what was really written down, and what comes next. No model has a part in it, and nothing is made up.
import { addDays, dayOf, type Entry, type PlanItem } from "@taal/store";

export type Good =
  | { is: "heavier"; move: string; n: number } | { is: "more"; move: string; n: number } | { is: "longer"; move: string; n: number } | { is: "easier"; move: string }
  | { is: "first" } | { is: "all" } | { is: "week"; n: number } | { is: "reps"; n: number };
type Work = Entry<"set">;
const works = (e: Entry): e is Work => e.kind === "set" && !e.gone && e.sure !== "guess";
const sum = (all: readonly Work[], of: "reps" | "seconds") => all.reduce((n, e) => n + (e.data[of] ?? 0), 0), top = (all: readonly Work[]) => Math.max(0, ...all.map((e) => e.data.kg ?? 0));

/** The best true thing about today. `entries` already holds today's sets. `all`: everything that was planned got done. `loose`: sets that were only said to be done. They count as sets, and nothing is made of their number. */
export function goodOf(entries: readonly Entry[], day: string, all: boolean, loose: ReadonlySet<string> = new Set()): Good | null {
  const sets = entries.filter(works).map((e) => (loose.has(e.id) ? { ...e, data: { ...e.data, reps: undefined } } : e)), today = sets.filter((e) => e.day === day), before = sets.filter((e) => e.day < day);
  if (!today.length) return null;
  const found: Good[] = [];
  for (const move of new Set(today.map((e) => e.data.move))) {
    const now = today.filter((e) => e.data.move === move), last = before.filter((e) => e.data.move === move).at(-1)?.day, then = before.filter((e) => e.data.move === move && e.day === last);
    if (!then.length) continue;
    const kg = top(now) - top(then), reps = sum(now, "reps") - sum(then, "reps"), seconds = sum(now, "seconds") - sum(then, "seconds");
    if (kg > 0 && top(then) > 0) found.push({ is: "heavier", move, n: Math.round(kg * 10) / 10 });
    else if (kg === 0 && reps > 0) found.push({ is: "more", move, n: reps });
    else if (kg === 0 && seconds >= 5) found.push({ is: "longer", move, n: Math.round(seconds) });
    else if (kg >= 0 && reps >= 0 && then.some((e) => e.data.felt === "hard") && now.some((e) => e.data.felt === "easy" || e.data.felt === "right") && !now.some((e) => e.data.felt === "hard")) found.push({ is: "easier", move });
  }
  const best = (["heavier", "more", "longer", "easier"] as const).map((is) => found.find((g) => g.is === is)).find(Boolean);
  if (best) return best;
  if (!before.length) return { is: "first" };
  if (all) return { is: "all" };
  const days = new Set(sets.filter((e) => e.day > addDays(day, -7)).map((e) => e.day)).size;
  if (days > 1) return { is: "week", n: days };
  const reps = sum(today, "reps"); return reps > 1 ? { is: "reps", n: reps } : null;
}

export interface Next { is: "breath" | "move"; item: PlanItem; day: "today" | "tomorrow" | string }
/** The next thing in the plan: a breath still open today, or the next day with movements. */
export function nextOf(plan: readonly PlanItem[], now: Date, zone: string): Next | null {
  const today = dayOf(now, zone), open = plan.filter((i) => i.state === "to_do"), breath = open.find((i) => i.day === today && i.kind === "breath");
  if (breath) return { is: "breath", item: breath, day: "today" };
  const item = open.filter((i) => i.kind === "move" && i.day > today).sort((a, b) => a.day.localeCompare(b.day) || a.slot.localeCompare(b.slot))[0];
  return item ? { is: "move", item, day: item.day === addDays(today, 1) ? "tomorrow" : item.day } : null;
}
