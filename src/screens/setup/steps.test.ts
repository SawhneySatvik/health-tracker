import { conditionsOf, gateOf, noFacts } from "@taal/rules";
import { NOBODY, type Medicine, type Profile } from "@taal/store";
import { describe, expect, it } from "vitest";
import { answerActive, answerAllergies, answerHealth, answerHealthWith, answerMedicines, answerRest, digits, firstOpen, mayBe, needsDoctor, partsOf, placeOf, screenOf, STEPS, stepsFor, tickHealth, tickPart, toggle, tooYoung, yearOf, yesOf } from "./steps";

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

describe("the parts of the body beside the fifth question", () => {
  const today = (p: Profile) => gateOf(screenOf(p), p.setup.doctor_agreed ?? false, p.concerns);
  it("do exactly what a yes and the page after it did", () => {
    let old = with_(NOBODY, answerHealth(NOBODY, [4])); old = with_(old, toggle(old, "injury", "knee"));
    const now = with_(NOBODY, answerHealthWith(NOBODY, [4], ["knee"]));
    expect(screenOf(now)).toEqual(screenOf(old)); expect(has(now)).toEqual(has(old)); expect(has(now)).toEqual(["knee"]); expect(today(now)).toBe(today(old)); expect(stepsFor(now)).toEqual(stepsFor(old));
  });
  it("are a yes by themselves, so a part can never stand beside a no", () => {
    const p = with_(NOBODY, answerHealthWith(NOBODY, [], ["knee"])); expect(screenOf(p)[4]).toBe(true); expect(partsOf(p)).toEqual(["knee"]); expect(stepsFor(p)).toContain("more");
  });
  it("change nothing for the other five", () => {
    for (const yes of [[], [0], [1], [2], [3], [5], [4], [0, 1, 2, 3, 4, 5]]) { const a = with_(NOBODY, answerHealth(NOBODY, yes)), b = with_(NOBODY, answerHealthWith(NOBODY, yes, [])); expect(screenOf(b)).toEqual(screenOf(a)); expect(has(b)).toEqual(has(a)); expect(today(b)).toBe(today(a)); }
    for (const n of [0, 1, 2, 3, 5]) expect(today(with_(NOBODY, answerHealthWith(NOBODY, [n], ["knee"])))).not.toBe("go");
  });
  it("stay when the page is answered again, and go when they are taken off or the answer is no", () => {
    let p = with_(NOBODY, answerHealthWith(NOBODY, [4], ["knee", "neck"])); const { id } = p.concerns.find((c) => c.what === "knee")!;
    p = with_(p, answerHealthWith(p, [4], ["knee"])); expect(partsOf(p)).toEqual(["knee"]); expect(p.concerns.map((c) => c.id)).toEqual([id]);
    expect(partsOf(with_(p, answerHealthWith(p, [], [])))).toEqual([]);
  });
  it("begin anew where one was gone, and leave alone what was told in other words", () => {
    const old = (what: string, state: "now" | "gone") => ({ id: `2b1e7c1e-7b8a-4d8e-9c7e-${what.padEnd(12, "0").slice(0, 12)}`, kind: "injury" as const, what, state });
    const p = with_(NOBODY, { concerns: [old("knee", "gone"), old("little toe", "now"), old("neck", "gone")] }), q = with_(p, answerHealthWith(p, [4], ["knee"]));
    expect(q.concerns.map((c) => [c.what, c.state])).toEqual([["little toe", "now"], ["neck", "gone"], ["knee", "now"]]);
  });
});
describe("how many questions are left", () => {
  it("is out of ten from the first to the last, whatever is answered", () => {
    expect(placeOf("goal")).toEqual({ n: 1, all: 10 }); expect(placeOf("week")).toEqual({ n: 10, all: 10 });
    for (const p of [NOBODY, with_(NOBODY, answerHealth(NOBODY, [1, 4]))]) { const n = stepsFor(p).map((s) => placeOf(s).n); expect(n).toEqual(n.toSorted((a, b) => a - b)); expect(new Set(n).size).toBe(10); }
    expect(placeOf("more")).toEqual(placeOf("health")); expect(STEPS).toHaveLength(11);
  });
});

