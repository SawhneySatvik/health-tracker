import { readFileSync } from "node:fs";
import { addDays } from "@taal/store";
import { describe, expect, it } from "vitest";
import { dishAllowed, foodTarget, FLOOR, makeMeals, mealItems, mealNumbers, mealStop, mealTimes, MEAL_SLOTS, minutesOf, PLATES, refreshMeals, swapMeal, type Concern, type Meal, type MealDish, type Medicine, type Person, type Setup } from "../src/index.ts";

const dishes = JSON.parse(readFileSync(new URL("../../../content/food/dishes.json", import.meta.url), "utf8")).dishes as MealDish[], dish = new Map(dishes.map((d) => [d.id, d]));
const START = "2026-12-28", DAYS = Array.from({ length: 7 }, (_, n) => addDays(START, n));
type Who = Pick<Person, "setup" | "concerns" | "medicines" | "marks" | "age">;
const setup = (o: Partial<Setup> = {}): Setup => ({ goal: "move", days: 3, minutes: 30, place: "home", kit: [], food_type: "veg", screen: [false, false, false, false, false, false, false, false], doctor_agreed: false, height_cm: 165, weight_kg: 65, sex: "woman", time_zone: "Asia/Kolkata", meal_times: null, ...o });
const who = (o: { setup?: Partial<Setup>; concerns?: Concern[]; medicines?: Medicine[]; marks?: Who["marks"]; age?: number | null } = {}): Who => ({ setup: setup(o.setup), concerns: o.concerns ?? [], medicines: o.medicines ?? [], marks: o.marks ?? [], age: o.age === undefined ? 34 : o.age });
const med = (name: string, times = ["08:00"], food: Medicine["food"] = "any"): Medicine => ({ name, ingredient: "", times, food, active: true });
const has = (what: string, kind: Concern["kind"] = "condition"): Concern => ({ kind, what, state: "now" });
const week = (p: Who, start = START): Meal[] => { const r = makeMeals(p, start, dishes); if (!r.ok) throw new Error(r.rule); return r.meals; };
const TYPES = ["veg", "egg", "all", "vegan", "jain"] as const;

/** Everything that must hold for any week of meals. All that is wrong is gathered first, because it is asked of thousands of meals. */
function sound(meals: Meal[], p: Who, where = "") {
  const wrong: string[] = [], t = foodTarget(p), fits = new Map(dishes.map((d) => [d.id, dishAllowed(d, p).ok]));
  if (meals.map((m) => `${m.day} ${m.slot}`).join() !== DAYS.flatMap((d) => MEAL_SLOTS.map((s) => `${d} ${s}`)).join()) wrong.push("not four meals a day for seven days");
  for (const day of DAYS) {
    const today = meals.filter((m) => m.day === day), ids = today.flatMap((m) => m.parts.map((x) => x.dish)), n = mealNumbers(today, p, dishes);
    if (new Set(ids).size !== ids.length) wrong.push(`${day}: a dish twice in ${ids}`);
    for (const m of today) { if (!m.parts.length) wrong.push(`${day}: an empty ${m.slot}`); for (const x of m.parts) { if (!fits.get(x.dish)) wrong.push(`${day}: ${x.dish} isn't for them`); if (!Number.isInteger(x.n) || x.n < 1) wrong.push(`${day}: ${x.n} ${x.dish}`); } }
    if (!t.ok) { if (n) wrong.push(`${day}: numbers for someone who gets none`); continue; }
    if (n!.kcal[0] < t.kcal[0]) wrong.push(`${day}: ${n!.kcal[0]} kcal, under ${t.kcal[0]}`); if (n!.protein_g[0] < t.protein_g[0]) wrong.push(`${day}: ${n!.protein_g[0]} g of protein, under ${t.protein_g[0]}`);
  }
  const lunch = (d: string) => meals.find((m) => m.day === d && m.slot === "lunch")?.parts[0]?.dish;
  for (const d of DAYS.slice(1)) if (lunch(d) === lunch(addDays(d, -1))) wrong.push(`${d}: ${lunch(d)} for lunch again`);
  expect(wrong, where).toEqual([]);
}

