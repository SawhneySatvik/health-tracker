// A week of meals, put together by code from content/food/dishes.json. No model has a say in it, and it never tells anyone to eat less.
import { addDays } from "@taal/store";
import { dishAllowed, foodStop, foodTarget, onSugarMedicine, type Dish } from "./food.ts";
import { medicineRow } from "./gate.ts";
import { clockOf, minutesOf, placeMeals, USUAL_MEALS } from "./medicines.ts";
import type { Person } from "./types.ts";

export const MEAL_SLOTS = ["breakfast", "lunch", "snack", "dinner"] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];
/** A dish as the table has it. Its numbers are for one `unit` of it. */
export interface MealDish extends Omit<Dish, "names" | "measure"> { unit: string }
export interface Part { dish: string; n: number }
/** The first part is what the meal is about. `tried` is what this meal has been already, so that a swap brings something new. */
export interface Meal { day: string; slot: MealSlot; parts: Part[]; tried?: string[] }
type Who = Pick<Person, "setup" | "concerns" | "medicines" | "marks" | "age">;
type Range = [number, number];

// ---- What goes with what. Ours, from ordinary Indian meals. Sweets, fried snacks, soft drinks, pork and beef are never suggested.
interface Row { staple?: "bread" | "rice" | "any"; with?: string[] }
const POT: Record<string, Row> = {
  dal: { staple: "any" }, moong_dal: { staple: "any" }, masoor_dal: { staple: "any" }, chana_dal: { staple: "any" }, dal_makhani: { staple: "bread" }, rajma: { staple: "rice" }, chole: { staple: "any" }, lobia: { staple: "any" },
  kadhi: { staple: "rice" }, sambar: { staple: "rice" }, dalma: { staple: "rice" }, pithla: { staple: "bread" }, soya_curry: { staple: "any" }, palak_paneer: { staple: "bread" }, matar_paneer: { staple: "bread" }, paneer_bhurji: { staple: "bread" }, tofu: { staple: "any" },
  egg_curry: { staple: "any" }, chicken_curry: { staple: "any" }, tandoori_chicken: { staple: "bread" }, grilled_chicken: { staple: "bread" }, mutton_curry: { staple: "any" }, keema: { staple: "bread" }, fish_curry: { staple: "rice" }, fish_fry: { staple: "rice" }, shorshe_ilish: { staple: "rice" }, prawn_curry: { staple: "rice" },
};
const WHOLE: Record<string, Row> = { khichdi: { with: ["curd"] }, curd_rice: {}, veg_pulao: { with: ["raita"] }, veg_biryani: { with: ["raita"] }, chicken_biryani: { with: ["raita"] }, egg_biryani: { with: ["raita"] }, bisi_bele_bath: { with: ["curd"] } };
export const PLATES = {
  breakfast: {
    idli: { with: ["sambar", "coconut_chutney", "curd"] }, rava_idli: { with: ["sambar", "curd"] }, dosa: { with: ["sambar", "coconut_chutney", "curd"] }, masala_dosa: { with: ["sambar"] }, onion_dosa: { with: ["sambar", "tomato_chutney"] }, ragi_dosa: { with: ["sambar", "coconut_chutney"] }, uttapam: { with: ["sambar", "coconut_chutney"] },
    pesarattu: { with: ["coconut_chutney"] }, adai: { with: ["coconut_chutney"] }, besan_chilla: { with: ["curd", "tomato_chutney"] }, poha: { with: ["sprouts", "milk", "banana"] }, upma: { with: ["milk", "banana"] }, oats: { with: ["banana", "almonds"] }, dalia: { with: ["milk"] }, chura_dahi: { with: ["banana"] }, pongal: { with: ["sambar"] },
    appam: { with: ["kala_chana", "milk"] }, idiyappam: { with: ["kala_chana", "milk"] }, puttu: { with: ["kala_chana", "banana"] }, paratha: { with: ["curd"] }, aloo_paratha: { with: ["curd"] }, gobi_paratha: { with: ["curd"] }, paneer_paratha: { with: ["curd"] }, thepla: { with: ["curd"] }, thalipeeth: { with: ["curd"] },
    tofu: { with: ["roti"] }, boiled_egg: { with: ["brown_bread", "banana"] }, omelette: { with: ["brown_bread", "roti"] }, egg_bhurji: { with: ["roti", "pav"] }, bread_omelette: { with: ["banana"] },
  } as Record<string, Row>,
  lunch: { ...POT, ...WHOLE, kala_chana: { staple: "any" }, paneer: { staple: "bread" }, curd: { staple: "rice" }, lemon_rice: { with: ["curd"] }, tamarind_rice: { with: ["curd"] }, coconut_rice: { with: ["curd"] } } as Record<string, Row>,
  dinner: { ...POT, ...WHOLE, egg_bhurji: { staple: "bread" }, curd: { staple: "rice" }, idli: { with: ["sambar", "coconut_chutney"] }, dosa: { with: ["sambar", "coconut_chutney"] }, uttapam: { with: ["sambar", "tomato_chutney"] }, litti: { with: ["baingan_bharta"] } } as Record<string, Row>,
  bread: ["roti", "jowar_roti", "missi_roti", "bajra_roti", "makki_roti"], rice: ["rice", "brown_rice", "jeera_rice"],
  veg: ["bhindi", "aloo_gobi", "baingan_bharta", "lauki", "tori", "karela", "cabbage_sabzi", "beans_poriyal", "carrot_poriyal", "pumpkin_sabzi", "saag", "aloo_methi", "avial", "mushroom_curry", "cucumber"],
  cool: ["curd", "buttermilk", "raita"],
  fruit: ["banana", "apple", "guava", "orange", "papaya", "pomegranate", "chikoo", "pineapple", "grapes"], bite: ["roasted_chana", "peanuts", "almonds", "makhana", "sprouts", "walnuts", "boiled_egg", "khakhra", "buttermilk", "dhokla", "milk"],
};
/** Plain as they are, so only when little else fits or more protein is needed. */
const PLAIN = ["tofu", "paneer", "curd", "boiled_egg", "paratha"];
/** What may join a meal when the day would otherwise be too little. */
const MORE: Record<MealSlot, string[]> = { breakfast: ["milk", "boiled_egg", "sprouts", "banana", "almonds", "tofu", "paneer"], lunch: ["curd", ...PLATES.bread, ...PLATES.rice, "tofu", "paneer"], snack: ["peanuts", "roasted_chana", "milk", "boiled_egg", "sattu", "dates", "banana", "almonds"], dinner: ["curd", ...PLATES.bread, ...PLATES.rice, "milk", "tofu"] };
/** Rice may join a meal of rotis, and rotis one of rice, the first kind that is open. Two kinds of roti, rice with idlis, or paneer beside paneer, nobody eats. */
const goesWith = (id: string, m: Meal, open: (id: string) => boolean): boolean => !(id === "paneer" && m.parts.some((p) => p.dish.includes("paneer"))) && [PLATES.bread, PLATES.rice].every((kind, n, both) => !kind.includes(id) || (kind.find(open) === id && !m.parts.some((p) => kind.includes(p.dish)) && m.parts.some((p) => both[1 - n].includes(p.dish))));
/** The usual number and the most, where it isn't one and two. */
const SIZE: Record<string, Range> = {
  roti: [2, 4], jowar_roti: [2, 3], missi_roti: [2, 3], bajra_roti: [2, 3], makki_roti: [2, 3], rice: [1, 3], brown_rice: [1, 3], idli: [3, 5], rava_idli: [2, 4], dosa: [2, 3], onion_dosa: [2, 3], ragi_dosa: [2, 3], uttapam: [2, 3], pesarattu: [2, 3], adai: [2, 3], besan_chilla: [2, 3],
  idiyappam: [3, 4], appam: [2, 3], thalipeeth: [2, 3], thepla: [3, 4], paratha: [2, 3], litti: [2, 3], boiled_egg: [1, 3], brown_bread: [2, 4], pav: [2, 3], khakhra: [2, 4], dhokla: [2, 4], dates: [2, 4], milk: [1, 1], almonds: [1, 1], walnuts: [1, 1], buttermilk: [1, 1], omelette: [1, 1], bread_omelette: [1, 1], chicken_biryani: [1, 1],
};
const size = (id: string): Range => SIZE[id] ?? [1, 2];
const MOST_PARTS = 6;
/** How much of a day each meal is, so that what is added is spread. Ours. */
const SHARE: Record<MealSlot, number> = { breakfast: 0.25, lunch: 0.33, snack: 0.12, dinner: 0.3 };

