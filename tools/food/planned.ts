// Every dish a week of meals can be made of, read from the rules' own lists.
import { PLATES } from "../../packages/rules/src/index.ts";

const rows = [PLATES.breakfast, PLATES.lunch, PLATES.dinner];
export const PLANNED: string[] = [...new Set([...rows.flatMap((m) => [...Object.keys(m), ...Object.values(m).flatMap((r) => r.with ?? [])]), ...PLATES.bread, ...PLATES.rice, ...PLATES.veg, ...PLATES.cool, ...PLATES.fruit, ...PLATES.bite, "sattu", "dates", "banana", "almonds", "milk"])];
