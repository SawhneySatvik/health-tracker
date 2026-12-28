import { afterEach, describe, expect, it, vi } from "vitest";

const asked: (object | undefined)[] = []; let answer: object = { ok: { open: true, on: null } };
vi.mock("@/screens/buddy/ask", () => ({ askServer: async (_: string, a?: object) => { asked.push(a); return answer; } }));
vi.mock("./taal", () => ({ zoneHere: () => "Asia/Kolkata" }));
afterEach(() => { asked.length = 0; answer = { ok: { open: true, on: null } }; vi.resetModules(); });
const load = () => import("./ring"), T = "2026-12-28", moved = (day: string) => [{ day, what: "moved" as const }];

describe("what our server hears about the calls", () => {
  it("nothing on a day like any other", async () => { const { keepRing } = await load(); await keepRing([], null, false, T); await keepRing(moved("2026-12-27"), null, false, T); expect(asked).toEqual([]); });
  it("that today needs none, once, and never why", async () => {
    const { keepRing } = await load(); await keepRing(moved(T), null, false, T); await keepRing([{ day: T, what: "rest" }], null, false, T); await keepRing([], null, true, T); expect(asked).toEqual([{ do: "spare" }]);
    await keepRing(moved("2026-12-29"), null, false, "2026-12-29"); expect(asked).toHaveLength(2);
  });
  it("again, when it didn't get through, and after a new yes", async () => {
    const { keepRing, ringOn } = await load(); answer = { why: "away" }; await keepRing(moved(T), null, false, T); answer = { ok: {} }; await keepRing(moved(T), null, false, T); await keepRing(moved(T), null, false, T); expect(asked).toHaveLength(2);
    await ringOn("18:00"); await keepRing(moved(T), null, false, T); expect(asked.slice(2)).toEqual([expect.objectContaining({ do: "on", at: "18:00", zone: "Asia/Kolkata" }), { do: "spare" }]);
  });
  it("that there are to be no calls after chest pain, for as long as that stands", async () => {
    const { keepRing } = await load(), still = "2026-12-26T22:30:00.000Z"; await keepRing([], still, true, T); await keepRing(moved(T), still, false, T); expect(asked).toEqual([{ do: "off" }]); await keepRing([], null, false, T); expect(asked).toHaveLength(1);
  });
});
