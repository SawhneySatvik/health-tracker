import { describe, expect, it } from "vitest";
import { createRouter, MemoryBudget, standIn, type LogLine, type Options, type Said, type Talk } from "../src/index.ts";
import type { Fetch } from "../src/http.ts";

const me = { visitor: "v1" };
const show = { name: "show", description: "Moves the body to a moment.", parameters: { type: "object", properties: { moment: { type: "string", enum: ["go_down", "stand"] } }, required: ["moment"] } };
const talk: Talk = { system: "You are a coach.", messages: [{ role: "user", content: "नीचे कैसे जाऊँ?" }], tools: [show] };

/** Sarvam's own shape, cut into network pieces of `size` bytes. */
const events = (list: unknown[], size = 7, broken = false) => {
  const bytes = new TextEncoder().encode(list.map((e) => `data: ${typeof e === "string" ? e : JSON.stringify(e)}\n\n`).join(""));
  let at = 0;
  return new Response(new ReadableStream<Uint8Array>({ pull(c) {
    if (at < bytes.length) c.enqueue(bytes.slice(at, at += size)); else if (broken) c.error(new TypeError("terminated")); else c.close();
  } }), { headers: { "x-request-id": "r-1" } });
};
const delta = (d: object, finish_reason: string | null = null) => ({ id: "c", choices: [{ index: 0, delta: d, finish_reason }] });
const piece = (index: number | undefined, args: string, more: { id?: string; name?: string } = {}) => delta({ tool_calls: [{ ...(index === undefined ? {} : { index }), id: more.id, function: { name: more.name, arguments: args } }] });
const usage = { choices: [], usage: { prompt_tokens: 1000, completion_tokens: 40, prompt_tokens_details: { cached_tokens: 600 } } };

function setup(answers: (() => Response | Promise<Response>)[], extra: Partial<Options> = {}) {
  const sent: Record<string, any>[] = [], logs: LogLine[] = [], budget = new MemoryBudget();
  const fetch: Fetch = async (_u, init) => { sent.push(JSON.parse(init.body as string)); return (answers.length > 1 ? answers.shift()! : answers[0]!)(); };
  return { r: createRouter({ apiKey: "k", fetch, budget, log: (l) => logs.push(l), random: () => 0, ...extra }), sent, logs, budget };
}
/** Everything a stream gave before it ended or failed. */
async function gather(s: AsyncIterable<Said>) {
  const got: Said[] = [];
  let reason: string | undefined;
  try { for await (const e of s) got.push(e); } catch (e) { reason = (e as { reason: string }).reason; }
  return { got, reason, text: got.map((e) => (e.is === "text" ? e.text : "")).join(""), calls: got.flatMap((e) => (e.is === "call" ? [e.call] : [])), end: got.find((e) => e.is === "end") };
}
const settled = () => new Promise((r) => setTimeout(r, 5));

