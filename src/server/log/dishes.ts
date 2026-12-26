import "server-only";
import type { Language } from "@taal/cards";
import { plain, type Dish } from "@taal/rules";
import file from "../../../content/food/dishes.json" with { type: "json" };
import { value, type Amount, type Unit } from "./numbers.ts";
import { at, list, WORDS, type Span, type Token } from "./words.ts";

export interface TableDish extends Dish { heard_as: string[]; heard_loosely?: string[]; unit: Unit; also?: Partial<Record<Unit, number>> }
export const DISHES = file.dishes as unknown as TableDish[];
export const DISH = new Map(DISHES.map((d) => [d.id, d]));
interface Name { dish: TableDish; loose: boolean }
export interface Found extends Name { span: Span }

const NAMES = new Map<string, Name>();
for (const dish of DISHES) {
  for (const n of dish.heard_loosely ?? []) NAMES.set(plain(n).join(" "), { dish, loose: true });
  for (const n of [...Object.values(dish.names), ...dish.heard_as]) NAMES.set(plain(n!).join(" "), { dish, loose: false });
}
const LONGEST = Math.max(...[...NAMES.keys()].map((n) => n.split(" ").length));
/** Endings that a language adds to a noun: "and", "of", "with", many. `a>b` puts back what the ending changed. */
const ENDINGS = Object.fromEntries(Object.entries(WORDS.endings).map(([language, all]) => [language, all.split(",").map((e) => { const [cut, back = ""] = e.split(">"); return { cut, back }; }).sort((a, b) => b.cut.length - a.cut.length)])) as Partial<Record<Language, { cut: string; back: string }[]>>;
/** Folding makes "late" a latte, "good" a gud and "am" an aam. And "naan" is "I" in Tamil. */
const LOOKS = new Set(WORDS.looks_like_food.split(",")), SMALL = [WORDS.no, WORDS.clock.minute, WORDS.clock.am, WORDS.clock.till].map(list), ME = list(WORDS.me);
const notFood = (t: Token[], i: number, language: Language) => LOOKS.has(t[i].raw.toLowerCase()) || SMALL.some((l) => at(l, t, i, { language, own: true })) || (at(ME, t, i, { language, own: true }) > 0 && t[i - 1]?.n === undefined && !(i && value(t, i - 1, language)));
const FILL = list(`${WORDS.fill},${WORDS.joins}`), SOME = list(WORDS.some), NOT_FOOD = list(WORDS.not_food);
const { staples, sides } = WORDS.together;

/** The dish by its name as spoken, whole words only. */
function named(words: string[], language: Language): Name | null {
  const whole = words.join(" "), exact = NAMES.get(whole);
  if (exact) return exact;
  for (const { cut, back } of [...(ENDINGS[language] ?? []), ...ENDINGS.en!]) if (whole.length > cut.length + 2 && whole.endsWith(cut)) { const n = NAMES.get(whole.slice(0, -cut.length) + back); if (n) return n; }
  return null;
}
/** Every dish in a part of the sentence, longest name first, and the words that are left over. */
export function dishesIn(t: Token[], s: Span, language: Language): { found: Found[]; left: number[] } {
  const found: Found[] = [], left: number[] = [], o = { language };
  for (let i = s.from; i < s.to; i++) {
    let hit: Found | null = null;
    for (let n = Math.min(LONGEST, s.to - i); n && !hit; n--) { const d = n === 1 && notFood(t, i, language) ? null : named(t.slice(i, i + n).map((x) => x.word), language); if (d) hit = { ...d, span: { from: i, to: i + n } }; }
    if (hit) { found.push(hit); i = hit.span.to - 1; continue; }
    const skip = at(FILL, t, i, o, s.to) || at(SOME, t, i, o, s.to); if (skip) i += skip - 1; else left.push(i);
  }
  return { found, left };
}
/** "Dal chawal" is two dishes. "Banana bread" is one that we don't know, though we know both words. */
export function together(found: Found[]): boolean {
  if (found.length < 2) return true;
  const { drinks, with_a_drink } = WORDS.together;
  if (found.some((f) => drinks.includes(f.dish.id)) && found.every((f) => drinks.includes(f.dish.id) || with_a_drink.includes(f.dish.id))) return true;
  const staple = found.filter((f) => staples.includes(f.dish.id)).length;
  return staple >= 1 && found.every((f) => staples.includes(f.dish.id) || sides.includes(f.dish.id));
}
/** Cuts "a hot", "some" and "my" from both ends of a dish we don't know. Nothing is left of "some food". */
export function trimmed(t: Token[], s: Span, language: Language): Span | null {
  const o = { language }; let { from, to } = s;
  while (from < to) { const n = at(FILL, t, from, o, to) || at(SOME, t, from, o, to); if (!n) break; from += n; }
  while (to > from && (at(FILL, t, to - 1, o, to) || at(SOME, t, to - 1, o, to))) to--;
  for (let i = from; i < to;) { const n = at(NOT_FOOD, t, i, o, to); if (!n) return { from, to }; i += n; }
  return null;
}

