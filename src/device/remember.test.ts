import "fake-indexeddb/auto";
import { openStore } from "@taal/store";
import { describe, expect, it } from "vitest";
import { allergens, known, rememberIt } from "./remember";

const say = ((k: string, v?: object) => `${k} ${JSON.stringify(v ?? {})}`) as never, held = () => { throw new Error("not needed"); };
const it_ = (kind: string, fact: string) => ({ is: "remember", kind, fact, words: fact }) as never;
describe("remembering from a talk", () => {
  it("keeps a dislike at once, once, and gives it to the coach; one tap forgets it", async () => {
    const s = await openStore({ zone: () => "Asia/Kolkata", name: "remember-1" } as never), r = await rememberIt(s, it_("dislike", "Can't stand burpees"), "move", held, say);
    expect(r?.yes).toBeUndefined(); expect(known(s.facts(), new Date())).toEqual(["Can't stand burpees"]);
    expect(await rememberIt(s, it_("dislike", "can't stand burpees!"), "move", held, say)).toBeNull();
    await r!.back(); expect(known(s.facts(), new Date())).toEqual([]);
  });
  it("tells the coach nothing about health before a yes, and nothing at all from Mind", async () => {
    const s = await openStore({ zone: () => "Asia/Kolkata", name: "remember-2" } as never), r = await rememberIt(s, it_("injury", "Knee was operated on"), "health", held, say);
    expect(known(s.facts(), new Date())).toEqual([]); expect(await r!.yes!()).toMatch(/health/); expect(known(s.facts(), new Date())).toEqual(["Knee was operated on"]);
    expect(await rememberIt(s, it_("habit", "Cries at night"), "mind", held, say)).toBeNull(); expect(JSON.stringify(s.facts())).not.toMatch(/Cries/);
  });
  it("finds the foods of an allergy, or keeps the words whole so that nothing unsure is suggested", () => {
    expect(allergens("I'm allergic to peanuts and milk")).toEqual(["peanuts", "milk"]); expect(allergens("मुझे दूध से एलर्जी है")).toEqual(["दूध"]); expect(allergens("allergic to kiwi")).toEqual(["allergic to kiwi"]);
  });
});
