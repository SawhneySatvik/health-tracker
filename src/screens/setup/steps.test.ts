import { conditionsOf, gateOf, noFacts } from "@taal/rules";
import { NOBODY, type Medicine, type Profile } from "@taal/store";
import { describe, expect, it } from "vitest";
import { answerActive, answerAllergies, answerHealth, answerMedicines, firstOpen, needsDoctor, screenOf, stepsFor, toggle, tooYoung } from "./steps";

const with_ = (p: Profile, c: Partial<Profile>): Profile => ({ ...p, ...c }), gate = (p: Profile) => gateOf(screenOf(p), p.setup.doctor_agreed ?? false);
const has = (p: Profile) => [...conditionsOf({ facts: noFacts("2026-12-26"), concerns: p.concerns, medicines: p.medicines })].sort();
const med = (name: string): Medicine => ({ id: "2b1e7c1e-7b8a-4d8e-9c7e-111111111111", name, ingredient: "", strength: null, times: [], food: "any", active: true });

describe("setup", () => {
  it("opens workouts only once every health question has a no", () => {
    expect(gate(NOBODY)).toBe("doctor");
    const none = with_(NOBODY, answerHealth(NOBODY, [])); expect(gate(none)).toBe("go"); expect(stepsFor(none)).not.toContain("more");
  });
  it("sends chest pain to a doctor, and other illnesses to gentle moves until a doctor agrees", () => {
    expect(gate(with_(NOBODY, answerHealth(NOBODY, [0])))).toBe("doctor");
    for (const n of [1, 2, 3, 5]) { const p = with_(NOBODY, answerHealth(NOBODY, [n])); expect(gate(p)).toBe("gentle"); expect(needsDoctor(p)).toBe(true); expect(stepsFor(p)).toContain("more"); expect(gate({ ...p, setup: { ...p.setup, doctor_agreed: true } })).toBe("go"); }
  });
  it("turns a yes into what the cards look for", () => {
    expect(has(with_(NOBODY, answerHealth(NOBODY, [2, 3])))).toEqual(["high_blood_pressure", "just_gave_birth", "pregnant"]);
    let p = with_(NOBODY, answerHealth(NOBODY, [1, 4])); p = with_(p, toggle(p, "injury", "knee")); p = with_(p, toggle(p, "condition", "heart")); expect(has(p)).toEqual(["heart", "knee"]);
  });
  it("takes back what an earlier yes had added, and keeps the rest", () => {
    let p = with_(NOBODY, answerHealth(NOBODY, [1, 2, 4])); p = with_(p, toggle(p, "injury", "knee")); p = with_(p, toggle(p, "condition", "kidney")); p = with_(p, answerAllergies(p, "milk"));
    p = with_(p, answerHealth(p, [])); expect(p.concerns.map((c) => c.what)).toEqual(["milk"]);
  });
  it("doesn't add the same illness twice", () => { let p = with_(NOBODY, answerHealth(NOBODY, [2])); p = with_(p, answerHealth(p, [2])); expect(p.concerns).toHaveLength(1); });
  it("reads allergies one by one, and none as none", () => {
    expect(answerAllergies(NOBODY, "peanuts, milk and egg").concerns!.map((c) => c.what)).toEqual(["peanuts", "milk", "egg"]);
    for (const none of ["none", "No", "कुछ नहीं", "  "]) expect(answerAllergies(NOBODY, none).concerns).toEqual([]);
  });
  it("answers the medicine question by what is on the strip", () => {
    expect(screenOf(with_(NOBODY, answerMedicines(NOBODY, [])))[6]).toBe(false);
    expect(screenOf(with_(NOBODY, answerMedicines(NOBODY, [med("Glimepiride 1")])))[6]).toBe(true);
    expect(screenOf(with_(NOBODY, answerMedicines(NOBODY, [med("Something new 5")])))[6]).toBe(true);
  });
  it("goes on where it was left", () => {
    expect(firstOpen(NOBODY)).toBe("goal");
    let p = with_(NOBODY, { setup: { goal: "calm", days: 3, minutes: 20, place: "home", food_type: "veg" } }); expect(firstOpen(p)).toBe("health");
    p = with_(p, answerHealth(p, [])); expect(firstOpen(p)).toBe("active"); p = with_(p, answerActive(p, true)); expect(firstOpen(p)).toBe("medicines");
  });
  it("is for adults", () => { expect(tooYoung(2015, new Date("2026-12-26"))).toBe(true); expect(tooYoung(2005, new Date("2026-12-26"))).toBe(false); expect(tooYoung(null)).toBe(false); });
});
