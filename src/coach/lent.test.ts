import { readFileSync } from "node:fs";
import { readCard, readWords, speak, type Card } from "@taal/cards";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LENT_LINES } from "@/lend-turn";
import type { EarEvents } from "@/voice/ears";
import { Player, type Tick } from "@/voice/player";
import type { Part } from "./parts";
import { LENT, Session, type Body, type Home, type Needs, type Voice } from "./session";

const file = (n: string) => readFileSync(`content/${n.includes("breath") ? "breaths" : "moves"}/${n}.yaml`, "utf8"), en = (id: string) => readCard(file(id), id), hi = (id: string) => speak(en(id), "hi", readWords(file(`${id}.hi`), en(id), id));
const cards = { en: { squat: en("squat"), belly_breath: en("belly_breath"), plank: en("plank") }, hi: { squat: hi("squat") } };
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

/** Its sounds, by name. The names stand in for the words, so that they can be told from the coach's. */
const home = (seconds = 0.7, more: Partial<Home> = {}): Home => ({ speaker: "Sunita", language: "en", sound: (what) => ({ url: `${LENT}${what}`, words: `<${what}>`, seconds: what === "whose" ? 3 : seconds }), ...more });
interface Heard { words: string; from: number; to: number }
/** A lesson in a made-up world where every sound has a length, and what was heard when is written down. */
function lesson(o: Partial<Needs> & { from?: Home | null; parts?: Part[] | string; url?: (w: string) => string | null } = {}) {
  const ticks = new Set<(t: Tick) => void>(), heard: Heard[] = []; let player: Player | null = null, ears!: EarEvents;
  const body: Body = { get player() { return player; }, play(card: Card, p) { player = new Player({ card, reps: p.reps, sets: p.sets ?? 1, rest: p.rest ?? 30, hold: p.hold }, (t) => ticks.forEach((f) => f(t))); }, obey: (x) => player!.obey(x), now: () => player!.now(), onTick: (f) => { ticks.add(f); return () => void ticks.delete(f); } };
  const long = (url: string, words: string) => (url.startsWith(LENT) ? (o.from?.sound(url.slice(LENT.length) as "hello")?.seconds ?? 0.7) : words.length > 12 ? 1 : 0.3) * 1000;
  const voice = (done: () => void): Voice => {
    let until = 0, timer: ReturnType<typeof setTimeout> | undefined;
    const cut = (h: Heard) => { h.to = Math.min(h.to, Date.now()); };
    return {
      open() {}, close() {}, add() {}, duck: vi.fn(), louder: vi.fn(), saying: "", level: 0, get busy() { return until > Date.now(); }, get ahead() { return Math.max(0, until - Date.now()) / 1000; },
      async line(url, words = "") { const from = Math.max(until, Date.now()); until = from + long(url, words); heard.push({ words, from, to: until }); clearTimeout(timer); timer = setTimeout(done, until - Date.now()); return true; },
      stop() { heard.forEach(cut); until = 0; clearTimeout(timer); },
      hush(like) { heard.filter((h) => like === LENT && h.words.startsWith("<")).forEach(cut); until = Math.max(0, ...heard.map((h) => h.to)); clearTimeout(timer); if (until <= Date.now()) done(); else timer = setTimeout(done, until - Date.now()); },
    };
  };
  const given = { now: o.from === undefined ? home() : o.from };
  const s = new Session({ body, cards, voice, ears: (on) => { ears = on; return { open: async () => { on.state("on"); return true; }, listen: async () => true, mute() {}, unmute() {}, press() {}, release() {}, close() {} }; }, recorded: o.url ?? ((w) => `/lines/${w}`), reps: 3, gate: "go", language: "en", ask: async function* () { /* nobody asks */ }, home: () => given.now, ...o }, o.parts ?? "squat");
  const pass = async (seconds: number, until: () => boolean = () => false) => { for (let t = 0; t < seconds * 20 && !until(); t++) { player!.step(50); s.look(); await vi.advanceTimersByTimeAsync(50); } };
  const words = () => heard.map((h) => h.words), theirs = () => words().filter((w) => w.startsWith("<"));
  return { s, pass, heard, words, theirs, given, get ears() { return ears; }, get player() { return player!; }, begin() { s.begin(true); s.arrived(); }, whole: () => pass(400, () => s.shown.step === "done" && s.shown.state === "listening") };
}
const squats = (more: Partial<Part> = {}): Part[] => [{ move: "squat", reps: 3, sets: 2, rest: 20, talk: "full", ...more }];