describe("a week of meals", () => {
  it.each(TYPES)("holds for someone who eats: %s", (food_type) => { for (const goal of ["move", "lose", "stronger", "calm"] as const) for (const sex of ["woman", "man"] as const) sound(week(who({ setup: { food_type, goal, sex } })), who({ setup: { food_type, goal, sex } }), `${food_type} ${goal} ${sex}`); });
  it("never goes under the floors, whatever the size, or says plainly that it can't be made", () => {
    let made = 0; const not: string[] = [];
    for (const food_type of TYPES) for (const sex of ["woman", "man"] as const) for (const goal of ["lose", "stronger"] as const) for (const [cm, kg] of [[145, 42], [160, 72], [188, 88]]) for (const [age, active] of [[20, true], [75, false]] as const) {
      const p = who({ setup: { food_type, sex, goal, height_cm: cm, weight_kg: kg, screen: [false, false, false, false, false, false, false, active] }, age }), t = foodTarget(p), r = makeMeals(p, START, dishes);
      if (!r.ok) { not.push(`${food_type} ${sex} ${goal} ${cm} ${kg} ${age} ${r.rule}`); expect(r.rule).toBe("too_few_dishes"); continue; }
      made++; sound(r.meals, p, `${food_type} ${sex} ${goal} ${cm}cm ${kg}kg ${age}`);
      if (t.ok) expect(mealNumbers(r.meals.slice(0, 4), p, dishes)!.kcal[0]).toBeGreaterThanOrEqual(FLOOR[sex]);
    }
    expect(not.length / (made + not.length), not.slice(0, 5).join("; ")).toBeLessThan(0.1);
  }, 60_000);
  it("isn't far over what the body uses either", () => {
    for (const food_type of TYPES) for (const goal of ["lose", "move"] as const) {
      const p = who({ setup: { food_type, goal } }), t = foodTarget(p); if (!t.ok) throw new Error();
      const meals = week(p), all = DAYS.map((d) => mealNumbers(meals.filter((m) => m.day === d), p, dishes)!.kcal), middle = all.reduce((s, [a, b]) => s + (a + b) / 2, 0) / 7;
      expect(middle, `${food_type} ${goal}`).toBeLessThan(t.kcal[1] * 1.25);
    }
  });
  it("is the same week when it is made again, and another one next week", () => { expect(week(who())).toEqual(week(who())); expect(week(who(), addDays(START, 7)).map((m) => m.parts[0].dish)).not.toEqual(week(who()).map((m) => m.parts[0].dish)); });
  it("changes from day to day", () => { for (const slot of ["breakfast", "lunch", "dinner"] as const) expect(new Set(week(who()).filter((m) => m.slot === slot).map((m) => m.parts[0].dish)).size, slot).toBeGreaterThanOrEqual(5); });
  it("has something green, or a vegetable, at lunch and dinner", () => { for (const m of week(who({ setup: { food_type: "vegan" } })).filter((x) => x.slot === "lunch" || x.slot === "dinner")) expect(m.parts.some((p) => PLATES.veg.includes(p.dish)), m.parts.map((p) => p.dish).join()).toBe(true); });
  it("only knows dishes that are in the table, for the meals the table gives them", () => {
    const all = [...Object.keys(PLATES.breakfast), ...Object.keys(PLATES.lunch), ...Object.keys(PLATES.dinner), ...PLATES.veg, ...PLATES.fruit, ...PLATES.bite, ...PLATES.bread, ...PLATES.rice];
    expect(all.filter((id) => !dish.has(id))).toEqual([]);
    for (const slot of ["breakfast", "lunch", "dinner"] as const) expect(Object.keys(PLATES[slot]).filter((id) => !dish.get(id)!.slots.includes(slot)), slot).toEqual([]);
  });
});

describe("numbers", () => {
  it.each([["a mark", { marks: ["no_weight_goals"] as Who["marks"] }], ["pregnancy", { concerns: [has("pregnant", "pregnancy")] }], ["a sugar medicine", { medicines: [med("Lantus")] }], ["no height", { setup: { height_cm: null } }], ["no age", { age: null }]])("are not there at all with %s, and the week still is", (_, o) => {
    const p = who(o), r = makeMeals(p, START, dishes); if (!r.ok) throw new Error(r.rule);
    sound(r.meals, p); expect(JSON.stringify(r)).not.toMatch(/kcal|protein|gram/);
    for (const d of DAYS) expect(mealNumbers(r.meals.filter((m) => m.day === d), p, dishes)).toBeNull();
  });
});

describe("a meal in the log", () => {
  it("says how much in words the log knows, and nothing at all when it was never shown", () => {
    const meal: Meal = { day: START, slot: "breakfast", parts: [{ dish: "idli", n: 3 }, { dish: "coconut_chutney", n: 1 }] };
    expect(mealItems(meal, dishes, true)).toMatchObject([{ dish: "idli", how_much: "3 piece", kcal: [135, 195] }, { dish: "coconut_chutney", how_much: "2 spoon" }]);
    expect(mealItems(meal, dishes, false)).toEqual([{ dish: "idli", how_much: "some" }, { dish: "coconut_chutney", how_much: "some" }]);
    expect(dishes.filter((d) => d.unit === "serving").every((d) => (d as unknown as { measure: string }).measure === "2 spoons")).toBe(true);
  });
});

