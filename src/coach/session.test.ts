import { readFileSync } from "node:fs";
import { readCard, readWords, speak, type Card } from "@taal/cards";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TurnEvent } from "@/turn";
import type { EarEvents } from "@/voice/ears";
import { Player, type Tick } from "@/voice/player";
import type { Said } from "./ask";
import { countWord, countsRep, repLine, toRecord } from "./lines";
import { Session, type Body, type Needs, type Voice } from "./session";

const file = (n: string) => readFileSync(`content/moves/${n}.yaml`, "utf8");
const en = (id: string) => readCard(file(id), id), hi = (id: string) => speak(en(id), "hi", readWords(file(`${id}.hi`), en(id), id));
const cards = { en: { squat: en("squat"), sit_to_stand: en("sit_to_stand") }, hi: { squat: hi("squat"), sit_to_stand: hi("sit_to_stand") } };

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

/** The whole lesson with a real player and a made-up world: every line takes a second to say. */
function lesson(o: Partial<Needs> & { turn?: (said: Said) => AsyncGenerator<TurnEvent> } = {}) {
  const ticks = new Set<(t: Tick) => void>(), said: string[] = [], asked: Parameters<Needs["ask"]>[0][] = []; let player: Player | null = null, ears!: EarEvents;
  const body: Body = {
    get player() { return player; }, play(card: Card, p) { player = new Player({ card, reps: p.reps, sets: 1, rest: 30 }, (t) => ticks.forEach((f) => f(t))); },
    obey: (x) => player!.obey(x), now: () => player!.now(), onTick: (f) => { ticks.add(f); return () => void ticks.delete(f); },
  };
  const voice = (done: () => void): Voice => {
    let until = 0, timer: ReturnType<typeof setTimeout> | undefined; const v: Voice = {
      open() {}, close() {}, duck: vi.fn(), louder: vi.fn(), saying: "", level: 0, get busy() { return until > Date.now(); }, get ahead() { return Math.max(0, until - Date.now()) / 1000; },
      add() { until = Math.max(until, Date.now()) + 500; clearTimeout(timer); timer = setTimeout(done, until - Date.now()); },
      async line(_url, words = "") { said.push(words); until = Math.max(until, Date.now()) + (words.length > 12 ? 1000 : 300); clearTimeout(timer); timer = setTimeout(done, until - Date.now()); return true; },
      stop() { until = 0; clearTimeout(timer); },
    }; return v;
  };
  const muted = vi.fn(), needs: Needs = {
    body, cards, voice, ears: (on) => { ears = on; return { open: async () => { on.state("on"); return true; }, listen: async () => true, mute: muted, unmute() {}, press() {}, release() {}, close() {} }; },
    recorded: (w) => `/lines/${w}`, reps: 3, gate: "go", language: "en", ask: async function* (a, s) { asked.push(a); if (o.turn) yield* o.turn(s); }, ...o,
  };
  const s = new Session(needs, "squat");
  /** Lets time pass for the body, the voice and the clock together. */
  const pass = async (seconds: number, until: () => boolean = () => false) => { for (let t = 0; t < seconds * 20 && !until(); t++) { player!.step(50); s.look(); await vi.advanceTimersByTimeAsync(50); } };
  return { s, pass, said, asked, muted, get ears() { return ears; }, get player() { return player!; } };
}
const end: TurnEvent = { is: "end", ms: { heard: 1, first_sound: 1, all: 1 }, credits: 0 };
const heard = (words: string, language: "en" | "hi" = "en"): TurnEvent => ({ is: "heard", words, language });
const inSet = async (l: ReturnType<typeof lesson>) => { l.s.begin(true); l.s.arrived(); await l.pass(90, () => l.s.shown.step === "set" && l.s.shown.rep === 2); };

