import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { newId, openStore, QUIET, type KeptIdea, type PlannedMeal } from "../src/index.ts";

const open = (indexedDB = new IDBFactory()) => openStore({ name: "c", engine: { indexedDB, IDBKeyRange }, zone: () => "Asia/Kolkata", signal: { online: () => false, watch: () => () => {} } });
const idea = (o: Partial<KeptIdea> = {}): KeptIdea => ({ id: newId(), day: "2026-12-28", from: "move", round: 2, words: "One set less today.", change: { on: "move", do: "lighten", what: "squat" }, why: ["sleep:5"], outcome: "taken", rule: null, ...o });
const meal = (o: Partial<PlannedMeal> = {}): PlannedMeal => ({ day: "2026-12-28", slot: "lunch", parts: [{ dish: "dal", n: 1 }, { dish: "rice", n: 2 }], entry_id: null, ...o });

describe("the shelf of ideas", () => {
  it("is quiet at first, and is there after the app is closed", async () => {
    const disk = new IDBFactory(), a = await open(disk); expect(a.council()).toEqual(QUIET);
    const one = idea(); await a.saveCouncil({ tried: ["day 2026-12-28"], ideas: [one] }); await a.saveCouncil({ seen: ["2026-12-28 squat"] }); await a.close();
    const b = await open(disk); expect(b.council()).toEqual({ tried: ["day 2026-12-28"], seen: ["2026-12-28 squat"], ideas: [one] }); await b.close();
  });
  it("refuses what isn't an idea, and keeps what was there", async () => {
    const s = await open(), one = idea(); await s.saveCouncil({ ideas: [one] });
    await expect(s.saveCouncil({ ideas: [idea({ outcome: "maybe" as never })] })).rejects.toThrow(); expect(s.council().ideas).toEqual([one]); await s.close();
  });
});
describe("the shelf of meals", () => {
  it("keeps a week, and gives it up when told to", async () => {
    const disk = new IDBFactory(), a = await open(disk); expect(a.meals()).toEqual([]); await a.saveMeals([meal(), meal({ slot: "dinner", tried: ["rajma"], entry_id: newId() })]); const all = a.meals(); await a.close();
    const b = await open(disk); expect(b.meals()).toEqual(all); await expect(b.saveMeals([meal({ parts: [] })])).rejects.toThrow(); expect(b.meals()).toEqual(all); await b.saveMeals([]); expect(b.meals()).toEqual([]); await b.close();
  });
});
it("remembers which later questions were asked, and on which days", async () => {
  const disk = new IDBFactory(), a = await open(disk); expect(a.asked()).toEqual({}); await a.saveAsked("meals", "2026-12-26"); await a.saveAsked("year", "2026-12-27"); await a.saveAsked("meals", "2027-01-09"); await a.close();
  const b = await open(disk); expect(b.asked()).toEqual({ meals: ["2026-12-26", "2027-01-09"], year: ["2026-12-27"] }); await b.deleteEverything(); expect(b.asked()).toEqual({}); await b.close();
});
it("both are in the download, tell the screens, and go when everything is deleted", async () => {
  const s = await open(); let told = 0; const stop = s.watch(() => told++); await s.saveCouncil({ ideas: [idea()] }); await s.saveMeals([meal()]); stop(); expect(told).toBeGreaterThanOrEqual(2);
  const { text } = await s.download(); expect(text).toMatch(/One set less today/); expect(text).toMatch(/dish: dal/);
  await s.deleteEverything(); expect(s.council()).toEqual(QUIET); expect(s.meals()).toEqual([]); await s.close();
});