describe("no week from us", () => {
  it.each(["kidney", "liver", "heart_failure", "eating_disorder", "weight_loss_operation", "cancer_treatment"])("for %s: food is part of the treatment", (what) => { const p = who({ concerns: [has(what)] }); expect(mealStop(p)).toBe(`see_someone:${what}`); expect(makeMeals(p, START, dishes)).toEqual({ ok: false, rule: `see_someone:${what}` }); });
  it("for warfarin, which the table says needs the doctor", () => { expect(makeMeals(who({ medicines: [med("Warf 5")] }), START, dishes)).toEqual({ ok: false, rule: "medicine:warfarin" }); expect(mealStop(who({ medicines: [{ ...med("Warf 5"), active: false }] }))).toBeNull(); });
  it("while it could be the kidneys and we haven't been told", () => {
    const screen: Setup["screen"] = [false, true, false, false, false, false, false, false];
    expect(makeMeals(who({ setup: { screen } }), START, dishes)).toEqual({ ok: false, rule: "see_someone:screen_2" });
    expect(makeMeals(who({ setup: { screen }, concerns: [has("type_2_diabetes")] }), START, dishes).ok).toBe(true);
  });
  it("with an allergy we can't check", () => expect(makeMeals(who({ concerns: [has("strawberry", "allergy")] }), START, dishes)).toEqual({ ok: false, rule: "allergy_unknown" }));
  it("when too few dishes are left, rather than the same plate every day", () => expect(makeMeals(who({ setup: { food_type: "jain" }, concerns: [has("milk", "allergy"), has("soy", "allergy"), has("peanut", "allergy"), has("coconut", "allergy")] }), START, dishes)).toEqual({ ok: false, rule: "too_few_dishes" }));
});

describe("what someone can't eat", () => {
  it.each(["peanut", "milk", "nuts", "wheat", "egg", "gram", "fish", "sesame", "mustard", "coconut", "soy"])("an allergy to %s keeps it off every plate", (what) => { for (const food_type of ["veg", "all", "vegan"] as const) { const p = who({ setup: { food_type }, concerns: [has(what, "allergy")] }), r = makeMeals(p, START, dishes); if (r.ok) sound(r.meals, p, `${food_type} ${what}`); else expect(r.rule).toBe("too_few_dishes"); } });
  it("leaves raw sprouts and papaya out in pregnancy", () => { for (let n = 0; n < 6; n++) for (const m of week(who({ concerns: [has("pregnant", "pregnancy")] }), addDays(START, 7 * n))) expect(m.parts.some((x) => ["sprouts", "papaya"].includes(x.dish))).toBe(false); });
  it("keeps milk, eggs and tea away from an iron tablet", () => {
    const p = who({ setup: { food_type: "egg" }, medicines: [med("Orofer XT", ["14:30"])] }), at = mealTimes(p).times;
    expect(Math.abs(minutesOf(at.lunch) - minutesOf("14:30"))).toBeLessThan(120);
    for (let n = 0; n < 4; n++) for (const m of week(p, addDays(START, 7 * n)).filter((x) => x.slot === "lunch")) for (const x of m.parts) expect(dish.get(x.dish)!.holds.some((h) => h === "milk" || h === "egg"), x.dish).toBe(false);
  });
});

