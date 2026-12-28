import { readdirSync, readFileSync } from "node:fs";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { readCard, type Card } from "@taal/cards";
import { LIBRARY, mealNumbers, readDose, type MealDish, type PlanChange } from "@taal/rules";
import { addDays, NOBODY, openStore, type PlanItem, type Profile } from "@taal/store";
import { describe, expect, it } from "vitest";
import file from "../../../content/food/dishes.json";
import { eatMeal, mealsNow, newMeals, swapPlanned } from "@/device/meals";
import { changePlan, newWeek, personOf, remake, swapsFor, type Held } from "@/device/person";
import { apart, LINES, MEALS, rowsOf, undone } from "./changes";

const cards: Card[] = ["moves", "breaths"].flatMap((d) => readdirSync(`content/${d}`).filter((n) => /^[a-z0-9_]+\.yaml$/.test(n)).map((n) => readCard(readFileSync(`content/${d}/${n}`, "utf8"), n.slice(0, -5)))).filter((c) => LIBRARY[c.id]);
const dishes = file.dishes as unknown as MealDish[], NOW = new Date("2026-12-28T09:00:00+05:30"), TODAY = "2026-12-28", zone = "Asia/Kolkata", LOG = "9b2f0a52-8a1f-4e53-9f39-3a2b5b0f7c12";
const profile = (o: Partial<Profile["setup"]> = {}): Profile => ({ ...NOBODY, birth_year: 1994, ready_at: "2026-12-28T03:00:00Z", setup: { goal: "stronger", days: 4, minutes: 45, place: "home", kit: ["dumbbells"], food_type: "veg", screen: [false, false, false, false, false, false, false, true], doctor_agreed: false, height_cm: 165, weight_kg: 65, sex: "woman", ...o } });
const held = (o: Partial<Profile["setup"]> = {}): Held => ({ profile: profile(o), entries: [], now: NOW, zone, cards });
const open = () => openStore({ name: "w", engine: { indexedDB: new IDBFactory(), IDBKeyRange }, zone: () => zone, now: () => +NOW, signal: { online: () => false, watch: () => () => {} } });
/** A week on a device, and one change to it the way the page makes it. */
async function changed(pick: (h: Held, plan: PlanItem[]) => { c: PlanChange; day: string }) {
  const s = await open(), h = held(); await s.savePlan(newWeek(h)); const before = s.week(), { c, day } = pick(h, before), r = changePlan(h, before, c, day); expect(r.verdict).toEqual({ ok: true });
  await s.savePlan(r.plan); return { s, h, before, after: r.plan };
}
const id = (i: PlanItem) => readDose(i.what)!.id, move = (plan: PlanItem[], n = 1) => plan.filter((i) => i.kind === "move")[n], CHANGES: [string, (h: Held, plan: PlanItem[]) => { c: PlanChange; day: string }][] = [
  ["a swap", (h, plan) => { const i = plan.find((x) => x.kind === "move" && swapsFor(h, plan, x).length)!; return { c: { on: "move", do: "swap", what: id(i), to: swapsFor(h, plan, i)[0].id }, day: i.day }; }],
  ["another day", (h, plan) => { for (const i of plan.filter((x) => x.kind === "move")) for (let n = 0; n < 7; n++) { const c = { on: "move" as const, do: "shift" as const, what: id(i), to: addDays(TODAY, n) }; if (c.to !== i.day && changePlan(h, plan, c, i.day).verdict.ok) return { c, day: i.day }; } throw new Error("nothing can be moved"); }],
  ["fewer sets", (_h, plan) => { const i = plan.find((x) => x.kind === "move" && readDose(x.what)!.sets > 1)!; return { c: { on: "move", do: "lighten", what: id(i) }, day: i.day }; }],
  ["one taken out", (_h, plan) => { const i = move(plan); return { c: { on: "move", do: "remove", what: id(i) }, day: i.day }; }],
  ["one more", (h, plan) => { for (const day of [...new Set(plan.map((i) => i.day))]) for (const card of h.cards) { const c = { on: card.group === "breath" ? "breath" as const : "move" as const, do: "add" as const, what: card.id }; if (changePlan(h, plan, c, day).verdict.ok) return { c, day }; } throw new Error("nothing can be added"); }],
];

