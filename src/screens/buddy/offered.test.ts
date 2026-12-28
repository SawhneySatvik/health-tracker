import { describe, expect, it } from "vitest";
import { NUDGES, SHOWS, TO_WHO_SEES, TO_WHO_SHOWS, type Came } from "@/buddy/shapes";
import { offered, PARTS } from "./offered";

const came = (what: Came["what"], seen = false): Came => ({ id: "00000000-0000-4000-8000-000000000001", what, day: "2026-12-28", seen });
describe("which lines are offered", () => {
  it("never one our server would refuse", () => {
    for (const may of [TO_WHO_SHOWS, TO_WHO_SEES, [...NUDGES]]) for (const today of ["moved", "rest", "not_yet"] as const) for (const quiet of [true, false]) expect(offered(may, { today, quiet }, [came("proud")]).every((n) => may.includes(n))).toBe(true);
  });
  it("nobody is hurried on a rest day, or praised for a day that hasn't begun", () => {
    expect(offered([...NUDGES], { today: "rest", quiet: false }, [])).not.toContain("go"); expect(offered([...NUDGES], { today: "rest", quiet: false }, [])).not.toContain("proud"); expect(offered([...NUDGES], { today: "not_yet", quiet: false }, [])).not.toContain("proud");
  });
  it("after quiet days the kind one comes first, whatever came in", () => { expect(offered([...NUDGES], { today: "not_yet", quiet: true }, [came("here")])[0]).toBe("kind"); });
  it("a nudge that has just come in is answered with thanks, and thanks isn't", () => {
    expect(offered([...NUDGES], { today: "moved", quiet: false }, [came("here")])[0]).toBe("thanks"); expect(offered([...NUDGES], { today: "moved", quiet: false }, [came("thanks")])[0]).toBe("proud"); expect(offered([...NUDGES], { today: "moved", quiet: false }, [came("here", true)])[0]).toBe("proud");
  });
  it("somebody who shows nothing can still be nudged", () => expect(offered(TO_WHO_SEES, null, [])).toEqual(TO_WHO_SEES));
});
describe("what is written twice, to keep a friend's page small", () => {
  it("is the same in both places", () => { expect(PARTS).toEqual(SHOWS); });
});