// ---- Who gets a week, and when they eat.
/** Food is part of the treatment here, so a whole week of it comes from their own doctor or dietitian. */
const TREATED = ["kidney", "liver", "heart_failure", "eating_disorder", "weight_loss_operation", "cancer_treatment"];
/** The answers that tell us which illness question two was about. */
const NAMED = ["heart", "type_1_diabetes", "type_2_diabetes"];
/** Why this person gets no week of meals from us, or null. */
export function mealStop(who: Who): string | null {
  const has = (what: string) => who.concerns.some((c) => c.state !== "gone" && c.what === what), treated = TREATED.find(has);
  if (treated) return `see_someone:${treated}`;
  // The table says it for warfarin: no diet plan without your doctor.
  const row = who.medicines.filter((m) => m.active).map(medicineRow).find((r) => r?.meal === "steady_greens");
  if (row) return `medicine:${row.id}`;
  if (foodStop(who) === "see_someone:screen_2" && !NAMED.some(has)) return "see_someone:screen_2";
  return null;
}

/** Tablets that need food get a meal at their time. The tablet never moves, and nobody whose sugar can drop is made to wait. */
export function mealTimes(who: Pick<Who, "setup" | "concerns" | "medicines">): { times: Record<MealSlot, string>; why: Partial<Record<MealSlot, string>>; ask: string[] } {
  const usual = who.setup.meal_times ?? USUAL_MEALS, fixed = onSugarMedicine(who.medicines) || who.concerns.some((c) => c.state !== "gone" && c.what === "type_1_diabetes");
  const first = placeMeals(who.medicines, usual), late = fixed && first.why.some((w) => minutesOf(first.meals[w.slot]) > minutesOf(usual[w.slot])), placed = late ? { meals: { ...usual }, why: [], ask: ["two_meal_times"] } : first, { lunch, dinner } = placed.meals;
  const times: Record<MealSlot, string> = { ...placed.meals, snack: clockOf((minutesOf(lunch) + minutesOf(dinner)) / 2) }, ask = [...placed.ask];
  const why: Partial<Record<MealSlot, string>> = Object.fromEntries(placed.why.map((w) => [w.slot, "medicine"]));
  for (const m of who.medicines.filter((x) => x.active)) for (const at of m.times) {
    const after = m.food === "after"; if (!after && m.food !== "with" && medicineRow(m)?.meal !== "with") continue;
    const t = minutesOf(at), eat = after ? t - 30 : t, gap = (s: MealSlot) => t - minutesOf(times[s]);
    if (MEAL_SLOTS.some((s) => (after ? gap(s) >= 15 && gap(s) <= 60 : Math.abs(gap(s)) <= 15))) continue;
    const free = (s: MealSlot) => !why[s] && (!fixed || eat <= minutesOf(times[s])), off = (s: MealSlot) => Math.abs(eat - minutesOf(times[s]));
    const near = [...MEAL_SLOTS].sort((a, b) => off(a) - off(b)).find((s) => free(s) && off(s) <= 60) ?? (!fixed && free("snack") && eat >= 0 ? "snack" : null);
    if (near) { times[near] = clockOf(eat); why[near] = "medicine"; } else if (!ask.includes("meal_for_medicine")) ask.push("meal_for_medicine");
  }
  return { times, why, ask };
}

