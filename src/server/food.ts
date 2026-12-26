import "server-only";
import type { Small } from "@taal/rules";
import dishes from "../../content/food/dishes.json";
import small from "../../content/food/small.json";

/** A dish in the middle of a line: "2 roti, 1 bowl curd". Malabar is a place. */
const inLine = (name: string) => (name.startsWith("Malabar") ? name : name.charAt(0).toLowerCase() + name.slice(1));

/** What a page may need of the food table: what each dish is called, and the small changes a week can offer. */
export interface FoodWords { dishes: Record<string, string>; small: Small[]; words: Record<string, string> }
const inWords = (names: Record<string, string | undefined>, language: string) => names[language] ?? names.en!;
export const foodWords = (language: string): FoodWords => ({
  dishes: Object.fromEntries(dishes.dishes.map((d) => [d.id, inLine(inWords(d.names, language))])),
  small: small.ideas.map((s) => ({ id: s.id, holds: s.holds as Small["holds"], food_types: s.suits as Small["food_types"], helps: s.helps })),
  words: Object.fromEntries(small.ideas.map((s) => [s.id, inWords(s.words, language)])),
});