describe("a voice from home in the lesson", () => {
  it("is heard at its few places, after the coach has said whose it is", async () => {
    const l = lesson({ parts: squats() }); l.begin(); await l.whole();
    expect(l.theirs()).toEqual(["<whose>", "<hello>", "<one_more>", "<last_one>", "<hello>", "<one_more>", "<last_one>", "<well_done>"]);
    const w = l.words(), before = (x: string, n = 0) => w[w.indexOf(x, n) - 1];
    expect(before("<whose>")).toMatch(/^Hi\. One move today/); expect(before("<hello>")).toMatch(/Now you/); expect(before("<hello>", w.indexOf("<last_one>"))).toMatch(/set/i); expect(w.at(-1)).toBe("<well_done>");
    expect(l.s.shown.home).toEqual({ speaker: "Sunita", on: true });
  });
  it("is never over the coach, and the coach is never over it", async () => {
    const l = lesson({ parts: squats() }); l.begin(); await l.whole();
    for (let i = 1; i < l.heard.length; i++) expect(l.heard[i].from, `${l.heard[i - 1].words} then ${l.heard[i].words}`).toBeGreaterThanOrEqual(l.heard[i - 1].to);
  });
  it("takes the place of the coach's same two calls, and no count is lost", async () => {
    const plain = lesson({ parts: squats(), from: null }), l = lesson({ parts: squats() }); for (const x of [plain, l]) { x.begin(); await x.whole(); }
    expect(l.words()).not.toContain("One more."); expect(l.words()).not.toContain("And that's the last one.");
    expect(l.words().filter((w) => !w.startsWith("<"))).toEqual(plain.words().filter((w) => w !== "One more." && w !== "And that's the last one."));
  });
  it("one that is too long for its moment is left to the coach", async () => {
    const l = lesson({ from: home(1.8) }); l.begin(); await l.whole(); expect(l.words()).toContain("One more."); expect(l.theirs()).toEqual(["<whose>", "<hello>", "<last_one>", "<well_done>"]);
  });
  it("nothing waits for it: without it, or when it comes late, the lesson is the same", async () => {
    const none = lesson({ from: null }); none.begin(); await none.whole(); expect(none.theirs()).toEqual([]); expect(none.words()).toContain("One more."); expect(none.s.shown.home).toBeNull();
    const late = lesson({ parts: squats(), from: null }); late.begin(); await late.pass(90, () => late.s.shown.step === "set"); late.given.now = home(); await late.whole();
    expect(late.theirs()).toEqual(["<whose>", "<hello>", "<one_more>", "<last_one>", "<well_done>"]); expect(late.words()).toContain("One more.");
  });
  it("one line that isn't here is skipped, and the coach says its own", async () => {
    const all = home(), l = lesson({ from: { ...all, sound: (x) => (x === "one_more" ? null : all.sound(x)) } }); l.begin(); await l.whole(); expect(l.theirs()).toEqual(["<whose>", "<hello>", "<last_one>", "<well_done>"]); expect(l.words()).toContain("One more.");
  });
  it("without the coach saying whose it is, it isn't heard at all", async () => {
    const all = home(), l = lesson({ from: { ...all, sound: (x) => (x === "whose" ? null : all.sound(x)) } }); l.begin(); await l.whole(); expect(l.theirs()).toEqual([]); expect(l.s.shown.home).toBeNull();
  });
  it("broken off, the coach says again whose it is", async () => {
    const l = lesson(); l.begin(); await l.pass(20, () => l.theirs().includes("<whose>")); await l.pass(1.5); l.s.type("wait"); await l.pass(1); l.s.type("carry on"); await l.whole();
    expect(l.theirs().slice(0, 3)).toEqual(["<whose>", "<whose>", "<hello>"]);
  });
  it("is in one language, and silent in another", async () => { const l = lesson({ from: home(0.7, { language: "hi" }) }); l.begin(); await l.whole(); expect(l.theirs()).toEqual([]); });
  it("cheers nobody into breathing calmly, and counts nothing down in a hold", async () => {
    const l = lesson({ parts: [{ move: "belly_breath", seconds: 40, sets: 1, rest: 10, talk: "full" }] }); l.begin(); await l.whole(); expect(l.theirs()).toEqual(["<whose>", "<well_done>"]);
    const p = lesson({ parts: [{ move: "plank", seconds: 20, sets: 1, rest: 10, talk: "full" }] }); p.begin(); await p.pass(200, () => p.s.shown.step === "felt"); expect(p.theirs()).toEqual(["<whose>", "<hello>", "<last_one>"]); expect(p.words()).toContain("Half way.");
  });
  it("is not heard by someone who may only watch", async () => { const l = lesson({ gate: "doctor" }); l.begin(); await l.pass(60); expect(l.theirs()).toEqual([]); });
  it("isn't taken for the person when the microphone hears it", async () => {
    let saying: string | undefined; const l = lesson({ ask: async function* (a) { saying = a.saying; } }); l.begin(); await l.pass(90, () => l.theirs().includes("<hello>")); l.ears.end(new Float32Array(1600)); await l.pass(0.2); expect(saying).toContain("<hello>");
  });
});

