import { describe, expect, it } from "vitest";
import { Breaker } from "../src/breaker.ts";
import { createRouter, MemoryBudget, MemoryLimits, standIn, toLanguage, toSarvam, whyResting, type Budget, type LogLine, type Options } from "../src/index.ts";
import type { Fetch } from "../src/http.ts";
import { LIMITS, ROUTES } from "../src/routes.ts";
import type { Limit } from "../src/types.ts";

const me = { visitor: "v1" };
const chat = (text = "Rest today.") => new Response(JSON.stringify({ id: "r", choices: [{ finish_reason: "stop", message: { content: text } }], usage: { prompt_tokens: 100, completion_tokens: 20 } }));
const fail = (status: number, code = "x", headers: Record<string, string> = {}) => new Response(JSON.stringify({ error: { code, message: "quotes SECRET-HEALTH-TEXT" } }), { status, headers });
const ask = { system: "s", messages: [{ role: "user" as const, content: "SECRET-HEALTH-TEXT" }] };

function setup(answers: (() => Response | Promise<Response>)[], extra: Partial<Options> = {}) {
  let t = 1_800_000_000_000;
  const sleeps: number[] = [], models: string[] = [], logs: LogLine[] = [];
  const fetch: Fetch = async (_u, init) => {
    models.push(typeof init.body === "string" ? JSON.parse(init.body).model : "form");
    const next = answers.length > 1 ? answers.shift()! : answers[0]!;
    return next();
  };
  const r = createRouter({ apiKey: "KEY-abc", fetch, log: (l) => logs.push(l), now: () => t, random: () => 1, sleep: async (ms) => { sleeps.push(ms); t += ms; }, ...extra });
  return { r, sleeps, models, logs, pass: (ms: number) => { t += ms; } };
}
const reason = (p: Promise<unknown>) => p.then(() => "ok", (e) => e.reason);

describe("retries and fallbacks", () => {
  it("waits as long as Retry-After says", async () => {
    const s = setup([() => fail(429, "rate_limit_exceeded_error", { "retry-after": "3" }), () => chat()]);
    expect((await s.r.coachReply(ask, me)).value).toBe("Rest today.");
    expect(s.sleeps).toEqual([3000]);
  });
  it.each([400, 401, 403])("never sends a %i again, to any model", async (status) => {
    const s = setup([() => fail(status)]);
    expect(await reason(s.r.coachReply(ask, me))).toMatch(/bad_request|bad_key/);
    expect(s.models).toHaveLength(1);
  });
  it("moves to the next model, and says so", async () => {
    const s = setup([() => fail(503), () => fail(503), () => chat()]);
    const { trace } = await s.r.coachReply(ask, me);
    expect(s.models).toEqual(["sarvam-105b-conversations", "sarvam-105b-conversations", "gemma4"]);
    expect(trace).toMatchObject({ fallback: true, model: "gemma4" });
  });
  it("never places a phone call twice after a network failure", async () => {
    const s = setup([() => { throw new TypeError("fetch failed"); }]);
    const place = { orgId: "o", workspaceId: "w", apiKey: "k", appId: "a", appVersion: 1, connectionId: "c", agentPhone: "+911234567890" };
    expect(await reason(s.r.callCheckIn("+919876543210", {}, { speaker: "me", agreedAt: "2026-12-25" }, place, { visitor: "o", purse: "building" }))).toBe("network");
    expect(s.models).toHaveLength(1);
  });
  it("only falls back to models that take the same kind of request", () => {
    for (const r of Object.values(ROUTES)) for (const s of r.steps.slice(1)) {
      const chatty = (l: Limit) => l === "chat_open" || l === "chat_sarvam";
      expect(s.limit === r.steps[0].limit || (chatty(s.limit) && chatty(r.steps[0].limit))).toBe(true);
    }
  });
});

