import { readFileSync } from "node:fs";
import { dishAllowed, FOOD_STOPS, HOLDS, plain, type Setup } from "@taal/rules";
import { describe, expect, it } from "vitest";
import file from "../../../content/food/dishes.json" with { type: "json" };
import small from "../../../content/food/small.json" with { type: "json" };
import { table, type TableDish } from "../../../tools/food/make.ts";

const dishes = file.dishes as unknown as TableDish[];
const middle = ([a, b]: [number, number]) => (a + b) / 2;
const spoken = (d: TableDish) => [...new Set([...Object.values(d.names), ...d.heard_as, ...(d.heard_loosely ?? [])].map((n) => plain(n!).join(" ")))];
const FLESH = ["meat", "fish", "shellfish"] as const;

describe("the dish table", () => {
  it("is what the recipes give, so nobody typed a number in by hand", () => { expect(readFileSync("content/food/dishes.json", "utf8")).toBe(table()); });
  it("has at least 150 dishes, each with an id of its own, a Hindi name and only words we know for what it holds", () => {
    expect(dishes.length).toBeGreaterThanOrEqual(150); expect(new Set(dishes.map((d) => d.id)).size).toBe(dishes.length);
    for (const d of dishes) { expect(d.id).toMatch(/^[a-z][a-z0-9_]*$/); expect(d.names.en && d.names.hi, d.id).toBeTruthy(); expect(d.slots.length, d.id).toBeGreaterThan(0); expect(d.holds.filter((h) => !HOLDS.includes(h)), d.id).toEqual([]); }
  });
  it("says it is an estimate that nobody has checked", () => { expect(file.about).toMatch(/Estimates made by us, checked by nobody/); expect(file.checked_by).toBeNull(); });
  it("gives ranges, low first, 13 to 30 percent either way", () => {
    for (const d of dishes) for (const r of [d.kcal, d.protein_g]) { expect(r[0], d.id).toBeLessThanOrEqual(r[1]); expect(r[0], d.id).toBeGreaterThanOrEqual(0); }
    // Rounding makes very small ones wider.
    for (const d of dishes.filter((d) => middle(d.kcal) >= 60)) { const half = (d.kcal[1] - d.kcal[0]) / 2 / middle(d.kcal); expect(half, d.id).toBeGreaterThan(0.13); expect(half, d.id).toBeLessThan(0.3); }
  });
  it("never gets more energy from protein than there is energy", () => { for (const d of dishes) expect(middle(d.protein_g) * 4, d.id).toBeLessThanOrEqual(middle(d.kcal) + 1); });
  it("keeps every dish between water and pure fat", () => {
    const thin = ["black_tea", "green_tea", "black_coffee"];
    for (const d of dishes) { const per = (middle(d.kcal) / d.grams) * 100; expect(per, d.id).toBeLessThanOrEqual(905); if (!thin.includes(d.id)) expect(per, d.id).toBeGreaterThanOrEqual(12); }
    // Curries, dals and rice, by hand: nothing here should look like a sweet or like soup.
    for (const id of ["dal", "rajma", "chole", "chicken_curry", "rice", "khichdi", "egg_curry"]) { const d = dishes.find((x) => x.id === id)!, per = (middle(d.kcal) / d.grams) * 100; expect(per, id).toBeGreaterThan(60); expect(per, id).toBeLessThan(180); }
  });
  it("never lets two dishes share a spoken name", () => {
    const owner = new Map<string, string>(), twice: string[] = [];
    for (const d of dishes) for (const s of spoken(d)) { if (!s) twice.push(`${d.id} has an empty name`); const o = owner.get(s); if (o && o !== d.id) twice.push(`${s}: ${o}, ${d.id}`); owner.set(s, d.id); }
    expect(twice).toEqual([]);
  });
  it("writes each word in one script", () => {
    const script = /\p{Script=Latin}|\p{Script=Devanagari}|\p{Script=Tamil}|\p{Script=Telugu}|\p{Script=Bengali}|\p{Script=Gujarati}|\p{Script=Kannada}|\p{Script=Malayalam}|\p{Script=Gurmukhi}|\p{Script=Oriya}/gu;
    const of = (c: string) => ["Latin", "Devanagari", "Tamil", "Telugu", "Bengali", "Gujarati", "Kannada", "Malayalam", "Gurmukhi", "Oriya"].find((s) => new RegExp(`\\p{Script=${s}}`, "u").test(c));
    expect(dishes.flatMap((d) => [...Object.values(d.names), ...d.heard_as].flatMap((n) => n!.split(/\s+/)).filter((w) => new Set((w.match(script) ?? []).map(of)).size > 1))).toEqual([]);
  });
  it("has flesh only in the dishes we know have it, and names it in most of them", () => {
    expect(dishes.filter((d) => d.holds.some((h) => FLESH.includes(h as never))).map((d) => d.id).sort()).toEqual(["beef_curry", "biryani", "butter_chicken", "chicken_biryani", "chicken_curry", "chicken_tikka", "fish_curry", "fish_fry", "fried_chicken", "grilled_chicken", "kathi_roll", "keema", "momos", "mutton_biryani", "mutton_curry", "pork_curry", "prawn_curry", "shorshe_ilish", "tandoori_chicken", "thukpa"]);
  });
  it("knows what hides in ordinary food", () => {
    const has = (id: string, h: string) => dishes.find((d) => d.id === id)!.holds.includes(h as never);
    for (const [id, h] of [["sambar", "mustard"], ["sambar", "wheat"], ["dal", "wheat"], ["gulab_jamun", "milk"], ["upma", "wheat"], ["ghee_roti", "milk"], ["idli", "gram"], ["fried_rice", "soy"], ["rasgulla", "milk"], ["avial", "coconut"], ["bread", "wheat"], ["oats", "wheat"]] as const) expect(has(id, h), `${id} ${h}`).toBe(true);
    // Nothing sure of itself may hold what a Jain kitchen leaves out without saying so.
    for (const d of dishes.filter((d) => /aloo|potato/i.test(d.names.en))) expect(d.holds, d.id).toContain("root");
  });
  it("leaves enough for everyone to eat", () => {
    for (const food_type of ["veg", "egg", "all", "vegan", "jain"] as Setup["food_type"][]) for (const slot of ["breakfast", "lunch", "snack", "dinner"] as const)
      expect(dishes.filter((d) => d.sure && d.slots.includes(slot) && dishAllowed(d, { setup: { food_type }, concerns: [] }).ok).length, `${food_type} ${slot}`).toBeGreaterThan(3);
  });
});

