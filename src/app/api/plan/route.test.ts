import { createRouter, MemoryBudget } from "@taal/sarvam-router";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PlanAnswer } from "@/plan-turn.ts";
import { replaceRouter } from "@/server/router.ts";
import { POST } from "./route.ts";

const good = {
  language: "en", about: "day", reasons: ["sleep", "goal"], food: null, small: ["curd_at_lunch"], moves: ["squat"], breaths: ["bhramari"],
  facts: { goal: "stronger", used_to_it: true, minutes: 30, gate: "go", slept: 5, mood: null, pain: [], worked: [], days_active: 1 }, days: [{ day: "2026-12-28", lines: [{ kind: "move", id: "squat", sets: 3, at: "18:00", kept: false }], left: 4 }],
};
const post = (body: unknown, headers: Record<string, string> = {}) => POST(new Request("http://taal.test/api/plan", { method: "POST", headers: { host: "taal.test", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }));
beforeAll(() => replaceRouter(createRouter({ mode: "sample", budget: new MemoryBudget() }))); afterAll(() => replaceRouter());

describe("the door to the specialists", () => {
  it("answers a good ask in the shape the page reads", async () => { const r = await post(good); expect(r.status).toBe(200); expect(PlanAnswer.safeParse(await r.json()).success).toBe(true); expect(r.headers.get("cache-control")).toBe("no-store"); });
  it("only answers our own pages", async () => expect((await post(good, { origin: "http://elsewhere.test" })).status).toBe(403));
  it("reads nothing that is too long or isn't JSON", async () => { expect((await post({ ...good, x: "a".repeat(30_000) })).status).toBe(413); expect((await post("hello")).status).toBe(400); });
  it("takes no words of a person: no field for them, and no id that isn't ours", async () => {
    for (const bad of [{ ...good, name: "Asha" }, { ...good, facts: { ...good.facts, note: "my chest hurts" } }, { ...good, small: ["telma_40"] }, { ...good, food: "telma_40" }, { ...good, moves: ["my_knee_hurts"] }, { ...good, facts: { ...good.facts, pain: ["my left knee"] } }]) expect((await post(bad)).status, JSON.stringify(bad).slice(0, 60)).toBe(400);
  });
});