describe("a streamed reply", () => {
  it.each([1, 2, 3, 7, 64, 100_000])("reads words and a tool call from network pieces of %i bytes", async (size) => {
    const s = setup([() => events([
      delta({ role: "assistant", content: "" }), piece(0, "", { id: "a1", name: "show" }), piece(0, '{"mom'), piece(0, 'ent":"go_'), piece(0, 'down"}'),
      delta({ content: "कूल्हे " }), delta({ content: "पीछे भेजो। 🙂" }), delta({}, "tool_calls"), usage, "[DONE]",
    ], size)]);
    const g = await gather(s.r.converse(talk, me));
    expect(g.got.map((e) => e.is)).toEqual(["call", "text", "text", "end"]);
    expect(g.calls).toEqual([{ id: "a1", name: "show", args: { moment: "go_down" } }]);
    expect(g.text).toBe("कूल्हे पीछे भेजो। 🙂");
    expect(g.end).toMatchObject({ why: "done", trace: { task: "converse", model: "sarvam-105b-conversations", fallback: false, sample: false, requestId: "r-1", firstMs: expect.any(Number) } });
  });
  it("asks for a stream, the usage and the tools, with the system prompt first", async () => {
    const s = setup([() => events([delta({ content: "ok" }, "stop"), "[DONE]"])]);
    await gather(s.r.converse({ ...talk, maxTokens: 120, messages: [...talk.messages, { role: "assistant", content: "", calls: [{ id: "a1", name: "show", args: { moment: "stand" } }] }, { role: "tool", callId: "a1", content: "done" }] }, me));
    expect(s.sent[0]).toMatchObject({ stream: true, stream_options: { include_usage: true }, max_tokens: 120, tool_choice: "auto", tools: [{ type: "function", function: show }] });
    expect(s.sent[0]!.messages).toEqual([
      { role: "system", content: "You are a coach." }, talk.messages[0],
      { role: "assistant", content: null, tool_calls: [{ id: "a1", type: "function", function: { name: "show", arguments: '{"moment":"stand"}' } }] }, { role: "tool", tool_call_id: "a1", content: "done" },
    ]);
  });
  it("lets a call go the moment it is whole, before the rest has arrived", async () => {
    let more = () => {};
    const body = new ReadableStream<Uint8Array>({ start(c) {
      const put = (e: unknown) => c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(e)}\n\n`));
      put(piece(0, '{"moment":"stand"}', { id: "a", name: "show" }));
      more = () => { put(delta({ content: "Up." }, "stop")); c.close(); };
    } });
    const it = setup([() => new Response(body)]).r.converse(talk, me);
    expect((await it.next()).value).toMatchObject({ is: "call", call: { name: "show" } });
    more();
    expect((await it.next()).value).toEqual({ is: "text", text: "Up." });
  });
  it.each<[string, unknown[], { name: string; args: object }[]]>([
    ["two calls, one after the other", [piece(0, '{"moment":"stand"}', { id: "a", name: "show" }), piece(1, '{"moment":', { id: "b", name: "show" }), piece(1, '"go_down"}')], [{ name: "show", args: { moment: "stand" } }, { name: "show", args: { moment: "go_down" } }]],
    ["no index", [piece(undefined, '{"a":', { id: "a", name: "x" }), piece(undefined, "1}"), piece(undefined, '{"b":2}', { id: "b", name: "y" })], [{ name: "x", args: { a: 1 } }, { name: "y", args: { b: 2 } }]],
    ["neither index nor id", [piece(undefined, '{"a":1}', { name: "x" }), piece(undefined, '{"b":2}', { name: "y" })], [{ name: "x", args: { a: 1 } }, { name: "y", args: { b: 2 } }]],
    ["a call with nothing to say", [piece(0, "", { id: "a", name: "hold" }), piece(1, "{}", { id: "b", name: "carry_on" })], [{ name: "hold", args: {} }, { name: "carry_on", args: {} }]],
    ["a brace inside the words", [piece(0, '{"why":"a } b', { id: "a", name: "x" }), piece(0, ' }"}')], [{ name: "x", args: { why: "a } b }" } }]],
    ["the values as an object", [delta({ tool_calls: [{ index: 0, function: { name: "x", arguments: { a: 1 } } }] })], [{ name: "x", args: { a: 1 } }]],
    ["a tool that isn't on the list, for the coach to refuse", [piece(0, '{"a":1}', { id: "a", name: "fly" })], [{ name: "fly", args: { a: 1 } }]],
  ])("understands %s", async (_name, list, calls) => {
    const g = await gather(setup([() => events([...list, delta({}, "tool_calls"), "[DONE]"])]).r.converse(talk, me));
    expect(g.calls.map(({ name, args }) => ({ name, args }))).toEqual(calls);
    expect(new Set(g.calls.map((c) => c.id)).size).toBe(calls.length);
  });
  it("says so when the answer ran into its limit", async () => {
    const g = await gather(setup([() => events([delta({ content: "Push your" }, "length"), "[DONE]"])]).r.converse(talk, me));
    expect(g.end).toMatchObject({ why: "length" });
  });
  it("reads other line endings, comments and a last event with no empty line", async () => {
    const raw = `: hello\r\nevent: x\r\ndata:${JSON.stringify(delta({ content: "a" }))}\r\n\r\ndata: ${JSON.stringify(delta({ content: "b" }, "stop"))}\r`;
    const g = await gather(setup([() => new Response(raw)]).r.converse(talk, me));
    expect(g.text).toBe("ab");
  });
  it("runs out as a stream does, and says why it failed only once", async () => {
    const it = setup([() => events([delta({ content: "a" })])]).r.converse(talk, me);
    await it.next();
    await expect(it.next()).rejects.toMatchObject({ reason: "cut_off" });
    expect(await it.next()).toEqual({ done: true, value: undefined });
  });
});

describe("a streamed reply that goes wrong", () => {
  const good = () => events([delta({ content: "Better." }, "stop"), "[DONE]"]);
  it.each<[string, () => Response]>([
    ["is refused", () => new Response("{}", { status: 503 })],
    ["is cut off before a word", () => events([delta({ role: "assistant", content: "" })], 7, true)],
    ["ends with no end", () => events([delta({ role: "assistant" })])],
    ["says nothing", () => events([delta({}, "stop"), "[DONE]"])],
    ["is not events at all", () => new Response("<html>")],
    ["has a broken event", () => events(["{oops"])],
    ["has a tool call that isn't JSON", () => events([piece(0, '{"moment":', { id: "a", name: "show" }), delta({}, "tool_calls"), "[DONE]"])],
    ["has a tool call that is a list", () => events([piece(0, "[1]", { id: "a", name: "show" }), delta({}, "tool_calls"), "[DONE]"])],
    ["carries an error inside", () => events([{ error: { code: "model_overloaded", message: "SECRET" } }])],
    ["is held back", () => events([delta({}, "content_filter"), "[DONE]"])],
  ])("tries the other model when the first %s", async (_name, answer) => {
    const s = setup([answer, good]);
    const g = await gather(s.r.converse(talk, me));
    expect(g).toMatchObject({ text: "Better.", reason: undefined });
    expect(g.end).toMatchObject({ trace: { fallback: true, model: "gemma4" } });
    expect(s.sent.map((x) => x.model)).toEqual(["sarvam-105b-conversations", "gemma4"]);
    expect(s.sent[1]!.tools).toEqual(s.sent[0]!.tools);
    expect(JSON.stringify(s.logs)).not.toMatch(/SECRET|नीचे/);
  });
  it("never starts again once something has been said", async () => {
    const s = setup([() => events([delta({ content: "Send your " })], 7, true), good]);
    const g = await gather(s.r.converse(talk, me));
    expect(g).toMatchObject({ text: "Send your ", reason: "cut_off", end: undefined });
    expect(s.sent).toHaveLength(1);
  });
  it.each([400, 403])("does not send a %i to the other model", async (status) => {
    const s = setup([() => new Response("{}", { status })]);
    expect((await gather(s.r.converse(talk, me))).reason).toMatch(/bad_request|bad_key/);
    expect(s.sent).toHaveLength(1);
  });
  it("rests on a 402, and on the same news inside a stream", async () => {
    for (const answer of [() => new Response("{}", { status: 402 }), () => events([{ error: { code: "insufficient_quota_error" } }])]) {
      const s = setup([answer]);
      expect((await gather(s.r.converse(talk, me))).reason).toBe("resting");
      expect(s.r.mode).toBe("resting");
      expect(s.sent).toHaveLength(1);
    }
  });
});

describe("the money for a streamed reply", () => {
  it("is what Sarvam counted, with the cheaper rate for what it already held", async () => {
    const s = setup([() => events([delta({ content: "ok" }, "stop"), usage, "[DONE]"])]);
    const g = await gather(s.r.converse(talk, me));
    const cost = (400 * 10 + 600 * 0.25 + 40 * 25) / 1e6;
    expect(g.end).toMatchObject({ trace: { credits: expect.closeTo(cost, 9) } });
    expect((await s.budget.spent()).total).toBeCloseTo(cost, 9);
  });
  it("stays set aside when the reader leaves part way, and the request stops", async () => {
    let stopped = false;
    const body = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(delta({ content: "One. " }))}\n\n`)); }, cancel() { stopped = true; } });
    const s = setup([() => new Response(body)]);
    for await (const e of s.r.converse(talk, me)) { expect(e.is).toBe("text"); break; }
    expect(stopped).toBe(true);
    expect((await s.budget.spent()).total).toBeGreaterThan(0);
    expect(s.logs).toMatchObject([{ ok: false, reason: "cancelled", held: true }]);
  });
  it("comes back in full when it is cancelled before anything was sent", async () => {
    const stop = new AbortController();
    const s = setup([() => events([])], { limits: { take: async () => 5_000 } });
    const reading = gather(s.r.converse(talk, me, { signal: stop.signal }));
    await settled();
    expect((await s.budget.spent()).total).toBeGreaterThan(0);
    stop.abort();
    expect((await reading).reason).toBe("cancelled");
    expect((await s.budget.spent()).total).toBe(0);
    expect(s.sent).toHaveLength(0);
  });
  it("is settled even if nobody ever reads", async () => {
    const s = setup([() => events([delta({ content: "ok" }, "stop"), usage, "[DONE]"])]);
    s.r.converse(talk, me);
    await settled();
    expect(s.logs).toMatchObject([{ ok: true, held: false }]);
  });
});