describe("it is silent", () => {
  const upTo = async (what: string, o: Parameters<typeof lesson>[0] = {}) => { const l = lesson({ parts: squats(), ...o }); l.begin(); await l.pass(200, () => l.theirs().includes(`<${what}>`)); return l; };
  const last = (l: ReturnType<typeof lesson>) => l.heard.findLast((h) => h.words.startsWith("<"))!;
  it.each(["whose", ...LENT_LINES.filter((x) => x !== "time_to_move")])("the moment there is danger, in the middle of %s, and for the rest of the lesson", async (what) => {
    const l = await upTo(what), at = Date.now(), n = l.theirs().length; l.s.type("I have chest pain"); expect(l.s.shown.danger).toBe("emergency"); expect(last(l).to).toBeLessThanOrEqual(at); expect(l.s.shown.home).toBeNull();
    await l.pass(40); expect(l.theirs()).toHaveLength(n); l.s.restart(); await l.pass(120); expect(l.theirs()).toHaveLength(n);
  });
  it("in the rest after a danger sign", async () => { const l = await upTo("last_one"); await l.pass(30, () => l.s.shown.step === "rest"); l.s.danger("dizzy"); const n = l.theirs().length; await l.pass(60); expect(l.theirs()).toHaveLength(n); });
  it("the moment they pause, or begin to speak", async () => {
    for (const stop of [(l: ReturnType<typeof lesson>) => l.s.tap("stop"), (l: ReturnType<typeof lesson>) => l.s.type("wait"), (l: ReturnType<typeof lesson>) => l.ears.sure()]) { const l = await upTo("hello"), at = Date.now(); stop(l); expect(last(l).to).toBeLessThanOrEqual(at); const n = l.theirs().length; await l.pass(20); expect(l.theirs()).toHaveLength(n); }
  });
  it("the moment it is turned off, while the coach and the lesson go on, until it is turned on again", async () => {
    const l = await upTo("hello"), at = Date.now(); l.s.toggleHome(); expect(last(l).to).toBeLessThanOrEqual(at); expect(l.s.shown.home).toEqual({ speaker: "Sunita", on: false });
    const n = l.theirs().length; await l.pass(60, () => l.s.shown.step === "rest"); expect(l.s.shown.step).toBe("rest"); expect(l.theirs()).toHaveLength(n); expect(l.words()).toContain("One more.");
    l.s.toggleHome(); await l.whole(); expect(l.theirs().slice(n)).toEqual(["<hello>", "<one_more>", "<last_one>", "<well_done>"]);
  });
  it("once it was taken back, even in the middle of a lesson", async () => { const l = await upTo("hello"); l.given.now = null; const n = l.theirs().length; await l.whole(); expect(l.theirs()).toHaveLength(n); });
  it("when they leave", async () => { const l = await upTo("hello"), at = Date.now(); l.s.end(); expect(last(l).to).toBeLessThanOrEqual(at); await l.pass(10); expect(l.theirs().at(-1)).toBe("<hello>"); });
  it("where the coach itself has no sound", async () => { const l = lesson({ parts: squats(), url: () => null }); l.begin(); await l.whole(); expect(l.theirs()).toEqual([]); });
});