// ---- Putting a plate together.
interface Kitchen { who: Who; dish: Map<string, MealDish>; ok: (id: string, slot: MealSlot) => boolean; target: { kcal: number; protein: number } | null }
/** Two hours either side of an iron tablet. From the NHS page the table names. */
const IRON_GAP = 120;
/** Raw sprouts carry germs that matter in pregnancy, and unripe papaya is best left alone. */
const NOT_PREGNANT = ["sprouts", "papaya"];
function kitchen(who: Who, dishes: MealDish[]): Kitchen {
  const dish = new Map(dishes.map((d) => [d.id, d])), t = foodTarget(who), { times } = mealTimes(who), stop = foodStop(who);
  const iron = who.medicines.filter((m) => m.active && medicineRow(m)?.meal === "away_from_tea_milk_eggs").flatMap((m) => m.times.map(minutesOf)), born = stop === "see_someone:pregnant" || who.concerns.some((c) => c.kind === "pregnancy" && c.state !== "gone");
  const near = (s: MealSlot) => iron.some((at) => Math.abs(at - minutesOf(times[s])) < IRON_GAP);
  const fits = new Set(dishes.filter((d) => dishAllowed(d, who).ok && !(born && NOT_PREGNANT.includes(d.id))).map((d) => d.id)), dry = new Set(MEAL_SLOTS.filter(near));
  const ok = (id: string, slot: MealSlot) => fits.has(id) && !(dry.has(slot) && dish.get(id)!.holds.some((h) => h === "milk" || h === "egg"));
  return { who, dish, ok, target: t.ok ? { kcal: t.kcal[0], protein: t.protein_g[0] } : null };
}
/** The same number for the same words, from 0 to 1. */
const chance = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32; };
const sum = (parts: Part[], k: Kitchen, of: "kcal" | "protein_g", end: 0 | 1 = 0) => Math.round(parts.reduce((t, p) => t + (k.dish.get(p.dish)?.[of][end] ?? 0) * p.n, 0) * 10) / 10;
/** Half the usual where the day can grow back from it, and the usual where nothing is counted. */
const start = (k: Kitchen, id: string): Part => ({ dish: id, n: k.target ? Math.ceil(size(id)[0] / 2) : size(id)[0] });

