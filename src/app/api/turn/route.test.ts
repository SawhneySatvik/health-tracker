import { createRouter, standIn } from "@taal/sarvam-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { replaceRouter } from "@/server/router.ts";
import { TurnEvent } from "@/turn.ts";
import { POST } from "./route.ts";

const ask = { language: "en", card: "squat", now: { move: "squat", moment: "bottom", through: 0.5, rep: 2, side: "both", view: "side", speed: 1, holding: true, at: 1 }, reps: 5, tried: [], said: [], aloud: true, who: { gate: "go", careful: [], conditions: [], lowersSugar: false } };
const send = (o: unknown, sound?: Blob, headers: Record<string, string> = {}) => { const f = new FormData(); f.set("ask", typeof o === "string" ? o : JSON.stringify(o)); if (sound) f.set("sound", sound, "said.wav"); return POST(new Request("http://taal.test/api/turn", { method: "POST", body: f, headers: { host: "taal.test", ...headers } })); };
const read = async (r: Response) => (await r.text()).trim().split("\n").map((l) => TurnEvent.parse(JSON.parse(l)));
afterEach(() => { replaceRouter(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("asking the coach", () => {
  it("answers danger and commands without spending anything", async () => {
    const calls = vi.fn(); replaceRouter(createRouter({ apiKey: "test", fetch: calls }));
    expect((await read(await send({ ...ask, words: "stop, my chest is tight and it hurts" }))).map((e) => e.is)).toEqual(["heard", "danger", "end"]);
    expect((await read(await send({ ...ask, words: "slower please" }))).map((e) => e.is)).toEqual(["heard", "command", "end"]); expect(calls).not.toHaveBeenCalled();
  });
  it("says nothing of its own when the danger check can't be made", async () => {
    replaceRouter(createRouter({ mode: "sample" })); const all = await read(await send({ ...ask, words: "how low do I go" }));
    expect(all.map((e) => e.is)).toEqual(["heard", "hold", "lost", "end"]);
  });
  it("shows and speaks when everything answers", async () => {
    replaceRouter(createRouter({ mode: "sample", allowFakeSafety: true })); const r = await send({ ...ask, words: "how low do I go" }), all = await read(r);
    expect(all.map((e) => e.is)).toEqual(expect.arrayContaining(["heard", "hold", "say", "end"])); expect(r.headers.get("content-type")).toMatch(/ndjson/); expect(r.headers.get("cache-control")).toMatch(/no-transform/);
  });
  it("refuses other sites, wrong shapes, both or neither, too much, and movements nobody wrote", async () => {
    replaceRouter(createRouter({ apiKey: "test", fetch: standIn() })); const wav = new Blob([new Uint8Array(4000)], { type: "audio/wav" });
    expect((await send({ ...ask, words: "hi" }, undefined, { origin: "https://elsewhere.example" })).status).toBe(403);
    for (const bad of ["{", { ...ask, words: "hi", extra: 1 }, { ...ask, words: "hi", card: "../../.env" }, { ...ask }, { ...ask, words: "x".repeat(2100) }]) expect((await send(bad)).status).toBe(400);
    expect((await send({ ...ask, words: "hi" }, wav)).status).toBe(400);
    expect((await send(ask, new Blob([new Uint8Array(910_000)]))).status).toBe(413);
    expect((await send({ ...ask, words: "hi", card: "flying" })).status).toBe(404);
  });
  it("never writes what was said to the log", async () => {
    const log = [vi.spyOn(console, "log"), vi.spyOn(console, "error")].map((s) => s.mockImplementation(() => {})); replaceRouter(createRouter({ mode: "sample", allowFakeSafety: true, log: (l) => console.log(JSON.stringify(l)) }));
    await read(await send({ ...ask, words: "my secret knee question" })); expect(JSON.stringify(log.map((s) => s.mock.calls))).not.toContain("secret");
  });
});
