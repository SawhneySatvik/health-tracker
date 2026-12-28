import { gateOf } from "@taal/rules";
import { NOBODY, type Profile } from "@taal/store";
import { describe, expect, it } from "vitest";
import en from "../../../content/words/en.json";
import type { Asking, Fill } from "@/setup-turn";
import type { Say } from "../shell/words";
import { choices, FRESH, nextAsk, startAt, take, type Asked } from "./answers";
import { FIRST_LOOK } from "./PersonStep";
import { firstOpen, screenOf, tickHealth } from "./steps";

const say: Say = (key, blanks = {}) => (en as Record<string, string>)[key].replace(/\{(\w+)\}/g, (_, k: string) => String(blanks[k]));
/** Answers whatever is asked, in turn, and tells what was asked. */
function talk(answers: Partial<Record<Asking, Fill | Fill[]>>, from: Profile = NOBODY) {
  let p = from, a: Asked = FRESH; const asked: Asking[] = [], did: string[] = [], left = structuredClone(answers) as Record<string, Fill | Fill[]>;
  for (let ask = nextAsk(p, a); ask && asked.length < 40; ask = nextAsk(p, a)) {
    asked.push(ask); const all = left[ask], f = Array.isArray(all) ? all.shift() ?? { skip: true as const } : all ?? { skip: true as const };
    const r = take(p, a, ask, f, say); p = { ...p, ...r.change, ...(f.body && { look: FIRST_LOOK[f.body] }) }; a = r.asked; did.push(r.did);
  }
  return { p, asked, did, gate: gateOf(screenOf(p), p.setup.doctor_agreed ?? false, p.concerns) };
}

