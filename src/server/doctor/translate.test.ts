import { RouterError } from "@taal/sarvam-router";
import { describe, expect, it, vi } from "vitest";
import { judged, SURE, translateLines, type Outside, type Pair } from "./translate.ts";

const me = { visitor: "v" }, WORDS: Record<string, string> = { "Rash after <A>": "<A>-এর পর মাথা ব্যথা", "Raw peanuts": "কাঁচা চিনাবাদাম", "Numb for <A> weeks": "<A> সপ্তাহ ধরে অসাড়" };
const outside = (same: (p: Pair[]) => number[] | null | Promise<never>): Outside & { asked: Pair[][] } => { const asked: Pair[][] = []; return { asked, translate: async (l) => WORDS[l] ?? "", same: async (p) => { asked.push(p); return same(p); } }; };
const all = Object.keys(WORDS), rests = () => Promise.reject(Object.assign(new RouterError("cap_reached", "over"), { info: { limit: "day" } }));

describe("a translation that says something else", () => {
  it("is not shown, and the others are", async () => {
    // Really happened: "Rash after ..." came back in Bengali as "headache after ...", with every mark in place.
    const o = outside((p) => p.map((x) => (x.was.startsWith("Rash") ? 0.02 : 0.95)));
    expect(await translateLines(all, "bn", me, undefined, o)).toEqual([null, WORDS["Raw peanuts"], WORDS["Numb for <A> weeks"]]); expect(o.asked).toHaveLength(1);
  });
  it("is not shown when nobody could check it, or the answer is not a number", async () => {
    for (const same of [() => Promise.reject(new Error("down")), () => [NaN, NaN, NaN], () => []]) expect(await translateLines(all, "bn", me, undefined, outside(same))).toEqual([null, null, null]);
  });
  it("lets samples through, because there is nothing in them to judge", async () => { expect(await translateLines(all, "bn", me, undefined, outside(() => null))).toEqual(all.map((l) => WORDS[l])); });
  it("is not asked about when a mark was lost already", async () => {
    const o = outside((p) => p.map(() => 1)); o.translate = async (l) => (l === "Raw peanuts" ? WORDS[l] : "এক সপ্তাহ"); expect(await translateLines(all, "bn", me, undefined, o)).toEqual([null, WORDS["Raw peanuts"], null]); expect(o.asked).toEqual([[{ was: "Raw peanuts", now: WORDS["Raw peanuts"] }]]);
  });
  it("says that it rests when the check is what rests, and stops asking when translating does", async () => {
    await expect(translateLines(all, "bn", me, undefined, outside(rests))).rejects.toMatchObject({ reason: "cap_reached" });
    const o = outside(() => null), asked = vi.fn(rests); o.translate = asked; await expect(translateLines(Array<string>(20).fill("Raw peanuts"), "bn", me, undefined, o)).rejects.toMatchObject({ reason: "cap_reached" }); expect(asked.mock.calls.length).toBeLessThanOrEqual(4);
  });
});

describe("what the two checks say, put together", () => {
  const said = (same: number, does: number) => ({ l1: { noul: same }, d1: { noul: does } });
  it("is only as sure as the less sure of the two", () => { expect(judged(["l1"], [said(0.97, 0.03), said(0.86, 0.03)])).toEqual([0.86]); expect(judged(["l1"], [said(0.97, 0.03), said(0.02, 0.03)])).toEqual([0.02]); });
  it("is no when the translation makes the person sit, or climb, where they didn't say so", () => {
    // Really happened: "chest feels tight on stairs" came back as "when sitting on the stairs" in Bengali and Odia. For a doctor that is another illness.
    for (const all of [[said(0.97, 0.97), said(0.96, 0.96)], [said(0.97, 0.03), said(0.97, 0.9)]]) expect(judged(["l1"], all)[0]).toBeLessThan(SURE);
  });
  it("is no when an answer is missing", () => { for (const odd of [{}, { l1: { noul: 0.97 } }, { d1: { noul: 0.02 } }, { l1: { noul: 7 }, d1: { noul: 0.02 } }]) expect(judged(["l1"], [said(0.97, 0.03), odd])).toEqual([0]); });
});
