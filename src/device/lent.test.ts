import { beforeEach, describe, expect, it, vi } from "vitest";
import { LENT_LINES, type LentVoice } from "@/lend-turn";

let account: object | null = {};
vi.mock("./taal", () => ({ openTaal: async () => ({ account: () => account }) }));
const { deleteLent, forgetLent, lentHome, lentSound, lookLent, mayHear, sendReading } = await import("./lent");

const VOICE: LentVoice = { id: "11111111-1111-4111-8111-111111111111", speaker: "Sunita", person: "Meena", language: "en", since: "2026-12-27T00:00:00Z" }, OTHER = { ...VOICE, id: "22222222-2222-4222-8222-222222222222", speaker: "Vikram" };
/** A browser's cache and our server, as far as this file sees them. */
let kept: Map<string, Response>, there = false, server: { voice: LentVoice | null; down?: boolean; header?: string; during?: () => Promise<unknown> }, asked: { to: string; body: unknown }[];
const url = (k: string | Request) => new URL(typeof k === "string" ? k : k.url, "http://taal.test").href;
beforeEach(async () => {
  kept = new Map(); server = { voice: VOICE }; asked = []; account = {};
  const box = { match: async (k: string) => kept.get(url(k))?.clone(), put: async (k: string, r: Response) => { kept.set(url(k), r); }, keys: async () => [...kept.keys()].map((k) => new Request(k)), delete: async (k: Request) => kept.delete(url(k)) };
  vi.stubGlobal("caches", { open: async () => { there = true; return box; }, has: async () => there, delete: async () => { there = false; kept.clear(); return true; } });
  vi.stubGlobal("fetch", async (to: string, o: RequestInit = {}) => {
    const body = typeof o.body === "string" ? JSON.parse(o.body) as { do?: string } : o.body ?? null; asked.push({ to, body }); if (server.down) throw new TypeError("no signal");
    if (to === "/api/lend" && !o.method) return Response.json({ open: true, in: true, rests: false, leaving: false, voice: server.voice });
    if (to === "/api/lend") { server.voice = null; return Response.json({ voice: null, leaving: false }); }
    if (to === "/api/lend/yes") return Response.json({ voice: server.voice });
    await server.during?.(); return server.voice ? new Response(new Uint8Array([1, 2, 3]), { headers: { "x-lent-voice": server.header ?? server.voice.id } }) : Response.json({}, { status: 404 });
  });
  await forgetLent(); asked = [];
});
const have = vi.fn(async () => 1), all = async (h: Awaited<ReturnType<typeof lentHome>>) => { await vi.waitFor(() => expect(h!.sound("well_done")).not.toBeNull()); return h!; };

describe("a voice from home on this device", () => {
  it("asks nobody for someone without an account", async () => { account = null; expect(await lentHome("en", have)).toBeNull(); expect(asked).toEqual([]); });
  it("someone who signed in but keeps their days on this device only still hears the voice that was lent here", async () => {
    account = null; expect(await sendReading("t", new Float32Array(10))).toEqual({ voice: VOICE }); expect(await mayHear()).toBe(true); expect((await all(await lentHome("en", have))).speaker).toBe("Sunita");
    await deleteLent(); expect(await mayHear()).toBe(false); asked = []; expect(await lentHome("en", have)).toBeNull(); expect(asked).toEqual([]);
  });
  it("after signing out nobody is asked any more", async () => { account = null; await sendReading("t", new Float32Array(10)); await forgetLent(); asked = []; expect(await lentHome("en", have)).toBeNull(); expect(asked).toEqual([]); });
  it("has the lines of a lesson made once, and keeps them", async () => {
    const h = await all(await lentHome("en", have)); expect(asked.map((a) => a.body)).toEqual([null, { language: "en" }, ...LENT_LINES.filter((l) => l !== "time_to_move").map((line) => ({ line, language: "en" }))]);
    expect(h.sound("whose")).toMatchObject({ words: "The next voice is Sunita's. A machine made it." }); expect(h.sound("time_to_move")).toBeNull(); expect(kept.size).toBe(5);
    asked = []; await all(await lentHome("en", have)); expect(asked.map((a) => a.to)).toEqual(["/api/lend"]);
  });
  it("comes at once, before its sounds do", async () => { server.during = () => new Promise(() => {}); const h = await lentHome("en", have); expect(h?.speaker).toBe("Sunita"); expect(h?.sound("whose")).toBeNull(); });
  it("without a word from the server there is none, though its sounds are still here", async () => { await all(await lentHome("en", have)); server.down = true; expect(await lentHome("en", have)).toBeNull(); expect(kept.size).toBe(5); });
  it("is silent and gone when it was taken back on another device", async () => { const h = await all(await lentHome("en", have)); server.voice = null; await lookLent(); expect(h.sound("hello")).toBeNull(); expect(kept.size).toBe(0); });
  it("another voice's sounds are cleared, and never played for this one", async () => {
    const h = await all(await lentHome("en", have)); server.voice = OTHER; await lookLent(); expect(h.sound("hello")).toBeNull(); expect(kept.size).toBe(0);
    server.header = VOICE.id; expect(await lentSound(OTHER, "en", "hello")).toBeNull(); expect(kept.size).toBe(0);
  });
  it("a line that would hold the lesson up is left out", async () => {
    const h = await lentHome("en", async (name) => (name.endsWith(":hello") ? 4.5 : 1)); await all(h); expect(h!.sound("hello")).toBeNull(); expect(h!.sound("one_more")).not.toBeNull();
  });
  it("one that can't be played is left out", async () => { const h = await lentHome("en", async (name) => (name.endsWith(":hello") ? null : 1)); await all(h); expect(h!.sound("hello")).toBeNull(); });
  it("there is none in a language without words", async () => { expect(await lentHome("ta", have)).toBeNull(); expect(asked).toEqual([]); });
});

describe("deleting it here", () => {
  it("clears its sounds first, and then tells the server", async () => {
    const h = await all(await lentHome("en", have)); let left = -1; const f = fetch; vi.stubGlobal("fetch", async (to: string, o?: RequestInit) => { left = kept.size; return f(to, o); });
    expect(await deleteLent()).toMatchObject({ leaving: false }); expect(left).toBe(0); expect(h.sound("hello")).toBeNull();
  });
  it("says so when the server didn't answer, and its sounds are gone all the same", async () => { await all(await lentHome("en", have)); server.down = true; expect(await deleteLent()).toBeNull(); expect(kept.size).toBe(0); });
  it("a sound that arrives after that is neither kept nor played", async () => {
    await lookLent(); server.during = async () => { server.during = undefined; await forgetLent(); }; expect(await lentSound(VOICE, "en", "hello")).toBeNull(); expect(kept.size).toBe(0);
  });
  it("a new voice clears the old one's sounds", async () => { await all(await lentHome("en", have)); server.voice = OTHER; expect(await sendReading("t", new Float32Array(10))).toEqual({ voice: OTHER }); expect(kept.size).toBe(0); });
});