describe("small changes", () => {
  it("each has words in both languages, one thing it helps, and food types that its own contents allow", () => {
    expect(small.ideas.length).toBeGreaterThanOrEqual(25); expect(new Set(small.ideas.map((i) => i.id)).size).toBe(small.ideas.length);
    for (const i of small.ideas) {
      expect(i.words.en.length && i.words.hi.length, i.id).toBeTruthy(); expect(["protein", "fibre", "water", "regular_meals"], i.id).toContain(i.helps);
      const holds = i.holds as TableDish["holds"]; expect(holds.filter((h) => !HOLDS.includes(h))).toEqual([]);
      const ok = (["all", "egg", "veg", "vegan", "jain"] as Setup["food_type"][]).filter((food_type) => dishAllowed({ ...dishes[0], holds, sure: true }, { setup: { food_type }, concerns: [] }).ok);
      expect(i.suits, i.id).toEqual(ok);
    }
  });
  it("is never about eating less", () => {
    for (const i of small.ideas) { expect(i.words.en, i.id).not.toMatch(/\b(less|fewer|skip|fast|avoid|cut|stop|only|instead|no more|reduce|half)\b/i); expect(i.words.hi, i.id).not.toMatch(/कम |छोड़|उपवास|व्रत|बंद|आधा|मत /); }
    expect(FOOD_STOPS.length).toBeGreaterThan(0);
  });
});
