// What a change did, and the way back. The store keeps no history of a plan or of the meals, so the page holds the list as it was, and nothing is worked out backwards.
import type { PlanItem, PlannedMeal } from "@taal/store";

/** One line before and after. `was` is null for a new one, `now` for one that is gone. */
export interface Row<T> { id: string; was: T | null; now: T | null }
/** How two lists are compared: the name a line keeps, what is in it, and the tick it carries. */
interface Shape<T> { id: (x: T) => string; what: (x: T) => unknown; tick: (x: T) => unknown; ticked: (x: T, as: T) => T }

export const LINES: Shape<PlanItem> = { id: (i) => i.id, what: (i) => [i.day, i.slot, i.kind, i.what, i.why], tick: (i) => [i.state, i.entry_id], ticked: (i, as) => ({ ...i, state: as.state, entry_id: as.entry_id }) };
/** A meal that was eaten stays the one that was eaten. */
export const MEALS: Shape<PlannedMeal> = { id: (m) => `${m.day} ${m.slot}`, what: (m) => m.parts.map((p) => [p.dish, p.n]), tick: (m) => m.entry_id, ticked: (m, as) => (as.entry_id ? as : { ...m, entry_id: null }) };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Every line that isn't what it was, in the order of the list. A tick is no change. */
export function rowsOf<T>(s: Shape<T>, before: readonly T[], after: readonly T[]): Row<T>[] {
  const now = new Map(after.map((x) => [s.id(x), x])), had = new Set(before.map(s.id));
  return [...before.map((was) => ({ id: s.id(was), was, now: now.get(s.id(was)) ?? null })), ...after.filter((x) => !had.has(s.id(x))).map((x) => ({ id: s.id(x), was: null, now: x }))].filter((r) => !r.was || !r.now || !same(s.what(r.was), s.what(r.now)));
}
/**
 * The list as it was before a change, with the ticks made since. Null when that can't be had whole any more: something else has changed it, or a line of this change is done by now.
 * `now` is what the store holds at this moment.
 */
export function undone<T>(s: Shape<T>, before: readonly T[], after: readonly T[], now: readonly T[]): T[] | null {
  if (rowsOf(s, after, now).length) return null;
  const held = new Map(now.map((x) => [s.id(x), x])), then = new Map(after.map((x) => [s.id(x), x]));
  if (rowsOf(s, before, after).some((r) => r.now && !same(s.tick(held.get(r.id)!), s.tick(then.get(r.id)!)))) return null;
  return before.map((x) => { const as = held.get(s.id(x)); return as && !same(s.tick(as), s.tick(x)) ? s.ticked(x, as) : x; });
}

/** Of two meals only what isn't the same in both. The whole meal when nothing would be left of one. */
export function apart(was: PlannedMeal["parts"], now: PlannedMeal["parts"]): [PlannedMeal["parts"], PlannedMeal["parts"]] {
  const without = (all: PlannedMeal["parts"], other: PlannedMeal["parts"]) => all.filter((p) => !other.some((o) => o.dish === p.dish && o.n === p.n)), a = without(was, now), b = without(now, was);
  return a.length && b.length ? [a, b] : [was, now];
}
