// What medicines change in a plan. Meals and workouts move. The medicine never does.
import { lowersSugar, medicineRow } from "./gate.ts";
import type { Medicine } from "./types.ts";

export type Slot = "breakfast" | "lunch" | "dinner";
export type MealTimes = Record<Slot, string>;
export const USUAL_MEALS: MealTimes = { breakfast: "08:30", lunch: "13:30", dinner: "20:30" };

export const minutesOf = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
export const clockOf = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(Math.round(m) % 60).padStart(2, "0")}`;

/** Every caution that applies, as the row's id. The words come from the table, never from a model. */
export function cautions(medicines: Medicine[]): { id: string; name: string; caution: string; source: string | null }[] {
  return medicines.filter((m) => m.active).map((m) => {
    const row = medicineRow(m);
    return row ? { id: row.id, name: m.name, caution: row.caution, source: row.source } : { id: "unknown", name: m.name, caution: "", source: null };
  });
}

/** Meals, moved to sit well with the medicines. Low sugar wins over everything: those meals stay where they are. */
export function placeMeals(medicines: Medicine[], usual: MealTimes = USUAL_MEALS): { meals: MealTimes; why: { slot: Slot; why: string }[]; ask: string[] } {
  const meals = { ...usual }, why: { slot: Slot; why: string }[] = [], ask: string[] = [];
  const now = medicines.filter((m) => m.active).map((m) => ({ m, row: medicineRow(m) }));
  const fixed = lowersSugar(medicines);
  for (const { m, row } of now) for (const at of m.times) {
    const t = minutesOf(at);
    if (row?.meal === "breakfast_after_30_to_60_min") {
      const wait = minutesOf(meals.breakfast) - t;
      if (wait < 0 || wait >= 30) continue;
      if (fixed) { if (!ask.includes("two_meal_times")) ask.push("two_meal_times"); continue; }
      meals.breakfast = clockOf(t + 30); why.push({ slot: "breakfast", why: `medicine:${row.id}` });
    }
  }
  for (const { m, row } of now) for (const at of m.times) {
    if (row?.meal !== "with" && m.food !== "with") continue;
    const t = minutesOf(at);
    const slot = (Object.keys(meals) as Slot[]).sort((a, b) => Math.abs(minutesOf(meals[a]) - t) - Math.abs(minutesOf(meals[b]) - t))[0];
    const off = minutesOf(meals[slot]) - t;
    // Already moved for another medicine, too far to move, or later for someone whose meals must not wait.
    if (!off || Math.abs(off) > 60 || why.some((w) => w.slot === slot) || (fixed && off < 0)) continue;
    meals[slot] = clockOf(t); why.push({ slot, why: `medicine:${row?.id ?? "with_food"}` });
  }
  return { meals, why, ask };
}

/** How long food counts as "eaten", for someone whose medicine lowers sugar. Ours. */
export const EATEN_WITHIN_HOURS = 3;
export type Before = "sugar_checked" | "eaten" | "snack_near";
/** What must be answered yes before a workout may start. Nothing for most people. A no, or "not sure", means it doesn't start. */
export function beforeWorkout(medicines: Medicine[], lastMeal: string | null, now: Date): Before[] {
  if (!lowersSugar(medicines)) return [];
  const eaten = lastMeal !== null && +now - Date.parse(lastMeal) >= 0 && +now - Date.parse(lastMeal) <= EATEN_WITHIN_HOURS * 3_600_000;
  return ["sugar_checked", ...(eaten ? [] : ["eaten" as const]), "snack_near"];
}
