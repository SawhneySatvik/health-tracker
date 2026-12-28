import { existsSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { counted, weeks } from "../../tools/food/count.ts";
import { PLANNED } from "../../tools/food/planned.ts";
import { DRAWINGS, isDrawn, pictureOf } from "./drawn";
import { lay } from "./lay";

const all = weeks(), meals = new Map(all.flat().map((m) => [m.parts.map((p) => `${p.n} ${p.dish}`).join(), m.parts]));

describe("the plate", () => {
  it("has a drawing for every dish a week can be made of, by day and by night, each small enough", () => {
    expect(PLANNED.filter((d) => !isDrawn(d))).toEqual([]);
    for (const pic of [...Object.values(DRAWINGS).map((d) => d.pic), "plate", "cloth"]) for (const light of ["day", "night"] as const) { const file = `public${pictureOf(pic, light)}`; expect(existsSync(file), file).toBe(true); expect(statSync(file).size, file).toBeLessThan(pic === "plate" || pic === "cloth" ? 61_500 : 15_500); }
  });
  it("gives the 30 dishes the planner uses most a drawing of their own", () => { expect(counted(all).slice(0, 30).map(([d]) => d).filter((d) => !(d in DRAWINGS))).toEqual([]); });
  it("lays every meal of a year of weeks out with nothing on top of anything else, and nothing over the rim", () => {
    const wrong: string[] = []; let smallest = 9;
    for (const [name, parts] of meals) {
      const spots = lay(parts); if (spots.length !== parts.length) wrong.push(`${name}: a dish is missing`);
      spots.forEach((a, i) => { smallest = Math.min(smallest, a.r); if (Math.hypot(a.x, a.y) + a.r > 1.02) wrong.push(`${name}: ${a.dish} is over the rim`); for (const b of spots.slice(i + 1)) if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 0.01) wrong.push(`${name}: ${a.dish} lies on ${b.dish}`); for (const p of a.pics) if (Math.hypot(p.x, p.y) + p.r > a.r + 0.02) wrong.push(`${name}: ${a.dish} is larger than its place`); });
    }
    expect(meals.size).toBeGreaterThan(1000); expect(wrong.slice(0, 5)).toEqual([]); expect(smallest).toBeGreaterThan(0.14);
  });
  it("lays the same meal the same way each time", () => { const parts = [{ dish: "dal", n: 1 }, { dish: "roti", n: 3 }, { dish: "bhindi", n: 1 }, { dish: "curd", n: 1 }]; expect(lay(parts)).toEqual(lay(parts)); });
});
