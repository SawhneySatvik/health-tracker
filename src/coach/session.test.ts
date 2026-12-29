import { readFileSync } from "node:fs";
import { readCard, readWords, speak, type Card } from "@taal/cards";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TurnEvent } from "@/turn";
import type { EarEvents } from "@/voice/ears";
import { Player, type Tick } from "@/voice/player";
import type { Said } from "./ask";
import { countWord, countsRep, lineOf, repLine, toRecord } from "./lines";
import { feltOf, playOf, swapped, type Part } from "./parts";
import { Session, type Body, type Needs, type Voice } from "./session";

const file = (n: string) => readFileSync(`content/moves/${n}.yaml`, "utf8");
const en = (id: string) => readCard(file(id), id), hi = (id: string) => speak(en(id), "hi", readWords(file(`${id}.hi`), en(id), id));
const cards = { en: { squat: en("squat"), sit_to_stand: en("sit_to_stand"), one_arm_row: en("one_arm_row"), surya_namaskar: en("surya_namaskar"), biceps_curl: en("biceps_curl"), jumping_jack: en("jumping_jack") }, hi: { squat: hi("squat"), sit_to_stand: hi("sit_to_stand"), one_arm_row: hi("one_arm_row"), surya_namaskar: hi("surya_namaskar") } };

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

