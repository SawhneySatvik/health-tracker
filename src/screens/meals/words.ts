// A meal, in words. What is counted says how many. For someone who gets no food numbers from us, only the names.
import type { MealDish } from "@taal/rules";
import type { PlannedMeal } from "@taal/store";
import type { Say, WordKey } from "../shell/words";
import { there } from "../week/words";

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "2 dosa, 1 katori sambar". A piece is just a number, and a serving has no name worth saying. */
export function mealLine(meal: Pick<PlannedMeal, "parts">, o: { counted: boolean; names: Readonly<Record<string, string>>; dishes: readonly MealDish[] }, say: Say): string {
  return upper(meal.parts.map((p) => {
    const name = o.names[p.dish] ?? p.dish.replaceAll("_", " "), unit = o.dishes.find((d) => d.id === p.dish)?.unit ?? "piece", key = `unit.${unit}`;
    return !o.counted || unit === "serving" ? name : there(key) ? `${p.n} ${say(key)} ${name}` : `${p.n} ${name}`;
  }).join(", "));
}
/** A day in one line: what lunch and dinner are about. */
export const dayMeals = (meals: readonly PlannedMeal[], names: Readonly<Record<string, string>>): string => upper(meals.filter((m) => m.slot === "lunch" || m.slot === "dinner").map((m) => names[m.parts[0].dish] ?? m.parts[0].dish.replaceAll("_", " ")).join(", "));
/** Why there is no week, said without naming the illness. */
export const noMeals = (rule: string): WordKey => (rule === "adults" ? "setup.about.adult" : rule === "see_someone:screen_2" ? "meals.no.which" : rule === "allergy_unknown" ? "meals.no.allergy" : rule === "too_few_dishes" ? "meals.no.few" : "meals.no.doctor");
