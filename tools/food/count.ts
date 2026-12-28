// Which dishes the planner uses most, by its own count: a week from every Monday of a year, for each way of eating, for a small and a large body.
// The first 30 have a drawing of their own (tools/food/draw/dishes.mjs), and src/plate/plate.test.ts holds us to it.
//   node --experimental-transform-types tools/food/count.ts
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { makeMeals, type Meal, type MealDish, type Setup } from "../../packages/rules/src/index.ts";

export const DISHES = JSON.parse(readFileSync(new URL("../../content/food/dishes.json", import.meta.url), "utf8")).dishes as MealDish[];
/** Every Monday of a year. The day is what makes one week unlike another, so there have to be many. */
export const MONDAYS = Array.from({ length: 52 }, (_, n) => new Date(Date.UTC(2026, 11, 28 + n * 7)).toISOString().slice(0, 10));

/** Every meal of all those weeks: everybody's way of eating, a small and a large body. */
export function weeks(starts = MONDAYS): Meal[][] {
  const all: Meal[][] = [];
  for (const food_type of ["veg", "egg", "all", "vegan", "jain"] as const) for (const [sex, height_cm, weight_kg] of [["woman", 155, 52], ["man", 176, 82]] as const) for (const start of starts) {
    const setup: Setup = { goal: "move", days: 3, minutes: 30, place: "home", kit: [], food_type, screen: Array(8).fill(false) as Setup["screen"], doctor_agreed: false, height_cm, weight_kg, sex, time_zone: "Asia/Kolkata", meal_times: null };
    const r = makeMeals({ setup, concerns: [], medicines: [], marks: [], age: 34 }, start, DISHES); if (r.ok) all.push(r.meals);
  }
  return all;
}
/** How often each dish is on a plate, the most used first. */
export function counted(all = weeks()): [string, number][] {
  const n = new Map<string, number>(); for (const m of all.flat()) for (const p of m.parts) n.set(p.dish, (n.get(p.dish) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const all = weeks(), list = counted(all), sum = list.reduce((t, x) => t + x[1], 0); let run = 0; console.log(`${all.length} weeks, ${list.length} dishes, ${sum} places on a plate`);
  list.forEach(([id, c], i) => { run += c; console.log(String(i + 1).padStart(3), id.padEnd(20), String(c).padStart(6), `${((run / sum) * 100).toFixed(1)}%`.padStart(7)); });
}
