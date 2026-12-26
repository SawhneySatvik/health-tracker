// Works out content/food/dishes.json from recipes.ts and ingredients.json. No number is typed in by hand.
//   node --experimental-transform-types tools/food/make.ts          writes the file
//   node --experimental-transform-types tools/food/make.ts look     prints a table to check by eye
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import type { Dish, Holds } from "../../packages/rules/src/food.ts";
import { NAMES } from "./names.ts";
import { RECIPES, type Recipe, type Unit } from "./recipes.ts";

/** A dish in our table: what `packages/rules` needs, and what the reader of logs needs to find it and weigh it. */
export interface TableDish extends Dish {
  /** Every other way it is said or spelled, in any script. */ heard_as: string[];
  /** Words that only might mean this dish. Found, but marked as a guess. */ heard_loosely?: string[];
  unit: Unit;
  /** Grams for the other measures people use for it. */ also?: Partial<Record<Unit, number>>;
}
interface Ingredient { id: string; fdc_id?: number; holds: Holds[]; usda?: string; kcal: number; protein_g: number; fat_g: number; made?: { from: Record<string, number>; keeps: { fat_g: number; protein_g: number; rest?: number } }; stand_in?: string }

/** The extra names, by dish. */
const MORE = new Map<string, Record<string, string>>();
for (const [language, all] of Object.entries(NAMES)) for (const one of all.split("; ")) { const [id, name] = one.split("="); MORE.set(id, { ...MORE.get(id), [language]: name }); }
for (const id of MORE.keys()) if (!RECIPES.some((r) => r.id === id)) throw new Error(`No dish called ${id}`);

const file = JSON.parse(readFileSync(new URL("./ingredients.json", import.meta.url), "utf8")) as { ingredients: Ingredient[] };
const RAW = new Map(file.ingredients.map((i) => [i.id, i]));
/** Fat that a cook pours in. It differs most from kitchen to kitchen. */
const POURED = new Set(["oil", "mustard_oil", "coconut_oil", "sesame_oil", "ghee", "butter", "cream"]);
const SLOTS = { b: "breakfast", l: "lunch", s: "snack", d: "dinner" } as const;

function per100(id: string): { kcal: number; protein_g: number } {
  const i = RAW.get(id);
  if (!i) throw new Error(`No ingredient called ${id}`);
  if (!i.made) return i;
  // Fat gives 9 kcal a gram and protein 4. The rest of the energy is milk sugar.
  let kcal = 0, protein = 0;
  for (const [from, grams] of Object.entries(i.made.from)) {
    const m = RAW.get(from)!, fat = (m.fat_g * grams / 100) * i.made.keeps.fat_g, p = (m.protein_g * grams / 100) * i.made.keeps.protein_g;
    kcal += fat * 9 + p * 4 + (i.made.keeps.rest ?? 0) * Math.max(0, m.kcal - m.fat_g * 9 - m.protein_g * 4) * grams / 100; protein += p;
  }
  return { kcal, protein_g: protein };
}
const step = (n: number) => (n < 20 ? 1 : 5);
const range = (middle: number, spread: number, by: number): [number, number] => [Math.floor((middle * (1 - spread)) / by) * by, Math.ceil((middle * (1 + spread)) / by) * by].map((n) => Math.round(n * 10) / 10) as [number, number];

export function dish(r: Recipe): TableDish {
  let kcal = 0, poured = 0, protein = 0;
  for (const [id, grams] of Object.entries(r.of)) { const v = per100(id), k = (v.kcal * grams) / 100; kcal += k; protein += (v.protein_g * grams) / 100; if (POURED.has(id)) poured += k; }
  const part = r.grams / r.makes, k = kcal * part, p = protein * part;
  // A tenth either way for size, and up to a third of the poured fat. Never less than 15 percent, never more than 20.
  const spread = Math.min(0.2, Math.max(0.15, 0.1 + (0.3 * poured) / (kcal || 1)));
  const holds = [...new Set([...Object.keys(r.of).flatMap((id) => RAW.get(id)!.holds), ...(r.holds ?? [])])].sort();
  const words = (s?: string) => (s ?? "").split(",").map((w) => w.trim()).filter(Boolean);
  return {
    id: r.id, names: { ...MORE.get(r.id), ...r.names }, heard_as: words(r.heard), ...(r.loosely && { heard_loosely: words(r.loosely) }), holds, sure: r.sure ?? true,
    slots: [...r.slots].map((s) => SLOTS[s as keyof typeof SLOTS]), measure: r.measure, unit: r.unit, grams: r.grams, ...(r.also && { also: r.also }),
    kcal: range(k, spread, step(k)), protein_g: range(p, 0.15, p < 5 ? 0.1 : 0.5),
  };
}
export const ABOUT = "Estimates made by us, checked by nobody. Numbers are for one `measure`, worked out by tools/food/make.ts from our own recipes and USDA FoodData Central (public domain). Real plates differ with size and oil. `holds` leans towards saying yes. Names have not been checked by speakers. Don't edit this file: change tools/food/recipes.ts and run the script.";
export const table = (): string => `{\n "about": ${JSON.stringify(ABOUT)},\n "checked_by": null,\n "dishes": [\n${RECIPES.map((r) => `  ${JSON.stringify(dish(r))}`).join(",\n")}\n ]\n}\n`;

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  if (process.argv[2] === "look") for (const d of RECIPES.map(dish)) console.log(d.id.padEnd(22), d.measure.padEnd(20), String(d.grams).padStart(4), "g", d.kcal.join("-").padStart(9), "kcal", d.protein_g.join("-").padStart(10), "g", `${Math.round(((d.kcal[0] + d.kcal[1]) / 2 / d.grams) * 100)}/100g`.padStart(9), d.sure ? "" : "unsure", d.holds.join(","));
  else { writeFileSync(new URL("../../content/food/dishes.json", import.meta.url), table()); console.log(`${RECIPES.length} dishes written.`); }
}
