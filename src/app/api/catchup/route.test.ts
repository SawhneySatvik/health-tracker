import { createRouter, MemoryLimits, standIn, type Script } from "@taal/sarvam-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HearBack, LONGEST_TALK, PIECE, ReadBack } from "@/catchup-turn.ts";
import { replaceRouter } from "@/server/router.ts";
import { wav } from "@/voice/wav.ts";
import { POST } from "./route.ts";

const at = { method: "POST" as const }, headers = { host: "taal.test" };
const who = { language: "en", medicines: [] }, now = "2026-12-27T10:00:00+05:30", zone = "Asia/Kolkata";
const read = (o: unknown, more: Record<string, string> = {}) => POST(new Request("http://taal.test/api/catchup", { ...at, body: typeof o === "string" ? o : JSON.stringify(o), headers: { ...headers, "content-type": "application/json", ...more } }));
const hear = (seconds: number, ask: object = who, more: Record<string, string> = {}, bytes = wav(new Float32Array(seconds * 16_000))) => { const form = new FormData(); form.set("ask", JSON.stringify(ask)); form.set("sound", new Blob([bytes], { type: "audio/wav" })); return POST(new Request("http://taal.test/api/catchup", { ...at, body: form, headers: { ...headers, ...more } })); };
/** With the real queue for places in a minute. */
const world = (script: Script = {}, clock = Date.now) => { const net = standIn(script); replaceRouter(createRouter({ apiKey: "test", fetch: net, allowFakeSafety: true, limits: new MemoryLimits(clock), sleep: async () => {} })); return net; };
afterEach(() => { replaceRouter(); vi.restoreAllMocks(); });

describe("catching up", () => {
  it("hears a piece, and reads the words into their days", async () => {
    // Each piece is a person talking for half a minute, and the queue empties while they do.
    let clock = 0; world({}, () => clock); const said: string[] = []; for (let i = 0; i < 3; i++) { clock += 30_000; const b = HearBack.parse(await (await hear(3)).json()); if (b.is !== "heard") throw new Error(b.is); said.push(b.words); }
    const r = ReadBack.parse(await (await read({ ...who, words: said.join(" "), now, zone })).json()); if (r.is !== "days") throw new Error(r.is);
    expect(r.days.map((d) => [d.day.slice(8), d.lines.map((l) => l.kind)])).toEqual([["25", ["workout"]], ["26", ["sleep", "meal", "meal"]], ["27", ["meal"]]]);
  });
  /** With the real limit a minute and nobody else there. The whole and the days get one call, the parts that hold every word get two. A very long story still asks for more places than there are: nothing is written down then, and the page says so. */
  it("reads seven days of two sentences told at once, and holds seven days of six", async () => {
    const days = ["On Monday", "On Tuesday", "On Wednesday", "On Thursday", "On Friday", "Yesterday", "Today"], more = ["walked for half an hour", "ate two rotis and dal", "slept for seven hours", "drank eight glasses of water", "had two idlis for breakfast", "took my tablet at nine"];
    for (const [n, is] of [[2, "days"], [6, "held"]] as const) { world({}, () => 0); const words = days.map((d) => more.slice(0, n).map((m) => `${d} I ${m}.`).join(" ")).join(" "); expect(ReadBack.parse(await (await read({ ...who, words, now, zone })).json()).is, `${n} sentences a day`).toBe(is); }
  });
  it("answers danger alone, in sound and in words", async () => {
    world({ other: { text: "On Friday I walked, and today I have chest pain." } }); expect(await (await hear(3)).json()).toEqual({ is: "danger", sign: "emergency" });
    world(); expect(await (await read({ ...who, words: "On Friday I walked. Today I have chest pain.", now, zone })).json()).toEqual({ is: "danger", sign: "emergency" });
  });
  it("holds everything back when nobody real checked for danger", async () => { replaceRouter(createRouter({ mode: "sample" })); expect(await (await hear(3)).json()).toEqual({ is: "held" }); expect(await (await read({ ...who, words: "On Friday I walked", now, zone })).json()).toEqual({ is: "held" }); });
  it("says that it rests", async () => { replaceRouter(createRouter({ mode: "resting" })); expect(await (await hear(3)).json()).toEqual({ is: "resting" }); expect(await (await read({ ...who, words: "I walked", now, zone })).json()).toEqual({ is: "resting" }); });
  it("takes a piece as long as the page may send, and nothing longer", async () => {
    world(); expect((await hear(PIECE)).status).toBe(200); expect((await hear(PIECE + 2)).status).toBe(413); expect(LONGEST_TALK / PIECE).toBeLessThan(5);
  });
  it("asks nobody when the request is wrong or comes from elsewhere", async () => {
    const net = world(), elsewhere = { origin: "https://elsewhere.example" }; expect((await hear(1, who, elsewhere)).status).toBe(403); expect((await read({ ...who, words: "x", now, zone }, elsewhere)).status).toBe(403);
    // A file that says it is slow would sound longer than its size, and cost more.
    const slow = wav(new Float32Array(16_000)); new DataView(slow.buffer).setUint32(24, 1_000, true); for (const b of [slow, new Uint8Array(100), new Uint8Array(0)]) expect((await hear(0, who, {}, b)).status).toBe(400);
    expect((await hear(1, { language: "xx" })).status).toBe(400); for (const bad of ["{", {}, { ...who, words: "", now, zone }, { ...who, words: "x".repeat(3001), now, zone }, { ...who, words: "x", now: "today", zone }, { ...who, words: "x", now, zone: "Nowhere" }]) expect((await read(bad)).status).toBe(400);
    expect(net.sent).toEqual([]);
  });
  it("writes none of it to the server's log", async () => {
    const log = (["log", "error", "warn"] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => {}));
    for (const script of [{}, { other: "down" as const }, { other: { text: "I ate a marigold on Friday" } }]) { replaceRouter(createRouter({ apiKey: "test", fetch: standIn(script), allowFakeSafety: true, sleep: async () => {}, log: (l) => console.log(JSON.stringify(l)) })); await hear(2, { ...who, before: "a marigold" }); await read({ ...who, words: "On Friday I ate a marigold", now, zone }); }
    const all = JSON.stringify(log.map((s) => s.mock.calls)); expect(all).toContain("catch_up"); expect(all).not.toMatch(/marigold/i);
  });
});
