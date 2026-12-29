import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLOSE, type Close, type Show } from "@/buddy/lists";
import table from "../../../content/words/new/buddy.json";

// "They never see ..." may not name a thing that they do see. Every choice of the four there is, in all ten languages, on both sides.

const LANGUAGES = ["en", "hi", "bn", "ta", "te", "mr", "gu", "kn", "ml", "od"] as const, ALL = Array.from({ length: 16 }, (_, k) => CLOSE.filter((_, i) => k & (1 << i)));
const load = async (close: boolean) => { vi.stubEnv("NEXT_PUBLIC_TAAL_BUDDY", "on"); vi.stubEnv("NEXT_PUBLIC_TAAL_CLOSE", close ? "on" : ""); vi.resetModules(); return import("./never"); };
beforeEach(() => { vi.resetModules(); }); afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe("what they never see", () => {
  it.each(LANGUAGES)("%s: for every choice, on both sides, the sentence names nothing that is shown, and everything that never is", async (l) => {
    const { neverSees } = await load(true), w = (k: keyof typeof table) => table[k][l];
    for (const who of ["show", "with"] as const) for (const ticked of ALL) for (const days of [[], ["week", "plan", "last", "cheers"]] as Show[][]) {
      const on = (c: Close) => ticked.includes(c), said = neverSees(who, [...days, ...ticked], l), [before, after] = table[`${who}.never.of`][l].split("{list}"), about = `${who} ${ticked.join("+") || "none"}: ${said}`;
      expect(said.startsWith(before) && said.endsWith(after), about).toBe(true); const list = said.slice(before.length, said.length - after.length).split(/, | or /);
      // The words of the list, exactly. Workout is never in it, whether it is shown or not, so nothing is said that isn't so.
      expect(list, about).toEqual([w("never.weight"), w("never.readings"), ...(on("meals") ? [] : [w("never.food")]), ...(on("sleep") ? [] : [w("never.sleep")]), w("never.mood"), w("never.pain"), w("never.danger"), on("meds") ? w("never.names") : w("never.medicines")]);
      // And nowhere else in the sentence either.
      if (on("meals")) expect(said, about).not.toContain(w("never.food")); if (on("sleep")) expect(said, about).not.toContain(w("never.sleep")); if (on("meds")) expect(said.replace(w("never.names"), ""), about).not.toContain(w("never.medicines")); expect(said).not.toMatch(/[{}\u2013\u2014]/);
    }
  });
  it("why a day was missed always stays in it: the part around the list is the old sentence, word for word", () => {
    for (const who of ["show", "with"] as const) for (const l of LANGUAGES) { const [before, after] = table[`${who}.never.of`][l].split("{list}"), old = table[`${who}.never`][l]; expect(old.startsWith(before) && old.endsWith(after)).toBe(true); expect(after.length).toBeGreaterThan(8); }
  });
  it("in English it reads like a sentence", async () => {
    const { neverSees } = await load(true); expect(neverSees("show", [], "en")).toBe("They never see your weight, readings, food, sleep, mood, pain, danger signs or medicines, or why you missed a day.");
    expect(neverSees("with", [...CLOSE], "en")).toBe("You never see their weight, readings, mood, pain, danger signs or medicine names, or why they missed a day.");
  });
  it("with the switch off it is the old sentence, whatever comes in", async () => { const { neverSees } = await load(false); for (const l of LANGUAGES) for (const who of ["show", "with"] as const) expect(neverSees(who, [...CLOSE], l)).toBe(table[`${who}.never`][l]); });
  it("the buddy's page goes by what it really holds", async () => { const { tickedIn } = await load(true); expect(tickedIn({ name: "Meena", day: "2026-12-28", today: "moved", quiet: false, week: [], meals: null, sleep: 5.5 })).toEqual(["week", "meals", "sleep"]); });
  it("\u201cnever anything about their health\u201d isn't said any more once something of it can be", () => { for (const l of LANGUAGES) { const [only] = [table["with.chose.only"][l]]; expect(table["with.chose"][l].startsWith(only)).toBe(true); expect(only.length).toBeLessThan(table["with.chose"][l].length - 8); expect(only).toContain("{name}"); } });
});
describe("the words", () => {
  const mine = Object.entries(table).filter(([k]) => /^(close|day|never|act)\.|^(show|with\.see)\.(workout|meals|sleep|meds)|^seen\.other|never\.of$|chose\.only$|^with\.more$/.test(k));
  it("are there in all ten languages, with the same blanks, and without a long dash", () => { expect(mine.length).toBeGreaterThan(50); for (const [k, v] of mine) { const blanks = (t: string) => (t.match(/\{\w+\}/g) ?? []).sort().join(); for (const l of LANGUAGES) { expect(v[l], `${k} ${l}`).toBeTruthy(); expect(blanks(v[l]), `${k} ${l}`).toBe(blanks(v.en)); expect(v[l], `${k} ${l}`).not.toMatch(/[\u2013\u2014]/); } } });
  it("nothing that isn't written down is called missed or forgotten, and nobody is praised for a tick", () => { for (const [k, v] of mine.filter(([k]) => /^(close|day)\./.test(k))) expect(v.en, k).not.toMatch(/miss|forg|skip|late|fail|great|good|well done|should/i); });
  it("the labels the film reads out are these", () => { expect(["workout", "meals", "sleep", "meds"].map((c) => table[`show.${c as Close}`].en)).toEqual(["My workout", "My meals", "My sleep", "My medicines"]); expect(table["day.taken"].en.replace("{taken}", "2").replace("{of}", "2")).toBe("2 of 2 taken today"); });
});