/** A whole meal around its first dish, with nothing in it that is already eaten that day. */
function plate(k: Kitchen, slot: MealSlot, day: string, main: string, used: Set<string>): Part[] {
  const taken = new Set([...used, main]), parts = [start(k, main)];
  const add = (from: string[] | undefined, turn = false) => { const open = (from ?? []).filter((id) => !taken.has(id) && k.ok(id, slot)), id = turn ? open.sort((a, b) => chance(day + slot + a) - chance(day + slot + b))[0] : open[0]; if (id) { taken.add(id); parts.push(start(k, id)); } return Boolean(id); };
  if (slot === "snack") { add(PLATES.bite, true); return parts; }
  const row = PLATES[slot][main];
  if (slot === "breakfast") { add(row?.with); return parts; }
  const bread = row?.staple === "bread" || (row?.staple === "any" && (PLATES.rice.some((r) => used.has(r)) || (!PLATES.bread.some((r) => used.has(r)) && chance(day + slot) < 0.6)));
  if (row?.staple && !add(bread ? PLATES.bread : PLATES.rice)) add(bread ? PLATES.rice : PLATES.bread);
  if (!row?.with?.some((id) => PLATES.veg.includes(id))) { if (!add(PLATES.veg.slice(0, -1), true)) add(["cucumber"]); }
  if (!add(row?.with) && slot === "lunch") add(PLATES.cool, true);
  return parts;
}

/** What is over once both floors are reached goes back off the plate, one measure at a time. Never below a floor. */
function trim(day: Meal[], k: Kitchen): Meal[] {
  const parts = day.flatMap((m) => m.parts), fits = (p: Part) => { const d = k.dish.get(p.dish)!; return p.n > start(k, p.dish).n && sum(parts, k, "kcal") - d.kcal[0] >= k.target!.kcal && sum(parts, k, "protein_g") - d.protein_g[0] >= k.target!.protein; };
  for (let p = parts.filter(fits).sort((a, b) => k.dish.get(b.dish)!.kcal[0] - k.dish.get(a.dish)!.kcal[0])[0]; p; p = parts.filter(fits)[0]) p.n--;
  return day;
}
/** Adds until even the lowest guess of the day is above both floors. Null when there is no more to add. */
function grow(day: Meal[], k: Kitchen, only?: MealSlot): Meal[] | null {
  if (!k.target) return day;
  const now = day.map((m) => ({ ...m, parts: m.parts.map((p) => ({ ...p })) }));
  for (let turn = 0; turn < 60; turn++) {
    const all = now.flatMap((m) => m.parts), short = { kcal: k.target.kcal - sum(all, k, "kcal"), protein: k.target.protein - sum(all, k, "protein_g") };
    if (short.kcal <= 0 && short.protein <= 0) return now;
    let best: { worth: number; put: () => void } | null = null;
    for (const m of now) {
      if (only && m.slot !== only) continue;
      const full = sum(m.parts, k, "kcal") / (k.target.kcal * SHARE[m.slot]);
      const weigh = (id: string, put: () => void, fresh: boolean) => {
        const d = k.dish.get(id)!, kcal = short.kcal > 0 ? Math.min(d.kcal[0], short.kcal) / short.kcal : -d.kcal[0] / k.target!.kcal, protein = short.protein > 0 ? Math.min(d.protein_g[0], short.protein) / short.protein : 0;
        const worth = kcal + protein * 1.5 - Math.max(0, full - 1) * 0.4 - (fresh ? 0.05 : 0) - (fresh && PLAIN.includes(id) ? 0.4 + chance(m.day + m.slot + id) * 0.5 : 0); if (!best || worth > best.worth) best = { worth, put };
      };
      for (const p of m.parts) if (p.n < size(p.dish)[1]) weigh(p.dish, () => { p.n++; }, false);
      const open = (id: string) => k.ok(id, m.slot) && !all.some((p) => p.dish === id);
      if (m.parts.length < MOST_PARTS) for (const id of MORE[m.slot]) if (open(id) && goesWith(id, m, open)) weigh(id, () => { m.parts.push({ dish: id, n: 1 }); }, true);
    }
    if (!best) return null;
    (best as { put: () => void }).put();
  }
  return null;
}

