import { describe, expect, it } from "vitest";
import { bmiOf, covers, dayNeed, dishAllowed, FLOOR, FOOD_STOPS, foodTarget, restingNeed, type Concern, type Dish, type Medicine, type Setup } from "../src/index.ts";

const no = [false, false, false, false, false, false, false, false] as Setup["screen"];
const setup = (o: Partial<Setup> = {}): Setup => ({ goal: "lose", days: 3, minutes: 30, place: "home", kit: [], food_type: "veg", screen: no, doctor_agreed: false, height_cm: 160, weight_kg: 68, sex: "woman", time_zone: "Asia/Kolkata", meal_times: null, ...o });
const who = (o: { setup?: Partial<Setup>; concerns?: Concern[]; medicines?: Medicine[]; marks?: ("no_weight_goals" | "today_over")[]; age?: number | null } = {}) => ({ setup: setup(o.setup), concerns: o.concerns ?? [], medicines: o.medicines ?? [], marks: o.marks ?? [], age: o.age === undefined ? 34 : o.age });
const med = (name: string): Medicine => ({ name, ingredient: "", times: ["08:00"], food: "any", active: true });
const has = (what: string, kind: Concern["kind"] = "condition"): Concern => ({ kind, what, state: "now" });

describe("a food target", () => {
  it("never goes under the floor, the resting need, or 500 below what is used, for anyone", () => {
    for (const sex of ["woman", "man", null] as const) for (const goal of ["lose", "stronger", "move", "calm", "manage"] as const)
      for (let cm = 140; cm <= 200; cm += 10) for (let kg = 35; kg <= 140; kg += 5) for (const age of [18, 30, 45, 60, 80]) {
        const t = foodTarget(who({ setup: { sex, goal, height_cm: cm, weight_kg: kg }, age }));
        const bmi = bmiOf(kg, cm);
        if (bmi < 18.5 || bmi >= 35) { expect(t.ok).toBe(false); continue; }
        if (!t.ok) throw new Error(t.rule);
        const rest = restingNeed(sex ?? "man", kg, cm, age);
        expect(t.kcal[0]).toBeGreaterThanOrEqual(FLOOR[sex ?? "man"]);
        expect(t.kcal[0]).toBeGreaterThanOrEqual(rest);
        expect(t.kcal[0]).toBeGreaterThanOrEqual(dayNeed(rest, false) - 500);
        expect(t.kcal[1]).toBeGreaterThan(t.kcal[0]);
        expect(t.protein_g[0]).toBeGreaterThanOrEqual(Math.floor(0.8 * kg)); expect(t.protein_g[1]).toBeLessThanOrEqual(Math.ceil(1.6 * kg));
      }
  });
  it.each(FOOD_STOPS.map((s) => [s]))("is never made for someone with: %s", (s) => expect(foodTarget(who({ concerns: [has(s)] }))).toEqual({ ok: false, rule: `see_someone:${s}` }));
  it("is not made for a pregnancy, a sugar medicine, or a health question left open", () => {
    expect(foodTarget(who({ concerns: [has("anything", "pregnancy")] }))).toMatchObject({ ok: false, rule: "see_someone:pregnant" });
    expect(foodTarget(who({ medicines: [med("Glycomet GP 2")] }))).toMatchObject({ ok: false, rule: "see_someone:sugar_lowering_medicine" });
    expect(foodTarget(who({ setup: { screen: [false, null, false, false, false, false, false, false] } })).ok).toBe(false);
    expect(foodTarget(who({ setup: { screen: [false, false, false, true, false, false, false, false], doctor_agreed: true } })).ok).toBe(false);
  });
  it("is still made for someone on a vitamin we don't know: only a known sugar medicine sends them to someone", () => {
    for (const name of ["Zincovit", "Shelcal 500", "Some vitamin"]) expect(foodTarget(who({ medicines: [med(name)] })), name).toMatchObject({ ok: true });
    for (const name of ["Lantus", "Glimepiride 1"]) expect(foodTarget(who({ medicines: [med("Zincovit"), med(name)] })), name).toMatchObject({ ok: false, rule: "see_someone:sugar_lowering_medicine" });
  });
  it("is not made after a mark from any realm, and doesn't say why", () => expect(foodTarget(who({ marks: ["no_weight_goals"] }))).toEqual({ ok: false, rule: "no_weight_goals" }));
  it("asks for what it needs and never guesses it", () => {
    expect(foodTarget(who({ setup: { weight_kg: null } }))).toEqual({ ok: false, rule: "ask:height_weight" });
    expect(foodTarget(who({ age: null }))).toEqual({ ok: false, rule: "ask:birth_year" });
  });
  it("only goes under what is used when losing weight was the goal", () => {
    const a = foodTarget(who({ setup: { goal: "lose" } })), b = foodTarget(who({ setup: { goal: "move" } }));
    if (!a.ok || !b.ok) throw new Error(); expect(a.kcal[1]).toBeLessThan(b.kcal[1]);
  });
});

describe("a dish", () => {
  const poha: Dish = { id: "poha", names: { en: "Poha" }, holds: ["peanut", "onion_garlic", "root", "mustard"], sure: true, slots: ["breakfast"], measure: "1 bowl", grams: 150, kcal: [220, 280], protein_g: [4, 6] };
  const dahi: Dish = { ...poha, id: "dahi", names: { en: "Curd" }, holds: ["milk"] }, eggs: Dish = { ...poha, id: "eggs", holds: ["egg"] };
  it("follows how someone eats", () => {
    expect(dishAllowed(eggs, { setup: { food_type: "veg" }, concerns: [] }).ok).toBe(false); expect(dishAllowed(eggs, { setup: { food_type: "egg" }, concerns: [] }).ok).toBe(true);
    expect(dishAllowed(dahi, { setup: { food_type: "vegan" }, concerns: [] }).ok).toBe(false); expect(dishAllowed(poha, { setup: { food_type: "jain" }, concerns: [] }).ok).toBe(false);
  });
  it("is left out for an allergy, however it was said", () => {
    for (const said of ["peanut", "moongphali", "मूंगफली", "nuts", "groundnut allergy"]) expect(dishAllowed(poha, { setup: { food_type: "all" }, concerns: [has(said, "allergy")] }), said).toMatchObject({ ok: false });
    expect(dishAllowed(dahi, { setup: { food_type: "all" }, concerns: [has("lactose", "allergy")] }).ok).toBe(false);
    expect(dishAllowed(dahi, { setup: { food_type: "all" }, concerns: [has("peanut", "allergy")] })).toEqual({ ok: true });
  });
  it("is left out when we can't be sure, or don't know the allergy", () => {
    expect(dishAllowed({ ...dahi, sure: false }, { setup: { food_type: "all" }, concerns: [has("peanut", "allergy")] })).toMatchObject({ rule: "dish_unsure" });
    expect(covers("strawberry")).toBeNull();
    expect(dishAllowed(dahi, { setup: { food_type: "all" }, concerns: [has("strawberry", "allergy")] })).toMatchObject({ rule: "allergy_unknown" });
  });
});
