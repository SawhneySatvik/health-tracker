import { readFileSync } from "node:fs";
import { readCard } from "@taal/cards";
import { describe, expect, it } from "vitest";
import en from "../../../content/words/en.json";
import hi from "../../../content/words/hi.json";
import { fill, type Say } from "../shell/words";
import { ideaWords, noWords, outcomeWords, reasons, withMinutes } from "./words";

const says = (w: Record<string, string>): Say => (key, blanks) => fill(w[key], blanks), E = says(en), H = says(hi), cards = ["squat", "sit_to_stand"].map((id) => readCard(readFileSync(`content/moves/${id}.yaml`, "utf8"), id));
const swap = { change: { on: "move" as const, do: "swap" as const, what: "squat", to: "sit_to_stand" }, why: ["pain:knee"] };

describe("what a specialist said, on the page", () => {
  it("has the names put in, and begins with a capital", () => expect(ideaWords({ ...swap, words: "[what] could make way for [to]." }, cards, E, "en")).toBe(`Squat could make way for ${cards[1].names.en}.`));
  it("gives way to its reason when the page is in another language", () => { expect(ideaWords({ ...swap, words: "[what] की जगह [to] करके देखिए।" }, cards, E, "en")).toBe("Your knee hurts."); expect(ideaWords({ ...swap, words: "Try [to] instead of [what]." }, cards, H, "hi")).toMatch(/^दर्द/); });
  it("says what became of it, and the rule, without ever showing a code", () => {
    const of = (outcome: "taken" | "trimmed" | "dropped", rule: string | null, say = E) => outcomeWords({ outcome, rule }, 25, say);
    expect(of("taken", null)).toBe("Taken."); expect(of("dropped", "minutes")).toBe("Not taken. It wouldn’t fit in your 25 minutes."); expect(of("dropped", "against:health")).toBe("Not taken. Health was against it."); expect(of("dropped", "you_asked")).toBe("Not taken. You chose this yourself, so it stays.");
    for (const rule of ["minutes", "against:health", "you_asked", "already_done", "reason:goal:lose", "reason:none", "one_change", "after_food", "sleep:5.5", "too_late", "unknown_day", "unknown_id", "cant_change", "not_in_plan", "already_there", "already_light", "rest:chest", "kit", "food", "gentle_only", "doctor_first", "today_over", "caution:knee", "not_today:pregnant", "ask_doctor:heart"]) for (const [say, w] of [[E, "en"], [H, "hi"]] as const) { const s = of("dropped", rule, say); expect(s.length, `${w} ${rule}`).toBeGreaterThan(12); expect(s, rule).not.toMatch(/[_{}:]\w|\{|undefined/); }
  });
  it("says the minutes when a day is too full", () => expect(noWords(withMinutes("minutes", 20), E)).toBe("It wouldn’t fit in your 20 minutes."));
  it("says the minutes of a watch as somebody would", () => { expect(reasons(["sleep:4.6667"], E)).toEqual(["You slept 4.7 hours, so today is lighter."]); expect(reasons(["sleep:5"], E)[0]).toContain("5 hours"); });
  it("has words for every reason a specialist may leave in the plan", () => { for (const say of [E, H]) for (const why of ["sleep:5.5", "pain:knee", "worked:chest", "mood:low", "gentle", "goal:manage", "protein_low"]) expect(reasons([why], say), why).toHaveLength(1); expect(reasons(["mood:good", "pain:zebra"], E)).toEqual([]); });
});
