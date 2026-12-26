import { describe, expect, it } from "vitest";
import { createRouter, MemoryBudget, type Options, type Spoken } from "../src/index.ts";
import type { Fetch } from "../src/http.ts";

const me = { visitor: "v1" }, voice = { language: "hi" as const, voice: "new_voice", backup: "old_voice", pace: 0.9 };
/** 24,000 samples counting up, so a lost or swapped byte shows. */
const samples = Int16Array.from({ length: 24_000 }, (_, i) => i - 12_000);
const sound = (sizes: number[], broken = false) => {
  const all = new Uint8Array(samples.buffer);
  let at = 0, n = 0;
  return new Response(new ReadableStream<Uint8Array>({ pull(c) {
    if (at < all.length && !(broken && n >= sizes.length)) c.enqueue(all.slice(at, at += sizes[n++ % sizes.length]!));
    else if (broken) c.error(new TypeError("terminated")); else c.close();
  } }));
};
function setup(answers: ((init: Parameters<Fetch>[1]) => Response)[], extra: Partial<Options> = {}) {
  const sent: { url: string; body: any }[] = [], budget = new MemoryBudget();
  const fetch: Fetch = async (url, init) => { sent.push({ url, body: typeof init.body === "string" ? JSON.parse(init.body) : init.body }); return (answers.length > 1 ? answers.shift()! : answers[0]!)(init); };
  return { r: createRouter({ apiKey: "k", fetch, budget, random: () => 0, ...extra }), sent, budget };
}
async function gather(s: AsyncIterable<Spoken>) {
  const got: Spoken[] = [];
  let reason: string | undefined;
  try { for await (const e of s) got.push(e); } catch (e) { reason = (e as { reason: string }).reason; }
  const parts = got.flatMap((e) => (e.is === "sound" ? [e] : []));
  return { reason, parts, end: got.find((e) => e.is === "end"), bytes: Buffer.concat(parts.map((p) => p.bytes)) };
}

describe("streamed speech", () => {
  it.each([[[4800]], [[1]], [[3, 1, 4999]], [[48_000]]])("gives whole samples, in order, from network pieces of %j bytes", async (sizes) => {
    const s = setup([() => sound(sizes)]);
    const g = await gather(s.r.speakStream("Neeche jao.", voice, me));
    expect(g.parts.every((p) => p.bytes.length > 0 && p.bytes.length % 2 === 0)).toBe(true);
    expect(g.bytes.equals(Buffer.from(samples.buffer))).toBe(true);
    expect(g.parts[0]!.mime).toBe("audio/pcm;rate=24000;channels=1");
    expect(g.parts.reduce((n, p) => n + p.seconds, 0)).toBeCloseTo(1, 9);
    expect(g.end).toMatchObject({ trace: { task: "speak_stream", firstMs: expect.any(Number) } });
  });
  it("asks the streaming address for plain sound", async () => {
    const s = setup([() => sound([4800])]);
    await gather(s.r.speakStream("Neeche jao.", { ...voice, language: "od" }, me));
    expect(s.sent[0]).toEqual({ url: "https://api.sarvam.ai/text-to-speech/stream", body: { text: "Neeche jao.", model: "bulbul:v4-flash", language_code: "od-IN", speaker: "new_voice", pace: 0.9, output_audio_codec: "linear16", speech_sample_rate: 24_000 } });
  });
  it("counts the characters as money and the real length as talk", async () => {
    const s = setup([() => sound([4800])]);
    const g = await gather(s.r.speakStream("x".repeat(100), voice, me));
    expect(g.end).toMatchObject({ trace: { credits: 0.2 } });
    expect((await s.budget.spent("v1")).mine).toEqual({ credits: expect.closeTo(0.2, 9), seconds: expect.closeTo(1, 6) });
  });
  it("counts only what was heard when the person interrupts", async () => {
    const s = setup([() => sound([4800])]);
    for await (const e of s.r.speakStream("x".repeat(100), voice, me)) if (e.is === "sound") break;
    const { mine } = await s.budget.spent("v1");
    expect(mine.credits).toBeCloseTo(0.2, 9);
    expect(mine.seconds).toBeGreaterThan(0);
    expect(mine.seconds).toBeLessThan(1);
  });
  it("tries the older voice only if one was named", async () => {
    const down = () => new Response("{}", { status: 500 });
    const s = setup([down, down, () => sound([4800])], { sleep: async () => {} });
    expect((await gather(s.r.speakStream("Hi", voice, me))).end).toMatchObject({ trace: { fallback: true, model: "bulbul:v3" } });
    expect(s.sent.map((x) => x.body.speaker)).toEqual(["new_voice", "new_voice", "old_voice"]);
    const alone = setup([down], { sleep: async () => {} });
    expect((await gather(alone.r.speakStream("Hi", { ...voice, backup: undefined }, me))).reason).toBe("server");
    expect(alone.sent.map((x) => x.body.speaker)).toEqual(["new_voice", "new_voice"]);
  });
  it("stops, and doesn't start again in another voice, when it breaks part way", async () => {
    const s = setup([() => sound([4800, 4800], true)]);
    const g = await gather(s.r.speakStream("Hi", voice, me));
    expect(g).toMatchObject({ reason: "cut_off", end: undefined });
    expect(g.parts).toHaveLength(2);
    expect(s.sent).toHaveLength(1);
  });
  it("takes an empty answer for a failure", async () => {
    expect((await gather(setup([() => new Response("")]).r.speakStream("Hi", { ...voice, backup: undefined }, me))).reason).toBe("bad_answer");
    expect(() => setup([]).r.speakStream("  ", voice, me)).toThrow(/characters/);
  });
});

