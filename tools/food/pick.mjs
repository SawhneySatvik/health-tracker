// Fills tools/food/ingredients.json with values from USDA FoodData Central (SR Legacy, public domain).
// Get FoodData_Central_sr_legacy_food_csv_2018-04.zip from fdc.nal.usda.gov, unzip it anywhere, then:
//   node tools/food/pick.mjs <that folder>
// Only the rows named in the file are kept. Delete the download afterwards.
import { createReadStream, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const folder = process.argv[2], file = new URL("./ingredients.json", import.meta.url);
if (!folder) { console.error("Name the folder that holds food.csv and food_nutrient.csv."); process.exit(1); }
const all = JSON.parse(readFileSync(file, "utf8"));
// Two of ours may share a row: flattened rice is rice.
const wanted = Map.groupBy(all.ingredients.filter((i) => i.fdc_id), (i) => String(i.fdc_id));
const NUTRIENT = { 1008: "kcal", 1003: "protein_g", 1004: "fat_g" };
const cells = (line) => [...line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g)].map((m) => m[1].replaceAll('""', '"'));
const read = async (name, each) => { for await (const line of createInterface({ input: createReadStream(`${folder}/${name}`) })) each(cells(line)); };

const found = new Set();
await read("food.csv", ([id, , description]) => { for (const i of wanted.get(id) ?? []) { i.usda = description; found.add(id); } });
await read("food_nutrient.csv", ([, id, nutrient, amount]) => { const k = NUTRIENT[nutrient]; if (k) for (const i of wanted.get(id) ?? []) i[k] = Number(amount); });
const bad = [...wanted.values()].flat().filter((i) => !found.has(String(i.fdc_id)) || !Object.values(NUTRIENT).every((k) => Number.isFinite(i[k])));
if (bad.length) { console.error("Not found, or a value is missing:", bad.map((i) => `${i.id} ${i.fdc_id}`).join(", ")); process.exit(1); }
writeFileSync(file, `{\n${Object.entries(all).filter(([k]) => k !== "ingredients").map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)},\n`).join("")} "ingredients": [\n${all.ingredients.map((i) => `  ${JSON.stringify(i)}`).join(",\n")}\n ]\n}\n`);
console.log(`${[...wanted.values()].flat().length} ingredients filled.`);
