import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Breaker } from "../src/breaker.ts";
import { createRouter, FileLedger, Ledger, toLanguage, toSarvam, type LogLine } from "../src/index.ts";
import type { Fetch } from "../src/http.ts";
import { Limiter } from "../src/limiter.ts";
import { LIMITS, ROUTES } from "../src/routes.ts";
import type { Limit } from "../src/types.ts";

const me = { visitor: "v1" };
const chat = (text = "Rest today.") => new Response(JSON.stringify({ id: "r", choices: [{ finish_reason: "stop", message: { content: text } }], usage: { prompt_tokens: 100, completion_tokens: 20 } }));
const fail = (status: number, code = "x", headers: Record<string, string> = {}) => new Response(JSON.stringify({ error: { code, message: "quotes SECRET-HEALTH-TEXT" } }), { status, headers });
const ask = { system: "s", messages: [{ role: "user" as const, content: "SECRET-HEALTH-TEXT" }] };

function setup(answers: (() => Response | Promise<Response>)[], extra: { ledger?: Ledger } = {}) {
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
    expect(await reason(s.r.callCheckIn("+919876543210", {}, { speaker: "me", agreedAt: "2026-12-25" }, place, { visitor: "o", owner: true }))).toBe("network");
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
  it("goes to a marked sample when the credits are gone, and stays there", async () => {
    const s = setup([() => fail(402, "insufficient_quota_error")]);
    expect((await s.r.coachReply(ask, me)).trace.sample).toBe(true);
    expect((await s.r.coachReply(ask, me)).trace.sample).toBe(true);
    expect(s.models).toHaveLength(1);
    expect(s.r.mode).toBe("sample");
  });
  it("charges the real cost, not the estimate", async () => {
    const ledger = new Ledger();
    await setup([() => chat()], { ledger }).r.coachReply(ask, me);
    expect(ledger.spent).toBeCloseTo((100 * 10 + 20 * 25) / 1e6, 9);
  });
  it("holds the caps when calls arrive together", () => {
    const l = new Ledger({ total: 10, perDay: 10, perVisitor: 100 });
    for (let i = 0; i < 10; i++) l.reserve({ visitor: `v${i}` }, 1);
    expect(() => l.reserve({ visitor: "late" }, 0.1)).toThrow(/limit/);
  });
  it("stops one visitor without stopping the others, and starts again the next day", () => {
    let d = new Date("2026-12-26T18:00:00Z");
    const l = new Ledger({ total: 800, perDay: 200, perVisitor: 10 }, () => d);
    l.reserve(me, 10);
    expect(() => l.reserve(me, 1)).toThrow();
    l.reserve({ visitor: "other" }, 1);
    d = new Date("2026-12-26T18:31:00Z"); // 00:01 in India
    expect(() => l.reserve(me, 1)).not.toThrow();
  });
  it("remembers what was spent after a restart, and refuses a damaged book", () => {
    const path = join(mkdtempSync(join(tmpdir(), "ledger-")), "l.json");
    new FileLedger(path).reserve(me, 5)(4);
    expect(new FileLedger(path).spent).toBe(4);
    writeFileSync(path, "{");
    expect(() => new FileLedger(path)).toThrow();
    expect(readFileSync(path, "utf8")).toBe("{");
  });
  it("refuses one request that is too dear", async () => {
    const s = setup([() => chat()]);
    expect(await reason(s.r.coachReply({ ...ask, maxTokens: 1_000_000 }, me))).toBe("cap_reached");
    expect(s.models).toHaveLength(0);
  });
});

describe("limits", () => {
  it.each(Object.keys(LIMITS) as Limit[])("lets through at most 80%% of %s in any minute", (limit) => {
    let t = 0;
    const l = new Limiter(() => t), sent: number[] = [];
    for (; t < 300_000; t += 50) if (l.take(limit, 0) !== null) sent.push(t);
    const worst = Math.max(...sent.map((a) => sent.filter((b) => b >= a && b < a + 60_000).length));
    expect(worst).toBeLessThanOrEqual(Math.ceil(LIMITS[limit] * 0.8));
    expect(worst).toBeGreaterThan(LIMITS[limit] * 0.5);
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
    const r = createRouter();
    const all = await Promise.all([
      r.hear(sound, owner), r.catchUp(sound, owner), r.structureLog({ ...ask, ...schema }, owner), r.coachReply(ask, owner), r.coachPropose({ ...ask, ...schema }, owner),
      r.readPlate({ base64: "aa", mime: "image/png" }, { system: "s", ask: "what", ...schema }, owner), r.checkSafety("x", { a: { type: "noul", instructions: "?" } }, owner),
      r.saidOrGuessed("x", { a: { type: "choice", criteria: { said: "s", guessed: "g" } } }, owner), r.embed(["a", "b"], owner), r.speak("hi", owner, { language: "hi", voice: "v", backup: "b" }),
      r.translate("hi", "ta", owner), r.transliterate("hi", "hi", "en", owner), r.detectLanguage("hi", owner), r.readDocument({ bytes: new Uint8Array([1]), mime: "image/png" }, 1, owner), r.documentStatus("j", owner), r.documentResult("j", owner),
      r.makeVoice(sound, "n", "hi", consent, owner), r.speakAs("hi", "v", "hi", consent, owner), r.dubClip(10, "en", ["hi"], owner), r.startDub("j", owner), r.dubStatus("j", owner), r.weeklyReview("a", "How was my week?", owner),
    ]);
    expect(all.every((x) => x.trace.sample && x.trace.credits === 0 && x.value !== undefined)).toBe(true);
    expect(r.status().ledger.spent).toBe(0);
  });
  it("makes no voice and no call without consent", () => {
    const r = createRouter();
    expect(() => r.makeVoice(sound, "n", "hi", { speaker: "", agreedAt: "" }, owner)).toThrow(/agree/);
    expect(() => r.callCheckIn("+919876543210", {}, { speaker: "", agreedAt: "" }, undefined, owner)).toThrow(/agree/);
    expect(() => r.cowork()).toThrow(/no public API/);
  });
});
