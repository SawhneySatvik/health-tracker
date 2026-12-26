import { createRouter, standIn } from "@taal/sarvam-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HomeEvent } from "@/home-turn.ts";
import { replaceRouter } from "@/server/router.ts";
import { POST } from "./route.ts";

const ask = { language: "en", asking: "health", now: "2026-12-26T09:00:00+05:30", said: [], lowers_sugar: false };
const send = (o: unknown, headers: Record<string, string> = {}) => { const f = new FormData(); f.set("ask", typeof o === "string" ? o : JSON.stringify(o)); return POST(new Request("http://taal.test/api/setup", { method: "POST", body: f, headers })); };
const kinds = async (r: Response) => (await r.text()).trim().split("\n").map((l) => HomeEvent.parse(JSON.parse(l)).is);
afterEach(() => { replaceRouter(); vi.restoreAllMocks(); });

describe("answers in setup", () => {
  it("finds danger, a no and a skip without spending anything", async () => {
    const calls = vi.fn(); replaceRouter(createRouter({ apiKey: "test", fetch: calls }));
    expect(await kinds(await send({ ...ask, words: "my chest is tight and it hurts" }))).toEqual(["heard", "danger", "end"]); expect(await kinds(await send({ ...ask, words: "none" }))).toEqual(["heard", "fill", "end"]); expect(await kinds(await send({ ...ask, words: "skip" }))).toEqual(["heard", "fill", "end"]);
    expect(calls).not.toHaveBeenCalled();
  });
  it("takes nothing when the danger check can't be made", async () => { replaceRouter(createRouter({ mode: "sample" })); expect(await kinds(await send({ ...ask, words: "I have type 2 diabetes" }))).toEqual(["heard", "lost", "end"]); });
  it("refuses other sites and wrong shapes", async () => {
    replaceRouter(createRouter({ apiKey: "test", fetch: standIn() })); expect((await send({ ...ask, words: "hi" }, { origin: "https://elsewhere.example" })).status).toBe(403);
    for (const bad of ["{", { ...ask, words: "hi", extra: 1 }, { ...ask, words: "hi", asking: "password" }, { ...ask }, { ...ask, words: "x".repeat(2100) }]) expect((await send(bad)).status).toBe(400);
  });
});