describe("the same question as one JSON object", () => {
  const answer = (content: string) => () => new Response(JSON.stringify({ id: "r", choices: [{ finish_reason: "stop", message: { content } }], usage: { prompt_tokens: 10, completion_tokens: 5 } }));
  it("takes the same input, and gives words and calls in the same shape", async () => {
    const s = setup([answer('{"calls":[{"name":"show","args":{"moment":"stand"}}],"say":"Up you come."}')]);
    expect((await s.r.converseJson(talk, me)).value).toEqual({ text: "Up you come.", calls: [{ id: "call-0", name: "show", args: { moment: "stand" } }] });
    const b = s.sent[0]!;
    expect(b.tools).toBeUndefined();
    expect(b.messages[0].content).toMatch(/^You are a coach\.[\s\S]*show: Moves the body/);
    expect(b.response_format.json_schema).toMatchObject({ strict: true, schema: { required: ["calls", "say"], properties: { calls: { items: { properties: { name: { enum: ["show"] }, args: show.parameters } } } } } });
  });
  it.each(["[]", '{"say":"x"}', '{"calls":[{"name":"show"}],"say":"x"}', "Sure!"])("takes %s for no answer, and asks the other model", async (text) => {
    const s = setup([answer(text), answer('{"calls":[],"say":"ok"}')]);
    expect(await s.r.converseJson(talk, me)).toMatchObject({ value: { text: "ok", calls: [] }, trace: { fallback: true } });
  });
  it("works on the stand-in, with the same script as tools", async () => {
    const act = { calls: [{ name: "show", args: { moment: "stand" } }], text: "Up." };
    const r = createRouter({ apiKey: "t", fetch: standIn({ converse: act, think: act }) });
    const a = await gather(r.converse(talk, me)), b = await r.converseJson(talk, me);
    expect({ text: a.text, calls: a.calls }).toEqual(b.value);
  });
});
