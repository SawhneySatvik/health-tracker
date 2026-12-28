"use client";
// A week of meals, made by the rules on this device when someone asks for one. No model has a part in it, and nothing is sent.
import { dishAllowed, foodTarget, makeMeals, mealItems, mealStop, mealTimes, PLATES, refreshMeals, swapMeal, type MealDish, type MealSlot, type MealWeek } from "@taal/rules";
import { dayOf, type DeviceStore, type Entry, type PlannedMeal } from "@taal/store";
import { useSyncExternalStore } from "react";
import { personOf, underAge, type Held } from "./person";

/** `rule` is why there can be no week for this person, or null when they only have to ask. */
export type MealsNow = { is: "none"; rule: string | null } | { is: "week"; meals: PlannedMeal[]; counted: boolean; times: Record<MealSlot, string>; why: Partial<Record<MealSlot, string>>; ask: string[] };
const same = (a: Pick<PlannedMeal, "day" | "slot">) => (b: Pick<PlannedMeal, "day" | "slot">) => a.day === b.day && a.slot === b.slot;
const planned = (w: MealWeek): { ok: true; meals: PlannedMeal[] } | { ok: false; rule: string } => (w.ok ? { ok: true, meals: w.meals.map((m) => ({ ...m, entry_id: null })) } : w);

/** Seven days from today. */
/** Taal is for adults: a child gets no week of meals and no calories, also after the year was put right. */
const ADULTS = "adults";
export const newMeals = (held: Held, dishes: MealDish[]) => underAge(held.profile, held.now) ? ({ ok: false, rule: ADULTS } as const) : planned(makeMeals(personOf(held), dayOf(held.now, held.zone), dishes));

