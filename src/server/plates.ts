import "server-only";
import { PLATES, type MealDish } from "@taal/rules";
import file from "../../content/food/dishes.json";

const KNOWN = new Set([...[PLATES.breakfast, PLATES.lunch, PLATES.dinner].flatMap((m) => [...Object.keys(m), ...Object.values(m).flatMap((r) => r.with ?? [])]), ...PLATES.bread, ...PLATES.rice, ...PLATES.veg, ...PLATES.cool, ...PLATES.fruit, ...PLATES.bite, "sattu", "dates", "banana", "almonds", "milk"]);
/** The dishes a week of meals can be made of, with what the rules need to know about each. Their names come with the food words. */
export const plates = (): MealDish[] => (file.dishes as unknown as MealDish[]).filter((d) => KNOWN.has(d.id)).map(({ id, holds, sure, slots, grams, kcal, protein_g, unit }) => ({ id, holds, sure, slots, grams, kcal, protein_g, unit }));
