import { readFileSync } from "node:fs";
import { planOf } from "@taal/body";
import { readCard } from "@taal/cards";
import { describe, expect, it } from "vitest";
import { placesOf, weightsOf } from "./kit";
import { FIRST } from "./looks";

const card = (id: string) => readCard(readFileSync(`content/moves/${id}.yaml`, "utf8"), id);
const places = (id: string, side: "left" | "right" | "both" = "both") => { const c = card(id); return placesOf(c, planOf(c, FIRST.woman, side, {})); };
describe("the things a movement needs", () => {
  it("puts the chair behind someone who sits, and ahead of someone who leans on it", () => {
    const [sat] = places("sit_to_stand"); expect(sat).toMatchObject({ what: "chair", back: -1, x: 0 }); 
    const c = card("sit_to_stand"), feet = planOf(c, FIRST.woman, "both", {}).stands[0].bones.foot_l.at[2]; expect(sat.z).toBeLessThan(feet - 0.2);
    const [ahead] = places("one_arm_row", "right"); expect(ahead).toMatchObject({ what: "chair", back: 1 }); expect(ahead.z).toBeGreaterThan(0.2);
  });
  it("puts the chair on the other side for the other hand", () => expect(Math.sign(places("one_arm_row", "left")[0].x)).toBe(-Math.sign(places("one_arm_row", "right")[0].x)));
  it("gives the weight to the working hand", () => { expect(weightsOf(card("one_arm_row"), "left")).toEqual(["l"]); expect(weightsOf(card("one_arm_row"), "right")).toEqual(["r"]); expect(weightsOf(card("squat"), "both")).toEqual([]); });
  it("needs nothing for a plain squat", () => expect(places("squat")).toEqual([]));
});