type Range = [number, number];
const step = (n: number) => (n < 20 ? 1 : 5);
const scaled = ([a, b]: Range, by: number, unit: (n: number) => number): Range => { const u = unit(((a + b) / 2) * by); return [Math.floor((a * by) / u + 1e-9) * u, Math.ceil((b * by) / u - 1e-9) * u].map((n) => Math.round(n * 10) / 10) as Range; };
const tidy = (n: number) => String(Math.round(n * 100) / 100);
/** More than this in one line is a wrong reading, or a number that was never an amount. */
const MOST_KCAL = 4000;
const ML = WORDS.ml_in as Partial<Record<Unit, number>>;

/** What this many of this measure weigh, from our table. Nothing when the table can't say. */
function grams(d: TableDish, a: { n: number; unit: Unit }): number | null {
  if (a.unit === d.unit) return a.n * d.grams;
  const also = d.also?.[a.unit]; if (also) return a.n * also;
  if (a.unit === "g" || a.unit === "ml") return a.n;
  if (a.unit === "kg" || a.unit === "litre") return a.n * 1000;
  // A cup of something we know by the katori: both are measures of the same thing.
  const want = ML[a.unit], have = ML[d.unit];
  return want && have ? (a.n * d.grams * want) / have : null;
}
export interface Item { dish: string; how_much: string; grams?: Range; kcal?: Range; protein_g?: Range }
/** One dish as it is written down. With no amount said it is the usual measure, and a guess. */
export function item(d: TableDish, a: Amount | null, loose: boolean): { item: Item; sure: "said" | "guess" } {
  // "A pizza" is a whole one, and our measure is a slice. Nobody said how much of it was theirs.
  if (a && a.unit === null && WORDS.together.whole.includes(d.id)) a = null;
  const usual = { n: 1, unit: d.unit }, asked = a && { n: a.n, unit: a.unit ?? (d.also?.piece && !["cup", "glass", "bowl", "packet"].includes(d.unit) ? "piece" as Unit : d.unit) };
  const g = asked && grams(d, asked), kcal = g ? ((d.kcal[0] + d.kcal[1]) / 2) * (g / d.grams) : 0;
  const good = asked && asked.n > 0 && kcal <= MOST_KCAL && !(asked.n > 30 && !["g", "ml"].includes(asked.unit));
  const use = good ? asked : usual, weight = good ? g : d.grams, by = weight ? weight / d.grams : 0;
  const numbers = weight ? { grams: scaled([weight * 0.85, weight * 1.15], 1, (n) => (n < 20 ? 1 : 5)), kcal: scaled(d.kcal, by, step), protein_g: scaled(d.protein_g, by, (n) => (n < 5 ? 0.1 : 0.5)) } : {};
  return { item: { dish: d.id, how_much: good ? `${tidy(use.n)} ${use.unit}` : d.measure, ...numbers }, sure: good && weight && !loose && !a?.two ? "said" : "guess" };
}
/** A dish that isn't in our table keeps its name. It gets no numbers, because we have none. */
export const unknown = (name: string, a: Amount | null): { item: Item; sure: "said" | "guess" } => ({ item: { dish: name, how_much: a ? `${tidy(a.n)}${a.unit ? ` ${a.unit}` : ""}` : "some" }, sure: a && !a.two ? "said" : "guess" });