describe("setup by talking", () => {
  it("asks everything once and ends with the same profile that tapping gives", () => {
    const t = talk({ goal: { goal: "stronger" }, time: { days: 4, minutes: 30 }, place: { place: "home", kit: ["dumbbells"] }, food: { food_type: "egg" }, allergy: { allergies: ["peanuts"] }, health: { health_done: true }, active: { active: true }, medicines: { medicines_done: true }, about: { name: "Meena", birth_year: 1992 }, person: { body: "woman" } });
    expect(t.asked).toEqual(["goal", "time", "place", "food", "allergy", "health", "active", "medicines", "about", "person"]);
    expect(t.p.setup).toEqual({ goal: "stronger", days: 4, minutes: 30, place: "home", kit: ["dumbbell", "dumbbells"], food_type: "egg", screen: [false, false, false, false, false, false, false, true] }); expect(t.p.concerns.map((c) => c.what)).toEqual(["peanuts"]); expect(t.gate).toBe("go"); expect(firstOpen(t.p)).toBe("week");
    expect(t.did.slice(0, 3)).toEqual(["To get stronger", "4 days a week. 30 minutes", "At home. Dumbbells"]);
  });
  it("skips what was told ahead of its question", () => {
    expect(talk({ goal: { goal: "lose", place: "gym", days: 3, minutes: 45, food_type: "veg" } }).asked.slice(0, 2)).toEqual(["goal", "allergy"]);
  });
  it("never takes silence for a no", () => {
    const some = take(NOBODY, FRESH, "health", { health: [1], which: ["type_2_diabetes"] }, say), p = { ...NOBODY, ...some.change };
    expect(screenOf(p)).toEqual([null, true, null, null, null, null, null, null]); expect(nextAsk(p, some.asked)).toBe("health_more"); expect(gateOf(screenOf(p), true, p.concerns)).toBe("doctor");
    const all = take(p, some.asked, "health_more", { health_done: true }, say); expect(screenOf({ ...p, ...all.change })).toEqual([false, true, false, false, false, false, null, null]);
    const t = talk({}); expect(t.gate).toBe("doctor"); expect(screenOf(t.p)).toEqual(Array(8).fill(null)); expect(new Set(t.asked).size).toBe(t.asked.length);
  });
  it("asks which, where and what the doctor says only when there is something to ask about", () => {
    const t = talk({ health: [{ health: [1, 4] }], health_more: { health_done: true }, which: { which: ["heart"] }, where: { where: ["knee"] }, doctor: { doctor_agreed: false } });
    expect(t.asked.slice(5, 10)).toEqual(["health", "health_more", "which", "where", "doctor"]); expect(t.gate).toBe("gentle"); expect(t.p.concerns.map((c) => c.what).sort()).toEqual(["heart", "knee"]);
  });
  it("asks for the hour of each medicine, and for another until that is all", () => {
    const t = talk({ medicines: { medicines: [{ name: "Metformin", times: [], food: "any" }] }, medicine_time: { times: ["08:00", "20:00"] }, medicines_more: [{ medicines: [{ name: "Telma", times: ["09:00"], food: "any" }] }, { medicines_done: true }] });
    expect(t.asked.filter((a) => a.startsWith("medic"))).toEqual(["medicines", "medicine_time", "medicines_more", "medicines_more"]);
    expect(t.p.medicines.map((m) => [m.name, m.times])).toEqual([["Metformin", ["08:00", "20:00"]], ["Telma", ["09:00"]]]); expect(screenOf(t.p)[6]).toBe(true);
  });
  it("begins with the page that is open, and comes back to what was left", () => {
    expect(nextAsk(NOBODY, startAt("food", NOBODY))).toBe("food"); expect(nextAsk({ ...NOBODY, setup: { food_type: "veg" } }, startAt("food", { ...NOBODY, setup: { food_type: "veg" } }))).toBe("allergy");
    // The health questions are never passed over by where someone began.
    expect(nextAsk(NOBODY, startAt("about", NOBODY))).toBe("health");
  });
  it("never makes a no of what was ticked on the page before the talk began", () => {
    const p = { ...NOBODY, ...tickHealth(NOBODY, 0) }, a = startAt("health", p); expect(nextAsk(p, a)).toBe("health_more"); expect(choices("health_more", p, say)[0].name).toBe(en["setup.health.some"]);
    for (const asking of ["health", "health_more"] as const) expect(screenOf({ ...p, ...take(p, a, asking, { health_done: true }, say).change })).toEqual([true, false, false, false, false, false, null, null]);
    expect(nextAsk(p, take(p, a, "health_more", { skip: true }, say).asked)).not.toMatch(/health/);
  });
  it("asks somebody under 18 only for their year, once, and then no more", () => {
    const kid = { ...NOBODY, name: "Kid", birth_year: new Date().getFullYear() - 12 }, a = startAt("goal", kid); expect(nextAsk(kid, a)).toBe("about"); expect(nextAsk(kid, take(kid, a, "about", { skip: true }, say).asked)).toBeNull();
    const told = take(NOBODY, FRESH, "goal", { goal: "stronger", birth_year: new Date().getFullYear() - 12 }, say); expect(nextAsk({ ...NOBODY, ...told.change }, told.asked)).toBeNull();
    const right = take(kid, a, "about", { birth_year: 1990 }, say); expect(nextAsk({ ...kid, ...right.change }, right.asked)).toBe("goal");
  });
  it("doesn't keep a year that can't be, and asks again", () => { const t = take({ ...NOBODY, name: "Asha" }, FRESH, "about", { birth_year: 2090 }, say); expect(t.change.birth_year).toBeUndefined(); expect(t.did).toBe(""); });
  it("has a tap for every question", () => { for (const a of ["goal", "time", "place", "food", "allergy", "health", "health_more", "which", "where", "doctor", "active", "medicines", "medicine_time", "medicines_more", "about", "person"] as const) { const all = choices(a, NOBODY, say); expect(all.length).toBeGreaterThan(0); expect(all.every((c) => c.name && !c.name.includes("undefined"))).toBe(true); } });
});
