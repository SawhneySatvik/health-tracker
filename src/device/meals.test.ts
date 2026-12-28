import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import type { MealDish } from "@taal/rules";
import { addDays, NOBODY, openStore, type Profile } from "@taal/store";
import { describe, expect, it } from "vitest";
import file from "../../content/food/dishes.json";
import { eatDishes, eatMeal, loggedOf, mealsNow, newMeals, swapDish, swapPlanned, uneatMeal } from "./meals";
import type { Held } from "./person";

const dishes = file.dishes as unknown as MealDish[], NOW = new Date("2026-12-28T15:00:00+05:30"), TODAY = "2026-12-28";
const profile = (o: Partial<Profile> = {}): Profile => ({ ...NOBODY, birth_year: 1994, ready_at: "2026-12-28T03:00:00Z", setup: { goal: "move", days: 3, minutes: 20, place: "home", kit: [], food_type: "veg", screen: [false, false, false, false, false, false, false, false], doctor_agreed: false, height_cm: 165, weight_kg: 65, sex: "woman" }, ...o });
const held = (o: Partial<Profile> = {}, now = NOW): Held => ({ profile: profile(o), entries: [], now, zone: "Asia/Kolkata", cards: [] });
const open = () => openStore({ name: "m", engine: { indexedDB: new IDBFactory(), IDBKeyRange }, zone: () => "Asia/Kolkata", now: () => +NOW, signal: { online: () => false, watch: () => () => {} } });
const made = (h: Held) => { const r = newMeals(h, dishes); if (!r.ok) throw new Error(r.rule); return r.meals; };

