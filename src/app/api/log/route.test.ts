import { createRouter, standIn } from "@taal/sarvam-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { replaceRouter } from "@/server/router.ts";
import { POST } from "./route.ts";

const telma = { name: "Telma 40", ingredient: "telmisartan", times: ["09:00"], food: "any", active: true };
const ask = { words: "do roti aur dal khayi", language: "hi", now: "2026-12-26T21:30:00+05:30", zone: "Asia/Kolkata", medicines: [telma] };
const send = (o: unknown, headers: Record<string, string> = {}) => POST(new Request("http://taal.test/api/log", { method: "POST", body: typeof o === "string" ? o : JSON.stringify(o), headers: { host: "taal.test", ...headers } }));
const marks = JSON.stringify({ things: [{ kind: "meal", what: "roti", amount: "do", time: "", how: "done" }, { kind: "meal", what: "dal", amount: "", time: "", how: "done" }] });
afterEach(() => { replaceRouter(); vi.restoreAllMocks(); });

describe("reading a log", () => {
  it("gives back lines, each with where it came from", async () => {
    replaceRouter(createRouter({ mode: "sample", allowFakeSafety: true, standIn: { think: { text: marks } } })); const r = await send(ask);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.json()).toMatchObject({ lines: [{ kind: "meal", sure: "said", piece: "do roti", data: { slot: "dinner", items: [{ dish: "roti", how_much: "2 piece" }] } }, { sure: "guess", piece: "dal" }] });
  });
  it("answers danger from the fixed words without asking anyone", async () => {
    const calls = vi.fn(); replaceRouter(createRouter({ apiKey: "test", fetch: calls }));
    const r = await (await send({ ...ask, words: "seene mein dard ho raha hai, do roti khayi thi" })).json(); expect(r.danger.sign).toBe("emergency"); expect(r.lines).toBeUndefined(); expect(calls).not.toHaveBeenCalled();
  });
  it("gives back danger and nothing else when the check finds it", async () => {
    replaceRouter(createRouter({ mode: "sample", allowFakeSafety: true, standIn: { think: { text: marks }, safety: { yes: ["dizzy"] } } })); expect(Object.keys(await (await send(ask)).json())).toEqual(["danger"]);
  });
  it("says so when the danger check can't be made, and reads nothing", async () => {
    replaceRouter(createRouter({ mode: "sample", standIn: { think: { text: marks } } })); expect(await (await send(ask)).json()).toMatchObject({ unread: true, checked: false, words: expect.any(String) });
  });
  it("leaves the words unread when nobody could mark them", async () => {
    replaceRouter(createRouter({ mode: "sample", allowFakeSafety: true })); expect(await (await send(ask)).json()).toEqual({ unread: true, checked: true });
    replaceRouter(createRouter({ mode: "sample", allowFakeSafety: true, standIn: { think: "garbled" } })); expect(await (await send(ask)).json()).toEqual({ unread: true, checked: true });
  });
  it("takes the medicine list and the meal times just as the device keeps them", async () => {
    replaceRouter(createRouter({ mode: "sample", allowFakeSafety: true, standIn: { think: { text: marks } } }));
    expect((await send({ ...ask, medicines: [{ ...telma, id: crypto.randomUUID(), strength: "40 mg" }], meals: null })).status).toBe(200);
  });
  it("refuses other sites, wrong shapes and too much", async () => {
    replaceRouter(createRouter({ apiKey: "test", fetch: standIn() }));
    expect((await send(ask, { origin: "https://elsewhere.example" })).status).toBe(403);
    for (const bad of ["{", { ...ask, extra: 1 }, { ...ask, words: " " }, { ...ask, words: "x".repeat(2100) }, { ...ask, zone: "Moon/Base" }, { ...ask, now: "yesterday" }, { ...ask, medicines: [{ name: "x" }] }]) expect((await send(bad)).status).toBe(400);
    expect((await send({ ...ask, words: "x".repeat(70_000) })).status).toBe(413);
  });
  it("never writes what was said, or a medicine, to the log", async () => {
    const log = [vi.spyOn(console, "log"), vi.spyOn(console, "error"), vi.spyOn(console, "warn")].map((s) => s.mockImplementation(() => {})); replaceRouter(createRouter({ mode: "sample", allowFakeSafety: true, log: (l) => console.log(JSON.stringify(l)), standIn: { think: { text: marks } } }));
    await send(ask); expect(JSON.stringify(log.map((s) => s.mock.calls))).not.toMatch(/roti|dal|Telma|telmi/i);
  });
});
