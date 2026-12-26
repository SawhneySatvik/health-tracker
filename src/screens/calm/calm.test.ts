import { readFileSync, readdirSync } from "node:fs";
import { readCard } from "@taal/cards";
import { NOBODY, type Entry, type Profile } from "@taal/store";
import { describe, expect, it } from "vitest";
import { lineOf } from "@/coach/lines";
import { afterDanger } from "@/device/danger";
import type { Held } from "@/device/person";
import { breathAt, breathing, cued, CUES, cueAt, darkAt, DONE, doneOf, LINES, mayLie, minutesOf, postureCard, spentOf } from "./calm";

const read = (dir: string) => readdirSync(dir).filter((f) => /^[a-z0-9_]+\.yaml$/.test(f)).map((f) => readCard(readFileSync(`${dir}/${f}`, "utf8"), f.slice(0, -5)));
const cards = [...read("content/moves"), ...read("content/breaths")], now = new Date("2026-12-26T16:30:00Z"), seconds = Array.from({ length: DONE + 60 }, (_, i) => i);
const WELL = [false, false, false, false, false, false, false, true];
const held = (p: Partial<Profile> = {}, screen: (boolean | null)[] | null = WELL, entries: Entry[] = []): Held => ({ profile: { ...NOBODY, ready_at: "2026-12-20T06:00:00Z", ...p, setup: { ...NOBODY.setup, ...(screen && { screen }) } } as Profile, entries, now, zone: "Asia/Kolkata", cards });
const has = (kind: "condition" | "pregnancy" | "injury", what: string) => ({ concerns: [{ id: "c", kind, what, state: "now" }] }) as Partial<Profile>;

describe("the ten minutes or less", () => {
  it("get darker and never lighter, begin in the light and end in the dark", () => {
    expect(DONE).toBeLessThanOrEqual(600); expect(darkAt(0)).toBe(0); expect(darkAt(DONE)).toBe(1); expect(darkAt(DONE + 999)).toBe(1);
    for (const s of seconds.slice(1)) expect(darkAt(s)).toBeGreaterThanOrEqual(darkAt(s - 1));
    // while someone is still settling in, they can see what to do. No step is big enough to be a flash
    expect(darkAt(45)).toBe(0); for (const s of seconds.slice(1)) expect(darkAt(s) - darkAt(s - 1)).toBeLessThan(0.02);
  });
  it("say each line once, in order, with room between them, and are silent for the last two minutes", () => {
    const said = seconds.flatMap((s) => (s ? cueAt(s - 1, s) ?? [] : cueAt(-1, 0) ?? []));
    expect(said).toEqual(CUES.map((c) => c.line)); CUES.slice(1).forEach((c, i) => expect(c.at - CUES[i].at).toBeGreaterThanOrEqual(6)); expect(DONE - CUES.at(-1)!.at).toBeGreaterThanOrEqual(120);
  });
  it("don't read out what was missed while the phone slept", () => { expect(cueAt(3, 200)).toBeNull(); expect(cueAt(CUES[2].at - 0.1, CUES[2].at + 0.2)).toBe(CUES[2].line); });
  it("lead the breath for a minute or so, and then leave it alone", () => { const led = seconds.filter(breathing); expect(led.length).toBeGreaterThanOrEqual(50); expect(led.length).toBeLessThanOrEqual(90); expect(led.some((s) => CUES.some((c) => Math.abs(c.at - s) < 3))).toBe(false); expect(breathAt(0)).toBe("in"); expect(breathAt(3.9)).toBe("in"); expect(breathAt(4.1)).toBe("out"); expect(breathAt(10.1)).toBe("in"); });
});

describe("the led breaths", () => {
  // the body breathes on its own clock, so the leading may start anywhere in a breath
  it.each([0, 1.3, 3.9, 4.2, 7.7, 9.9])("are whole: they begin with an in, and the last out is finished before the coach speaks again (%s s off)", (off) => {
    let shown: "in" | "out" | null = null, body: "in" | "out" | null = null; const turns: [number, string | null][] = [];
    for (let i = 0; i < 1300; i++) { const s = i / 10, at = breathAt(s + off), next = cued(s, shown, body, at); body = at; if (next !== shown) turns.push([s, next]); shown = next; }
    expect(turns[0][1]).toBe("in"); expect(turns.at(-1)![1]).toBeNull(); expect(turns.at(-2)![1]).toBe("out"); expect(turns.at(-1)![0]).toBeLessThan(CUES.find((c) => c.line === "alone")!.at);
    turns.slice(1).forEach(([s], i) => expect(s - turns[i][0]).toBeCloseTo(turns[i][1] === "in" ? 4 : 6, 0)); expect(turns.length).toBeGreaterThanOrEqual(9);
  });
});