describe("a week of meals on the device", () => {
  it("isn't there until it is asked for, begins today, and is over after seven days", () => {
    expect(mealsNow(held(), [], dishes)).toEqual({ is: "none", rule: null });
    const meals = made(held()); expect(meals).toHaveLength(28); expect(meals[0].day).toBe(TODAY);
    expect(mealsNow(held(), meals, dishes)).toMatchObject({ is: "week", counted: true, meals });
    expect(mealsNow(held({}, new Date("2027-01-04T15:00:00+05:30")), meals, dishes).is).toBe("none");
  });
  it("says why there can't be one, before anyone asks", () => {
    const sick = held({ concerns: [{ id: "9b2f0a52-8a1f-4e53-9f39-3a2b5b0f7c11", kind: "condition", what: "kidney", state: "now" }] });
    expect(mealsNow(sick, [], dishes)).toEqual({ is: "none", rule: "see_someone:kidney" }); expect(mealsNow(sick, made(held()), dishes)).toEqual({ is: "none", rule: "see_someone:kidney" });
  });
  it("shows no amounts and logs none for someone who gets no food numbers", async () => {
    const h = held({ marks: [{ kind: "no_weight_goals", until: null }] }), meals = made(h), now = mealsNow(h, meals, dishes); expect(now).toMatchObject({ is: "week", counted: false });
    const s = await open(); await s.saveMeals(meals); await eatMeal(s, h, meals[1], dishes);
    expect(s.all()[0].data).toEqual({ slot: "lunch", items: meals[1].parts.map((p) => ({ dish: p.dish, how_much: "some" })) }); await s.close();
  });
  it("logs a meal with one tap, at its own time, and takes it back with another", async () => {
    const s = await open(), h = held(), meals = made(h); await s.saveMeals(meals); await eatMeal(s, h, meals[1], dishes);
    const e = s.all()[0]; expect(e).toMatchObject({ kind: "meal", source: "tap", sure: "said", day: TODAY, happened_at: "2026-12-28T08:00:00.000Z" }); expect((e.data as { items: { how_much: string }[] }).items[0].how_much).toMatch(/^\d+ [a-z]+$/); expect(s.meals()[1].entry_id).toBe(e.id);
    // Tapped twice in a hurry: still one lunch.
    await eatMeal(s, h, s.meals()[1], dishes); expect(s.all().filter((x) => !x.gone)).toHaveLength(1);
    // Dinner told before its time has just been eaten.
    await eatMeal(s, h, s.meals()[3], dishes); expect(s.all().find((x) => x.id === s.meals()[3].entry_id)!.happened_at).toBe(NOW.toISOString());
    await uneatMeal(s, s.meals()[1]); expect(s.meals()[1].entry_id).toBeNull(); expect(s.all().filter((x) => !x.gone)).toHaveLength(1); await s.close();
  });
  it("lets go of a meal whose line in the log was taken out on another page", async () => {
    const s = await open(), h = held(), meals = made(h); await s.saveMeals(meals); await eatDishes(s, h, s.meals(), meals[1], [meals[1].parts[0].dish], true, dishes); const now = (): Held => ({ ...h, entries: s.all() });
    const eaten = mealsNow(now(), s.meals(), dishes); expect(eaten.is === "week" && eaten.meals[1].entry_id).toBeTruthy(); await s.remove(s.meals()[1].entry_id!); expect(s.meals()[1].entry_id).toBeTruthy();
    const after = mealsNow(now(), s.meals(), dishes); if (after.is !== "week") throw new Error("no week"); expect(after.meals[1].entry_id).toBeNull(); expect(swapPlanned(now(), after.meals, after.meals[1], dishes)).not.toBeNull();
    await eatMeal(s, now(), after.meals[1], dishes); expect(s.all().filter((x) => !x.gone)).toHaveLength(1); await s.close();
  });
  it("has no week and no numbers for anyone under 18, also when the year was put right later", () => {
    const meals = made(held()), child = held({ birth_year: 2012 }); expect(newMeals(child, dishes)).toEqual({ ok: false, rule: "adults" }); expect(mealsNow(child, meals, dishes)).toEqual({ is: "none", rule: "adults" }); expect(mealsNow(held({ birth_year: 2008 }), meals, dishes).is).toBe("week");
  });
  it("swaps one meal, and never one that was eaten", () => {
    const h = held(), meals = made(h), next = swapPlanned(h, meals, meals[5], dishes)!; expect(next[5].parts[0].dish).not.toBe(meals[5].parts[0].dish); expect(next.filter((m) => m.day !== meals[5].day)).toEqual(meals.filter((m) => m.day !== meals[5].day));
    const eaten = meals.map((m, n) => (n === 5 ? { ...m, entry_id: "9b2f0a52-8a1f-4e53-9f39-3a2b5b0f7c12" } : m)); expect(swapPlanned(h, eaten, eaten[5], dishes)).toBeNull();
    const other = swapPlanned(h, eaten, eaten[7], dishes)!; expect(other[5]).toEqual(eaten[5]);
  });
  it("drops what became wrong from the days to come, and leaves the days gone by", () => {
    const meals = made(held()), later = held({ concerns: [{ id: "9b2f0a52-8a1f-4e53-9f39-3a2b5b0f7c13", kind: "allergy", what: "milk", state: "now" }] }, new Date(`${addDays(TODAY, 3)}T15:00:00+05:30`)), r = mealsNow(later, meals, dishes); if (r.is !== "week") throw new Error("no week");
    expect(r.meals.slice(0, 12)).toEqual(meals.slice(0, 12)); const milk = new Set(dishes.filter((d) => d.holds.includes("milk")).map((d) => d.id)); expect(r.meals.slice(12).flatMap((m) => m.parts).some((p) => milk.has(p.dish))).toBe(false); expect(r.meals).toHaveLength(28);
  });
});