describe("one change to the week", () => {
  it.each(CHANGES)("%s is one row, old and new", async (name, pick) => {
    const { s, before, after } = await changed(pick), rows = rowsOf(LINES, before, s.week()); expect(rows).toHaveLength(1); expect(rowsOf(LINES, after, s.week())).toEqual([]);
    expect([Boolean(rows[0].was), Boolean(rows[0].now)]).toEqual([name !== "one more", name !== "one taken out"]); await s.close();
  });
  it.each(CHANGES)("%s goes back to the very same week, line by line and in the same order", async (_name, pick) => {
    const { s, before, after } = await changed(pick); expect(s.week()).not.toEqual(before);
    await s.savePlan(undone(LINES, before, after, s.week())!); expect(s.week()).toEqual(before); await s.close();
  });
  it("keeps what was ticked off since, and can't be taken back once its own line is done", async () => {
    const { s, before, after } = await changed(CHANGES[0][1]), mine = rowsOf(LINES, before, after)[0], other = after.find((i) => i.id !== mine.id)!;
    await s.setPlanItem(other.id, "done", LOG); const back = undone(LINES, before, after, s.week())!; expect(back.find((i) => i.id === other.id)).toMatchObject({ state: "done", entry_id: LOG }); expect(back.map((i) => i.id)).toEqual(before.map((i) => i.id)); expect(back.find((i) => i.id === mine.id)).toEqual(mine.was);
    await s.setPlanItem(mine.id, "done", LOG); expect(undone(LINES, before, after, s.week())).toBeNull(); await s.close();
  });
  it("isn't offered any more when something else has changed the week", async () => {
    const { s, h, before, after } = await changed(CHANGES[0][1]), next = changePlan(h, s.week(), { on: "move", do: "remove", what: id(move(s.week(), 3)) }, move(s.week(), 3).day); expect(next.verdict.ok).toBe(true);
    await s.savePlan(next.plan); expect(undone(LINES, before, after, s.week())).toBeNull(); await s.close();
  });
  it("the whole plan made again goes back too, with what they had answered", async () => {
    const s = await open(), h = held(); await s.saveProfile(h.profile); await s.savePlan(newWeek(h)); const before = s.week(), setup = s.profile().setup, other = held({ days: 2, minutes: 20 });
    await s.saveProfile({ setup: other.profile.setup }); const after = remake(other, before); await s.savePlan(after); expect(rowsOf(LINES, before, after).length).toBeGreaterThan(3);
    await s.savePlan(undone(LINES, before, after, s.week())!); await s.saveProfile({ setup }); expect(s.week()).toEqual(before); expect(s.profile().setup).toEqual(setup); await s.close();
  });
});

describe("one swapped meal", () => {
  const start = async () => { const s = await open(), h = held(), r = newMeals(h, dishes); if (!r.ok) throw new Error(r.rule); await s.saveMeals(r.meals); return { s, h }; };
  const view = (h: Held, meals: ReturnType<Awaited<ReturnType<typeof open>>["meals"]>) => { const w = mealsNow(h, meals, dishes); if (w.is !== "week") throw new Error("no week"); return { w, sums: Array.from({ length: 7 }, (_, n) => mealNumbers(w.meals.filter((m) => m.day === addDays(TODAY, n)), personOf(h), dishes)) }; };
  it("goes back whole: the dishes, what was tried, the numbers of each day and the reasons", async () => {
    const { s, h } = await start();
    for (const n of [0, 1, 6, 11, 27]) {
      const before = s.meals(), was = view(h, before), after = swapPlanned(h, was.w.meals, was.w.meals[n], dishes)!; await s.saveMeals(after); expect(s.meals()).not.toEqual(before);
      expect(rowsOf(MEALS, before, after).map((r) => r.id)).toContain(`${before[n].day} ${before[n].slot}`); expect(new Set(rowsOf(MEALS, before, after).map((r) => r.id.slice(0, 10))).size).toBe(1);
      await s.saveMeals(undone(MEALS, before, after, s.meals())!); expect(s.meals()).toEqual(before); expect(view(h, s.meals())).toEqual(was);
    }
    await s.close();
  });
  it("keeps a meal that was eaten since, and can't be taken back once the swapped one is eaten", async () => {
    const { s, h } = await start(), before = s.meals(), after = swapPlanned(h, before, before[1], dishes)!; await s.saveMeals(after); const other = after.findIndex((m, n) => n < 4 && !rowsOf(MEALS, before, after).some((r) => r.id === `${m.day} ${m.slot}`));
    await eatMeal(s, h, s.meals()[other], dishes); const back = undone(MEALS, before, after, s.meals())!; expect(back[other].entry_id).toBe(s.all()[0].id); expect(back.filter((_, n) => n !== other)).toEqual(before.filter((_, n) => n !== other));
    await eatMeal(s, h, s.meals()[1], dishes); expect(undone(MEALS, before, after, s.meals())).toBeNull(); await s.close();
  });
  it("shows only what isn't in both, and never an empty side", () => {
    const roti = { dish: "roti", n: 2 }, dal = { dish: "dal", n: 1 }, rajma = { dish: "rajma", n: 1 };
    expect(apart([dal, roti], [rajma, roti])).toEqual([[dal], [rajma]]); expect(apart([dal, roti], [dal, { ...roti, n: 3 }])).toEqual([[roti], [{ ...roti, n: 3 }]]); expect(apart([dal], [dal, roti])).toEqual([[dal], [dal, roti]]);
  });
});