describe("the lines", () => {
  it("are few, short, whole, and cost less than one credit to record", () => {
    const all = (["en", "hi"] as const).map((l) => Object.values(LINES).map((k) => lineOf(k, l)));
    for (const list of all) { expect(list.length).toBeLessThanOrEqual(12); for (const w of list) { expect(w).not.toMatch(/[{}\u2013\u2014]/); expect(w.length).toBeLessThanOrEqual(60); } }
    expect(all.flat().join("").length * 0.002).toBeLessThan(0.8);
  });
});

describe("lying down, or sitting", () => {
  it("lets someone who is well lie down", () => expect(mayLie(held())).toBe(true));
  it("sits everyone who shouldn't lie flat or hold their breath, everyone we know too little about, and everyone after a danger sign", () => {
    for (const p of [has("pregnancy", "pregnant"), has("condition", "just_gave_birth"), has("condition", "heart"), has("condition", "high_blood_pressure"), has("condition", "eye_pressure"), has("condition", "recent_operation")]) expect(mayLie(held(p)), JSON.stringify(p)).toBe(false);
    for (const n of [0, 1, 2, 3]) { const s: (boolean | null)[] = [...WELL]; s[n] = null; expect(mayLie(held({}, s)), `open ${n}`).toBe(false); }
    for (const n of [0, 2, 3]) { const s: (boolean | null)[] = [...WELL]; s[n] = true; expect(mayLie(held({}, s)), `yes ${n}`).toBe(false); }
    expect(mayLie(held({}, null))).toBe(false); expect(mayLie(held({ ready_at: null }))).toBe(false); expect(mayLie(null)).toBe(false);
    for (const sign of ["emergency", "dizzy"] as const) { const h = held(); expect(mayLie({ ...h, profile: { ...h.profile, ...afterDanger(h.profile, sign, now, h.zone) } }), sign).toBe(false); }
  });
  it("sits someone whose heart, or sugar illness without a name, was only a yes", () => { const s: (boolean | null)[] = [...WELL]; s[1] = true; expect(mayLie(held({}, s))).toBe(false); expect(mayLie(held(has("condition", "type_2_diabetes"), s))).toBe(true); });
  it.each(["lie", "sit"] as const)("breathes in for four and out for six, never holds, and lights no muscle: %s", (how) => {
    const c = postureCard(cards, how)!; expect(c.moments.map((m) => [m.breath, m.seconds])).toEqual([["in", 4], ["out", 6]]); expect(c.moments.flatMap((m) => m.muscles.main)).toEqual([]);
    expect(postureCard(cards, how)).toBe(c);
  });
  it("shows nothing when the cards aren't there", () => expect(postureCard([], "lie")).toBeUndefined());
});

describe("what is kept", () => {
  const item = (id: string, what: string, more = {}) => ({ id, day: "2026-12-26", slot: "21:30", kind: "breath", what, why: [], state: "to_do", entry_id: null, ...more }) as never;
  const zone = "Asia/Kolkata", late = Date.parse("2026-12-26T23:56:00+05:30"), belly = item("a", "belly_breath 1x120s"), next = item("b", "belly_breath 1x120s", { day: "2026-12-27" });
  it("is only how long it was, and nothing under a minute", () => { expect(minutesOf(40)).toBeNull(); expect(minutesOf(60)).toBe(1); expect(minutesOf(200)).toBe(3); expect(minutesOf(99_999)).toBe(DONE / 60); expect(doneOf(late, 40, [belly], zone)).toBeNull(); });
  it("belongs to the evening it began in, also when it ends after midnight", () => {
    expect(doneOf(late, 480, [next, belly], zone)).toEqual({ log: { kind: "breath", data: { which: "belly_breath", minutes: 8 }, source: "tap", sure: "said", happened_at: "2026-12-26T18:26:00.000Z" }, item: "a" });
    expect(doneOf(late, 480, [next], zone)!.item).toBeNull();
  });
  it("doesn't count the night when the phone was locked in the middle", () => {
    let spent = 0; for (let s = 1; s <= 180; s++) spent = spentOf(spent, s - 1, s);
    expect(spent).toBe(180); expect(spentOf(spent, 180, 28_800)).toBe(180);
    // a page that isn't in front may look at the clock only once a minute
    expect(spentOf(spent, 180, 241)).toBe(241); expect(spentOf(spent, 180, 170)).toBe(180);
  });
  it("ticks that day's belly breath and nothing else", () => {
    expect(doneOf(late, 480, [item("a", "anulom_vilom 1x90s"), next], zone)!.item).toBeNull(); expect(doneOf(late, 480, [item("a", "belly_breath 1x120s", { state: "done" }), item("c", "belly_breath 1x120s")], zone)!.item).toBe("c");
  });
});