const mainsOf = (slot: MealSlot) => (slot === "snack" ? PLATES.fruit : Object.keys(PLATES[slot]));
/** How much protein a dish brings for what it weighs in kcal. */
const dense = (d: MealDish) => (d.protein_g[0] * 4) / Math.max(1, d.kcal[0]);
/** Which dish first: a new one before one eaten this week, and more protein when the day needs it. */
function order(k: Kitchen, slot: MealSlot, day: string, week: Meal[], push = 0): string[] {
  const times = (id: string) => week.filter((m) => m.day !== day && m.parts[0].dish === id).length, near = (id: string) => week.some((m) => (m.day === addDays(day, -1) || m.day === addDays(day, 1)) && m.parts[0].dish === id);
  const lunch = (id: string) => slot === "lunch" && week.some((m) => m.slot === "lunch" && (m.day === addDays(day, -1) || m.day === addDays(day, 1)) && m.parts[0].dish === id);
  const score = (id: string) => chance(day + slot + id) + times(id) * 1.5 + (near(id) ? 2 : 0) + (PLAIN.includes(id) ? 1.2 : 0) - push * dense(k.dish.get(id)!);
  return mainsOf(slot).filter((id) => k.ok(id, slot) && !lunch(id)).map((id) => ({ id, s: score(id) })).sort((a, b) => a.s - b.s).map((x) => x.id);
}
/** Lunch and dinner first: they have the most to fit. */
const BY_NEED: MealSlot[] = ["lunch", "dinner", "breakfast", "snack"];
const inOrder = (day: Meal[]) => [...day].sort((a, b) => MEAL_SLOTS.indexOf(a.slot) - MEAL_SLOTS.indexOf(b.slot));
const usedIn = (day: Meal[]) => new Set(day.flatMap((m) => m.parts.map((p) => p.dish)));

/** One day that reaches the floors and isn't far over, asking for more protein each time it can't. */
function oneDay(k: Kitchen, day: string, week: Meal[]): Meal[] | null {
  let best: { day: Meal[]; kcal: number } | null = null;
  for (const push of k.target ? [0, 1, 3, 9] : [0]) {
    const made: Meal[] = [];
    for (const slot of BY_NEED) {
      const used = usedIn(made), main = order(k, slot, day, [...week, ...made], push).find((id) => !used.has(id));
      if (!main) return null;
      made.push({ day, slot, parts: plate(k, slot, day, main, used) });
    }
    const full = grow(inOrder(made), k);
    if (!full || !k.target) { if (full) return full; continue; }
    const kcal = sum(trim(full, k).flatMap((m) => m.parts), k, "kcal");
    if (kcal <= k.target.kcal * 1.08) return full;
    if (!best || kcal < best.kcal) best = { day: full, kcal };
  }
  return best?.day ?? null;
}

export type MealWeek = { ok: true; meals: Meal[] } | { ok: false; rule: string };
const cantCheck = (who: Who): string | null => { const v = dishAllowed({ holds: [], sure: true }, who); return v.ok ? null : v.rule; };

/** Seven days of four meals from `start`, or the reason there isn't one. */
export function makeMeals(who: Who, start: string, dishes: MealDish[]): MealWeek {
  const stop = mealStop(who) ?? cantCheck(who);
  if (stop) return { ok: false, rule: stop };
  const k = kitchen(who, dishes), meals: Meal[] = [];
  for (let n = 0; n < 7; n++) { const day = oneDay(k, addDays(start, n), meals); if (!day) return { ok: false, rule: "too_few_dishes" }; meals.push(...day); }
  return { ok: true, meals };
}

