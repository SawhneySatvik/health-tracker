import { readFileSync } from "node:fs";
import { z } from "zod";
import { fixed, isFixed } from "@taal/rules";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sounds } from "../coach/live.ts";
import { ours, readTurn, within } from "./http.ts";

const Ask = z.strictObject({ words: z.string().max(50).optional() });
const form = (ask: unknown, sound?: Uint8Array<ArrayBuffer>) => { const f = new FormData(); f.set("ask", JSON.stringify(ask)); if (sound) f.set("sound", new Blob([sound])); return new Request("http://taal.test/api/x", { method: "POST", body: f }); };
const status = async (r: Request) => { const got = await readTurn(r, Ask); return got instanceof Response ? got.status : got; };
/** Someone who doesn't say how much is coming, and never stops. */
const endless = () => { let sent = 0; const body = new ReadableStream<Uint8Array>({ pull(c) { sent += 65_536; c.enqueue(new Uint8Array(65_536)); } }); return { req: new Request("http://taal.test/", { method: "POST", body, duplex: "half" } as RequestInit), sent: () => sent }; };

describe("what our server lets in", () => {
  it("answers our own pages only", () => {
    const from = (headers: Record<string, string>) => ours(new Request("http://taal.test/", { headers: { host: "taal.test", ...headers } }));
    expect(from({ origin: "http://taal.test" })).toBe(true); expect(from({ origin: "https://elsewhere.test" })).toBe(false); expect(from({ origin: "null" })).toBe(false);
    expect(from({ "sec-fetch-site": "cross-site" })).toBe(false); expect(from({})).toBe(true);
  });
  it("stops reading a body that is too large, whatever size it claims", async () => {
    const e = endless(); expect(await within(e.req, 200_000)).toBeNull(); expect(e.sent()).toBeLessThan(500_000);
    expect(await status(endless().req)).toBe(413);
    expect(await within(new Request("http://x/", { method: "POST", body: "abc" }), 3)).toEqual(new Uint8Array([97, 98, 99]));
  });
  it("takes words or sound, in the right shape, and nothing else", async () => {
    expect(await status(form({ words: "hello" }))).toMatchObject({ said: { words: "hello" } });
    expect(await status(form({}, new Uint8Array(4000)))).toMatchObject({ said: { sound: { mime: "audio/wav" } } });
    expect(await status(form({ words: "hello" }, new Uint8Array(4000)))).toBe(400); expect(await status(form({}))).toBe(400);
    expect(await status(form({ words: "hello", extra: 1 }))).toBe(400); expect(await status(form({ words: "x".repeat(51) }))).toBe(400);
    expect(await status(form({}, new Uint8Array(10)))).toBe(413); expect(await status(form({}, new Uint8Array(910_000)))).toBe(413);
    expect(await status(new Request("http://x/", { method: "POST", body: "not a form" }))).toBe(400);
  });
});

describe("what is said to someone in danger", () => {
  afterEach(() => vi.unstubAllGlobals());
  const LINES = ["despair", "emergency", "low_sugar", "dizzy", "sharp_pain", "starving", "slow", "lost", "unclear", "only_buttons", "resting"] as const;
  it("comes with the app as sound, and our server is never asked for it by its words", async () => {
    vi.stubGlobal("fetch", async (at: string) => new Response(readFileSync(`public${at}`)));
    const at = await sounds();
    for (const l of ["en", "hi"] as const) for (const k of LINES) expect(at(fixed(k, l), l), `${k} ${l}`).toMatch(/^\/lines\/(en|hi)\/[0-9a-f]{12}\.mp3$/);
    for (const k of LINES) for (const l of ["te", "ta", "bn"] as const) { expect(isFixed(fixed(k, l))).toBe(true); expect(at(fixed(k, l), "en")).toBeNull(); }
    expect(at("Seventeen, with me.", "en")).toBe("/api/line/en?w=Seventeen%2C%20with%20me.");
  });
});
