import { help, type Sign } from "@taal/rules";
import { describe, expect, it, vi } from "vitest";
import { AWAY, sampleTalk, type Talk } from "./sampleTalk";

function made(language: "en" | "hi" = "en") {
  let talk: Talk = AWAY; const mark = vi.fn<(s: Sign) => void>(), shown = { sign: null as Sign | null }, a = sampleTalk({ set: (f) => { talk = f(talk); }, language, cannot: "nobody listens", mark, shown }); a.open(); a.arrived();
  const words = (s: Sign) => vi.waitFor(() => expect(talk).toMatchObject({ state: "danger", reply: help(s, language, false).words })), settled = () => new Promise((r) => setTimeout(r, 60));
  return { a, mark, shown, words, settled, now: () => talk };
}
describe("the sample on the home page", () => {
  it("keeps whom to call on the screen, unless something worse comes, typed or tapped", async () => {
    const { a, now, settled, words } = made(); a.danger("despair"); await words("despair"); const { calls } = now(); expect(calls.length).toBeGreaterThan(0);
    a.danger("dizzy"); await settled(); expect(now().calls).toBe(calls); a.send("I feel dizzy"); await settled(); expect(now()).toMatchObject({ state: "danger", calls });
    a.send("what is for lunch?"); await settled(); expect(now()).toMatchObject({ state: "danger", calls });
    const b = made(); b.a.send("I feel dizzy"); await b.words("dizzy"); b.a.send("my chest hurts"); await b.words("emergency"); b.a.close(); b.a.left(); b.a.open(); b.a.danger("dizzy"); await b.words("dizzy");
  });
  it("counts every sign for the rest of the day, also one that isn't shown, and nothing else", async () => {
    const { a, mark, settled, words } = made(); a.send("hello"); await settled(); expect(mark).not.toHaveBeenCalled(); a.send("my chest hurts"); await words("emergency"); a.danger("dizzy"); await settled(); expect(mark.mock.calls).toEqual([["emergency"], ["dizzy"]]);
  });
});
