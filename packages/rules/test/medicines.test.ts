import { describe, expect, it } from "vitest";
import { beforeWorkout, cautions, lowersSugar, medicineRow, minutesOf, placeMeals, USUAL_MEALS, type Medicine } from "../src/index.ts";

const med = (name: string, times = ["08:00"], food: Medicine["food"] = "any", active = true): Medicine => ({ name, ingredient: "", times, food, active });

describe("meals around medicines", () => {
  it("puts breakfast at least 30 minutes after levothyroxine, and says why", () => {
    const p = placeMeals([med("Thyronorm 50", ["08:15"])]);
    expect(p.meals.breakfast).toBe("08:45"); expect(p.why).toEqual([{ slot: "breakfast", why: "medicine:levothyroxine" }]);
    expect(placeMeals([med("Thyronorm 50", ["07:00"])]).meals).toEqual(USUAL_MEALS);
  });
  it("sets a meal beside a tablet taken with food, but only within an hour", () => {
    expect(placeMeals([med("Metformin 500", ["08:00"])]).meals.breakfast).toBe("08:00");
    expect(placeMeals([med("Metformin 500", ["11:00"])]).meals).toEqual(USUAL_MEALS);
    expect(placeMeals([med("Some tablet", ["20:00"], "with")]).meals.dinner).toBe("20:00");
  });
  it("never moves a meal later for someone on a sugar-lowering medicine, and says who to ask when two clash", () => {
    const p = placeMeals([med("Glimepiride 1", ["08:30"]), med("Thyronorm 50", ["08:15"])]);
    expect(p.meals.breakfast).toBe("08:30"); expect(p.ask).toEqual(["two_meal_times"]);
    for (const at of ["08:45", "09:00", "09:25"]) expect(minutesOf(placeMeals([med("Glimepiride 1", [at], "with")]).meals.breakfast)).toBeLessThanOrEqual(minutesOf(USUAL_MEALS.breakfast));
  });
  it("never changes a medicine", () => {
    const list = [med("Thyronorm 50", ["08:15"]), med("Metformin", ["08:00", "20:00"])], before = structuredClone(list);
    placeMeals(list); expect(list).toEqual(before);
  });
  it("ignores one no longer taken", () => expect(placeMeals([med("Thyronorm", ["08:15"], "any", false)]).meals).toEqual(USUAL_MEALS));
});
describe("before a workout", () => {
  const now = new Date("2026-12-26T12:00:00Z");
  it("asks nothing of most people", () => expect(beforeWorkout([med("Telma 40")], null, now)).toEqual([]));
  it("asks about sugar and food when a medicine lowers sugar", () => {
    expect(beforeWorkout([med("Lantus")], null, now)).toEqual(["sugar_checked", "eaten", "snack_near"]);
    expect(beforeWorkout([med("Lantus")], "2026-12-26T10:30:00Z", now)).toEqual(["sugar_checked", "snack_near"]);
    expect(beforeWorkout([med("Lantus")], "2026-12-26T08:00:00Z", now)).toContain("eaten");
    // A log from the future is a wrong clock, not a meal.
    expect(beforeWorkout([med("Lantus")], "2026-12-26T14:00:00Z", now)).toContain("eaten");
  });
});
describe("cautions", () => it("come from the table, and an unknown one says only that", () => {
  const [a, b] = cautions([med("Warf 5"), med("Zzz 10")]);
  expect(a).toMatchObject({ id: "warfarin" }); expect(a.source).toMatch(/^https:/); expect(b).toMatchObject({ id: "unknown", caution: "" });
}));

describe("knowing a medicine by what is on the box", () => {
  const known = (name: string) => medicineRow({ name, ingredient: "" })?.condition ?? null;
  it("finds the ones that lower sugar, however they are written", () => { for (const n of ["Glycomet-GP 2", "Glycomet GP2", "Humulin R", "Daonil 5", "Semi-Daonil", "Glynase", "Lantus", "Amaryl 1mg"]) expect(known(n), n).toBe("sugar_lowering_medicine"); expect(known("Glycomet 500")).toBeNull(); });
  it("goes by whole words", () => { expect(medicineRow({ name: "Spironolactone", ingredient: "" })).toBeNull(); expect(medicineRow({ name: "Magnesium aspartate", ingredient: "" })).toBeNull(); });
  it("takes one it doesn't know for one that may lower sugar", () => { expect(lowersSugar([med("Something new")])).toBe(true); expect(lowersSugar([med("Thyronorm 50")])).toBe(false); expect(lowersSugar([med("Something new", ["08:00"], "any", false)])).toBe(false); });
});