/** The week as it may be shown now. What no longer suits this person is changed in the days to come. What was eaten, and the days gone by, stay. */
export function mealsNow(held: Held, week: readonly PlannedMeal[], dishes: MealDish[]): MealsNow {
  if (underAge(held.profile, held.now)) return { is: "none", rule: ADULTS };
  // Its line in the log was taken out on another page: then nothing of it is eaten, and it can be changed again.
  const kept = week.map((m) => (m.entry_id && !lineIn(held.entries, m) ? { ...m, entry_id: null } : m));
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

/** What can stand in for a dish that isn't the main one: bread for bread, a vegetable for a vegetable, and what else goes with this meal. */
function standIns(meal: PlannedMeal, dish: string): string[] {
  const { bread, rice, veg, cool, bite } = PLATES, row = meal.slot === "snack" ? undefined : PLATES[meal.slot][meal.parts[0].dish];
  const kinds = [bread, rice, veg, cool, bite].filter((k) => k.includes(dish)), near = [...kinds, ...(bread.includes(dish) ? [rice] : rice.includes(dish) ? [bread] : []), row?.with ?? [], ...(kinds.length ? [] : [meal.slot === "breakfast" ? [...cool, ...bite] : cool])];
  // what comes after it in its own list first, so that tapping again brings something new each time
  const turned = near.map((k) => { const at = k.indexOf(dish); return [...k.slice(at + 1), ...k.slice(0, Math.max(0, at))]; });
  return [...new Set(turned.flat())].filter((d) => d !== dish);
}
/** The most of it that anybody is offered, by what it is counted in. */
const MOST: Record<string, number> = { piece: 4, slice: 4, katori: 2, bowl: 1, plate: 1, glass: 1, handful: 1, serving: 2 };
/**
 * One dish of a meal for another. The rules have the last word: the day goes through the same check as a week that no longer suits somebody, and a dish they wouldn't leave there is passed over.
 * For the main dish it is the whole meal, because the rest was chosen to go with it. Null when nothing else fits, or some of the meal is logged.
 */
export function swapDish(held: Held, meals: readonly PlannedMeal[], meal: PlannedMeal, dish: string, dishes: MealDish[]): PlannedMeal[] | null {
  const now = meals.find(same(meal)), at = now?.parts.findIndex((p) => p.dish === dish) ?? -1; if (!now || now.entry_id || at < 0) return null;
  if (at === 0) return swapPlanned(held, meals, meal, dishes);
  const who = personOf(held), by = new Map(dishes.map((d) => [d.id, d])), old = by.get(dish), day = meals.filter((m) => m.day === meal.day), used = new Set(day.flatMap((m) => m.parts.map((p) => p.dish)));
  const energy = old ? ((old.kcal[0] + old.kcal[1]) / 2) * now.parts[at].n : 0, as = (m: { parts: PlannedMeal["parts"] }) => JSON.stringify(m.parts);
  let second: PlannedMeal[] | null = null;
  for (const id of standIns(now, dish)) {
    const d = by.get(id); if (!d || used.has(id)) continue;
    const n = Math.max(1, Math.min(MOST[d.unit] ?? 1, Math.round(energy / ((d.kcal[0] + d.kcal[1]) / 2 || 1)))), asked = day.map((m) => (m === now ? { ...m, parts: m.parts.map((p, i) => (i === at ? { dish: id, n } : p)) } : m));
    const r = refreshMeals(asked, who, dishes); if (!r.ok) continue;
    const mine = r.meals.find(same(meal))!; if (mine.parts[at]?.dish !== id || mine.parts.some((p) => p.dish === dish)) continue;
    // what is logged stays as it was eaten
    const next = meals.map((m) => { const made = r.meals.find(same(m)); return !made || m.entry_id ? m : { ...m, parts: made.parts }; });
    if (day.every((m) => m === now || m.entry_id || as(m) === as(next.find(same(m))!))) return next;
    second ??= next;
  }
  return second;
}

let writing: Promise<unknown> = Promise.resolve();
/** One after another, so that two quick taps log one meal. */
const inTurn = <T,>(run: () => Promise<T>): Promise<T> => { const next = writing.then(run); writing = next.catch(() => {}); return next; };
const eatenAt = (held: Held, meal: PlannedMeal) => new Date(Math.min(+atClock(meal.day, mealTimes(personOf(held)).times[meal.slot], held.zone), Math.max(+held.now, +atClock(meal.day, "00:00", held.zone)))).toISOString();
/** Logs it as eaten, at its own time or now if that is still to come. */
export const eatMeal = (store: DeviceStore, held: Held, meal: PlannedMeal, dishes: MealDish[]) => inTurn(async () => {
  const now = store.meals().find(same(meal)); if (now && lineIn(store.all(), now)) return;
  const e = await store.add({ kind: "meal", data: { slot: meal.slot, items: mealItems(meal, dishes, foodTarget(personOf(held)).ok) }, source: "tap", sure: "said", happened_at: eatenAt(held, meal) });
  await store.saveMeals(store.meals().map((m) => (same(meal)(m) ? { ...meal, entry_id: e.id } : m)));
});
type Logged = Entry<"meal">;
/** The line in the log that a planned meal points to. It may have been changed there since, and got another name, or been taken out: then there is none, and the meal can be eaten again. */
function lineIn(entries: readonly Entry[], meal: PlannedMeal): Logged | null {
  if (!meal.entry_id) return null;
  const all = entries.filter((e): e is Logged => e.kind === "meal"), of = (e: Logged) => e.day === meal.day && e.source === "tap" && e.data.slot === meal.slot;
  return all.find((e) => e.id === meal.entry_id) ?? all.find((e) => e.replaces === meal.entry_id) ?? all.find(of) ?? null;
}
/** Which dishes of a planned meal are in the log. */
export const loggedOf = (entries: readonly Entry[], meal: PlannedMeal): ReadonlySet<string> => new Set((lineIn(entries, meal)?.data.items ?? []).map((i) => i.dish));
/** Every dish of it is in the log. */
export const wholeOf = (entries: readonly Entry[], meal: PlannedMeal): boolean => { const has = loggedOf(entries, meal); return Boolean(meal.entry_id) && meal.parts.every((p) => has.has(p.dish)); };
/** These dishes of one meal, eaten or not after all. All that is eaten of a meal is one line in the log, and what somebody changed in that line stays. */
export const eatDishes = (store: DeviceStore, held: Held, meals: readonly PlannedMeal[], meal: PlannedMeal, which: readonly string[], eaten: boolean, dishes: MealDish[]) => inTurn(async () => {
  const kept = store.meals().some(same(meal)) ? store.meals() : [...meals], now = kept.find(same(meal)) ?? meal, shown = now.entry_id ? now : meal, line = lineIn(store.all(), now), had = line?.data.items ?? [];
  const next = eaten ? [...had, ...mealItems({ ...shown, parts: shown.parts.filter((p) => which.includes(p.dish) && !had.some((i) => i.dish === p.dish)) }, dishes, foodTarget(personOf(held)).ok)] : had.filter((i) => !which.includes(i.dish));
  const point = (entry_id: string | null) => store.saveMeals(kept.map((m) => (same(meal)(m) ? { ...shown, entry_id } : m)));
  if (!next.length) { if (line) await store.remove(line.id); return point(null); }
  if (!line) return point((await store.add({ kind: "meal", data: { slot: shown.slot, items: next }, source: "tap", sure: "said", happened_at: eatenAt(held, shown) })).id);
  if (next.length !== had.length) return point((await store.fix(line.id, { items: next })).id);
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
