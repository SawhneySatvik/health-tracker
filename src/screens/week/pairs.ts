// A change in words: what stood there, and what stands there now. For the plan, the days, the setup and the meals, all in the same two columns.
import type { Card } from "@taal/cards";
import type { PlanItem, PlannedMeal, Profile } from "@taal/store";
import type { Say } from "../shell/words";
import type { Row } from "./changes";
import { dayLine, dayMinutes, wordsOf, type SmallWords } from "./words";

/** One side of a change. `more` is the quieter line under it: which day, how many. */
export interface Side { name: string; more?: string }
/** `was` is null for something new, `now` for something that is gone. */
export interface Pair { id: string; was: Side | null; now: Side | null }
interface How { cards: readonly Card[]; say: Say; dayName: (day: string) => string; small?: SmallWords }

const together = (...parts: string[]) => parts.filter(Boolean).join(", ");
/** Line by line: one move for another, another day, fewer sets, one gone, one more. */
export function linePairs(rows: readonly Row<PlanItem>[], { cards, say, dayName, small }: How): Pair[] {
  const side = (i: PlanItem | null): Side | null => { if (!i) return null; const w = wordsOf(i, cards, say, small); return { name: w.name, more: together(dayName(i.day), w.much) }; };
  return rows.map((r) => ({ id: r.id, was: side(r.was), now: side(r.now) }));
}
/** Day by day, for a week that was planned again: the days that read otherwise than before. */
export function dayPairs(before: readonly PlanItem[], after: readonly PlanItem[], { cards, say, dayName }: How): Pair[] {
  const line = (all: readonly PlanItem[], day: string): Side => { const mine = all.filter((i) => i.day === day), n = dayMinutes(mine, cards); return { name: dayLine(mine, cards, say), more: together(dayName(day), n ? say("plan.minutes", { n }) : "") }; };
  return [...new Set([...before, ...after].map((i) => i.day))].sort().map((day) => ({ id: day, was: line(before, day), now: line(after, day) })).filter((p) => p.was.name !== p.now.name || p.was.more !== p.now.more);
}
type Setup = Profile["setup"];
const ASKED = ["days", "minutes", "place", "goal"] as const;
/** What was answered in setup, and what is answered now. A number says what it counts. */
export function setupPairs(was: Setup, now: Setup, say: Say): Pair[] {
  const side = (s: Setup, k: (typeof ASKED)[number]): Side | null => (s[k] === undefined ? null : k === "place" ? { name: say(`setup.place.${s.place!}`) } : k === "goal" ? { name: say(`setup.goal.${s.goal!}`) } : { name: `${say(`setup.time.${k}`)}: ${s[k]}` });
  return ASKED.filter((k) => was[k] !== now[k]).map((k) => ({ id: k, was: side(was, k), now: side(now, k) }));
}
/** The meals that aren't what they were. `line` says one, `when` says which. */
export const mealPairs = (rows: readonly Row<PlannedMeal>[], line: (parts: PlannedMeal["parts"]) => string, when: (m: PlannedMeal) => string): Pair[] =>
  rows.map((r) => ({ id: r.id, was: r.was && { name: line(r.was.parts), more: when(r.was) }, now: r.now && { name: line(r.now.parts), more: when(r.now) } }));
