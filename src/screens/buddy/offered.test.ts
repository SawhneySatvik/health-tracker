import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { NUDGES, TO_WHO_SEES, TO_WHO_SHOWS, type Came } from "@/buddy/shapes";
import { offered } from "./offered";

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
describe("the two lines of a closer buddy", () => {
  it("are offered only where our server lets them through, and nobody is asked to move on a rest day or after they have", () => {
    const may = [...NUDGES, "eat", "tonight"] as const; expect(offered(may, { today: "not_yet", quiet: false }, [])).toEqual(["go", "tonight", "here", "eat", "kind", "thanks"]);
    for (const today of ["moved", "rest"] as const) { expect(offered(may, { today, quiet: false }, [])).toContain("eat"); expect(offered(may, { today, quiet: false }, [])).not.toContain("tonight"); } expect(offered(may, { today: "not_yet", quiet: true }, [])[0]).toBe("kind");
    for (const today of ["moved", "rest", "not_yet"] as const) for (const n of ["eat", "tonight"] as const) expect(offered([...NUDGES], { today, quiet: false }, [])).not.toContain(n);
  });
  it("aren't there at all with the switch off", async () => { expect(NUDGES).toHaveLength(6); vi.stubEnv("NEXT_PUBLIC_TAAL_BUDDY", "on"); vi.stubEnv("NEXT_PUBLIC_TAAL_CLOSE", "on"); vi.resetModules(); expect((await import("@/buddy/lists")).NUDGES).toHaveLength(8); vi.unstubAllEnvs(); vi.resetModules(); });
});
describe("a friend's page stays small", () => {
  it("none of the lists it needs brings the checker of the shapes along", () => { for (const f of ["src/buddy/lists.ts", "src/screens/buddy/offered.ts", "src/screens/buddy/never.ts", "src/screens/buddy/Day.tsx", "src/screens/buddy/Seen.tsx"]) for (const line of readFileSync(f, "utf8").split("\n")) expect(/^import (?!type)[^;]*(zod|buddy\/shapes|buddy\/closer|@taal\/store)/.test(line), `${f}: ${line}`).toBe(false); });
});
