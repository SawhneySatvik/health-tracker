import "server-only";
import type { Small } from "@taal/rules";
import dishes from "../../content/food/dishes.json";
import small from "../../content/food/small.json";
import mr from "../../content/words/food.mr.json" with { type: "json" };
import ta from "../../content/words/food.ta.json" with { type: "json" };
import gu from "../../content/words/food.gu.json" with { type: "json" };
import kn from "../../content/words/food.kn.json" with { type: "json" };
import od from "../../content/words/food.od.json" with { type: "json" };
import ml from "../../content/words/food.ml.json" with { type: "json" };
import bn from "../../content/words/food.bn.json" with { type: "json" };
import te from "../../content/words/food.te.json" with { type: "json" };

/** A dish in the middle of a line: "2 roti, 1 bowl curd". Malabar is a place. */
const inLine = (name: string) => (name.startsWith("Malabar") ? name : name.charAt(0).toLowerCase() + name.slice(1));

/** What a page may need of the food table: what each dish is called, and the small changes a week can offer. */
export interface FoodWords { dishes: Record<string, string>; small: Small[]; words: Record<string, string> }
/** Names that Sarvam's models put into a language, where the food table has none. `pnpm -s languages write` makes these files. */
const MADE: Record<string, { dishes: Record<string, string | undefined>; small: Record<string, string | undefined> } | undefined> = { te, bn, mr, ta, gu, kn, od, ml };
const inWords = (names: Record<string, string | undefined>, made: string | undefined, language: string) => names[language] ?? made ?? names.en!;
export const foodWords = (language: string): FoodWords => ({
  dishes: Object.fromEntries(dishes.dishes.map((d) => [d.id, inLine(inWords(d.names, MADE[language]?.dishes[d.id], language))])),
  small: small.ideas.map((s) => ({ id: s.id, holds: s.holds as Small["holds"], food_types: s.suits as Small["food_types"], helps: s.helps })),
  words: Object.fromEntries(small.ideas.map((s) => [s.id, inWords(s.words, MADE[language]?.small[s.id], language)])),
});
