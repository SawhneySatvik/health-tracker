import { describe, expect, it, vi } from "vitest";
import { LONGEST_TALK, PIECE, type HearBack } from "@/catchup-turn";
import { answers, Cutter, FRAME, Pieces, RATE, emptyDays, type Heard } from "./catchup";

const SEC = RATE / FRAME;
/** Sound as [seconds, spoken or not]. Every sample holds its own second, so that we can see what was kept. */
function run(plan: [number, boolean][], loud: (at: number) => number = () => 0.5) {
  const out: Float32Array[] = [], c = new Cutter((s) => out.push(s)); let n = 0;
  for (const [seconds, talks] of plan) for (let i = 0; i < Math.round(seconds * SEC); i++, n++) { const at = n / SEC; c.push(new Float32Array(FRAME).fill(talks ? loud(at) : 0.001), talks ? 0.95 : 0.02); }
  c.end(); return out.map((s) => s.length / RATE);
}
const total = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe("cutting a long recording", () => {
  it("cuts in a pause once there is enough, and never sends more than one call may hold", () => {
    const cut = run([[9, true], [0.8, false], [9, true], [0.8, false], [4, true]]); expect(cut).toHaveLength(3); expect(cut[0]).toBeGreaterThan(9); expect(cut[0]).toBeLessThan(10); expect(cut[2]).toBeCloseTo(4.6, 0);
    for (const s of run([[70, true]])) expect(s).toBeLessThanOrEqual(PIECE);
  });
  it("goes on through a short breath, and doesn't cut off a slow start", () => { expect(run([[3, true], [0.4, false], [3, true], [0.7, false], [2, true]])).toHaveLength(1); expect(run([[9, true], [0.4, false], [5, true]])).toHaveLength(1); });
  it("sends a short piece after a long pause, so that danger said first is checked soon", () => { expect(run([[4, true], [1.5, false], [4, true]])).toHaveLength(2); });
  it("cuts at the quietest moment when nobody pauses, and loses nothing", () => {
    const quiet = 25, cut = run([[60, true]], (at) => (Math.abs(at - quiet) < 0.2 ? 0.05 : 0.5)); expect(cut[0]).toBeCloseTo(quiet, 0); expect(total(cut)).toBeCloseTo(60, 0);
  });
  it("leaves silence out, before, between and after", () => {
    expect(run([[20, false]])).toEqual([]); const [a, ...more] = run([[10, false], [3, true], [10, false]]); expect(more).toEqual([]); expect(a).toBeLessThan(4); expect(a).toBeGreaterThan(3);
    // A click is not a word.
    expect(run([[1, false], [0.05, true], [3, false]])).toEqual([]);
  });
  it("stops at two minutes", () => { const cut = run([[200, true]]); expect(total(cut)).toBeLessThanOrEqual(LONGEST_TALK); expect(total(cut)).toBeGreaterThan(LONGEST_TALK - 1); });
});

const piece = new Float32Array(RATE), heard = (words: string): HearBack => ({ is: "heard", words });
const settled = async (p: Pieces) => { await p.done(); return p.shown; };
describe("the pieces on their way", () => {
  it("are written down one after another, each knowing what was said just before it", async () => {
    const before: string[] = [], words = ["On Friday I", "walked."], p = new Pieces(async (_, b) => { before.push(b); return heard(words[before.length - 1]); }, () => {}); p.add(piece); p.add(piece);
    expect(await settled(p)).toMatchObject({ words: "On Friday I walked.", waiting: 0, failed: 0, stopped: null }); expect(before).toEqual(["", "On Friday I"]);
  });
  it("stop at danger: the piece after it is never sent, and no word stays", async () => {
    const send = vi.fn(async (): Promise<Heard> => (send.mock.calls.length === 1 ? heard("I walked.") : { is: "danger", sign: "emergency" })), told = vi.fn(), p = new Pieces(send, told); p.add(piece); p.add(piece); p.add(piece);
    expect(await settled(p)).toMatchObject({ stopped: { is: "danger", sign: "emergency" }, words: "" }); expect(send).toHaveBeenCalledTimes(2); p.add(piece); await p.done(); expect(send).toHaveBeenCalledTimes(2); expect(told).toHaveBeenCalled();
  });
  it("keep the sound of one that didn't get through, in its place, and send only that one again", async () => {
    let down = true; const send = vi.fn(async (s: Float32Array): Promise<Heard> => (s[0] === 1 && down ? { is: "lost" } : heard(`${s[0]}.`))), p = new Pieces(send, () => {}); for (const n of [0, 1, 2]) p.add(new Float32Array(10).fill(n));
    expect(await settled(p)).toMatchObject({ words: "0. 2.", failed: 1 }); down = false; p.again(); expect(await settled(p)).toMatchObject({ words: "0. 1. 2.", failed: 0 }); expect(send).toHaveBeenCalledTimes(4);
  });
  it("treat a piece whose danger check failed like one that didn't arrive", async () => { const p = new Pieces(async () => ({ is: "held" }), () => {}); p.add(piece); expect(await settled(p)).toMatchObject({ words: "", failed: 1 }); });
  it("stop asking when talking rests", async () => { const send = vi.fn(async (): Promise<Heard> => ({ is: "resting" })), p = new Pieces(send, () => {}); p.add(piece); p.add(piece); expect(await settled(p)).toMatchObject({ stopped: { is: "resting" } }); expect(send).toHaveBeenCalledTimes(1); });
  it("say nothing more once the person has left", async () => { let go!: (h: Heard) => void; const told = vi.fn(), p = new Pieces(() => new Promise((ok) => { go = ok; }), told); p.add(piece); told.mockClear(); p.close(); go({ is: "danger", sign: "emergency" }); await p.done(); expect(told).not.toHaveBeenCalled(); });
});

describe("days with nothing in them", () => {
  const e = (day: string, more = {}) => ({ day, kind: "meal", gone: null, ...more }) as never;
  it("are the last seven, since setup, and not today", () => {
    expect(emptyDays([e("2026-12-24"), e("2026-12-26", { gone: "2026-12-26T10:00:00Z" })], "2026-12-23", "2026-12-27")).toEqual(["2026-12-23", "2026-12-25", "2026-12-26"]);
    expect(emptyDays([], "2026-11-01", "2026-12-27")).toHaveLength(7); expect(emptyDays([], "2026-12-27", "2026-12-27")).toEqual([]);
    // Words still to be read don't fill a day.
    expect(emptyDays([e("2026-12-26", { kind: "unread" })], "2026-12-26", "2026-12-27")).toEqual(["2026-12-26"]);
  });
});
describe("a question with a number missing", () => {
  const at = "2026-12-25T07:30:00.000Z";
  it("is answered with a tap, and becomes a line", () => {
    expect(answers({ about: "minutes", words: "How long?", piece: "walked", rest: { kind: "workout", name: "walk", happened_at: at } }).find((a) => a.n === 30)!.lines).toEqual([{ kind: "workout", data: { name: "walk", minutes: 30, sets: 0 }, happened_at: at, time: "part", sure: "said", piece: "walked" }]);
    expect(answers({ about: "sleep", words: "How many hours?", piece: "slept badly", rest: { kind: "sleep", happened_at: at } }).find((a) => a.n === 5)!.lines).toMatchObject([{ kind: "sleep", data: { hours: 5 } }]);
    expect(answers({ about: "sugar", words: "When?", piece: "110", choices: [{ words: "Fasting", lines: [] }] })).toEqual([{ words: "Fasting", lines: [] }]); expect(answers({ about: "medicine_new", words: "Which one?", piece: "a tablet" })).toEqual([]);
  });
});
