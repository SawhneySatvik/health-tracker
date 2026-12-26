"use client";
// A week of meals, made by the rules on this device when someone asks for one. No model has a part in it, and nothing is sent.
import { dishAllowed, foodTarget, makeMeals, mealItems, mealStop, mealTimes, refreshMeals, swapMeal, type MealDish, type MealSlot, type MealWeek } from "@taal/rules";
import { dayOf, type DeviceStore, type PlannedMeal } from "@taal/store";
import { useSyncExternalStore } from "react";
import { personOf, type Held } from "./person";

/** `rule` is why there can be no week for this person, or null when they only have to ask. */
export type MealsNow = { is: "none"; rule: string | null } | { is: "week"; meals: PlannedMeal[]; counted: boolean; times: Record<MealSlot, string>; why: Partial<Record<MealSlot, string>>; ask: string[] };
const same = (a: Pick<PlannedMeal, "day" | "slot">) => (b: Pick<PlannedMeal, "day" | "slot">) => a.day === b.day && a.slot === b.slot;
const planned = (w: MealWeek): { ok: true; meals: PlannedMeal[] } | { ok: false; rule: string } => (w.ok ? { ok: true, meals: w.meals.map((m) => ({ ...m, entry_id: null })) } : w);

/** Seven days from today. */
export const newMeals = (held: Held, dishes: MealDish[]) => planned(makeMeals(personOf(held), dayOf(held.now, held.zone), dishes));

/** The week as it may be shown now. What no longer suits this person is changed in the days to come. What was eaten, and the days gone by, stay. */
export function mealsNow(held: Held, kept: readonly PlannedMeal[], dishes: MealDish[]): MealsNow {
  const who = personOf(held), today = dayOf(held.now, held.zone), can = dishAllowed({ holds: [], sure: true }, who), rule = mealStop(who) ?? (can.ok ? null : can.rule);
  if (rule || !kept.some((m) => m.day >= today)) return { is: "none", rule };
  const fresh = refreshMeals(kept.filter((m) => m.day >= today), who, dishes);
  if (!fresh.ok) return { is: "none", rule: fresh.rule };
  const meals = kept.map((m) => (m.day < today || m.entry_id ? m : { ...fresh.meals.find(same(m))!, entry_id: null })), { times, why, ask } = mealTimes(who);
  return { is: "week", meals, counted: foodTarget(who).ok, times, why, ask };
}

/** Another meal in this one's place, or null when nothing else fits or it was already eaten. */
export function swapPlanned(held: Held, meals: readonly PlannedMeal[], meal: PlannedMeal, dishes: MealDish[]): PlannedMeal[] | null {
  if (meals.find(same(meal))?.entry_id) return null;
  const next = swapMeal([...meals], meal.day, meal.slot, personOf(held), dishes);
  return next && meals.map((m) => (m.entry_id ? m : { ...next.find(same(m))!, entry_id: null }));
}

let writing: Promise<unknown> = Promise.resolve();
/** One after another, so that two quick taps log one meal. */
const inTurn = <T,>(run: () => Promise<T>): Promise<T> => { const next = writing.then(run); writing = next.catch(() => {}); return next; };
/** Logs it as eaten, at its own time or now if that is still to come. */
export const eatMeal = (store: DeviceStore, held: Held, meal: PlannedMeal, dishes: MealDish[]) => inTurn(async () => {
  if (store.meals().find(same(meal))?.entry_id) return;
  const who = personOf(held), its = atClock(meal.day, mealTimes(who).times[meal.slot], held.zone), at = Math.min(+its, Math.max(+held.now, +atClock(meal.day, "00:00", held.zone)));
  const e = await store.add({ kind: "meal", data: { slot: meal.slot, items: mealItems(meal, dishes, foodTarget(who).ok) }, source: "tap", sure: "said", happened_at: new Date(at).toISOString() });
  await store.saveMeals(store.meals().map((m) => (same(meal)(m) ? { ...meal, entry_id: e.id } : m)));
});
/** Not eaten after all. */
export const uneatMeal = (store: DeviceStore, meal: PlannedMeal) => inTurn(async () => { if (!meal.entry_id) return; await store.remove(meal.entry_id); await store.saveMeals(store.meals().map((m) => (same(meal)(m) ? { ...m, entry_id: null } : m))); });

/** That time of day, on that day, where this person is. */
function atClock(day: string, clock: string, zone: string): Date {
  const guess = new Date(`${day}T${clock}:00Z`), there = new Date(`${new Intl.DateTimeFormat("sv-SE", { timeZone: zone, dateStyle: "short", timeStyle: "medium" }).format(guess).replace(" ", "T")}Z`);
  return new Date(+guess - (+there - +guess));
}

let plates: MealDish[] | null = null, asked = false, lost = false;
const tellers = new Set<() => void>(), tell = () => tellers.forEach((t) => t());
const fetchPlates = () => { asked = true; lost = false; fetch("/api/food/plates").then((r) => (r.ok ? (r.json() as Promise<MealDish[]>) : Promise.reject(new Error(String(r.status))))).then((all) => { plates = all; tell(); }).catch(() => { asked = false; lost = true; tell(); }); };
const watch = (t: () => void) => { tellers.add(t); if (!asked) fetchPlates(); return () => void tellers.delete(t); };
/** The dishes a week can be made of. Kept by the browser, so they are there with no signal after the first time. */
export function usePlates(): { dishes: MealDish[] | null; failed: boolean } {
  const dishes = useSyncExternalStore(watch, () => plates, () => null), failed = useSyncExternalStore(watch, () => lost, () => false);
  return { dishes, failed };
}