describe("a lesson", () => {
  it("says hello, shows one with its words, counts a set, and ends", async () => {
    const l = lesson(); l.s.begin(true); l.s.arrived(); await l.pass(120, () => l.s.shown.step === "done");
    const at = (w: string) => l.said.findIndex((x) => x.includes(w));
    expect(at("I'm Taal")).toBe(0); expect(l.said.slice(1, 6)).toEqual(cards.en.squat.moments.map((m) => cards.en.squat.say[m.id].action));
    expect(l.said.slice(6, 14)).toEqual(["Now you. Three, with me. Say stop any time.", "Down", "two", "three", "Hold", "Up", "two", "That's one."]);
    expect(l.said).toContain("One more."); expect(l.said).toContain("And that's the last one."); expect(l.said.at(-1)).toContain("Three done"); expect(l.s.shown.rep).toBe(3);
  });
  it("turns the body during the showing without cutting it short", async () => {
    const l = lesson(); l.s.begin(true); l.s.arrived(); await l.pass(60, () => l.s.shown.step === "demo" && l.s.shown.moment === cards.en.squat.moments[1].id); l.s.type("from the side"); await l.pass(0.2);
    expect(l.s.shown).toMatchObject({ step: "demo", did: { command: "from_the_side" } }); expect(l.player.frame).toMatchObject({ view: "side", phase: "moving", showing: true });
    await l.pass(60, () => l.s.shown.step === "set"); expect(l.said).toContain(cards.en.squat.say[cards.en.squat.moments.at(-1)!.id].action); expect(l.s.shown.step).toBe("set");
  });
  it.each(["moment", "whole"] as const)("answers a question during the first showing without saying the lesson's own lines over it (%s)", async (loop) => {
    const l = lesson({ turn: async function* () { yield heard("where do my knees go"); yield { is: "do", order: { do: "show", moment: "bottom", view: "front", loop } }; yield { is: "say", n: 0, words: "Over your toes." }; yield { is: "sound", n: 0, mime: "audio/pcm", base64: "AAAA" }; yield end; } });
    l.s.begin(true); l.s.arrived(); await l.pass(60, () => l.s.shown.step === "demo" && l.s.shown.moment === "bottom"); const before = l.said.length;
    l.ears.start(); l.ears.sure(); l.ears.end(new Float32Array(1600)); await l.pass(0.4);
    expect(l.s.shown).toMatchObject({ reply: "Over your toes.", state: "speaking" }); expect(l.said.slice(before)).toEqual([]);
    await l.pass(30); expect(l.said.slice(before)).toEqual([]); expect(l.s.shown).toMatchObject({ waiting: true, reply: "Over your toes." });
    l.s.tap("carry_on"); await l.pass(60, () => l.s.shown.step === "set"); expect(l.s.shown.step).toBe("set");
  });
  it("only shows and explains when the health question got a yes", async () => {
    const l = lesson({ gate: "gentle" }); l.s.begin(true); l.s.arrived(); await l.pass(90);
    expect(l.s.shown.step).toBe("free"); expect(l.said.join()).not.toMatch(/Now you|That's one|Down/); expect(l.player.frame.phase).toBe("moving");
    for (const words of ["carry on", "skip", "next"]) { l.s.type(words); await l.pass(20); expect(l.said.join()).not.toMatch(/Now you|That's one|Down| done/); expect(l.player.frame.rep).toBe(1); }
  });
  it("holds the body while the person speaks, answers, and waits to be told to go on", async () => {
    const l = lesson({ turn: async function* () { yield heard("how low"); yield { is: "hold" }; yield { is: "do", order: { do: "show", moment: "bottom", view: "side", light: "knees" } }; yield { is: "say", n: 0, words: "Thighs level." }; yield { is: "sound", n: 0, mime: "audio/pcm", base64: "AAAA" }; yield end; } });
    await inSet(l); l.ears.start(); l.ears.sure(); expect(l.player.frame.phase).toBe("held"); l.ears.end(new Float32Array(1600)); await l.pass(0.1);
    expect(l.s.shown).toMatchObject({ heard: "“how low”", reply: "Thighs level.", state: "speaking" }); expect(l.player.frame).toMatchObject({ view: "side", showing: true });
    await l.pass(20); expect(l.s.shown).toMatchObject({ waiting: true, state: "listening", step: "set" }); expect(l.asked[0].now).toMatchObject({ move: "squat", rep: 2 });
    l.s.type("carry on"); expect(l.player.frame).toMatchObject({ phase: "moving", rep: 2 }); await l.pass(60, () => l.s.shown.step === "done"); expect(l.s.shown.step).toBe("done");
  });
  it("goes on by itself after its own echo, from exactly where it was, and stops always listening in a loud room", async () => {
    const l = lesson({ turn: async function* () { yield end; } }); await inSet(l); const before = l.player.frame.clock;
    for (let i = 0; i < 3; i++) { l.ears.start(); l.ears.sure(); l.ears.end(new Float32Array(1600)); await vi.advanceTimersByTimeAsync(5); }
    expect(l.player.frame).toMatchObject({ phase: "moving", clock: before }); expect(l.s.shown).toMatchObject({ mic: "off", note: "noisy", step: "set" }); expect(l.muted).toHaveBeenCalled();
  });
  it("finds typed danger with no server at all, and stops everything", async () => {
    const l = lesson(); await inSet(l); l.s.type("my chest hurts and I can't breathe");
    expect(l.asked).toHaveLength(0); expect(l.s.shown).toMatchObject({ state: "danger", danger: "emergency", calls: [{ number: "112" }] }); expect(l.player.frame.phase).toBe("done"); await l.pass(5); expect(l.s.shown.state).toBe("danger");
  });
  it("doesn't let anything spoken after a danger sign bring the lesson back", async () => {
    const l = lesson({ turn: async function* () { yield heard("x"); yield { is: "say", n: 0, words: "Go on!" }; yield end; } }); await inSet(l); l.s.danger("dizzy");
    l.ears.start(); l.ears.sure(); l.ears.end(new Float32Array(1600)); await l.pass(3); expect(l.s.shown).toMatchObject({ state: "danger" }); expect(l.s.shown.reply).not.toContain("Go on");
  });
  it("drops an answer when the person speaks again", async () => {
    const l = lesson({ turn: async function* (s) { yield heard("words" in s ? s.words : "sound"); await new Promise((r) => setTimeout(r, 500)); yield { is: "say", n: 0, words: "Late." }; yield end; } });
    await inSet(l); l.s.type("which leg is it"); await vi.advanceTimersByTimeAsync(100); l.s.type("stop"); await l.pass(3);
    expect(l.s.shown).toMatchObject({ waiting: true, state: "listening" }); expect(l.s.shown.reply).not.toContain("Late");
  });
  it("keeps the buttons working when the server can't be reached", async () => {
    const l = lesson({ turn: async function* () { throw new TypeError("no network"); } }); await inSet(l); l.s.type("which leg is it"); await l.pass(8);
    expect(l.s.shown.reply).toMatch(/buttons still work/); expect(l.s.shown.waiting).toBe(true); l.s.tap("carry_on"); expect(l.player.frame.phase).toBe("moving");
  });
  it("carries on by itself after a change of speed, a nudge or small talk", async () => {
    for (const order of [{ do: "pace", to: "slower" }, { do: "nudge", what: "higher" }, null] as const) {
      const l = lesson({ turn: async function* () { yield heard("x"); if (order) yield { is: "do", order }; yield { is: "say", n: 0, words: "Fine." }; yield end; } });
      await inSet(l); l.s.type("this is a bit much for me"); await l.pass(3); expect(l.s.shown).toMatchObject({ waiting: false, step: "set" }); expect(l.player.frame.phase).toBe("moving"); l.s.close();
    }
  });
  it("teaches the easier movement when the coach changes to it", async () => {
    const l = lesson({ turn: async function* () { yield heard("too hard"); yield { is: "do", order: { do: "change", to: "sit_to_stand", why: "A chair catches you." } }; yield { is: "say", n: 0, words: "Take a chair." }; yield end; } });
    await inSet(l); l.s.type("this is too hard for my legs"); await l.pass(4); expect(l.s.shown.card.id).toBe("sit_to_stand"); expect(l.s.shown.step).toBe("demo"); await l.pass(90, () => l.s.shown.step === "done"); expect(l.said).toContain("Lean");
  });
  it("follows someone into Hindi after two turns, and remembers how it explained things", async () => {
    const l = lesson({ turn: async function* () { yield heard("समझ नहीं आया", "hi"); yield { is: "do", order: { do: "explain", moment: "bottom", style: "picture" } }; yield { is: "say", n: 0, words: "ऐसे।" }; yield end; } });
    await inSet(l); l.s.type("samajh nahi aa raha hai"); await l.pass(10); l.s.type("abhi bhi samajh nahi aaya mujhe"); await l.pass(10); l.s.type("ek baar phir batao kaise karna hai");
    await l.pass(1); expect(l.asked.map((a) => a.language)).toEqual(["en", "en", "hi"]); expect(l.asked[2].tried).toEqual(["bottom:picture", "bottom:picture"]); expect(l.asked[2].said).toHaveLength(4);
  });
  it("tells how many are left, then goes on", async () => { const l = lesson(); await inSet(l); l.s.type("how many left"); expect(l.s.shown.reply).toBe("Two to go."); await l.pass(3); expect(l.player.frame.phase).toBe("moving"); });
  it("does nothing more once it is closed", async () => { const l = lesson(); await inSet(l); l.s.close(); const n = l.said.length; await l.pass(20); expect(l.said.length).toBe(n); });
});

describe("the lines", () => {
  it.each(Object.values(cards.en).map((c) => [c.id, c] as const))("counts every second of %s, and has a place for the rep", (_, card) => {
    const last = card.moments.filter((m) => countsRep(card, m.id)); expect(last).toHaveLength(1);
    for (const m of card.moments.slice(1)) for (let n = 1; n <= Math.ceil(m.seconds); n++) if (m !== last[0]) for (const l of ["en", "hi"] as const) expect(countWord(card, m.id, n, l), `${m.id} ${n} ${l}`).toBeTruthy();
  });
  it("says how close the end is", () => expect([1, 2, 3].map((n) => repLine(n, 3, "en"))).toEqual(["That's one.", "One more.", "And that's the last one."]));
  it("records nothing with a blank still in it", () => { for (const l of ["en", "hi"] as const) { const all = toRecord(Object.values(cards[l]), l, 5); expect(all.filter((w) => /[{}]/.test(w))).toEqual([]); expect(all.join("").length, l).toBeLessThan(2400); } });
});