describe("times", () => {
  it("are the person's own, with a snack between lunch and dinner", () => { expect(mealTimes(who()).times).toEqual({ breakfast: "08:30", lunch: "13:30", snack: "17:00", dinner: "20:30" }); expect(mealTimes(who({ setup: { meal_times: { breakfast: "07:00", lunch: "12:00", dinner: "19:00" } } })).times).toMatchObject({ breakfast: "07:00", snack: "15:30" }); });
  it("keep a meal before a tablet taken after food", () => {
    const near = mealTimes(who({ medicines: [med("Telma 40", ["14:45"], "after")] })); expect(near.times.lunch).toBe("14:15"); expect(near.why.lunch).toBe("medicine");
    // Lunch at half past one is already "before" a tablet at a quarter past two.
    expect(mealTimes(who({ medicines: [med("Telma 40", ["14:15"], "after")] })).times.lunch).toBe("13:30");
    // Nothing is eaten near half past ten, so the snack goes there.
    expect(mealTimes(who({ medicines: [med("Telma 40", ["11:00"], "after")] })).times.snack).toBe("10:30"); expect(mealTimes(who({ medicines: [med("Telma 40", ["16:00"], "with")] })).times.snack).toBe("16:00");
  });
  it("move for a tablet we don't know too, when the person says it goes with food", () => expect(mealTimes(who({ medicines: [med("Zincovit", ["11:00"], "after")] })).times.snack).toBe("10:30"));
  it("say so when no meal can be moved to a tablet", () => expect(mealTimes(who({ medicines: [med("Telma 40", ["11:00"], "after"), med("Storvas", ["16:30"], "after")] })).ask).toEqual(["meal_for_medicine"]));
  it("never make someone on a sugar-lowering medicine wait, and never skip a meal", () => {
    for (const at of ["08:45", "09:00", "13:50", "14:20", "21:00", "11:00", "17:40", "23:00"]) for (const food of ["with", "after"] as const) {
      const p = who({ medicines: [med("Lantus", ["07:00"]), med("Other", [at], food)] }), t = mealTimes(p).times;
      for (const [slot, usual] of [["breakfast", "08:30"], ["lunch", "13:30"], ["snack", "17:00"], ["dinner", "20:30"]] as const) expect(minutesOf(t[slot]), `${at} ${food} ${slot}`).toBeLessThanOrEqual(minutesOf(usual));
      expect(week(p)).toHaveLength(28);
    }
    // Type 1 is always treated with insulin, listed or not.
    expect(mealTimes(who({ concerns: [has("type_1_diabetes")], medicines: [med("Thyronorm 50", ["08:15"])] }))).toMatchObject({ times: { breakfast: "08:30" }, ask: ["two_meal_times"] });
  });
});

describe("one meal for another", () => {
  it("fits just as well, and leaves every other day alone", () => {
    for (const food_type of TYPES) { const p = who({ setup: { food_type } }), before = week(p); for (const slot of MEAL_SLOTS) {
      const day = DAYS[2], after = swapMeal(before, day, slot, p, dishes); expect(after, `${food_type} ${slot}`).not.toBeNull();
      sound(after!, p, `${food_type} ${slot}`); expect(after!.filter((m) => m.day !== day)).toEqual(before.filter((m) => m.day !== day));
      const at = (w: Meal[]) => w.find((m) => m.day === day && m.slot === slot)!.parts[0].dish; expect(at(after!)).not.toBe(at(before));
    } }
  });
  it("goes on to a new one each time, before any comes back", () => {
    const p = who(); let now = week(p); const seen = [now[1].parts[0].dish];
    for (let n = 0; n < 6; n++) { now = swapMeal(now, DAYS[0], "lunch", p, dishes)!; seen.push(now[1].parts[0].dish); }
    expect(new Set(seen).size).toBe(7);
  });
  it("is nothing when there is no such meal, or no week for this person", () => { const p = who(); expect(swapMeal(week(p), "2030-01-01", "lunch", p, dishes)).toBeNull(); expect(swapMeal(week(p), DAYS[0], "lunch", who({ concerns: [has("kidney")] }), dishes)).toBeNull(); });
});

describe("a week made earlier", () => {
  it("stays as it is while nothing about the person changed", () => { const p = who(), w = week(p); expect(refreshMeals(w, p, dishes)).toEqual({ ok: true, meals: w }); });
  it("loses what became wrong, and only that", () => {
    const w = week(who()), p = who({ concerns: [has("milk", "allergy")] }), r = refreshMeals(w, p, dishes); if (!r.ok) throw new Error(r.rule);
    sound(r.meals, p); const fine = (m: Meal) => m.parts.every((x) => dishAllowed(dish.get(x.dish)!, p).ok);
    expect(w.filter(fine).length).toBeGreaterThan(0); for (const m of w.filter(fine)) expect(r.meals.find((x) => x.day === m.day && x.slot === m.slot)!.parts[0].dish).toBe(m.parts[0].dish);
  });
  it("is gone when food becomes the doctor's matter", () => expect(refreshMeals(week(who()), who({ concerns: [has("kidney")] }), dishes)).toEqual({ ok: false, rule: "see_someone:kidney" }));
  it("grows when the floor does, and drops a dish we no longer have", () => {
    const small = who({ setup: { weight_kg: 50, height_cm: 155 } }), big = who({ setup: { weight_kg: 80, height_cm: 185, sex: "man" } }), w = week(small), r = refreshMeals(w, big, dishes);
    if (!r.ok) throw new Error(r.rule); sound(r.meals, big);
    const odd = w.map((m, n) => (n ? m : { ...m, parts: [{ dish: "gone_dish", n: 1 }] })), o = refreshMeals(odd, small, dishes); if (!o.ok) throw new Error(o.rule); sound(o.meals, small);
  });
});
