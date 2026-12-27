// The movements we ship, the plan's table of amounts, and the coach's words have to agree with each other.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { readCard, type Card } from "@taal/cards";
import { forHold, holdsShort, JUMPS, LIBRARY, timeOf } from "@taal/rules";
import { describe, expect, it } from "vitest";
import { countsRep, countWord } from "../src/coach/lines";
import { isFlow, playOf } from "../src/coach/parts";
import { TAUGHT } from "../src/screens/shell/languages";
import { isApproved } from "../src/server/approved";
import en from "../content/words/lines.en.json";
import hi from "../content/words/lines.hi.json";

const read = (dir: string) => readdirSync(`content/${dir}`).filter((f) => /^[a-z0-9_]+\.yaml$/.test(f)).map((f) => readCard(readFileSync(`content/${dir}/${f}`, "utf8"), f.slice(0, -5)));
const cards: Card[] = [...read("moves"), ...read("breaths")], each = cards.map((c) => [c.id, c] as const);
const person = (what: string) => ({ facts: { pain: [] }, concerns: [{ id: "x", kind: "condition", what, state: "now" }], medicines: [] }) as unknown as Parameters<typeof holdsShort>[1];

/** Movements with an amount whose card isn't written yet. Empty when the library is whole. */
const COMING: readonly string[] = [];

describe("the library", () => {
  // The first page promises only what Satvik has said yes to, and in each language only what has words in it.
  it.each(TAUGHT)("is as big as the first page says in %s", (l) => {
    const words = JSON.parse(readFileSync(`content/words/${l}.json`, "utf8")) as Record<string, string>;
    const many = (g: Card["group"]) => cards.filter((c) => c.group === g && isApproved(c) && (l === "en" || existsSync(`content/moves/${c.id}.${l}.yaml`))).length;
    expect(words["first.ask.text"].match(/\d+/g)!.map(Number)).toEqual([many("gym"), many("dumbbell")]);
  });
  it("has an amount for every movement, and no amount for one that isn't there", () => {
    expect(cards.map((c) => c.id).filter((id) => !LIBRARY[id])).toEqual([]);
    expect(Object.keys(LIBRARY).filter((id) => !cards.some((c) => c.id === id) && !COMING.includes(id))).toEqual([]);
  });
  it("never puts a jump in the plan of someone new to it, or beside a heart, knee or pregnancy note", () => {
    expect(JUMPS).toEqual(["jump_squat", "skater_hop", "thruster"]);
    expect(Object.entries(LIBRARY).filter(([id, r]) => JUMPS.includes(id) && r.level !== 3)).toEqual([]);
  });
  it.each(each)("%s: the easier, harder and other ones it names are here too", (_, c) => {
    const named = [...c.easier, ...c.harder, ...c.swap].map((x) => x.to).concat(c.caution.flatMap((x) => (x.use ? [x.use] : [])), c.not_same_as);
    expect(named.filter((id) => !cards.some((x) => x.id === id))).toEqual([]);
  });
  it.each(each)("%s: one round of it fits a short day, both sides together", (_, c) => {
    const row = LIBRARY[c.id];
    for (const n of row.reps ?? row.seconds!) expect(timeOf(c, { sets: 1, ...(row.reps ? { reps: n } : { seconds: n }) })).toBeLessThanOrEqual(6.5 * 60 + 85);
  });
  it.each(each.filter(([, c]) => LIBRARY[c.id]?.reps && !isFlow(c)))("%s: the coach has a word for every count", (_, c) => {
    // the moment that ends a rep is told by its number, so it needs no word
    const quiet = playOf(c, { reps: 5 }).reps === 5 ? c.moments.slice(1).filter((m) => !countsRep(c, m.id)).filter((m) => (["en", "hi"] as const).some((l) => !countWord(c, m.id, 1, l))).map((m) => m.id) : [];
    expect(quiet).toEqual([]);
  });
  it("counts with the same words in both languages", () => expect(Object.keys(hi.counts)).toEqual(Object.keys(en.counts)));
});

describe("someone who should not hold for long", () => {
  const warrior = cards.find((c) => c.id === "warrior_two")!;
  it("gets the short end of the range, and nobody else does", () => {
    expect(forHold(warrior, { sets: 1, seconds: 30 }, person("high_blood_pressure"))).toEqual({ sets: 1, seconds: 15 });
    expect(forHold(warrior, { sets: 1, seconds: 30 }, person("wrist"))).toEqual({ sets: 1, seconds: 30 }); expect(forHold(warrior, { sets: 1, seconds: 10 }, person("high_blood_pressure"))).toEqual({ sets: 1, seconds: 10 });
  });
});