describe("hearing", () => {
  const clip = { bytes: new Uint8Array([1, 2]), mime: "audio/webm;codecs=opus", seconds: 6 };
  const heard = (body: object) => () => new Response(JSON.stringify({ request_id: "r", ...body }));
  it("gives the words and the language, and asks for mixed writing unless told otherwise", async () => {
    const s = setup([heard({ transcript: " और नीचे go down? ", language_code: "hi-IN" })]);
    expect((await s.r.hear(clip, me)).value).toEqual({ text: "और नीचे go down?", language: "hi" });
    await s.r.hear(clip, me, { written: "native", language: "od" });
    await s.r.hear(clip, me, { written: "latin" });
    const [a, b, c] = s.sent.map((x) => x.body as FormData);
    expect([a!.get("mode"), b!.get("mode"), c!.get("mode")]).toEqual(["codemix", "transcribe", "translit"]);
    expect([a!.get("language_code"), b!.get("language_code")]).toEqual(["unknown", "od-IN"]);
    expect((a!.get("file") as File).name).toBe("speech.webm");
  });
  it("sends the words to listen for as one list, inside Sarvam's limits", async () => {
    const s = setup([heard({ transcript: "x", language_code: null })]);
    await s.r.hear(clip, me, { words: ["butt wink", "", "x".repeat(65), ...Array.from({ length: 60 }, (_, i) => `w${i}`)] });
    const form = s.sent[0]!.body as FormData, list = JSON.parse(form.get("keyterms") as string) as string[];
    expect(form.getAll("keyterms")).toHaveLength(1);
    expect(list).toHaveLength(50);
    expect(list.slice(0, 2)).toEqual(["butt wink", "w0"]);
  });
  it("gives no language for silence, or for one we don't speak", async () => {
    expect((await setup([heard({ transcript: "", language_code: null })]).r.hear(clip, me)).value).toEqual({ text: "", language: null });
    expect((await setup([heard({ transcript: "x", language_code: "ur-IN" })]).r.hear(clip, me)).value.language).toBeNull();
  });
  it("counts the sound as talk, and stops a guest after 10 minutes", async () => {
    const s = setup([heard({ transcript: "x", language_code: "hi-IN" })]);
    await s.r.hear(clip, me);
    expect((await s.budget.spent("v1")).mine).toEqual({ credits: expect.closeTo((6 * 0.49) / 60, 9), seconds: 6 });
    for (let i = 0; i < 99; i++) await s.budget.reserve(me, { credits: 0, seconds: 6 });
    await expect(s.r.hear(clip, me)).rejects.toMatchObject({ reason: "cap_reached", info: { limit: "visitor" } });
    await expect(s.r.hear(clip, { ...me, signedIn: true })).resolves.toBeTruthy();
  });
});
