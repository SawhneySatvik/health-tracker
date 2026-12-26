import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRouter, MemoryBudget, standIn, type LogLine, type Options, type Script } from "../src/index.ts";

const me = { visitor: "v1" }, talk = { system: "s", messages: [{ role: "user" as const, content: "How do I sit back?" }] };
const voice = { language: "en" as const, voice: "new", backup: "old" }, clip = { bytes: new Uint8Array([1, 2]), mime: "audio/webm", seconds: 2 };
/** A time that many milliseconds from now. */
const soon = (ms: number) => Date.now() + ms;
beforeEach(() => { vi.useFakeTimers({ now: 1_800_000_000_000 }); });
afterEach(() => { expect(vi.getTimerCount()).toBe(0); vi.useRealTimers(); });

function setup(script: Script = {}, extra: Partial<Options> = {}) {
  const fetch = standIn(script), logs: LogLine[] = [], budget = new MemoryBudget();
  return { r: createRouter({ apiKey: "t", fetch, budget, allowFakeSafety: true, random: () => 1, log: (l) => logs.push(l), ...extra }), fetch, logs, budget };
}
/** How a call or a stream ended, and after how long. */
async function run(what: Promise<unknown> | AsyncIterable<{ is: string }>) {
  const pieces: { is: string }[] = [], from = Date.now();
  let reason = "ok", ms = 0;
  const done = (async () => {
    try { if (Symbol.asyncIterator in what) for await (const e of what) pieces.push(e); else await what; } catch (e) { reason = (e as { reason: string }).reason; }
    ms = Date.now() - from;
  })();
  await vi.runAllTimersAsync();
  await done;
  return { reason, ms, pieces: pieces.length };
}

describe("one deadline for a whole turn", () => {
  it("ends a call that is still waiting, at the deadline and not later", async () => {
    const s = setup({ hear: "silent" });
    expect(await run(s.r.hear(clip, me, { deadline: soon(900) }))).toMatchObject({ reason: "out_of_time", ms: 900 });
  });
  it("covers the first model, the wait and the second model together", async () => {
    const s = setup({ converse: "silent" });
    expect(await run(s.r.converse(talk, me, { deadline: soon(4_000) }))).toMatchObject({ reason: "out_of_time", ms: 4_000 });
    expect(s.fetch.sent.map((x) => x.body.model)).toEqual(["sarvam-105b-conversations", "gemma4"]);
  });
  it("gives the second model its turn when the first is slow to begin", async () => {
    const s = setup({ converse: ["silent", "fine"] });
    const g = await run(s.r.converse(talk, me, { deadline: soon(4_000) }));
    expect(g).toMatchObject({ reason: "ok", ms: 1_800 });
    expect(s.logs).toMatchObject([{ ok: false, reason: "timeout", held: true }, { ok: true, fallback: true, firstMs: 1_800 }]);
  });
  it("doesn't start a step that can't finish", async () => {
    const s = setup({ converse: "silent" });
    // After the first model's 1,800 ms, 300 are left. The second usually needs 400.
    expect(await run(s.r.converse(talk, me, { deadline: soon(2_100) }))).toMatchObject({ reason: "out_of_time", ms: 1_800 });
    expect(s.fetch.sent).toHaveLength(1);
    const none = setup();
    expect(await run(none.r.converse(talk, me, { deadline: soon(100) }))).toMatchObject({ reason: "out_of_time", ms: 0 });
    expect(none.fetch.sent).toHaveLength(0);
    expect((await none.budget.spent()).total).toBe(0);
  });
  it("doesn't wait for a place, or for a retry, that comes too late", async () => {
    const asked: number[] = [];
    const queue = setup({}, { limits: { take: async (_l, most) => { asked.push(most); return null; } } });
    expect((await run(queue.r.hear(clip, me, { deadline: soon(2_000) }))).reason).toBe("rate_limited");
    expect(asked[0]).toBe(1_600);
    const retry = setup({ hear: { status: 429, retryAfter: 3 } });
    expect(await run(retry.r.hear(clip, me, { deadline: soon(2_000) }))).toMatchObject({ reason: "out_of_time", ms: 0 });
    expect(retry.fetch.sent).toHaveLength(1);
  });
  it("still moves to the other model when a retry would come too late", async () => {
    const s = setup({ think: [{ status: 429, retryAfter: 3 }, "fine"] });
    expect(await run(s.r.coachReply(talk, me, { deadline: soon(2_000) }))).toMatchObject({ reason: "ok", ms: 0 });
    expect(s.logs[1]).toMatchObject({ ok: true, fallback: true });
  });
  it("holds for a slow database too, and gives the money back when it answers after all", async () => {
    const budget = new MemoryBudget(), real = budget.reserve.bind(budget);
    budget.reserve = async (...a) => { await new Promise((r) => setTimeout(r, 5_000)); return real(...a); };
    const s = setup({}, { budget });
    expect(await run(s.r.hear(clip, me, { deadline: soon(1_000) }))).toMatchObject({ reason: "out_of_time", ms: 1_000 });
    expect(s.fetch.sent).toHaveLength(0);
    expect(await budget.spent("v1")).toMatchObject({ total: 0, mine: { seconds: 0 } });
  });
  it("doesn't hold back a finished answer while a slow database writes down the cost", async () => {
    const budget = new MemoryBudget(), real = budget.settle.bind(budget);
    budget.settle = async (...a) => { await new Promise((r) => setTimeout(r, 5_000)); return real(...a); };
    const s = setup({}, { budget });
    let ms = -1;
    const from = Date.now(), call = s.r.hear(clip, me, { deadline: soon(2_000) }).then(() => { ms = Date.now() - from; });
    await vi.runAllTimersAsync();
    await call;
    expect(ms).toBe(500);
    expect(s.logs).toMatchObject([{ ok: true, held: true }]);
    // It was written down after all.
    expect((await budget.spent("v1")).mine.seconds).toBe(2);
  });
  it("cuts a stream that is still going", async () => {
    const s = setup({ converse: { text: "one two three four five six", gapMs: 500 } });
    const g = await run(s.r.converse(talk, me, { deadline: soon(1_700) }));
    expect(g).toMatchObject({ reason: "out_of_time", ms: 1_700 });
    expect(g.pieces).toBeGreaterThan(0);
  });
  it("can ask for the first piece early and let the rest run on", async () => {
    const s = setup({ converse: { text: "one two three four five six", gapMs: 500 } });
    expect(await run(s.r.converse(talk, me, { firstBy: soon(1_000), deadline: soon(20_000) }))).toMatchObject({ reason: "ok", pieces: 7 });
    const late = setup({ converse: { slowMs: 1_500 } });
    expect(await run(late.r.converse(talk, me, { firstBy: soon(1_000), deadline: soon(20_000) }))).toMatchObject({ reason: "out_of_time", ms: 1_000 });
    const whole = setup({ hear: "slow" });
    expect(await run(whole.r.hear(clip, me, { firstBy: soon(1_000), deadline: soon(20_000) }))).toMatchObject({ reason: "out_of_time", ms: 1_000 });
  });
  it("calls it cut off when a stream goes quiet part way", async () => {
    const s = setup({ converse: { text: "one two three", gapMs: 10_000 } });
    // The first event says nothing yet, so the first word is still being waited for: another model may try.
    expect((await run(s.r.converse(talk, me))).reason).toBe("timeout");
    const speech = setup({ speak: { gapMs: 10_000 } });
    expect(await run(speech.r.speakStream("A sentence that takes a few seconds to say.", voice, me))).toMatchObject({ reason: "cut_off", pieces: 2, ms: 3_000 });
  });
});