describe("one dish on the plate", () => {
  const at = (meals: readonly ReturnType<typeof made>[number][], day: string, slot: string) => meals.find((m) => m.day === day && m.slot === slot)!;
  it("is swapped for another of its kind, and the other days stay", () => {
    let kinds = 0;
    for (const food_type of ["veg", "all", "jain"] as const) { const h = held({ setup: { ...profile().setup, food_type } }), meals = made(h);
      for (const m of meals.filter((x) => x.day <= addDays(TODAY, 2) && (x.slot === "lunch" || x.slot === "dinner"))) for (const p of m.parts.slice(1)) {
        const next = swapDish(h, meals, m, p.dish, dishes); if (!next) continue; const now = at(next, m.day, m.slot); kinds++;
        expect(now.parts.some((x) => x.dish === p.dish), `${m.day} ${m.slot} ${p.dish}`).toBe(false); expect(now.parts[0].dish).toBe(m.parts[0].dish); expect(now.parts).toHaveLength(m.parts.length);
        expect(next.filter((x) => x.day !== m.day)).toEqual(meals.filter((x) => x.day !== m.day)); expect(mealsNow(h, next, dishes)).toMatchObject({ is: "week", meals: next }); // the rules leave it as it is
      } }
    expect(kinds).toBeGreaterThan(20);
  });
  it("brings another meal when it is the main one", () => { const h = held(), meals = made(h), m = at(meals, TODAY, "dinner"), next = swapDish(h, meals, m, m.parts[0].dish, dishes)!; expect(at(next, TODAY, "dinner").parts[0].dish).not.toBe(m.parts[0].dish); });
  it("never brings what somebody mustn't eat", () => {
    const h = held({ concerns: [{ id: "9b2f0a52-8a1f-4e53-9f39-3a2b5b0f7c12", kind: "allergy", what: "peanut", state: "now" }] }), meals = made(h);
    for (const m of meals.filter((x) => x.day === TODAY)) for (const p of m.parts) for (const x of swapDish(h, meals, m, p.dish, dishes) ?? []) expect(x.parts.map((y) => y.dish)).not.toContain("peanuts");
  });
  it("is logged by itself, all of a meal is one line in the log, and it can be taken back dish by dish", async () => {
    const s = await open(), h = held(), meals = made(h), m = at(meals, TODAY, "lunch"), [a, b] = m.parts.map((p) => p.dish), all = m.parts.map((p) => p.dish), lunch = () => at(s.meals(), TODAY, "lunch"), lines = () => s.all().filter((e) => !e.gone && e.kind === "meal"); await s.saveMeals(meals);
    await eatDishes(s, h, s.meals(), m, [a], true, dishes); expect([...loggedOf(s.all(), lunch())]).toEqual([a]); expect(lines()).toHaveLength(1);
    expect(swapDish(h, s.meals(), lunch(), b, dishes)).toBeNull(); expect(swapPlanned(h, s.meals(), lunch(), dishes)).toBeNull();
    await eatDishes(s, h, s.meals(), lunch(), all, true, dishes); expect(loggedOf(s.all(), lunch()).size).toBe(all.length); expect(lines()).toHaveLength(1);
    await eatDishes(s, h, s.meals(), lunch(), [b], false, dishes); expect(loggedOf(s.all(), lunch()).has(b)).toBe(false); expect(loggedOf(s.all(), lunch()).has(a)).toBe(true); expect(lines()).toHaveLength(1);
    await eatDishes(s, h, s.meals(), lunch(), all, false, dishes); expect(lines()).toHaveLength(0); expect(lunch().entry_id).toBeNull(); await s.close();
  });
  it("tapped twice in a hurry is one line, and each dish is in it once", async () => {
    const s = await open(), h = held(), meals = made(h), m = at(meals, TODAY, "lunch"); await s.saveMeals(meals);
    await Promise.all(m.parts.flatMap((p) => [eatDishes(s, h, meals, m, [p.dish], true, dishes), eatDishes(s, h, meals, m, [p.dish], true, dishes)]));
    const lines = s.all().filter((e) => !e.gone && e.kind === "meal"); expect(lines).toHaveLength(1); expect((lines[0].data as { items: { dish: string }[] }).items.map((i) => i.dish).sort()).toEqual(m.parts.map((p) => p.dish).sort()); await s.close();
  });
  it("can be eaten again after its line was taken out of the log somewhere else", async () => {
    const s = await open(), h = held(), meals = made(h), m = at(meals, TODAY, "lunch"), lunch = () => at(s.meals(), TODAY, "lunch"); await s.saveMeals(meals); await eatDishes(s, h, meals, m, [m.parts[0].dish], true, dishes); await s.remove(lunch().entry_id!);
    expect(loggedOf(s.all(), lunch()).size).toBe(0); await eatDishes(s, h, s.meals(), lunch(), [m.parts[0].dish], true, dishes); expect(loggedOf(s.all(), lunch()).size).toBe(1); await s.close();
  });
});
