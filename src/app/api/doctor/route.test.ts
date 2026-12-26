import { createRouter, standIn, type Script } from "@taal/sarvam-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DoctorBack } from "@/doctor-turn.ts";
import { replaceRouter } from "@/server/router.ts";
import { POST } from "./route.ts";

const send = (o: unknown, headers: Record<string, string> = {}) => POST(new Request("http://taal.test/api/doctor", { method: "POST", body: typeof o === "string" ? o : JSON.stringify(o), headers: { host: "taal.test", ...headers } }));
const back = async (script: Script, lines: string[], to = "ta") => { const net = standIn(script); replaceRouter(createRouter({ apiKey: "test", fetch: net, sleep: async () => {} })); const r = await send({ to, lines }); return { sent: net.sent, status: r.status, lines: r.ok ? DoctorBack.parse(await r.json()).lines : null }; };
const good = "<A> வாரமாக வலி";
afterEach(() => { replaceRouter(); vi.restoreAllMocks(); });

describe("the person's own words, for the doctor", () => {
  it("come back in the same order, and in that language", async () => {
    expect((await back({}, ["Knee pain for <A> weeks", "Peanuts"])).lines).toEqual(["தமிழ்: Knee pain for <A> weeks", "தமிழ்: Peanuts"]);
  });
  it("are left as they were when a mark is lost, doubled, or turned into a number", async () => {
    for (const text of ["ஒரு வாரமா வலி", "<A> <A> வலி", "<A> <B> வலி", "<A> வலி 3", "<A> வலி ௩", "<a> வலி"]) expect((await back({ other: { text } }, ["Pain for <A> weeks"])).lines, text).toEqual([null]);
    expect((await back({ other: "wrong" }, ["Pain for <A> weeks"])).lines).toEqual([null]); expect((await back({ other: { text: good } }, ["Pain for <A> weeks"])).lines).toEqual([good]);
  });
  it("are left as they were when the English came back, unchanged", async () => { expect((await back({ other: { text: "Pain for <A> weeks" } }, ["Pain for <A> weeks"])).lines).toEqual([null]); });
  it("don't lose the others when one fails", async () => {
    const garbled = { garbled: true }, { lines } = await back({ other: [garbled, { text: good }] }, ["Pain for <A> weeks", "Pain since <A>"]);
    // Two models are tried for a line, so the second answer goes to whichever line asks next.
    expect(lines).toHaveLength(2); expect(lines!.filter(Boolean).length).toBeGreaterThan(0);
  });
  it("aren't sent when they are in that language already", async () => { const r = await back({}, ["முழங்கால் வலி", "<A>"]); expect(r.lines).toEqual([null, null]); expect(r.sent).toEqual([]); });
  it("say so when live work is resting", async () => {
    replaceRouter(createRouter({ mode: "resting" })); const r = await send({ to: "ta", lines: ["Peanuts"] }); expect(r.status).toBe(503); expect(await r.json()).toMatchObject({ resting: "all" });
  });
  it("cost nothing when the request is wrong, too long, holds a number, or comes from elsewhere", async () => {
    const calls = vi.fn(); replaceRouter(createRouter({ apiKey: "test", fetch: calls }));
    expect((await send({ to: "ta", lines: ["Peanuts"] }, { origin: "https://elsewhere.example" })).status).toBe(403);
    for (const bad of ["{", {}, { to: "ta", lines: [] }, { to: "xx", lines: ["Peanuts"] }, { to: "ta", lines: ["Telma 40"] }, { to: "ta", lines: ["दर्द ३ दिन"] }, { to: "ta", lines: ["x".repeat(201)] }, { to: "ta", lines: Array(25).fill("a") }]) expect((await send(bad)).status).toBe(400);
    expect((await send({ to: "ta", lines: ["x".repeat(13_000)] })).status).toBe(413); expect(calls).not.toHaveBeenCalled();
  });
  it("never reach the server's log", async () => {
    const log = (["log", "error", "warn"] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => {}));
    for (const script of [{}, { other: "down" as const }, { other: "garbled" as const }]) { replaceRouter(createRouter({ apiKey: "test", fetch: standIn(script), sleep: async () => {}, log: (l) => console.log(JSON.stringify(l)) })); await send({ to: "ta", lines: ["Marigold makes me itch"] }); }
    const all = JSON.stringify(log.map((s) => s.mock.calls)); expect(all).toContain("translate"); expect(all).not.toMatch(/marigold|itch/i);
  });
});