/** Another meal in one place. The rest of the week stays, and the day still reaches the floors. Null when nothing else fits. */
export function swapMeal(meals: Meal[], day: string, slot: MealSlot, who: Who, dishes: MealDish[]): Meal[] | null {
  const old = meals.find((m) => m.day === day && m.slot === slot);
  if (!old || mealStop(who) || cantCheck(who)) return null;
  const k = kitchen(who, dishes), others = meals.filter((m) => m.day === day && m !== old), used = usedIn(others), now = old.parts[0].dish, all = order(k, slot, day, meals.filter((m) => m !== old)).filter((id) => id !== now && !used.has(id));
  const tried = [...(old.tried ?? []), now], fresh = all.filter((id) => !tried.includes(id));
  // Only this meal grows, if that is enough. A little more at another one is the second choice.
  for (const only of [slot, undefined]) for (const list of fresh.length ? [fresh, all] : [all]) for (const main of list) {
    const next: Meal = { day, slot, parts: plate(k, slot, day, main, used), tried: list === fresh ? tried : [now] }, full = grow(inOrder([...others, next]), k, only);
    if (full) return meals.map((m) => (m.day === day ? full.find((f) => f.slot === m.slot)! : m));
  }
  return null;
}

/** A week made earlier, for who this person is now. What still fits stays exactly as it was. */
export function refreshMeals(meals: Meal[], who: Who, dishes: MealDish[]): MealWeek {
  const stop = mealStop(who) ?? cantCheck(who);
  if (stop) return { ok: false, rule: stop };
  const k = kitchen(who, dishes); let week = meals;
  for (const day of [...new Set(meals.map((m) => m.day))]) {
    const fine = (m: Meal) => m.parts.every((p) => k.ok(p.dish, m.slot));
    let now = week.filter((m) => m.day === day);
    for (const m of now.filter((x) => !fine(x))) {
      const others = now.filter((x) => x !== m), used = usedIn(others), rest = week.filter((x) => x !== m), main = [m.parts[0].dish, ...order(k, m.slot, day, rest)].find((id) => mainsOf(m.slot).includes(id) && k.ok(id, m.slot) && !used.has(id));
      now = main ? inOrder([...others, { day, slot: m.slot, parts: plate(k, m.slot, day, main, used) }]) : others;
    }
    const full = now.length === MEAL_SLOTS.length ? grow(now, k) : null, next = full ?? oneDay(k, day, week.filter((m) => m.day !== day));
    if (!next) return { ok: false, rule: "too_few_dishes" };
    week = week.flatMap((m) => (m.day !== day ? [m] : m.slot === MEAL_SLOTS[0] ? next : []));
  }
  return { ok: true, meals: week };
}

/** What some meals come to. Null for everyone who gets no food numbers from us. */
export function mealNumbers(meals: Meal[], who: Who, dishes: MealDish[]): { kcal: Range; protein_g: Range } | null {
  if (!foodTarget(who).ok) return null;
  const k = { dish: new Map(dishes.map((d) => [d.id, d])) } as Kitchen, parts = meals.flatMap((m) => m.parts);
  return { kcal: [sum(parts, k, "kcal", 0), sum(parts, k, "kcal", 1)], protein_g: [sum(parts, k, "protein_g", 0), sum(parts, k, "protein_g", 1)] };
}

const round = ([a, b]: Range, n: number, by: number): Range => [Math.floor((a * n) / by) * by, Math.ceil((b * n) / by) * by];
/** A meal the way the log writes one down. Every "serving" in the table is two spoons of chutney. Someone who was shown no amounts told us what they ate and not how much, so none is made up. */
export const mealItems = (meal: Meal, dishes: MealDish[], counted: boolean) => meal.parts.flatMap((p) => {
  const d = dishes.find((x) => x.id === p.dish);
  return !d ? [] : !counted ? [{ dish: d.id, how_much: "some" }] : [{ dish: d.id, how_much: d.unit === "serving" ? `${p.n * 2} spoon` : `${p.n} ${d.unit}`, grams: round([d.grams * 0.85, d.grams * 1.15], p.n, 5), kcal: round(d.kcal, p.n, 5), protein_g: round(d.protein_g, p.n, 1) }];
});
