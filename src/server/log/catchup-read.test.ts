import type { Sign } from "@taal/rules";
import { RouterError } from "@taal/sarvam-router";
import { dayOf } from "@taal/store";
import { describe, expect, it, vi } from "vitest";
import { hear, readDays, windows, type Ears, type Eyes } from "./catchup-read.ts";
import type { Thing } from "./shape.ts";

const NOW = new Date("2026-12-27T10:00:00+05:30"), zone = "Asia/Kolkata", me = { visitor: "v" }, sound = { bytes: new Uint8Array(100), mime: "audio/wav", seconds: 20 };
const who = { language: "en" as const, medicines: [], lowers_sugar: false }, resting = () => Promise.reject(Object.assign(new RouterError("cap_reached", "over"), { info: { limit: "day" } }));
const ears = (heard: string, text = heard, danger: (w: string) => Promise<Sign | null> = async () => null): Ears => ({ hear: async () => ({ heard, text }), danger: vi.fn(danger) });
/** Marks what a sentence is about, the way the model does: only with words that are in it. */
const mark = (words: string): Thing[] => {
  const out: Thing[] = [], one = (kind: Thing["kind"], what: RegExp, amount: RegExp | null) => { const w = what.exec(words); if (w) out.push({ kind, what: w[0], amount: (amount && amount.exec(words)?.[0]) ?? "", time: "", how: "done" }); };
  one("workout", /walked/, /(thirty|30) minutes/); one("sleep", /slept/, /five hours/); one("meal", /rotis/, /two/); one("meal", /idlis/, /two/); return out;
};
const eyes = (danger: Eyes["danger"] = async () => null, marks: (w: string) => Thing[] | null = mark): Eyes => ({ danger: vi.fn(danger), mark: async (a) => marks(a.words) });
const ask = (words: string, more = {}) => ({ ...who, words, now: NOW, zone, ...more });
const TOLD = "On Friday I walked for thirty minutes. Yesterday I slept for five hours, and for dinner I ate two rotis. Today I had two idlis for breakfast.";

describe("one piece of sound", () => {
  it("gives the words back only after both danger checks", async () => {
    const e = ears("um on friday i walked", "On Friday I walked."); expect(await hear(sound, { ...who, before: "" }, me, undefined, e)).toEqual({ is: "heard", words: "On Friday I walked." });
    // Checked as it was said, and as it was tidied up.
    expect(vi.mocked(e.danger).mock.calls.map((c) => c[0])).toEqual(["um on friday i walked", "On Friday I walked."]);
  });
  it("gives only the danger when there is one, in our words or in the model's judgement", async () => {
    for (const e of [ears("I have chest pain"), ears("um", "um", async () => "emergency")]) expect(await hear(sound, { ...who, before: "" }, me, undefined, e)).toEqual({ is: "danger", sign: "emergency" });
    // Tidying up may drop it. What was really said counts.
    expect(await hear(sound, { ...who, before: "" }, me, undefined, ears("i have chest pain and i walked", "I walked."))).toMatchObject({ is: "danger" });
  });
  it("finds a sentence that was cut between two pieces", async () => { expect(await hear(sound, { ...who, before: "and since this morning I have chest" }, me, undefined, ears("pain, and I had two idlis"))).toMatchObject({ is: "danger", sign: "emergency" }); });
  it("gives nothing when the check couldn't be made, and says when it rests", async () => {
    expect(await hear(sound, { ...who, before: "" }, me, undefined, ears("I walked", "I walked", () => Promise.reject(new Error("down"))))).toEqual({ is: "held" }); expect(await hear(sound, { ...who, before: "" }, me, undefined, ears("I walked", "I walked", resting))).toEqual({ is: "resting" });
    expect(await hear(sound, { ...who, before: "" }, me, undefined, { ...ears(""), hear: resting })).toEqual({ is: "resting" }); await expect(hear(sound, { ...who, before: "" }, me, undefined, { ...ears(""), hear: () => Promise.reject(new Error("down")) })).rejects.toThrow("down");
  });
  it("asks nobody about silence", async () => { const e = ears(" "); expect(await hear(sound, { ...who, before: "x" }, me, undefined, e)).toEqual({ is: "heard", words: "" }); expect(e.danger).not.toHaveBeenCalled(); });
});