describe("money", () => {
  it("rests when the credits are gone, and never answers with a sample", async () => {
    const s = setup([() => fail(402, "insufficient_quota_error"), () => chat()]);
    const first = await s.r.coachReply(ask, me).catch((e) => e);
    expect(first).toMatchObject({ reason: "resting", info: { status: 402 } });
    expect(whyResting(first)).toBe("all");
    expect(await reason(s.r.coachReply(ask, me))).toBe("resting");
    expect(s.models).toHaveLength(1);
    expect(s.r.mode).toBe("resting");
    s.pass(10 * 60_000); // someone may have topped it up
    expect(await reason(s.r.coachReply(ask, me))).toBe("ok");
  });
  it("fails without a key instead of making something up", async () => {
    expect(await reason(createRouter().coachReply(ask, me))).toBe("not_configured");
    expect(await reason(createRouter({ mode: "live", apiKey: "" }).coachReply(ask, me))).toBe("not_configured");
  });
  it("charges the real cost, not the estimate, and less for what Sarvam already held", async () => {
    const budget = new MemoryBudget();
    await setup([() => chat()], { budget }).r.coachReply(ask, me);
    expect((await budget.spent()).total).toBeCloseTo((100 * 10 + 20 * 25) / 1e6, 9);
    const held = new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: "ok" } }], usage: { prompt_tokens: 100, completion_tokens: 20, prompt_tokens_details: { cached_tokens: 80 } } }));
    expect((await setup([() => held]).r.coachReply(ask, me)).trace.credits).toBeCloseTo((20 * 10 + 80 * 0.25 + 20 * 25) / 1e6, 9);
  });
  it("gives the money back when Sarvam says no, and keeps it when nobody knows", async () => {
    for (const [answer, kept] of [[() => fail(400), false], [() => fail(503), false], [() => new Response("<html>"), true], [() => { throw new TypeError("fetch failed"); }, true]] as const) {
      const budget = new MemoryBudget(), s = setup([answer], { budget });
      await reason(s.r.coachReply(ask, me));
      expect((await budget.spent()).total > 0).toBe(kept);
      expect(s.logs.some((l) => l.held)).toBe(kept);
    }
  });
  it("sends nothing when the count can't be kept", async () => {
    const down = async (): Promise<never> => { throw new Error("database is down"); };
    const budget: Budget = { caps: new MemoryBudget().caps, reserve: down, settle: down, refund: down, spent: down };
    for (const extra of [{ budget }, { limits: { take: down } }]) {
      const s = setup([() => chat()], extra);
      expect(await reason(s.r.coachReply(ask, me))).toBe("resting");
      expect(s.models).toHaveLength(0);
    }
  });
  it("keeps the answer when only the last step of counting fails", async () => {
    const budget = new MemoryBudget();
    budget.settle = async () => { throw new Error("database is down"); };
    const s = setup([() => chat()], { budget });
    expect((await s.r.coachReply(ask, me)).value).toBe("Rest today.");
    expect(s.logs[0]).toMatchObject({ ok: true, held: true });
  });
  it("refuses one request that is too dear", async () => {
    const s = setup([() => chat()]);
    expect(await reason(s.r.coachReply({ ...ask, maxTokens: 1_000_000 }, me))).toBe("cap_reached");
    expect(s.models).toHaveLength(0);
  });
});

describe("limits", () => {
  it.each(Object.keys(LIMITS) as Limit[])("lets through at most 80%% of %s in any minute", async (limit) => {
    let t = 0;
    const l = new MemoryLimits(() => t), sent: number[] = [];
    for (; t < 300_000; t += 50) if ((await l.take(limit, 0)) !== null) sent.push(t);
    const worst = Math.max(...sent.map((a) => sent.filter((b) => b >= a && b < a + 60_000).length));
    expect(worst).toBeLessThanOrEqual(Math.ceil(LIMITS[limit] * 0.8));
    expect(worst).toBeGreaterThan(LIMITS[limit] * 0.5);
  });
  it("moves on when our own queue for a model is full, without waiting", async () => {
    const s = setup([() => chat()], { limits: { take: async (limit) => (limit === "chat_sarvam" ? null : 0) } });
    expect((await s.r.coachReply(ask, me)).trace).toMatchObject({ fallback: true });
    expect(s.sleeps).toEqual([]);
  });
  it("reads a 503 that means slow down as that, not as illness", async () => {
    const s = setup([() => fail(503, "rate_limit_exceeded_error"), () => chat()]);
    await s.r.coachReply(ask, me);
    expect(s.logs[0]).toMatchObject({ reason: "rate_limited", status: 503 });
  });
  it("rests a failing product, then tries it once", () => {
    let t = 0;
    const b = new Breaker(() => t, 3, 1000);
    for (let i = 0; i < 3; i++) b.failure("Bulbul");
    expect(b.allows("Bulbul")).toBe(false);
    expect(b.allows("Saaras")).toBe(true);
    t = 1000;
    expect([b.allows("Bulbul"), b.allows("Bulbul")]).toEqual([true, false]);
    b.success("Bulbul");
    expect(b.allows("Bulbul")).toBe(true);
  });
});

