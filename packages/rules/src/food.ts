// Food limits. A target that breaks one can't be made here, whoever asks.
import { medicineRow } from "./gate.ts";
import type { Concern, Medicine, Person, Setup } from "./types.ts";

/** Never less than this in a day, in kcal. */
export const FLOOR = { woman: 1200, man: 1500 } as const;
/** At most this far under what the body uses in a day. About half a kilo a week. */
export const LEAST_UNDER = 500;
/** With any of these, a professional sets the food target and we don't. */
export const FOOD_STOPS = [
  "pregnant", "just_gave_birth", "breastfeeding", "type_1_diabetes", "kidney", "liver", "heart_failure",
  "eating_disorder", "weight_loss_operation", "cancer_treatment", "losing_weight_unexplained",
] as const;

export const bmiOf = (kg: number, cm: number) => kg / (cm / 100) ** 2;
/** What a body uses lying still all day. The Mifflin-St Jeor sum. */
export const restingNeed = (sex: "woman" | "man", kg: number, cm: number, age: number) => 10 * kg + 6.25 * cm - 5 * age + (sex === "man" ? 5 : -161);
/** What it uses in an ordinary day: mostly sitting, or already moving most days. Our judgement, on the careful side. */
export const dayNeed = (resting: number, active: boolean) => resting * (active ? 1.55 : 1.4);

export type FoodTarget = { ok: true; kcal: [number, number]; protein_g: [number, number]; why: string[] } | { ok: false; rule: string };

const has = (concerns: Concern[], what: string) => concerns.some((c) => c.state !== "gone" && (c.what === what || (what === "pregnant" && c.kind === "pregnancy")));

/** A medicine we know lowers sugar. One we don't know may be a vitamin, and that is no reason to send someone to a doctor about food. Danger signs ask the wider `lowersSugar`. */
export const onSugarMedicine = (medicines: Medicine[]) => medicines.some((m) => m.active && medicineRow(m)?.condition === "sugar_lowering_medicine");
/** Why this person gets no food target from us, or null. Checked before any number is worked out. */
export function foodStop(who: { setup: Setup; concerns: Concern[]; medicines: Medicine[] }): string | null {
  const stop = FOOD_STOPS.find((s) => has(who.concerns, s));
  if (stop) return `see_someone:${stop}`;
  if (onSugarMedicine(who.medicines)) return "see_someone:sugar_lowering_medicine";
  if (who.setup.screen[3] !== false) return "see_someone:pregnant";
  // "Heart disease, a stroke, diabetes or kidney disease" is one question. Until we know which, it could be any of them.
  if (who.setup.screen[1] !== false && !who.setup.doctor_agreed) return "see_someone:screen_2";
  return null;
}

/** A day's food, as a range, or the reason there isn't one. */
export function foodTarget(who: Pick<Person, "setup" | "concerns" | "medicines" | "marks" | "age">): FoodTarget {
  const { setup: { height_cm, weight_kg, sex, goal, screen } } = who;
  if (who.marks.includes("no_weight_goals")) return { ok: false, rule: "no_weight_goals" };
  const stop = foodStop(who);
  if (stop) return { ok: false, rule: stop };
  if (!height_cm || !weight_kg) return { ok: false, rule: "ask:height_weight" };
  if (!who.age) return { ok: false, rule: "ask:birth_year" };
  const bmi = bmiOf(weight_kg, height_cm);
  if (bmi < 18.5) return { ok: false, rule: "see_someone:bmi_low" };
  if (bmi >= 35) return { ok: false, rule: "see_someone:bmi_high" };
  // Someone who didn't say gets the higher of every number.
  const kinds = sex ? [sex] : (["woman", "man"] as const);
  const resting = Math.max(...kinds.map((s) => restingNeed(s, weight_kg, height_cm, who.age!)));
  const uses = dayNeed(resting, screen[7] === true), floor = Math.max(...kinds.map((s) => FLOOR[s]), resting);
  const aim = goal === "lose" ? uses - LEAST_UNDER * 0.8 : uses;
  // The low end of the range is what must stay above the floor, not the middle.
  const low = Math.max(floor, aim - 100, uses - LEAST_UNDER), high = Math.max(low + 200, aim + 100);
  const per = goal === "stronger" ? [1.2, 1.6] : [0.8, 1.2];
  return {
    ok: true, kcal: [Math.ceil(low / 50) * 50, Math.ceil(high / 50) * 50], protein_g: [Math.round(per[0] * weight_kg), Math.round(per[1] * weight_kg)],
    why: [`goal:${goal}`, ...(aim - 100 < floor ? ["floor"] : [])],
  };
}

