import { describe, expect, it } from "vitest";
import { createRouter, ROUTES, standIn } from "../src/index.ts";
import type { Fetch } from "../src/http.ts";

const me = { visitor: "v1" }, yes = { speaker: "Meena", agreedAt: "2026-12-27T09:00:00Z" };
const clip = { bytes: new Uint8Array([1, 2]), mime: "audio/wav", seconds: 12 };
/** A router with one fixed answer, and what it was sent. */
const answering = (...answers: (() => Response)[]) => {
  const sent: { url: string; method: string; body: unknown }[] = [];
  const fetch: Fetch = async (url, { method, body }) => { sent.push({ url, method, body }); return (answers.length > 1 ? answers.shift()! : answers[0]!)(); };
  return { sent, r: createRouter({ apiKey: "k", fetch, sleep: async () => {} }) };
};
const refused = (status: number, code: string) => () => Response.json({ error: { code, message: "SECRET" } }, { status });

describe("a lent voice", () => {
  it("is deleted by its own address, and an empty answer is a good one", async () => {
    const { r, sent } = answering(() => new Response(null, { status: 204 }));
    const { value, trace } = await r.deleteVoice("svc-1/../2", me);
    expect(value).toEqual({ gone: true }); expect(trace).toMatchObject({ task: "delete_voice", product: "Content Studio", credits: 0 });
    expect(sent).toEqual([{ url: "https://api.sarvam.ai/voices/delete/svc-1%2F..%2F2", method: "DELETE", body: undefined }]);
  });
  it("that isn't there any more counts as gone, and is no fault of Sarvam's", async () => {
    const { r, sent } = answering(refused(404, "not_found_error"));
    for (let n = 0; n < 8; n++) expect((await r.deleteVoice("svc-1", me)).value).toEqual({ gone: true });
    expect(sent).toHaveLength(8);
  });
  it("is not called gone when Sarvam refuses or can't be reached", async () => {
    for (const [status, code, reason] of [[401, "invalid_api_key_error", "bad_key"], [500, "internal_server_error", "server"]] as const) await expect(answering(refused(status, code)).r.deleteVoice("svc-1", me)).rejects.toMatchObject({ reason });
    await expect(answering(() => { throw new TypeError("fetch failed"); }).r.deleteVoice("svc-1", me)).rejects.toMatchObject({ reason: "network" });
  });
  it("is asked for again after a fault, because deleting twice does no harm", async () => {
    const { r, sent } = answering(refused(500, "internal_server_error"), () => new Response(null, { status: 204 }));
    expect((await r.deleteVoice("svc-1", me)).value).toEqual({ gone: true }); expect(sent).toHaveLength(2);
  });
  it("needs no yes to be deleted, but does need a name", () => {
    const { r } = answering(() => new Response(null, { status: 204 }));
    for (const none of ["", "  "]) expect(() => r.deleteVoice(none, me)).toThrow(/Which voice/);
    expect(() => r.speakAs("One more", "svc-1", "en", { speaker: "", agreedAt: "" }, me)).toThrow(/agree/);
  });
  it("is made, speaks and is gone at the stand-in, which knows the ones it made", async () => {
    const s = standIn(), r = createRouter({ apiKey: "t", fetch: s });
    const one = (await r.makeVoice(clip, "n", "en", yes, me)).value.voiceId, two = (await r.makeVoice(clip, "n", "en", yes, me)).value.voiceId; expect(one).not.toBe(two);
    const sound = Buffer.from((await r.speakAs("One more.", one, "en", yes, me)).value.base64, "base64"); expect(sound.subarray(0, 4).toString()).toBe("RIFF"); expect(sound.length).toBeGreaterThan(1_000);
    expect((await r.deleteVoice(one, me)).trace.sample).toBe(true); await r.deleteVoice(one, me);
    expect(s.sent.map((x) => x.path)).toEqual(["/voices/create", "/voices/create", "/voices/clone", `/voices/delete/${one}`, `/voices/delete/${one}`]);
    await expect(r.speakAs("One more.", one, "en", yes, me)).rejects.toMatchObject({ reason: "bad_request" });
    expect((await r.speakAs("One more.", two, "en", yes, me)).value.base64).toBeTruthy();
  });
  it("sounds as long at the stand-in as the words would take, and is silent all through", async () => {
    const r = createRouter({ apiKey: "t", fetch: standIn() }), words = "The next voice is Sunita's. A machine made it.";
    const { voiceId } = (await r.makeVoice(clip, "n", "en", yes, me)).value;
    for (const { value: { base64 } } of [await r.speak(words, me, { language: "en", voice: "v", backup: "b" }), await r.speakAs(words, voiceId, "en", yes, me)]) {
      const all = Buffer.from(base64, "base64"), bits = all.readUInt16LE(34), seconds = (all.length - 44) / all.readUInt32LE(28);
      expect(all.toString("latin1", 0, 4)).toBe("RIFF"); expect(all.readUInt32LE(40)).toBe(all.length - 44); expect(seconds).toBeCloseTo(words.length / 14, 1);
      expect(bits).toBe(8); expect(all.subarray(44).every((x) => x === 128)).toBe(true);
    }
  });
  it("without a number of its own is a broken answer, not a voice", async () => {
    await expect(answering(() => Response.json({ status: "ok", data: {} }, { status: 201 })).r.makeVoice(clip, "n", "en", yes, me)).rejects.toMatchObject({ reason: "bad_answer" });
  });
  it("leaves none of its sound behind on the server, so that nothing is left after it is deleted", async () => {
    expect(ROUTES.speak_as.cacheSeconds).toBe(0);
    const { r, sent } = answering(() => Response.json({ audio_b64: "AAAA", request_id: "r" }));
    for (let n = 0; n < 2; n++) await r.speakAs("One more.", "svc-1", "en", yes, me); expect(sent).toHaveLength(2);
  });
});