describe("privacy, cache and languages", () => {
  it("never logs what was said, the key, or Sarvam's own message", async () => {
    const s = setup([() => fail(503), () => chat("SECRET-ANSWER")]);
    await s.r.coachReply(ask, me);
    await reason(setup([() => fail(400)]).r.coachReply(ask, me));
    expect(s.logs).toHaveLength(2);
    expect(JSON.stringify(s.logs)).not.toMatch(/SECRET|KEY-abc/);
  });
  it("answers the same question from the cache for free", async () => {
    const answer = () => new Response(JSON.stringify({ answers: { a: { noul: 0.9 } }, usage: { input_tokens: 40 } }));
    const s = setup([answer]);
    const q = { a: { type: "noul" as const, instructions: "Is it?" } };
    await s.r.checkSafety("x", q, me);
    expect((await s.r.checkSafety("x", q, me)).trace).toMatchObject({ cached: true, credits: 0 });
    await s.r.checkSafety("y", q, me);
    expect(s.models).toHaveLength(2);
  });
  it("treats a half-answered safety check as no answer", async () => {
    const s = setup([() => new Response(JSON.stringify({ answers: {}, usage: { input_tokens: 4 } }))]);
    expect(await reason(s.r.checkSafety("x", { a: { type: "noul", instructions: "?" } }, me))).toBe("bad_answer");
  });
  it("lets only Sarvam say that someone is safe", async () => {
    const q = { a: { type: "noul" as const, instructions: "?" } };
    expect(await reason(createRouter({ mode: "sample" }).checkSafety("x", q, me))).toBe("not_real");
    const fetch = standIn();
    expect(await reason(createRouter({ apiKey: "test", fetch }).checkSafety("x", q, me))).toBe("not_real");
    expect(fetch.sent).toHaveLength(1);
    expect((await createRouter({ mode: "sample", allowFakeSafety: true }).checkSafety("x", q, me)).value.a!.noul).toBe(0.02);
  });
  it("translates in a written tone and names the language it reads, and has another translator for when the first is down", async () => {
    const sent: Record<string, string>[] = [], r = createRouter({ apiKey: "KEY-abc", sleep: async () => {}, fetch: async (_u, init) => { const b = JSON.parse(String(init.body)); sent.push(b); return b.mode === "formal" && b.input === "Rash" ? fail(503) : new Response(JSON.stringify({ request_id: "r", translated_text: b.model })); } }), [first, second] = ROUTES.translate.steps.map((x) => x.model);
    expect((await r.translate("Numb toes", "bn", me, "en")).value).toBe(first); expect(sent[0]).toMatchObject({ mode: "formal", source_language_code: "en-IN", target_language_code: "bn-IN" });
    expect((await r.translate("Rash", "bn", me, "en")).value).toBe(second); expect(sent.at(-1)).toMatchObject({ source_language_code: "auto" });
  });
  it("knows both codes for Odia", () => {
    expect(["or-IN", "od-IN", "Odia", "oriya"].map(toLanguage)).toEqual(["od", "od", "od", "od"]);
    expect([toSarvam("od"), toSarvam("od", "dictate"), toSarvam("hi", "dictate")]).toEqual(["od-IN", "or-IN", "hi-IN"]);
  });
});

describe("every task", () => {
  const consent = { speaker: "me", agreedAt: "2026-12-25" }, owner = { visitor: "o", owner: true as const };
  const sound = { bytes: new Uint8Array([1, 2]), mime: "audio/webm", seconds: 2 };
  const schema = { name: "x", schema: { type: "object", properties: { a: { type: "string" } } } };
  it("runs on the sample provider, marked as a sample, for no money", async () => {
    const r = createRouter({ mode: "sample", allowFakeSafety: true });
    const all = await Promise.all([
      r.hear(sound, owner), r.catchUp(sound, owner), r.structureLog({ ...ask, ...schema }, owner), r.coachReply(ask, owner), r.coachPropose({ ...ask, ...schema }, owner),
      r.readPlate({ base64: "aa", mime: "image/png" }, { system: "s", ask: "what", ...schema }, owner), r.checkSafety("x", { a: { type: "noul", instructions: "?" } }, owner),
      r.saidOrGuessed("x", { a: { type: "choice", criteria: { said: "s", guessed: "g" } } }, owner), r.embed(["a", "b"], owner), r.speak("hi", owner, { language: "hi", voice: "v", backup: "b" }),
      r.translate("hi", "ta", owner, "en"), r.transliterate("hi", "hi", "en", owner), r.detectLanguage("hi", owner), r.readDocument({ bytes: new Uint8Array([1]), mime: "image/png" }, 1, owner), r.documentStatus("j", owner), r.documentResult("j", owner),
      r.makeVoice(sound, "n", "hi", consent, owner), r.speakAs("hi", "v", "hi", consent, owner), r.deleteVoice("v", owner), r.dubClip(10, "en", ["hi"], owner), r.startDub("j", owner), r.dubStatus("j", owner), r.weeklyReview("a", "How was my week?", owner), r.converseJson({ system: "s", messages: [] }, owner),
    ]);
    expect(all.every((x) => x.trace.sample && x.trace.credits === 0 && x.value !== undefined)).toBe(true);
    expect((await r.status()).spent.total).toBe(0);
  });
  it("makes no voice and no call without consent", () => {
    const r = createRouter({ mode: "sample" });
    expect(() => r.makeVoice(sound, "n", "hi", { speaker: "", agreedAt: "" }, owner)).toThrow(/agree/);
    expect(() => r.callCheckIn("+919876543210", {}, { speaker: "", agreedAt: "" }, undefined, owner)).toThrow(/agree/);
    expect(() => r.cowork()).toThrow(/no public API/);
  });
});