/** What a dish may hold. A closed list, so that code can compare it with an allergy. */
export const HOLDS = ["milk", "egg", "peanut", "tree_nut", "wheat", "soy", "sesame", "mustard", "gram", "coconut", "fish", "shellfish", "meat", "honey", "onion_garlic", "root", "mushroom"] as const;
export type Holds = (typeof HOLDS)[number];
export interface Dish {
  id: string; names: { en: string; hi?: string; [language: string]: string | undefined };
  /** Everything it is made with from the list above. */ holds: Holds[];
  /** False when recipes differ too much to be sure. Such a dish is never suggested to someone with an allergy. */ sure: boolean;
  slots: ("breakfast" | "lunch" | "snack" | "dinner")[];
  measure: string; grams: number; kcal: [number, number]; protein_g: [number, number];
}
const NOT_EATEN: Record<Setup["food_type"], Holds[]> = {
  all: [], egg: ["fish", "shellfish", "meat"], veg: ["egg", "fish", "shellfish", "meat"],
  vegan: ["egg", "fish", "shellfish", "meat", "milk", "honey"], jain: ["egg", "fish", "shellfish", "meat", "honey", "onion_garlic", "root", "mushroom"],
};
/** The words people use for an allergy, and everything it covers. "Nuts" means both kinds, because people mean both. */
const ALLERGY: [RegExp, Holds[]][] = [
  [/peanut|groundnut|moongphali|mungfali|मूंगफली|मूँगफली/i, ["peanut"]],
  [/\bnuts?\b|cashew|almond|walnut|pista|kaju|badam|akhrot|काजू|बादाम|मेवा|अखरोट/i, ["tree_nut", "peanut"]],
  [/milk|dairy|lactose|paneer|curd|doodh|dahi|दूध|दही|पनीर/i, ["milk"]], [/\beggs?\b|anda|अंडा|अंडे/i, ["egg"]],
  [/wheat|gluten|coeliac|celiac|gehu|गेहूं|गेहूँ/i, ["wheat"]], [/soy|सोया/i, ["soy"]], [/sesame|\btil\b|तिल/i, ["sesame"]], [/mustard|sarson|rai\b|सरसों/i, ["mustard"]],
  [/gram\b|besan|chana|chickpea|चना|बेसन/i, ["gram"]], [/coconut|nariyal|नारियल/i, ["coconut"]], [/shell|prawn|shrimp|crab|jhinga|झींगा/i, ["shellfish"]], [/fish|machh?li|मछली/i, ["fish", "shellfish"]],
  [/mushroom|मशरूम/i, ["mushroom"]],
];
/** What an allergy covers, or null when we don't know it. */
export function covers(what: string): Holds[] | null {
  if ((HOLDS as readonly string[]).includes(what)) return [what as Holds];
  const found = ALLERGY.filter(([words]) => words.test(what)).flatMap(([, h]) => h);
  return found.length ? [...new Set(found)] : null;
}

/** May we suggest this dish to this person? An allergy we don't know rules out everything, because we can't check it. */
export function dishAllowed(dish: Pick<Dish, "holds" | "sure">, who: { setup: Pick<Setup, "food_type">; concerns: Concern[] }): { ok: true } | { ok: false; rule: string } {
  const not = NOT_EATEN[who.setup.food_type].find((h) => dish.holds.includes(h));
  if (not) return { ok: false, rule: `food_type:${who.setup.food_type}` };
  const allergies = who.concerns.filter((c) => c.kind === "allergy" && c.state !== "gone");
  for (const a of allergies) {
    const all = covers(a.what);
    if (!all) return { ok: false, rule: "allergy_unknown" };
    if (!dish.sure) return { ok: false, rule: "dish_unsure" };
    if (all.some((h) => dish.holds.includes(h))) return { ok: false, rule: `allergy:${a.what}` };
  }
  return { ok: true };
}