/** Somebody who has answered all of it. */
const whole = (more: Partial<Profile> = {}): Profile => { let p = with_(NOBODY, { setup: { goal: "calm", days: 3, minutes: 20, place: "home", food_type: "veg" }, name: "Asha", birth_year: 1994, look: { shape: "woman", height_cm: 162, build: 0.4, muscle: 0.5, curves: 0.5, skin: "brown", hair: "bun-black", wear: "clay" } }); p = with_(p, answerHealth(p, [])); p = with_(p, answerActive(p, true)); p = with_(p, answerMedicines(p, [])); return with_(p, more); };
describe("somebody whose year says they are under 18", () => {
  const year = new Date().getFullYear();
  it("comes back to that year, whatever else is answered and however they open the page", () => {
    expect(firstOpen(whole())).toBe("week"); expect(firstOpen(whole({ birth_year: year - 18 }))).toBe("week");
    for (const p of [whole({ birth_year: year - 12 }), whole({ birth_year: year - 12, ready_at: "2026-12-20T08:00:00.000Z" }), with_(NOBODY, { birth_year: year - 17 })]) expect(firstOpen(p)).toBe("about");
  });
  it("never stands on a page after it, and may still go back to the ones before", () => {
    const p = whole({ birth_year: year - 12 }); expect(STEPS.map((s) => mayBe(s, p))).toEqual([...STEPS.slice(0, STEPS.indexOf("about")), "about", "about", "about"]);
    expect(STEPS.map((s) => mayBe(s, whole()))).toEqual([...STEPS]);
  });
});
describe("a tick on a health question", () => {
  it("is kept the moment it is made, and says nothing about the other five", () => {
    const p = with_(NOBODY, tickHealth(NOBODY, 0)); expect(screenOf(p)).toEqual([true, null, null, null, null, null, null, null]); expect(gate(p)).toBe("doctor"); expect(yesOf(p)).toEqual([0]);
    const { goal, days, minutes, place, food_type } = whole().setup; expect(firstOpen(with_(p, { setup: { ...p.setup, goal, days, minutes, place, food_type } }))).toBe("health");
    const q = with_(p, tickHealth(p, 2)); expect(yesOf(q)).toEqual([0, 2]); expect(has(q)).toEqual(["high_blood_pressure"]);
    expect(screenOf(with_(q, answerRest(q)))).toEqual([true, false, true, false, false, false, null, null]);
  });
  it("leaves its question open when it is taken away: that is no no yet", () => {
    const all = whole(), sick = with_(all, tickHealth(all, 0)); expect(gate(all)).toBe("go"); expect(gate(sick)).toBe("doctor"); expect(screenOf(sick).slice(1, 6)).toEqual([false, false, false, false, false]);
    const off = with_(sick, tickHealth(sick, 0)); expect(screenOf(off)[0]).toBeNull(); expect(gate(off)).toBe("doctor"); expect(gate(with_(off, answerRest(off)))).toBe("go");
  });
  it("takes along what was named under it, and leaves allergies and the rest", () => {
    let p = with_(NOBODY, answerAllergies(NOBODY, "milk")); p = with_(p, tickHealth(p, 3)); p = with_(p, tickPart(p, "knee")); p = with_(p, tickHealth(p, 1)); p = with_(p, toggle(p, "condition", "heart"));
    expect(p.concerns.map((c) => c.what).sort()).toEqual(["heart", "just_gave_birth", "knee", "milk", "pregnant"]);
    p = with_(p, tickHealth(p, 4)); expect(partsOf(p)).toEqual([]); p = with_(p, tickHealth(p, 1)); p = with_(p, tickHealth(p, 3)); expect(p.concerns.map((c) => c.what)).toEqual(["milk"]); expect(screenOf(p).slice(0, 6)).toEqual([null, null, null, null, null, null]);
  });
  it("asks the doctor's yes again when it is a new one", () => { let p = with_(NOBODY, answerHealth(NOBODY, [1])); p = { ...p, setup: { ...p.setup, doctor_agreed: true } }; expect(with_(p, tickHealth(p, 2)).setup.doctor_agreed).toBe(false); });
  it("comes with a part of the body, and ends the same as ticking and saying that is all", () => {
    let p = with_(NOBODY, tickPart(NOBODY, "knee")); expect(screenOf(p)[4]).toBe(true); expect(partsOf(p)).toEqual(["knee"]); p = with_(p, tickPart(p, "neck")); p = with_(p, tickPart(p, "neck")); expect(partsOf(p)).toEqual(["knee"]); expect(yesOf(with_(p, tickPart(p, "knee")))).toEqual([4]);
    const all = with_(NOBODY, answerHealthWith(NOBODY, [4], ["knee"])); p = with_(p, answerRest(p)); expect(screenOf(p)).toEqual(screenOf(all)); expect(has(p)).toEqual(has(all));
  });
});
describe("the year in its box", () => {
  const now = new Date("2026-12-28");
  it("is a year, nothing at all, or can't be one", () => { expect(yearOf("1994", now)).toBe(1994); expect(yearOf("2012", now)).toBe(2012); for (const t of ["", "  "]) expect(yearOf(t, now)).toBeNull(); for (const t of ["12", "1880", "199", "2027", "0"]) expect(yearOf(t, now)).toBe("no"); });
  it("can be typed in the digits of all our languages", () => { for (const zero of [0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66]) expect(digits([..."1994"].map((d) => String.fromCharCode(zero + +d)).join(""))).toBe("1994"); expect(digits("19a9 क4")).toBe("1994"); });
});
