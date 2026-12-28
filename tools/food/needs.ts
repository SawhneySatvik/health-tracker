// Works out content/food/needs.json: what has to be bought for one measure of each dish a week of meals can be made of, in raw grams, from our own recipes.
//   node --experimental-transform-types tools/food/needs.ts
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { PLANNED } from "./planned.ts";
import { RECIPES } from "./recipes.ts";

const shelf = JSON.parse(readFileSync(new URL("../../content/food/shelf.json", import.meta.url), "utf8")) as { items: Record<string, { aisle: string }> };
/** The nutrition table has one row for several things that a shop keeps apart. */
const SAME: Record<string, string> = { boiled_egg: "egg", chicken_breast: "chicken", fatty_fish: "fish", mustard_oil: "oil", sesame_oil: "oil", coconut_oil: "oil", chickpea: "chana_dal", sprouted_moong: "moong_whole" };
const HERE: Record<string, Record<string, string>> = { chole: { chickpea: "chickpea" }, kala_chana: { chickpea: "kala_chana" }, roasted_chana: { chickpea: "roasted_chana" }, sattu: { besan: "sattu" }, dalia: { atta: "dalia" }, pesarattu: { moong_dal: "moong_whole" } };
/** Bought as it is, not made. */
const READY: Record<string, string> = { khakhra: "khakhra" };
/** A gram of dry moong gives about two and a half of sprouts. */
const DRY: Record<string, number> = { sprouted_moong: 0.4 };

export const needs = (): Record<string, Record<string, number>> => Object.fromEntries(PLANNED.map((id) => {
  const r = RECIPES.find((x) => x.id === id); if (!r) throw new Error(`No recipe for ${id}`);
  if (READY[id]) return [id, { [READY[id]]: r.grams }];
  const out: Record<string, number> = {};
  for (const [raw, grams] of Object.entries(r.of)) {
    const item = HERE[id]?.[raw] ?? SAME[raw] ?? raw; if (!shelf.items[item]) throw new Error(`${id} needs ${item}, which isn't on the shelf`);
    out[item] = Math.max(0.1, Math.round(((out[item] ?? 0) + (grams * (DRY[raw] ?? 1) * r.grams) / r.makes) * 10) / 10); // a pinch is something too
  }
  return [id, out];
}));
export const written = () => `{\n "about": "Raw grams of each thing for one measure of a dish. Made by tools/food/needs.ts from our own recipes. Checked by nobody.",\n "needs": {\n${Object.entries(needs()).map(([id, n]) => `  ${JSON.stringify(id)}: ${JSON.stringify(n)}`).join(",\n")}\n }\n}\n`;
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) { writeFileSync(new URL("../../content/food/needs.json", import.meta.url), written()); console.log(`${PLANNED.length} dishes`); }
