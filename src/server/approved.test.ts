import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { allSaid, isApproved, keepSaid, lookOf, onlyTo, type Said } from "./approved.ts";
import { card, cards, ids } from "./cards.ts";

afterEach(() => vi.unstubAllEnvs());
/** As on the live site, where the files are read once. */
const live = () => { vi.stubEnv("VERCEL", "1"); vi.stubEnv("NODE_ENV", "production"); };
const squat = card("squat")!, yes = (c = squat): Record<string, Said> => ({ [c.id]: { say: "yes", of: lookOf(c), on: "2026-12-26" } });

describe("which movements the live site has", () => {
  it("has exactly the ones that were approved, as they were when he looked", () => {
    const said = allSaid(), all = cards(); live();
    expect(ids()).toEqual(all.filter((c) => isApproved(c, said)).map((c) => c.id));
    for (const c of all) expect(card(c.id) !== null, c.id).toBe(isApproved(c, said));
    expect(cards("hi").map((c) => c.id)).toEqual(ids());
  });
  it("never leads to one that wasn't", () => {
    live();
    const here = ids(); for (const c of cards()) expect([...c.easier, ...c.harder, ...c.swap].map((x) => x.to).concat(c.caution.flatMap((x) => x.use ?? [])).filter((id) => !here.includes(id)), c.id).toEqual([]);
  });
  it("offers no movement in a language it has no words in, and no way to one", () => {
    live(); expect(cards("te").map((c) => c.id)).toEqual(ids()); // Punjabi comes last
    expect(cards("pa")).toEqual([]); vi.unstubAllEnvs(); expect(cards("pa").length).toBeGreaterThan(50);
  });
  it("takes nothing from the site itself", () => { vi.stubEnv("VERCEL", "1"); const before = readFileSync("content/approved.json", "utf8"); expect(() => keepSaid(squat, "yes")).toThrow(); expect(readFileSync("content/approved.json", "utf8")).toBe(before); });
});

describe("a yes", () => {
  it("is for the movement he saw: another pose asks again, another word doesn't", () => {
    expect(isApproved(squat, yes())).toBe(true); expect(isApproved(squat, {})).toBe(false); expect(isApproved(squat, { squat: { ...yes().squat, say: "fix" } })).toBe(false);
    const moved = structuredClone(squat); moved.moments[1].pose.knee_bend = 12; expect(isApproved(moved, yes())).toBe(false);
    const worse = structuredClone(squat); worse.mistakes[0].pose.toes_up = 1; expect(isApproved(worse, yes())).toBe(false);
    expect(isApproved({ ...squat, goal: "Sit back and stand up." }, yes())).toBe(true);
  });
  it("without the easier movement, the harder one is left out for someone who needed it", () => {
    const only = onlyTo(squat, (id) => id === "squat");
    expect(only.easier).toEqual([]); expect(only.swap).toEqual([]); expect(only.caution.filter((c) => c.use || c.do === "easier")).toEqual([]);
    expect(only.caution).toHaveLength(squat.caution.length); expect(squat.caution.some((c) => c.do === "easier")).toBe(true);
  });
});
