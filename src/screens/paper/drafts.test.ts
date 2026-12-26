import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { NOBODY, openStore, type DeviceStore, type Profile } from "@taal/store";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readPaper, softness, type Paper } from "@/device/paper";
import type { PaperMedicine, PaperRead } from "@/paper-turn";
import { back, backMeals, fillIn, isOpen, medicineOf, onList, yes, yesMeals } from "./drafts";

const telma: PaperMedicine = { name: "Telma", ingredient: "", row: "blood_pressure", words: "Tab. Telma 40 mg, 1-0-0, After breakfast, Days 30" }, odd: PaperMedicine = { name: "Zentorva", ingredient: "", row: null, words: "Cap. Zentorva 20" };
const read: PaperRead = { is: "read", medicines: [telma, odd], unsure: ["Tab Me 500"], stop: [], meals: { breakfast: "08:30", lunch: "13:15", dinner: "20:00" }, chart: [], part: false, sample: false };
const store = () => openStore({ name: "p", engine: { indexedDB: new IDBFactory(), IDBKeyRange }, zone: () => "Asia/Kolkata", signal: { online: () => false, watch: () => () => {} } });

/** Black writing on white: a fine row of strokes across and down, and blurred by averaging over `soft` dots. A canvas gives the dots back as they are. */
const page = (soft: number, wide = 240, tall = 180) => {
  let g: number[] = Array.from({ length: wide * tall }, (_, i) => { const x = i % wide, y = Math.floor(i / wide); return x % 16 < 4 || y % 16 < 4 ? 20 : 240; });
  for (let n = 0; n < soft; n++) g = g.map((v, i) => (v + (g[i - 1] ?? v) + (g[i + 1] ?? v) + (g[i - wide] ?? v) + (g[i + wide] ?? v)) / 5);
  return { data: Uint8ClampedArray.from(g.flatMap((v) => [v, v, v, 255])), wide, tall };
};
/** A browser with just enough in it to make a photo smaller and look at it. */
const browser = (answers: (() => Response | Promise<Response>)[], { online = true, photo = page(0), times = 1 } = {}) => {
  const drawn: number[][] = [], sent = vi.fn(async (_url: string, _o: { body: FormData | string }) => (answers.length > 1 ? answers.shift()! : answers[0])()), pen = { fillRect: () => {}, drawImage: (_: unknown, ...n: number[]) => drawn.push(n), getImageData: () => ({ data: photo.data }) };
  vi.stubGlobal("navigator", { onLine: online }); vi.stubGlobal("createImageBitmap", async () => ({ width: photo.wide * times, height: photo.tall * times, close: () => {} })); vi.stubGlobal("fetch", sent);
  vi.stubGlobal("document", { createElement: () => { const c = { width: 0, height: 0, getContext: () => ({ ...pen, getImageData: () => ({ data: photo.data.length === c.width * c.height * 4 ? photo.data : big(photo, c.width, c.height) }) }), toBlob: (ok: (b: Blob) => void) => ok(new Blob(["small"], { type: "image/jpeg" })) }; return c; } });
  return { drawn, sent };
};
/** The same page, repeated until it fills the canvas. */
const big = (p: ReturnType<typeof page>, w: number, h: number) => { const out = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = p.data[((y % (p.tall - 20)) * p.wide + (x % (p.wide - 16))) * 4], i = (y * w + x) * 4; out[i] = out[i + 1] = out[i + 2] = v; out[i + 3] = 255; } return out; };
const ticket = () => Response.json({ paper: "a-ticket-that-is-long-enough" }), reading = () => Response.json({ is: "reading" });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const run = async (answers: (() => Response)[], o?: { online?: boolean; photo?: ReturnType<typeof page>; times?: number }): Promise<{ paper: Paper; sent: ReturnType<typeof browser>["sent"]; drawn: number[][] }> => { vi.useFakeTimers(); const b = browser(answers, o), going = readPaper(new Blob(["the original, with a place in it"])); await vi.advanceTimersByTimeAsync(120_000); return { paper: await going, ...b }; };