/** The whole lesson with a real player and a made-up world: every line takes a second to say. */
function lesson(o: Partial<Needs> & { turn?: (said: Said) => AsyncGenerator<TurnEvent>; parts?: Part[]; /** Which sounds are on the device already. All of them, when it isn't said. */ has?: (url: string) => boolean } = {}) {
  const ticks = new Set<(t: Tick) => void>(), said: string[] = [], fetched: string[] = [], asked: Parameters<Needs["ask"]>[0][] = []; let player: Player | null = null, ears!: EarEvents;
  const body: Body = {
    get player() { return player; }, play(card: Card, p) { player = new Player({ card, reps: p.reps, sets: p.sets ?? 1, rest: p.rest ?? 30, hold: p.hold }, (t) => ticks.forEach((f) => f(t))); },
    obey: (x) => player!.obey(x), now: () => player!.now(), onTick: (f) => { ticks.add(f); return () => void ticks.delete(f); },
  };
  const voice = (done: () => void): Voice => {
    let until = 0, timer: ReturnType<typeof setTimeout> | undefined; const v: Voice = {
      open() {}, close() {}, duck: vi.fn(), louder: vi.fn(), saying: "", level: 0, get busy() { return until > Date.now(); }, get ahead() { return Math.max(0, until - Date.now()) / 1000; },
      add() { until = Math.max(until, Date.now()) + 500; clearTimeout(timer); timer = setTimeout(done, until - Date.now()); },
      async line(_url, words = "") { said.push(words); until = Math.max(until, Date.now()) + (words.length > 12 ? 1000 : 300); clearTimeout(timer); timer = setTimeout(done, until - Date.now()); return true; },
      ready(url) { fetched.push(url); }, stop() { until = 0; clearTimeout(timer); }, ...(o.has && { has: o.has }),
    }; return v;
  };
  const muted = vi.fn(), needs: Needs = {
    body, cards, voice, ears: (on) => { ears = on; return { open: async () => { on.state("on"); return true; }, listen: async () => true, mute: muted, unmute() {}, press() {}, release() {}, close() {} }; },
    recorded: (w) => `/lines/${w}`, reps: 3, gate: "go", language: "en", ask: async function* (a, s) { asked.push(a); if (o.turn) yield* o.turn(s); }, ...o,
  };
  const s = new Session(needs, o.parts ?? "squat");
  /** Lets time pass for the body, the voice and the clock together. */
  const pass = async (seconds: number, until: () => boolean = () => false) => { for (let t = 0; t < seconds * 20 && !until(); t++) { player!.step(50); s.look(); await vi.advanceTimersByTimeAsync(50); } };
  return { s, pass, said, fetched, asked, muted, body, get ears() { return ears; }, get player() { return player!; } };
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
  it("shows it again with its words when nobody can answer \"I don't get it\", and says it can't when they typed it", async () => {
    const l = lesson({ turn: async function* () { yield { is: "lost", why: "unclear", words: "Say it another way?" }; } }); await inSet(l); l.said.length = 0; l.s.lost("I don't get it"); await l.pass(25);
    for (const m of cards.en.squat.moments) expect(l.said).toContain(cards.en.squat.say[m.id].action); expect(l.said).not.toContain("Say it another way?"); expect(l.s.shown).toMatchObject({ step: "set", waiting: true, state: "listening" });
    l.said.length = 0; l.s.type("what is a hinge"); await l.pass(6); expect(l.s.shown.reply).toContain("can't talk freely"); l.s.tap("again"); l.said.length = 0; await l.pass(20); expect(l.said).toEqual([]);
  });
  it("says how many it really was when someone ends the set early", async () => {
    const l = lesson(); await inSet(l); while (l.s.shown.rep < 2) await l.pass(0.1);
    l.s.type("done"); await l.pass(0.2); expect(l.s.shown.step).toBe("done"); expect(l.said.at(-1)).toContain("One done.");
  });
  it("remembers how many it was while the body goes on by itself afterwards", async () => {
    const l = lesson(); l.s.begin(true); l.s.arrived(); await l.pass(120, () => l.s.shown.step === "done"); l.s.leave(); l.s.left(); expect(l.s.shown).toMatchObject({ state: "away", rep: 3 });
    l.body.play(cards.en.squat, { reps: 999 }); l.player.start(); await l.pass(12); expect(l.s.shown).toMatchObject({ state: "away", rep: 3, step: "done" });
  });
  it("keeps what they asked for on the screen while the lesson goes on", async () => {
    const l = lesson(); l.s.begin(true); l.s.arrived(); await l.pass(60, () => l.s.shown.step === "demo" && l.s.shown.moment === cards.en.squat.moments[1].id);
    l.s.type("wait"); await l.pass(0.2); l.s.type("from the side"); await l.pass(0.5);
    expect(l.s.shown).toMatchObject({ step: "your_turn", heard: "“from the side”", did: { command: "from_the_side" } }); expect(l.s.shown.reply).toContain("Now you");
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
  it("still finishes the danger check on words that were followed by more words", async () => {
    const said = ["I have chest pain", "it started just now"]; let n = 0;
    const l = lesson({ turn: async function* () { const mine = n++; yield heard(said[mine]); yield { is: "hold" }; await new Promise((r) => setTimeout(r, 1200)); if (mine === 0) yield { is: "danger", sign: "emergency", words: "Stop and sit down.", call: [{ name: "Emergency", number: "112" }] }; else yield { is: "say", n: 0, words: "Okay, on we go." }; yield end; } });
    await inSet(l); const speak = () => { l.ears.start(); l.ears.sure(); l.ears.end(new Float32Array(1600)); }; speak(); await l.pass(0.6); speak(); await l.pass(4);
    expect(l.s.shown).toMatchObject({ state: "danger", danger: "emergency", calls: [{ number: "112" }], mic: "off" });
  });
  it("drops only the answer when nothing was wrong with what was said before", async () => {
    let n = 0; const seen: boolean[] = []; const l = lesson({ ask: async function* (_a, _s, signal) { const mine = n++; yield heard(`${mine}`); await new Promise((r) => setTimeout(r, 500)); yield { is: "say", n: 0, words: `answer ${mine}` }; seen[mine] = signal.aborted; yield end; } });
    await inSet(l); l.s.type("why is that"); await l.pass(0.2); l.s.type("and which leg"); await l.pass(3); expect(l.s.shown.reply).toBe("answer 1"); expect(seen[0]).not.toBe(false);
  });
  it("keeps the help on the screen, whatever is typed, unless something worse comes", async () => {
    const l = lesson({ turn: async function* (s) { yield heard("words" in s ? s.words : ""); yield { is: "say", n: 0, words: "Go on!" }; yield end; } }); await inSet(l); l.s.danger("sharp_pain"); const { reply } = l.s.shown;
    for (const w of ["stop", "again", "carry on", "slower", "what now"]) { l.s.type(w); l.s.tap("again"); await l.pass(1); expect(l.s.shown).toMatchObject({ state: "danger", danger: "sharp_pain", reply }); expect(l.player.frame.phase).toBe("done"); }
    l.s.type("I can't breathe"); expect(l.s.shown).toMatchObject({ state: "danger", danger: "emergency", calls: [{ number: "112" }] }); l.s.type("sharp pain in my knee"); expect(l.s.shown.danger).toBe("emergency");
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

const part = (move: string, o: Partial<Part> = {}): Part => ({ move, reps: 2, sets: 1, rest: 10, talk: "counts", ...o });
/** A workout, with everything it wrote down. */
function workout(parts: Part[], o: Parameters<typeof lesson>[0] = {}) {
  const sets: object[] = [], felt: string[] = [], swaps: string[] = [];
  const l = lesson({ parts, onSet: (d) => sets.push(d), onFelt: (m, f) => felt.push(`${m}:${f}`), onSwap: (a, b) => swaps.push(`${a}>${b}`), ...o });
  return { ...l, get player() { return l.player; }, get ears() { return l.ears; }, sets, felt, swaps };
}
describe("a workout", () => {
  it("writes down the number that was on the screen when they said the set was done", async () => {
    const l = workout([part("squat", { reps: 8 })]); l.s.begin(true); l.s.arrived();
    await l.pass(120, () => l.s.shown.step === "set" && l.s.shown.rep === 2 && l.player.frame.clock.moment === cards.en.squat.moments.at(-1)!.id); l.s.tap("done"); await l.pass(0.2); expect(l.sets.at(-1)).toMatchObject({ move: "squat", reps: 2 });
  });
  it("does every movement in turn, rests between sets, asks how each one felt, and writes it all down", async () => {
    const l = workout([part("sit_to_stand", { warm: true }), part("squat", { sets: 2 }), part("one_arm_row", { kg: 5 })]); l.s.begin(true); l.s.arrived();
    await l.pass(120, () => l.s.shown.step === "felt"); expect(l.s.shown).toMatchObject({ part: 2, parts: 3, set: 2 });
    expect(l.said).toEqual(expect.arrayContaining(["Hi. Two moves today, one after the other. Stop me whenever you like.", "Let's get warm first. Nice and easy.", "Rest now. Let your breath slow down.", "Last set.", "How was that? Easy, right, or hard?"]));
    await l.pass(2); l.s.type("that was easy"); await l.pass(180, () => l.s.shown.step === "felt" && l.s.shown.part === 3);
    expect(l.said).toContain("Now the other side."); l.s.feel("hard"); await l.pass(10, () => l.s.shown.step === "done");
    expect(l.sets).toEqual([{ move: "squat", card_version: 1, reps: 2 }, { move: "squat", card_version: 1, reps: 2 }, { move: "one_arm_row", card_version: 1, reps: 2, kg: 5 }]);
    expect(l.felt).toEqual(["squat:easy", "one_arm_row:hard"]); expect(l.said.at(-1)).toContain("That's all of it");
  });
  it("counts the rest down, ends it early when asked, and keeps it while they ask to wait", async () => {
    const l = workout([part("squat", { sets: 2, rest: 30 })]); l.s.begin(true); l.s.arrived(); await l.pass(90, () => l.s.shown.step === "rest"); await l.pass(5);
    expect(l.s.shown.rest).toBeLessThan(30); l.s.type("wait"); await l.pass(60); expect(l.s.shown).toMatchObject({ step: "rest", waiting: true });
    l.s.type("carry on"); await l.pass(5); expect(l.s.shown).toMatchObject({ step: "set", set: 2 });
    const m = workout([part("squat", { sets: 2, rest: 60 })]); m.s.begin(true); m.s.arrived(); await m.pass(90, () => m.s.shown.step === "rest"); await m.pass(3); m.s.tap("carry_on"); await m.pass(1); expect(m.s.shown).toMatchObject({ step: "set", set: 2 });
  });
  it("writes down what was really done when a set ends early", async () => {
    const l = workout([part("squat", { reps: 8 }), part("sit_to_stand")]); l.s.begin(true); l.s.arrived(); await l.pass(120, () => l.s.shown.step === "set" && l.s.shown.rep === 4);
    l.s.type("done"); await l.pass(0.2); expect(l.sets).toEqual([{ move: "squat", card_version: 1, reps: 3 }]); expect(l.s.shown.step).toBe("felt");
    await l.pass(14); expect(l.s.shown.part).toBe(2); expect(l.felt).toEqual([]);
    await l.pass(120, () => l.s.shown.step === "set" && l.s.shown.rep === 2); l.s.end(); expect(l.sets.at(-1)).toMatchObject({ move: "sit_to_stand", reps: 1 }); expect(l.s.shown).toMatchObject({ step: "done", state: "leaving", early: true });
  });
  it("skips a movement without writing down one that was never begun", async () => {
    const l = workout([part("squat", { talk: "full" }), part("sit_to_stand")]); l.s.begin(true); l.s.arrived(); await l.pass(30, () => l.s.shown.step === "demo"); l.s.type("skip"); await l.pass(0.2);
    expect(l.s.shown).toMatchObject({ part: 2 }); expect(l.s.shown.card.id).toBe("sit_to_stand"); expect(l.sets).toEqual([]);
  });
  it("puts an easier movement in its place when the coach changes it, from its own first amount", async () => {
    const l = workout([part("squat", { reps: 12, sets: 2 })], { turn: async function* () { yield heard("my knee is not happy"); yield { is: "do", order: { do: "change", to: "sit_to_stand", why: "Easier." } }; yield { is: "say", n: 0, words: "Take a chair." }; yield end; } });
    l.s.begin(true); l.s.arrived(); await l.pass(90, () => l.s.shown.step === "set" && l.s.shown.rep === 3); l.s.type("something about my knee"); await l.pass(3);
    expect(l.sets).toEqual([{ move: "squat", card_version: 1, reps: 2 }]); expect(l.swaps).toEqual(["squat>sit_to_stand"]); expect(l.s.shown).toMatchObject({ step: "demo", reps: 8, sets: 2 });
  });
  it("never counts anyone into a movement they may not do, and never changes to one", async () => {
    const l = workout([part("squat")], { may: () => false }); l.s.begin(true); l.s.arrived(); await l.pass(40); expect(l.s.shown.step).toBe("free"); expect(l.sets).toEqual([]);
  });
  it("names each step of a flow, and waits for the words", async () => {
    const l = workout([part("surya_namaskar", { reps: 1 })]); l.s.begin(true); l.s.arrived(); await l.pass(200, () => l.s.shown.step === "felt");
    const words = cards.en.surya_namaskar.moments.slice(1).map((m) => cards.en.surya_namaskar.say[m.id].action); expect(l.said).toEqual(expect.arrayContaining(words)); expect(l.sets).toEqual([{ move: "surya_namaskar", card_version: 1, reps: 1 }]);
  });
  it("goes on by itself after its own echo while they change sides", async () => {
    const l = workout([part("one_arm_row")], { turn: async function* () { yield end; } }); l.s.begin(true); l.s.arrived(); await l.pass(90, () => l.said.includes("Now the other side.")); l.ears.start(); l.ears.sure(); l.ears.end(new Float32Array(1600));
    await l.pass(60, () => l.s.shown.step === "felt"); expect(l.sets).toHaveLength(1);
  });
  it("stops everything at a danger sign in the middle of a rest", async () => {
    const l = workout([part("squat", { sets: 3 })]); l.s.begin(true); l.s.arrived(); await l.pass(90, () => l.s.shown.step === "rest"); l.s.type("I feel dizzy"); await l.pass(90);
    expect(l.s.shown).toMatchObject({ state: "danger", danger: "dizzy" }); expect(l.sets).toHaveLength(1);
  });
  it("knows how something felt from a few words, and leaves the rest to the coach", () => {
    expect(["easy", "that was hard", "theek tha", "मुश्किल था", "bahut aasaan"].map(feltOf)).toEqual(["easy", "hard", "right", "hard", "easy"]);
    // Anything more in the answer goes to the coach, and through the danger check.
    expect(["hard, my chest hurts", "it was hard, I'm dizzy", "theek hai, seene mein dard hai", "fine but my arm feels numb", "my right arm is numb"].map(feltOf)).toEqual([null, null, null, null, null]);
    expect(["not easy", "it wasn't hard", "how do I make this one harder for next time please", "my knee hurts", "नहीं"].map(feltOf)).toEqual([null, null, null, null, null]);
  });
  it("runs seconds as a hold when the movement is held, and as rounds when it isn't", () => {
    expect(playOf(cards.en.squat, { seconds: 30 })).toEqual({ reps: Math.round(30 / cards.en.squat.moments.slice(1).reduce((n, m) => n + m.seconds, 0)) }); expect(playOf(cards.en.squat, { reps: 7 })).toEqual({ reps: 7 });
    expect(swapped(part("squat", { reps: 12, kg: 8 }), "wall_sit")).toMatchObject({ move: "wall_sit", seconds: 15, reps: undefined, kg: undefined, talk: "full" });
  });
});

describe("the lines", () => {
  it.each([cards.en.squat, cards.en.sit_to_stand].map((c) => [c.id, c] as const))("counts every second of %s, and has a place for the rep", (_, card) => {
    const last = card.moments.filter((m) => countsRep(card, m.id)); expect(last).toHaveLength(1);
    for (const m of card.moments.slice(1)) for (let n = 1; n <= Math.ceil(m.seconds); n++) if (m !== last[0]) for (const l of ["en", "hi"] as const) expect(countWord(card, m.id, n, l), `${m.id} ${n} ${l}`).toBeTruthy();
  });
  it("says how close the end is", () => expect([1, 2, 3].map((n) => repLine(n, 3, "en"))).toEqual(["That's one.", "One more.", "And that's the last one."]));
  it("records nothing with a blank still in it", () => { for (const l of ["en", "hi"] as const) { const all = toRecord([cards[l].squat, cards[l].sit_to_stand], l, 5); expect(all.filter((w) => /[{}]/.test(w))).toEqual([]); expect(all.join("").length, l).toBeLessThan(3600); } });
});

describe("with the camera on", () => {
  const f = (o: object) => ({ reps: 0, sees: true as const, ready: true, ...o });
  const CHEST = "Keep your chest up.", LOWER = "Go a little lower.", SIDE = "Turn your side to me.", BLIND = /can't see you/;
  it("never says it can't see them, whether it goes on before hello, during it, or after", async () => {
    const a = lesson(); a.s.sees(true); a.s.begin(true); a.s.arrived(); await a.pass(60, () => a.s.shown.step === "set"); expect(a.said.join(" ")).not.toMatch(BLIND); expect(a.said[0]).toBe(cards.en.squat.say[cards.en.squat.moments[0].id].action);
    const b = lesson(); b.s.begin(true); b.s.arrived(); await b.pass(0.3); expect(b.said[0]).toMatch(BLIND); b.s.sees(true); expect(b.s.shown.step).toBe("demo"); await b.pass(60, () => b.s.shown.step === "set"); expect(b.said.filter((x) => BLIND.test(x))).toHaveLength(1); expect(b.s.shown.step).toBe("set");
    const c = lesson(); c.s.begin(true); c.s.arrived(); await c.pass(0.3); expect(c.said[0]).toMatch(BLIND); // and without it hello is as it was
  });
  it("counts what it saw in this set, and says one thing to change, once", async () => {
    const l = lesson(); await inSet(l); l.s.sees(true); l.s.saw(f({ reps: 1 })); expect(l.s.shown.eyes).toEqual({ reps: 1, cue: null, blind: null, ready: true }); const { length } = l.said;
    l.s.saw(f({ reps: 2, cue: "chest" })); await l.pass(3); expect(l.said.slice(length).filter((x) => x === CHEST)).toHaveLength(1); l.s.saw(f({ reps: 2, cue: "chest", ready: true })); await l.pass(3); expect(l.said.filter((x) => x === CHEST)).toHaveLength(1);
    expect(l.s.shown.step === "set" || l.s.shown.step === "done").toBe(true);
  });
  it("when somebody else steps in, shows their own count from the first squat on, also in a later set", async () => {
    const l = lesson({ parts: [{ move: "squat", reps: 3, sets: 2, rest: 10, talk: "counts" }] }); l.s.begin(true); l.s.arrived(); await l.pass(60, () => l.s.shown.step === "set"); l.s.sees(true); l.s.saw(f({ reps: 3 })); await l.pass(120, () => l.s.shown.step === "set" && l.s.shown.set === 2);
    l.s.saw(f({ reps: 4 })); expect(l.s.shown.eyes).toMatchObject({ reps: 1 }); l.s.saw(f({ reps: 0, anew: true })); expect(l.s.shown.eyes).toMatchObject({ reps: 0, anew: true }); l.s.saw(f({ reps: 1 })); expect(l.s.shown.eyes).toEqual({ reps: 1, cue: null, blind: null, ready: true });
  });
  it("leaves the count that is written down to the lesson", async () => {
    const onSet = vi.fn(), l = lesson({ onSet, parts: [{ move: "squat", reps: 3, sets: 2, rest: 10, talk: "counts" }] }); l.s.begin(true); l.s.arrived(); await l.pass(60, () => l.s.shown.step === "set"); l.s.sees(true); l.s.saw(f({ reps: 1 }));
    await l.pass(120, () => l.s.shown.step === "set" && l.s.shown.set === 2); expect(l.s.shown.eyes).toMatchObject({ reps: 0 }); l.s.saw(f({ reps: 3 })); expect(l.s.shown.eyes).toMatchObject({ reps: 2 }); await l.pass(120, () => onSet.mock.calls.length === 2); expect(onSet.mock.calls.map(([d]) => (d as { reps: number }).reps)).toEqual([3, 3]);
  });
  it("is silent after stop, while they speak, in a rest, and before the set", async () => {
    const l = lesson(); l.s.begin(true); l.s.arrived(); await l.pass(1); l.s.sees(true); l.s.saw(f({ cue: "chest" })); await l.pass(2); expect(l.said).not.toContain(CHEST);
    await l.pass(60, () => l.s.shown.step === "set" && l.s.shown.rep === 1); l.s.tap("stop"); l.s.saw(f({ reps: 1 })); l.s.saw(f({ reps: 2, cue: "lower" })); await l.pass(5); expect(l.said).not.toContain(LOWER);
    l.s.tap("carry_on"); await l.pass(1); l.ears.sure(); l.s.saw(f({ reps: 2 })); l.s.saw(f({ reps: 3, cue: "chest" })); expect(l.said).not.toContain(CHEST);
  });
  it("asks nobody to go lower who asked to stay higher", async () => {
    const l = lesson({ turn: async function* () { yield { is: "do", order: { do: "nudge", what: "higher" } }; yield end; } }); await inSet(l); l.s.sees(true); l.s.saw(f({ reps: 1 })); l.s.type("this is too deep for my legs"); await l.pass(3);
    expect(l.player.range.knee_bend).toBeLessThan(0); l.s.tap("carry_on"); await l.pass(1); l.s.saw(f({ reps: 2, cue: "lower" })); await l.pass(3); expect(l.said).not.toContain(LOWER); expect(l.s.shown.eyes).toMatchObject({ reps: 2, cue: null });
  });
  it("gives way to a danger sign, and is off from then on", async () => {
    const l = lesson(); await inSet(l); l.s.sees(true); l.s.saw(f({ reps: 1 })); l.s.type("my chest hurts"); expect(l.s.shown).toMatchObject({ state: "danger", eyes: null }); const { length } = l.said;
    l.s.saw(f({ reps: 2, cue: "chest" })); l.s.sees(true); l.s.saw(f({ reps: 3, cue: "lower" })); await l.pass(5); expect(l.said.slice(length).filter((x) => x === CHEST || x === LOWER)).toEqual([]); expect(l.s.shown.eyes).toBeNull();
  });
  it("says how to stand when it can't tell, not again and again, and corrects nothing then", async () => {
    const l = lesson(); await inSet(l); l.s.sees(true); l.s.saw(f({ sees: "not_side", ready: false })); await l.pass(3); l.s.saw(f({})); l.s.saw(f({ sees: "not_side" })); await l.pass(3); expect(l.said.filter((x) => x === SIDE)).toHaveLength(1); expect(l.s.shown.eyes).toMatchObject({ blind: "not_side", cue: null });
  });
  it("in another movement, says how its own card puts that mistake right, once, and nothing the card doesn't have", async () => {
    const l = lesson({ parts: [{ move: "biceps_curl", reps: 4, sets: 1, rest: 10, talk: "counts" }] }), FIX = cards.en.biceps_curl.mistakes.find((m) => m.id === "elbows_forward")!.fix; await inSet(l); l.s.sees(true); l.s.saw(f({ reps: 1 }));
    l.s.saw(f({ reps: 2, cue: "elbows_forward" })); await l.pass(3); expect(l.said.filter((x) => x === FIX)).toHaveLength(1); expect(l.s.shown.eyes).toMatchObject({ reps: 2, cue: "elbows_forward" });
    const { length } = l.said; l.s.saw(f({ reps: 3, cue: "chest_falls" })); await l.pass(0.3); expect(l.said.slice(length).join(" ")).not.toMatch(/chest/i);
  });
  it("says to face the camera where the front is what it needs", async () => { const l = lesson({ parts: [{ move: "biceps_curl", reps: 4, sets: 1, rest: 10, talk: "counts" }] }); await inSet(l); l.s.sees(true); l.s.saw(f({ sees: "not_front", ready: false })); await l.pass(3); expect(l.said.filter((x) => x === lineOf("see_not_front", "en"))).toHaveLength(1); });
  it("gets the one sentence a movement may need ready beforehand, and in a jumping jack says it without the half that can't be counted", async () => {
    const curl = lesson({ parts: [{ move: "biceps_curl", reps: 4, sets: 1, rest: 10, talk: "counts" }] }); await inSet(curl); curl.s.sees(true); expect(curl.fetched).toContain("/lines/Bring your elbows back to your ribs."); expect(curl.fetched.filter((u) => cards.en.biceps_curl.mistakes.some((m) => u.endsWith(m.fix)))).toHaveLength(1);
    const jack = lesson({ parts: [{ move: "jumping_jack", reps: 6, sets: 1, rest: 10, talk: "counts" }] }); await inSet(jack); jack.s.sees(true); jack.s.saw(f({ reps: 1 })); jack.s.saw(f({ reps: 2, cue: "arms_half" })); await jack.pass(3); expect(jack.said).toContain(lineOf("see_arms_half", "en")); expect(jack.said.join(" ")).not.toMatch(/keep them low/);
  });
  it("begins at nothing with the next movement, and says nothing of the one before", async () => {
    const l = lesson({ parts: [{ move: "squat", reps: 2, sets: 1, rest: 5, talk: "counts" }, { move: "biceps_curl", reps: 3, sets: 1, rest: 5, talk: "counts" }] }); l.s.begin(true); l.s.arrived(); await l.pass(60, () => l.s.shown.step === "set"); l.s.sees(true); l.s.saw(f({ reps: 2, cue: "chest" }));
    await l.pass(120, () => l.s.shown.card.id === "biceps_curl"); expect(l.s.shown.eyes).toEqual({ reps: 0, cue: null, blind: null, ready: false }); const { length } = l.said; await l.pass(60, () => l.s.shown.step === "set"); expect(l.said.slice(length)).not.toContain(CHEST);
    l.s.saw(f({ reps: 1 })); expect(l.s.shown.eyes).toMatchObject({ reps: 1 });
  });
  it("tells our server the count in every movement it watches, not only in the squat", async () => {
    const l = lesson({ parts: [{ move: "biceps_curl", reps: 4, sets: 1, rest: 10, talk: "counts" }], turn: async function* () { yield end; } }); await inSet(l); l.s.sees(true); l.s.saw(f({ reps: 2, cue: "elbows_forward" })); l.s.type("am I doing it right"); await l.pass(1); expect(l.asked[0].eyes).toEqual({ reps: 2, cue: "elbows_forward", clear: true });
  });
  it("a set begins at nothing after another movement was asked for in the middle of one, whatever they tried along with the showing", async () => {
    const l = lesson({ parts: [{ move: "squat", reps: 5, sets: 1, rest: 10, talk: "full" }], turn: async function* () { yield { is: "do", order: { do: "change", to: "biceps_curl", why: "It is easy on the legs." } }; yield end; } }); await inSet(l); l.s.sees(true); l.s.saw(f({ reps: 2 })); await l.pass(1);
    l.s.type("give me another one"); await l.pass(1); expect(l.s.shown.card.id).toBe("biceps_curl"); l.s.saw(f({ reps: 1 })); l.s.saw(f({ reps: 2 })); await l.pass(90, () => l.s.shown.step === "set"); expect(l.s.shown.step).toBe("set"); expect(l.s.shown.eyes).toMatchObject({ reps: 0 }); l.s.saw(f({ reps: 3 })); expect(l.s.shown.eyes).toMatchObject({ reps: 1 });
  });
  it("counts the other side from nothing, as the lesson does", async () => {
    const l = lesson({ parts: [{ move: "one_arm_row", reps: 3, sets: 1, rest: 10, talk: "counts" }] }); await inSet(l); l.s.sees(true); const { side } = l.s.shown; l.s.saw(f({ reps: 3 })); expect(l.s.shown.eyes).toMatchObject({ reps: 3 }); await l.pass(90, () => l.s.shown.side !== side && l.s.shown.eyes?.reps === 0); expect(l.s.shown.step).toBe("set"); expect(l.s.shown.eyes).toMatchObject({ reps: 0 }); l.s.saw(f({ reps: 4 })); expect(l.s.shown.eyes).toMatchObject({ reps: 1 });
  });
  it("a correction whose sound isn't there doesn't take the count's place", async () => {
    const l = lesson({ parts: [{ move: "biceps_curl", reps: 6, sets: 1, rest: 10, talk: "counts" }], has: () => false }), FIX = cards.en.biceps_curl.mistakes.find((m) => m.id === "elbows_forward")!.fix; await inSet(l); l.s.sees(true); l.s.saw(f({ reps: 1 })); const { length } = l.said; l.s.saw(f({ reps: 2, cue: "elbows_forward" })); await l.pass(3);
    expect(l.said).not.toContain(FIX); expect(l.said.length).toBeGreaterThan(length); expect(l.s.shown.eyes).toMatchObject({ cue: "elbows_forward" });
  });
  it("shows that only part of the way was gone, and never says it aloud", async () => { const l = lesson({ parts: [{ move: "biceps_curl", reps: 4, sets: 1, rest: 10, talk: "counts" }] }); await inSet(l); l.s.sees(true); l.s.saw(f({ half: true })); expect(l.s.shown.eyes).toMatchObject({ reps: 0, half: true }); l.s.saw(f({ reps: 1 })); expect(l.s.shown.eyes).not.toHaveProperty("half"); });
  it("tells our server the count and the one thing, and only while it is on", async () => {
    const l = lesson({ turn: async function* () { yield end; } }); await inSet(l); l.s.type("why do my heels lift"); await l.pass(1); expect(l.asked[0]).not.toHaveProperty("eyes");
    l.s.sees(true); l.s.saw(f({ reps: 2, cue: "lower" })); l.s.type("am I low enough"); await l.pass(1); expect(l.asked[1].eyes).toEqual({ reps: 2, cue: "lower", clear: true }); l.s.sees(false); l.s.type("and now"); await l.pass(1); expect(l.asked[2]).not.toHaveProperty("eyes");
  });
});

describe("a server that never answers", () => {
  const never = () => new Promise<never>(() => {});
  /** Says these events, and then nothing at all any more, not even an end. It doesn't hear that nobody waits for it, like a line that has died. */
  const dies = (...first: TurnEvent[]) => async function* () { yield* first; await never(); };
  it("isn't waited for longer than a quarter of a minute: the coach says so, and the number is where it was", async () => {
    const l = lesson({ turn: dies() }); await inSet(l); l.said.length = 0; l.s.type("which leg should I use"); await l.pass(12);
    expect(l.s.shown).toMatchObject({ state: "thinking", rep: 2 });
    await l.pass(8); expect(l.said.join()).toContain("can't talk freely"); expect(l.s.shown).toMatchObject({ step: "set", state: "listening", waiting: true, rep: 2 }); expect(l.s.shown.reply).toContain("can't talk freely");
    // Nobody has checked what they said, so nobody is counted on without a tap.
    await l.pass(20); expect(l.s.shown).toMatchObject({ waiting: true, rep: 2 }); expect(l.player.frame.phase).not.toBe("moving");
    l.s.tap("carry_on"); await l.pass(0.2); expect(l.player.frame.phase).toBe("moving"); await l.pass(60, () => l.s.shown.step === "done"); expect(l.s.shown.rep).toBe(3);
  });
  it("still counts a danger sign that comes after that", async () => {
    let tell = () => {}; const l = lesson({ turn: async function* () { await new Promise<void>((ok) => { tell = ok; }); yield { is: "danger", sign: "emergency", words: "Stop now.", call: [] } as unknown as TurnEvent; } });
    await inSet(l); l.s.type("my left arm feels odd"); await l.pass(22); expect(l.s.shown.waiting).toBe(true); l.s.tap("carry_on"); await l.pass(1); expect(l.player.frame.phase).toBe("moving");
    tell(); await l.pass(0.3); expect(l.s.shown).toMatchObject({ state: "danger", danger: "emergency", reply: "Stop now." }); expect(l.player.frame.phase).not.toBe("moving");
  });
  it("doesn't cut off an answer that keeps coming, however long it takes", async () => {
    const l = lesson({ turn: async function* () { yield heard("tell me about the hips"); for (let n = 0; n < 4; n++) { await new Promise((ok) => setTimeout(ok, 9_000)); yield { is: "say", n, words: `Part ${n}.` }; yield { is: "sound", n, mime: "audio/pcm", base64: "AAAA" }; } yield end; } });
    await inSet(l); l.s.type("tell me about the hips"); await l.pass(37); expect(l.s.shown.reply).toBe("Part 0. Part 1. Part 2. Part 3."); expect(l.said.join()).not.toContain("can't talk freely");
  });
  it("goes on after half an answer, without taking back what was said", async () => {
    const l = lesson({ turn: dies(heard("where do I look"), { is: "say", n: 0, words: "Straight ahead." }, { is: "sound", n: 0, mime: "audio/pcm", base64: "AAAA" }) });
    await inSet(l); l.s.type("where do I look"); await l.pass(5); expect(l.s.shown.reply).toBe("Straight ahead."); await l.pass(25, () => l.player.frame.phase === "moving"); expect(l.player.frame.phase).toBe("moving"); expect(l.said.join()).not.toContain("can't talk freely");
  });
  it("shows the movement again when it was \"I don't get it\"", async () => {
    const l = lesson({ turn: dies() }); await inSet(l); l.said.length = 0; l.s.lost("I don't get it"); await l.pass(45); expect(l.said).toContain(cards.en.squat.say[cards.en.squat.moments[0].id].action); expect(l.s.shown).toMatchObject({ step: "set", waiting: true });
  });
});

describe("a set that is said to be done", () => {
  const sets = () => { const told: { reps?: number; counted: boolean }[] = []; const l = lesson({ parts: [{ move: "squat", reps: 6, sets: 2, rest: 5, talk: "counts" }], onSet: (d, counted) => told.push({ reps: d.reps, counted }) }); return { l, told }; };
  it("before one was counted is told as such, and it isn't all that was planned", async () => {
    const { l, told } = sets(); l.s.begin(false); l.s.arrived(); await l.pass(60, () => l.s.shown.step === "set"); l.s.tap("done"); await l.pass(0.3);
    expect(told).toEqual([{ reps: 1, counted: false }]); expect(l.s.shown.early).toBe(true);
  });
  it("after some were counted keeps their number", async () => {
    const { l, told } = sets(); l.s.begin(false); l.s.arrived(); await l.pass(90, () => l.s.shown.step === "set" && l.s.shown.rep === 3); await l.pass(0.3); l.s.tap("done"); await l.pass(0.3);
    expect(told[0]).toMatchObject({ counted: true }); expect(told[0].reps).toBeGreaterThan(1); expect(l.s.shown.early).toBe(true);
  });
  it("is all of it when every one was counted to the end", async () => {
    const { l, told } = sets(); l.s.begin(false); l.s.arrived(); await l.pass(300, () => l.s.shown.step === "felt" || l.s.shown.step === "done"); expect(told).toEqual([{ reps: 6, counted: true }, { reps: 6, counted: true }]); expect(l.s.shown.early).toBe(false);
  });
});
