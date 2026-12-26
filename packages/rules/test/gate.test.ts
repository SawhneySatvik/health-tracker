import { readFileSync } from "node:fs";
import { readCard } from "@taal/cards";
import { describe, expect, it } from "vitest";
import { allowed, gateOf, lowersSugar, medicineRow, noFacts, type Concern, type Medicine, type Screen } from "../src/index.ts";

const squat = readCard(readFileSync(new URL("../../../content/moves/squat.yaml", import.meta.url), "utf8"));
const who = (o: { facts?: Partial<ReturnType<typeof noFacts>>; concerns?: Concern[]; medicines?: Medicine[] } = {}) => ({ facts: { ...noFacts("2026-12-26"), ...o.facts }, concerns: o.concerns ?? [], medicines: o.medicines ?? [] });
const med = (name: string, active = true): Medicine => ({ name, ingredient: "", times: ["08:00"], food: "any", active });

describe("the eight questions", () => {
  it("gives one of three answers for all 256 combinations, and never go when a sign says otherwise", () => {
    for (let n = 0; n < 256; n++) {
      const s = Array.from({ length: 8 }, (_, i) => Boolean(n & (1 << i))) as Screen;
      const want = s[0] ? "doctor" : s[1] || s[2] || s[3] || s[4] || s[5] ? "gentle" : "go";
      expect(gateOf(s, false)).toBe(want);
      expect(gateOf(s, true)).toBe(s[0] ? "doctor" : "go");
    }
  });
  it("goes by the place of an injury, once there is one", () => {
    const hurt = [false, false, false, false, true, false, false, false] as Screen, knee = { id: "x", kind: "injury" as const, what: "knee", state: "now" as const };
    expect(gateOf(hurt, false)).toBe("gentle"); expect(gateOf(hurt, false, [knee])).toBe("go"); expect(gateOf(hurt, false, [{ ...knee, state: "gone" }])).toBe("gentle");
  });
  it("counts an unanswered question as a yes", () => {
    expect(gateOf([null, false, false, false, false, false, false, false], false)).toBe("doctor");
    expect(gateOf([false, null, false, false, false, false, false, false], false)).toBe("gentle");
  });
});
describe("the one gate", () => {
  it("lets a well person squat", () => expect(allowed(squat, who())).toEqual({ ok: true }));
  it("stops when today is over, and when a doctor comes first", () => {
    expect(allowed(squat, who({ facts: { marks: ["today_over"] } }))).toMatchObject({ ok: false, rule: "today_over" });
    expect(allowed(squat, who({ facts: { gate: "doctor" } }))).toMatchObject({ ok: false, rule: "doctor_first" });
  });
  it("offers the easier move when only gentle ones are allowed", () => expect(allowed(squat, who({ facts: { gate: "gentle" } }))).toEqual({ ok: false, rule: "gentle_only", use: "sit_to_stand" }));
  it("hears about a knee from pain today, from an injury, and forgets one that is gone", () => {
    expect(allowed(squat, who({ facts: { pain: [{ part: "knee", side: "left" }] } }))).toMatchObject({ ok: false, use: "sit_to_stand" });
    expect(allowed(squat, who({ concerns: [{ kind: "injury", what: "knee", state: "better" }] }))).toMatchObject({ ok: false });
    expect(allowed(squat, who({ concerns: [{ kind: "injury", what: "knee", state: "gone" }] }))).toEqual({ ok: true });
  });
  it("hears about blood pressure from a tablet", () => expect(allowed(squat, who({ medicines: [med("Telma 40")] }))).toMatchObject({ ok: false, rule: "caution:high_blood_pressure" }));
  it("ignores a tablet no longer taken, and an allergy", () => {
    expect(allowed(squat, who({ medicines: [med("Telma 40", false)], concerns: [{ kind: "allergy", what: "knee", state: "now" }] }))).toEqual({ ok: true });
  });
});
describe("medicines", () => {
  it("knows which ones lower sugar", () => {
    expect(lowersSugar([med("Glycomet GP 1")])).toBe(true);
    expect(lowersSugar([med("Glycomet 500")])).toBe(false);
    expect(lowersSugar([med("Lantus insulin")])).toBe(true);
    expect(medicineRow(med("Dolo 650"))).toBeNull();
  });
});