describe("the days that were told", () => {
  it("puts each thing on its day", async () => {
    const r = await readDays(ask(TOLD), me, undefined, eyes()); if (r.is !== "days") throw new Error(r.is);
    expect(r.days.map((d) => [d.day, d.lines.map((l) => [l.kind, dayOf(l.happened_at, zone)])])).toEqual([
      ["2026-12-25", [["workout", "2026-12-25"]]],
      // As everywhere in Taal, a night is written on the morning it ended.
      ["2026-12-26", [["sleep", "2026-12-27"], ["meal", "2026-12-26"]]], ["2026-12-27", [["meal", "2026-12-27"]]],
    ]); expect(r.unclear).toEqual([]);
  });
  it("asks for what is missing, day by day", async () => {
    const r = await readDays(ask("On Friday I walked, yesterday I slept badly, today I ate two rotis"), me, undefined, eyes()); if (r.is !== "days") throw new Error(r.is);
    expect(r.days.map((d) => [d.day.slice(8), d.ask?.about ?? null, d.lines.length])).toEqual([["25", "minutes", 0], ["26", "sleep", 0], ["27", null, 1]]); expect(dayOf(r.days[0].ask!.rest!.happened_at, zone)).toBe("2026-12-25");
  });
  it("never lets a line land on a day it wasn't told about", async () => {
    // "Dal and two rotis" has no day of its own, and would be read as eaten now.
    const r = await readDays(ask("On Wednesday for lunch I had rice. rice and two rotis"), me, undefined, eyes()); if (r.is !== "days") throw new Error(r.is);
    expect(r.days[0].lines.length).toBeGreaterThan(0); for (const l of r.days[0].lines) expect(dayOf(l.happened_at, zone)).toBe("2026-12-23");
  });
  it("reads words again for the day the person chose", async () => {
    const r = await readDays(ask("I walked for thirty minutes", { day: "2026-12-22" }), me, undefined, eyes()); if (r.is !== "days") throw new Error(r.is); expect(r.unclear).toEqual([]); expect(r.days).toHaveLength(1); expect(dayOf(r.days[0].lines[0].happened_at, zone)).toBe("2026-12-22");
    const old = await readDays(ask("I walked for thirty minutes", { day: "2026-11-22" }), me, undefined, eyes()), coming = await readDays(ask("I walked", { day: "2026-12-28" }), me, undefined, eyes()); for (const x of [old, coming]) expect(x).toMatchObject({ days: [], unclear: [{ why: "too_old", maybe: [] }] });
  });
  it("stops at danger, wherever it stands, and says nothing else", async () => {
    // With a day, without one, and one that only the model sees.
    for (const w of [TOLD.replace("Today", "Yesterday I had chest pain. Today"), `I have chest pain. ${TOLD}`]) expect(await readDays(ask(w), me, undefined, eyes())).toEqual({ is: "danger", sign: "emergency" });
    expect(await readDays(ask(`Something odd. ${TOLD}`), me, undefined, eyes(async (w) => (w.includes("odd") ? "emergency" : null)))).toEqual({ is: "danger", sign: "emergency" });
  });
  it("asks the second call about parts that hold every word, once, and not again for the whole or a day", async () => {
    const long = Array.from({ length: 7 }, (_, d) => ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][d]).map((d, i) => `On ${d} I walked for thirty minutes, word${i}a. Then I ate two rotis, word${i}b. After that I slept for five hours, word${i}c.`).join(" ");
    for (const words of [TOLD, long, Array.from({ length: 300 }, (_, i) => `w${i}`).join(" ")]) {
      const e = eyes(); await readDays(ask(words), me, undefined, e).catch(() => {}); const calls = vi.mocked(e.danger).mock.calls, twice = calls.filter((c) => c[1].both !== false).map((c) => c[0]);
      expect(twice).toEqual(windows(words)); expect(calls.map((c) => c[0])).toContain(words); let at = 0;
      // Walking through the words from the start, each one is in a part, in its place.
      for (const part of twice) { const from = words.indexOf(part.slice(0, 40), Math.max(0, at - 320)); expect(from, part.slice(0, 40)).toBeGreaterThanOrEqual(0); expect(words.slice(at, Math.max(at, from)).trim()).toBe(""); expect(words.slice(from, from + part.length)).toBe(part); at = Math.max(at, from + part.length); } expect(words.slice(at).trim()).toBe("");
    }
  });
  it("gives nothing when any one check of a long story fails: the whole, a part or a day", async () => {
    const long = Array.from({ length: 6 }, () => TOLD).join(" "), n = windows(long).length; expect(n).toBeGreaterThan(1);
    for (let bad = 0; bad <= n; bad++) { let k = 0; expect(await readDays(ask(long), me, undefined, eyes(async () => { if (k++ === bad) throw new Error("down"); return null; })), `${bad}`).toEqual({ is: "held" }); }
    expect(await readDays(ask(long), me, undefined, eyes(async () => null))).not.toEqual({ is: "held" });
    expect(await readDays(ask(TOLD), me, undefined, eyes(async (w) => { if (w !== TOLD && !w.includes("Friday")) throw new Error("down"); return null; }))).toEqual({ is: "held" });
  });
  it("gives nothing when the check couldn't be made", async () => { expect(await readDays(ask(TOLD), me, undefined, eyes(() => Promise.reject(new Error("down"))))).toEqual({ is: "held" }); expect(await readDays(ask(TOLD), me, undefined, eyes(resting))).toEqual({ is: "resting" }); });
  it("reads a sentence again by itself when nothing came of it, and shows it when nothing comes then either", async () => {
    // Really happened: one whole day came back empty because it began with something that was not done.
    const FRIDAY = "On Friday I did not go for a walk at all. I slept for five hours. I ate two rotis.", r = await readDays(ask(FRIDAY), me, undefined, eyes(undefined, (w) => (w.includes("did not") ? [] : mark(w)))); if (r.is !== "days") throw new Error(r.is);
    expect(r.days[0].lines.map((l) => l.kind)).toEqual(["sleep", "meal"]); expect(r.days[0].left).toEqual([]);
    const never = await readDays(ask(FRIDAY), me, undefined, eyes(undefined, (w) => mark(w).filter((t) => t.kind !== "sleep"))); if (never.is !== "days") throw new Error(never.is); expect(never.days[0].lines.map((l) => l.kind)).toEqual(["meal"]); expect(never.days[0].left).toEqual(["I slept for five hours"]);
  });
  it("doesn't ask about the day of something that holds nothing to write down", async () => {
    const r = await readDays(ask("So, I missed a few days. On Friday I walked for thirty minutes. The other day I ate two rotis."), me, undefined, eyes()); if (r.is !== "days") throw new Error(r.is);
    expect(r.unclear.map((u) => u.words)).toEqual(["The other day I ate two rotis"]); expect(r.unread).toEqual(["I missed a few days"]); expect(r.days).toHaveLength(1);
  });
  it("asks for a tap on every medicine and reading, as home does", async () => {
    const r = await readDays(ask("On Friday my weight was 71 kilos"), me, undefined, eyes(undefined, () => [{ kind: "weight", what: "weight", amount: "71 kilos", time: "", how: "done" }])); if (r.is !== "days") throw new Error(r.is); expect(r.days[0].lines).toMatchObject([{ kind: "weight", sure: "guess" }]);
  });
  it("shows the words of a day that couldn't be read, so that no day is quietly missing", async () => {
    const r = await readDays(ask(TOLD), me, undefined, eyes(undefined, (w) => (w.includes("idlis") ? null : mark(w)))); if (r.is !== "days") throw new Error(r.is);
    expect(r.days.map((d) => d.lines.length)).toEqual([1, 2, 0]); expect(r.days[2].left).toEqual(["Today I had two idlis for breakfast"]); await expect(readDays(ask(TOLD), me, undefined, eyes(undefined, () => null))).rejects.toThrow();
  });
});
describe("long words for the danger check", () => {
  it("are read in parts that overlap by a sentence, and none is left out", () => {
    const all = Array.from({ length: 60 }, (_, i) => `Sentence number ${i} is here.`), w = windows(all.join(" ")); expect(w.length).toBeGreaterThan(2);
    for (const s of all) expect(w.some((x) => x.includes(s)), s).toBe(true); for (let i = 1; i < all.length; i++) expect(w.some((x) => x.includes(`${all[i - 1]} ${all[i]}`)), `${i}`).toBe(true); for (const x of w) expect(x.length).toBeLessThanOrEqual(700); expect(windows("x ".repeat(900)).join("").length).toBeGreaterThanOrEqual(1799);
  });
});
