import { afterEach, describe, expect, it, vi } from "vitest";
import { createRouter, RouterError, standIn } from "@taal/sarvam-router";
import { failed } from "./http.ts";
import { callerOf, replaceRouter, router, settings } from "./router.ts";
import { modelCheck } from "./safety.ts";

const asked = () => new Request("http://x/", { headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" } });
afterEach(() => { replaceRouter(); vi.unstubAllEnvs(); });

describe("which router the server gets", () => {
  it("rests on the live site, whatever the settings say, and never answers with samples", async () => {
    for (const env of [{}, { TAAL_MODE: "sample" }, { SARVAM_API_KEY: "k", TAAL_MODE: "live", TAAL_TEST_FAKE_SAFETY: "yes" }]) {
      const s = settings({ VERCEL: "1", ...env });
      expect(s).toMatchObject({ mode: "resting" });
      expect(s.allowFakeSafety).toBeUndefined();
      await expect(createRouter(s).coachReply({ system: "s", messages: [] }, { visitor: "v" })).rejects.toMatchObject({ reason: "resting" });
    }
  });
  it("goes live there only with the word, the key and a database that holds the limits", async () => {
    const all = { VERCEL: "1", SARVAM_API_KEY: "k", TAAL_MODE: "live", SUPABASE_URL: "https://db.example/", SUPABASE_SECRET_KEY: "s" };
    for (const missing of Object.keys(all).slice(1)) expect(settings({ ...all, [missing]: undefined }).mode).toBe("resting");
    const asked: { url: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", async (url: string, o: RequestInit) => { asked.push({ url, body: JSON.parse(String(o.body)) }); return Response.json({ ok: false, limit: "day" }); });
    const s = settings(all); expect(s.mode).toBe("live"); expect(s.budget).toBe(s.limits);
    await expect(s.budget!.reserve({ visitor: "v", purse: "public" }, { credits: 1, seconds: 2 })).rejects.toMatchObject({ reason: "cap_reached", info: { limit: "day" } });
    expect(asked).toMatchObject([{ url: "https://db.example/rest/v1/rpc/reserve_call", body: { visitor: "v", purse: "public", signed_in: false, credits: 1, seconds: 2, caps: { total: 800 } } }]);
    vi.stubGlobal("fetch", async () => new Response("secret words", { status: 500 }));
    await expect(settings(all).budget!.reserve({ visitor: "v" }, { credits: 1, seconds: 2 })).rejects.toThrow(/^The database refused reserve_call \(500\)\.$/);
    vi.unstubAllGlobals();
  });
  it("uses samples on our own machine without a key, or when told to", () => {
    expect(settings({}).mode).toBe("sample");
    expect(settings({ SARVAM_API_KEY: "k", TAAL_MODE: "sample" }).mode).toBe("sample");
    expect(settings({ TAAL_CREDITS_TOTAL: "7" }).budget?.caps.total).toBe(7);
  });
  it("lets the stand-in judge danger only with samples and the test setting", () => {
    expect(settings({}).allowFakeSafety).toBe(false);
    expect(settings({ TAAL_TEST_FAKE_SAFETY: "yes" }).allowFakeSafety).toBe(true);
  });
  it("spends from the building purse here and the public one on the live site, and hides the address", () => {
    expect(callerOf(asked())).toMatchObject({ purse: "building", visitor: expect.stringMatching(/^[0-9a-f]{16}$/) });
    vi.stubEnv("VERCEL", "1");
    expect(callerOf(asked()).purse).toBe("public");
  });
});

describe("the danger check on the server", () => {
  it("throws when only a sample could answer, so no coach speaks", async () => {
    replaceRouter(createRouter({ mode: "sample" }));
    await expect(modelCheck("I did ten squats", { visitor: "v" })).rejects.toMatchObject({ reason: "not_real" });
    replaceRouter(createRouter({ apiKey: "test", fetch: standIn() }));
    await expect(modelCheck("I did ten squats", { visitor: "v" })).rejects.toMatchObject({ reason: "not_real" });
  });
  it("works in a test that asks for the stand-in", async () => {
    replaceRouter(createRouter({ mode: "sample", allowFakeSafety: true, standIn: { safety: [{ yes: ["emergency"] }, "fine"] } }));
    expect((await modelCheck("one", { visitor: "v" })).sign).toBe("emergency");
    expect((await modelCheck("two", { visitor: "v" })).sign).toBeNull();
    expect(router().mode).toBe("sample");
  });
});

describe("what the browser is told when a call fails", () => {
  const read = async (e: unknown) => { const r = failed(e); return { status: r.status, ...(await r.json()) as object }; };
  it("says that live talk rests, and why", async () => {
    expect(await read(new RouterError("resting", "x", { status: 402 }))).toMatchObject({ status: 503, resting: "all" });
    expect(await read(new RouterError("cap_reached", "x", { limit: "day" }))).toMatchObject({ status: 503, resting: "day", error: expect.stringMatching(/tomorrow/) });
    expect(await read(new RouterError("cap_reached", "x", { limit: "visitor" }))).toMatchObject({ status: 429, resting: "visitor" });
  });
  it("says nothing about resting for other failures", async () => {
    expect(await read(new RouterError("cap_reached", "That request is too large."))).toEqual({ status: 429, error: "That request is too large." });
    expect((await read(new RouterError("server", "x"))).status).toBe(503);
  });
});