describe("cancelling", () => {
  const after = (ms: number) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
  it("stops at once, whatever it was doing", async () => {
    for (const [script, call] of [
      [{ hear: "silent" }, (r) => r.hear(clip, me, { signal: after(300) })],
      [{ hear: "overloaded" }, (r) => r.hear(clip, me, { signal: after(300) })],
      [{ converse: "silent" }, (r) => r.converse(talk, me, { signal: after(300) })],
      [{ safety: "silent" }, (r) => r.checkSafety("x", { a: { type: "noul", instructions: "?" } }, me, { signal: after(300) })],
      [{ speak: { gapMs: 200 } }, (r) => r.speakStream("A sentence that takes a few seconds to say.", voice, me, { signal: after(300) })],
    ] as [Script, (r: ReturnType<typeof setup>["r"]) => Promise<unknown> | AsyncIterable<{ is: string }>][]) {
      const s = setup(script);
      expect(await run(call(s.r)), JSON.stringify(script)).toMatchObject({ reason: "cancelled", ms: 300 });
      expect(s.fetch.sent).toHaveLength(1);
    }
  });
  it("sends nothing if it was cancelled before it began", async () => {
    const s = setup();
    expect((await run(s.r.converse(talk, me, { signal: AbortSignal.abort() }))).reason).toBe("cancelled");
    expect(s.fetch.sent).toHaveLength(0);
    expect((await s.budget.spent()).total).toBe(0);
  });
  it("leaves the product in good standing, however often people interrupt", async () => {
    const s = setup({ converse: [...Array(5).fill("silent"), "fine"] });
    for (let i = 0; i < 5; i++) expect((await run(s.r.converse(talk, me, { signal: after(100) }))).reason).toBe("cancelled");
    expect((await run(s.r.converse(talk, me))).reason).toBe("ok");
    expect(s.logs.at(-1)).toMatchObject({ ok: true, fallback: false });
  });
});

describe("a product that is down", () => {
  it("is left alone after five failures, so the next turn goes straight to the other model", async () => {
    const s = setup({ converse: Array.from({ length: 11 }, (_, i) => (i < 10 && i % 2 === 0 ? "silent" : "fine")) });
    for (let i = 0; i < 5; i++) await run(s.r.converse(talk, me));
    const before = s.fetch.sent.length;
    await run(s.r.converse(talk, me));
    expect(s.fetch.sent.slice(before).map((x) => x.body.model)).toEqual(["gemma4"]);
  });
  it("counts running out of time as its doing only after a fair wait", async () => {
    const hasty = setup({ hear: "silent" });
    for (let i = 0; i < 6; i++) await run(hasty.r.hear(clip, me, { deadline: soon(600) }));
    expect(hasty.fetch.sent).toHaveLength(6);
    const fair = setup({ hear: "silent" });
    for (let i = 0; i < 6; i++) await run(fair.r.hear(clip, me, { deadline: soon(4_000) }));
    expect(fair.fetch.sent).toHaveLength(5);
  });
});
