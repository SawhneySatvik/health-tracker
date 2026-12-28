// Which meal the page opens with, and the days of a week of meals.
import type { MealSlot } from "@taal/rules";
import type { PlannedMeal } from "@taal/store";

/** Somebody who sits down an hour and a half late still finds that meal open. */
const LATE = 90;
const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
/** Before four at night it is still the evening before. */
const lateBy = (clock: string) => minutes(clock) + (clock < "04:00" ? 1440 : 0);
/** Its hour is gone: nobody sits down to it any more. */
export const isPast = (m: Pick<PlannedMeal, "day" | "slot">, today: string, clock: string, times: Readonly<Record<MealSlot, string>>) => m.day < today || (m.day === today && minutes(times[m.slot]) + LATE < lateBy(clock));
/** The meal that comes next today, or was just now. When all of today's are past: the last one that isn't logged, or simply the last. `clock` is the time where this person is. A meal of which only a part is logged is still open, so it is asked `whole` when there is an entry. */
export function nextMeal(meals: readonly PlannedMeal[], today: string, clock: string, times: Readonly<Record<MealSlot, string>>, whole: (m: PlannedMeal) => boolean = () => true): PlannedMeal | null {
  const mine = meals.filter((m) => m.day === today), open = mine.filter((m) => !m.entry_id || !whole(m));
  return open.find((m) => !isPast(m, today, clock, times)) ?? open.at(-1) ?? mine.at(-1) ?? meals[0] ?? null;
}
export const daysOf = (meals: readonly PlannedMeal[]): string[] => [...new Set(meals.map((m) => m.day))].sort();