describe("nothing is kept without a yes", () => {
  it("reading a paper writes nothing, a yes writes one, and only its name", { timeout: 30_000 }, async () => {
    const s: DeviceStore = await store(), { paper } = await run([ticket, () => Response.json(read)]); vi.useRealTimers(); vi.unstubAllGlobals(); expect(paper).toEqual(read); const before = JSON.stringify([s.profile(), s.all(), s.week(), s.facts()]);
    const drafts = (paper as PaperRead).medicines.map(medicineOf); expect(JSON.stringify([s.profile(), s.all(), s.week(), s.facts()])).toBe(before); expect(s.profile().medicines).toEqual([]);
    await s.saveProfile(yes(drafts[0])(s.profile())); expect(s.profile().medicines).toEqual([{ id: drafts[0].id, name: "Telma", ingredient: "", strength: null, times: [], food: "any", active: true }]); expect(s.profile().setup).toEqual({ screen: [null, null, null, null, null, null, true, null] }); expect(s.all()).toEqual([]);
    await s.saveProfile(fillIn(drafts[0].id, { strength: "40 mg", times: ["08:30"] })(s.profile())); expect(s.profile().medicines).toMatchObject([{ name: "Telma", strength: "40 mg", times: ["08:30"] }]); await s.close();
  });
  it("a draft holds no number from the paper, however much the paper says", () => { const m = medicineOf({ ...telma, words: "Tab. Telma 40 mg 1-0-1 before food 8:00 am" }); expect(m).toMatchObject({ strength: null, times: [], food: "any" }); expect(JSON.stringify({ ...m, id: "" })).not.toMatch(/\d/); });
  it("a yes can be taken back, and the question about medicines is then as open as it was", () => {
    const m = medicineOf(telma), one: Profile = { ...NOBODY, ...yes(m)(NOBODY) }; expect(isOpen(NOBODY)).toBe(true); expect(isOpen(one)).toBe(false); expect(isOpen({ ...one, ...back(m.id, true)(one) })).toBe(true); expect({ ...one, ...back(m.id, true)(one) }.medicines).toEqual([]);
    expect(isOpen({ ...one, ...back(m.id, false)(one) })).toBe(false);
  });
  it("the same medicine is never on the list twice", () => { const one: Profile = { ...NOBODY, ...yes(medicineOf(telma))(NOBODY) }; expect(onList(one, " telma ")).toBe(true); expect(yes(medicineOf(telma))(one)).toEqual({}); });
  it("what the paper says is in it goes when the name is changed", () => {
    const m = medicineOf({ ...odd, name: "टेल्मा", ingredient: "telma" }), one: Profile = { ...NOBODY, ...yes(m)(NOBODY) }; expect(fillIn(m.id, { strength: "40" })(one).medicines).toMatchObject([{ ingredient: "telma" }]); expect(fillIn(m.id, { name: "टेल्मा " })(one).medicines).toMatchObject([{ ingredient: "telma" }]); expect(fillIn(m.id, { name: "Pan" })(one).medicines).toMatchObject([{ name: "Pan", ingredient: "" }]);
  });
  it("meal times wait for their own yes, and go back to what they were", () => {
    const had = { breakfast: "07:00", lunch: "12:00", dinner: "19:00" }, now: Profile = { ...NOBODY, setup: { goal: "move", meal_times: had } }, after = { ...now, ...yesMeals(read.meals!)(now) }; expect(after.setup).toEqual({ goal: "move", meal_times: read.meals });
    expect(backMeals(had)(after).setup).toEqual(now.setup); expect(backMeals(undefined)(after).setup).toEqual({ goal: "move" });
  });
});

// Drawing and looking at whole pages takes seconds when the machine is busy.
describe("a photo of a paper", { timeout: 30_000 }, () => {
  it("is made smaller, sent once, and asked about until it is read", async () => {
    const { paper, sent, drawn } = await run([ticket, reading, reading, () => Response.json(read)], { times: 10 }); expect(paper).toEqual(read); expect(drawn).toEqual([[0, 0, 2000, 1500]]);
    expect(sent.mock.calls.map(([url]) => url)).toEqual(["/api/paper", "/api/paper/read", "/api/paper/read", "/api/paper/read"]); expect(await ((sent.mock.calls[0][1].body as FormData).get("photo") as Blob).text()).toBe("small"); expect(sent.mock.calls[1][1].body).toBe('{"paper":"a-ticket-that-is-long-enough"}');
  });
  it("is not sent at all when it is blurred, empty, or there is no signal", async () => {
    for (const [o, is] of [[{ photo: page(40) }, "blurred"], [{ photo: { data: new Uint8ClampedArray(400 * 300 * 4).fill(240), wide: 400, tall: 300 } }, "unread"], [{ online: false }, "offline"]] as const) { const { paper, sent } = await run([ticket], o); expect(paper).toEqual({ is }); expect(sent).not.toHaveBeenCalled(); }
  });
  it("says plainly what went wrong", async () => {
    const down = () => Response.json({ error: "x" }, { status: 503 }), rests = () => Response.json({ error: "x", resting: "day" }, { status: 503 }), not = () => Response.json({ error: "x" }, { status: 403 });
    expect((await run([rests])).paper).toEqual({ is: "resting" }); expect((await run([down])).paper).toEqual({ is: "lost" }); expect((await run([ticket, rests])).paper).toEqual({ is: "resting" }); expect((await run([ticket, not])).paper).toEqual({ is: "lost" }); expect((await run([ticket, () => Response.json({ is: "other" })])).paper).toEqual({ is: "other" });
    expect((await run([ticket, down, down, () => Response.json(read)])).paper).toEqual(read); const lost = await run([ticket, down]); expect(lost.paper).toEqual({ is: "lost" }); expect(lost.sent).toHaveBeenCalledTimes(4);
    const long = await run([ticket, reading]); expect(long.paper).toEqual({ is: "lost" }); expect(long.sent.mock.calls.length).toBeLessThan(40);
  });
  it("is let go of when they stop it", async () => {
    vi.useFakeTimers(); const { sent } = browser([ticket, reading]), stop = new AbortController(), going = readPaper(new Blob(["x"]), stop.signal); await vi.advanceTimersByTimeAsync(4_000); const n = sent.mock.calls.length; stop.abort(); await vi.advanceTimersByTimeAsync(20_000); expect(await going).toEqual({ is: "lost" }); expect(sent.mock.calls.length).toBe(n);
  });
  it("the softer the writing, the higher the number", () => {
    const at = (n: number) => { const p = page(n); return softness(p.data, p.wide, p.tall)!; }; expect(at(0)).toBeLessThan(5); expect(at(4)).toBeGreaterThan(at(0)); expect(at(40)).toBeGreaterThan(6); expect(softness(new Uint8Array(200 * 200 * 4), 200, 200)).toBeNull();
  });
});
