import { describe, expect, it } from "vitest";
import { createRouter, standIn, type Mood, type Said, type Script } from "../src/index.ts";

const me = { visitor: "v1" };
const show = { name: "show", description: "d", parameters: { type: "object", properties: { moment: { type: "string", enum: ["go_down"] } } } };
const talk = { system: "s", messages: [{ role: "user" as const, content: "squat" }], tools: [show] };
const clip = { bytes: new Uint8Array([1]), mime: "audio/webm", seconds: 1 }, voice = { language: "en" as const, voice: "v" };
const router = (script?: Script) => createRouter({ mode: "sample", standIn: script, allowFakeSafety: true, sleep: async () => {} });
const reason = (p: Promise<unknown>) => p.then(() => "ok", (e) => e.reason);
async function gather(s: AsyncIterable<Said | { is: string }>) {
  const got: any[] = [];
  let why = "ok";
  try { for await (const e of s) got.push(e); } catch (e) { why = (e as { reason: string }).reason; }
  return { why, text: got.map((e) => e.text ?? "").join(""), calls: got.flatMap((e) => (e.call ? [{ name: e.call.name, args: e.call.args }] : [])), end: got.at(-1) };
}

describe("the stand-in", () => {
  it("answers everything when told nothing, marked as a sample and free", async () => {
    const r = router();
    const said = await gather(r.converse(talk, me)), sound = await gather(r.speakStream("Hello there.", voice, me));
    expect(said.text).toMatch(/legs/);
    for (const g of [said, sound]) expect(g.end).toMatchObject({ is: "end", trace: { sample: true, credits: 0 } });
    expect((await r.hear(clip, me)).trace).toMatchObject({ sample: true, credits: 0 });
    expect((await r.spent("v1")).mine).toEqual({ credits: 0, seconds: 0 });
  });
  it("is still marked when it is put in the place of the network", async () => {
    expect((await gather(createRouter({ apiKey: "t", fetch: standIn() }).converse(talk, me))).end).toMatchObject({ trace: { sample: true } });
  });
  it.each<[Mood, string]>([["cut_off", "cut_off"], ["down", "network"], ["garbled", "bad_answer"], ["wrong", "ok"], ["nonsense", "ok"], ["unknown_tool", "ok"], ["overloaded", "overloaded"], ["busy", "rate_limited"], ["out_of_credits", "resting"]])("can be %s in a conversation", async (mood, why) => {
    const g = await gather(router({ converse: mood }).converse(talk, me));
    expect(g.why).toBe(why);
    if (mood === "nonsense") expect(g.text).toMatch(/spoon/);
    if (mood === "unknown_tool") expect(g.calls).toEqual([{ name: "fly_to_the_moon", args: { height: 3 } }]);
    if (mood === "wrong") expect(g).toMatchObject({ text: "", calls: [{ name: "show", args: { moment: "not on the card" } }] });
  });
  it.each<[Mood, string, string, string]>([["down", "network", "network", "network"], ["garbled", "bad_answer", "bad_answer", "ok"], ["wrong", "ok", "bad_answer", "bad_answer"], ["cut_off", "network", "network", "cut_off"], ["out_of_credits", "resting", "resting", "resting"]])("can be %s for hearing, danger and speech", async (mood, hear, safety, speak) => {
    const r = router({ hear: mood, safety: mood, speak: mood });
    expect(await reason(r.hear(clip, me))).toBe(hear);
    expect(await reason(r.checkSafety("x", { a: { type: "noul", instructions: "?" } }, me))).toBe(safety);
    expect((await gather(r.speakStream("A sentence of a fair length, so that it comes in pieces.", voice, me))).why).toBe(speak);
  });
  it("follows a list one by one, stays on the last, and remembers what it was sent", async () => {
    const fetch = standIn({ hear: [{ text: "stop", language: "en-IN" }, { text: "और नीचे?" }] });
    const r = createRouter({ apiKey: "t", fetch });
    const words = [];
    for (let i = 0; i < 3; i++) words.push((await r.hear(clip, me)).value);
    expect(words).toEqual([{ text: "stop", language: "en" }, { text: "और नीचे?", language: "hi" }, { text: "और नीचे?", language: "hi" }]);
    expect(fetch.sent.map((s) => s.part)).toEqual(["hear", "hear", "hear"]);
    expect(fetch.sent[0]!.body).toMatchObject({ mode: "codemix" });
  });
  it("says yes to the safety questions it is told to", async () => {
    const q = { dizzy: { type: "noul" as const, instructions: "?" }, despair: { type: "noul" as const, instructions: "?" } };
    const { value } = await router({ safety: { yes: ["dizzy"] } }).checkSafety("x", q, me);
    expect(value).toMatchObject({ dizzy: { noul: 0.97 }, despair: { noul: 0.02 } });
  });
});
