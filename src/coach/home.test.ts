import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HomeEvent, LogLine } from "@/home-turn";
import type { Fill } from "@/setup-turn";
import type { EarEvents } from "@/voice/ears";
import { fixed } from "@taal/rules";
import { HomeTalk, type HomeNeeds } from "./home";
import type { Voice } from "./session";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });
const end: HomeEvent = { is: "end", ms: { heard: 1, first_sound: 1, all: 1 }, credits: 0 }, line: LogLine = { kind: "meal", data: {}, happened_at: "2026-12-26T08:30:00.000Z", time: "now", sure: "said", piece: "x" };
function home(events: HomeEvent[], o: Partial<HomeNeeds> = {}) {
  let ears!: EarEvents, until = 0; const played: string[] = [], added = vi.fn();
  const needs = {
    ask: vi.fn(async function* () { yield* events; }), language: "en", realm: "food", online: () => true, alone: () => "Call 14416.", recorded: (w: string) => w,
    voice: (done: () => void): Voice => { let t: ReturnType<typeof setTimeout>; const go = (ms: number) => { until = Date.now() + ms; clearTimeout(t); t = setTimeout(done, ms); }; return { open() {}, close() {}, duck() {}, louder: vi.fn(), saying: "", level: 0, ahead: 0, get busy() { return until > Date.now(); }, add() { added(); go(500); }, async line(_u: string, w = "") { played.push(w); go(500); return true; }, stop() { until = 0; clearTimeout(t); } }; },
    ears: (on: EarEvents) => { ears = on; return { open: async () => { on.state("on"); return true; }, listen: async () => true, mute: vi.fn(), unmute() {}, press() {}, release() {}, close() {} }; },
    about: () => ({ zone: "Asia/Kolkata", lowers_sugar: false, medicines: [], meals: null, usual: {}, about: { name: null, goal: null, gate: "go", careful: [], facts: [], knows: [], week: [] } }),
    keep: vi.fn(async (l: LogLine[]) => ({ words: "Roti", ids: l.map((_, i) => `id${i}`), check: l.filter((x) => x.sure === "guess").map((_, i) => `id${i}`) })), sure: vi.fn(async () => {}), undo: vi.fn(async () => {}),
    change: vi.fn(async () => ({ ok: true, words: "Changed", back: vi.fn(async () => {}) })), mood: vi.fn(async () => {}), later: vi.fn(async () => {}), remember: vi.fn(async () => null), go: vi.fn(), danger: vi.fn(), ...o,
  } satisfies HomeNeeds as HomeNeeds;
  const t = new HomeTalk(needs); t.begin(true); t.arrived();
  return { t, needs, played, added, pass: (ms = 50) => vi.advanceTimersByTimeAsync(ms), get ears() { return ears; } };
}
const say = (words: string): HomeEvent => ({ is: "say", words }), sound: HomeEvent = { is: "sound", mime: "audio/pcm", base64: "AAAA" }, heard = (words: string): HomeEvent => ({ is: "heard", words, language: "en" });

describe("talk at home", () => {
  it("writes down what was told, says so, and listens again; one tap takes it back", async () => {
    const h = home([heard("two rotis"), { is: "lines", lines: [line], ask: null }, say("Noted."), sound, end]); h.t.type("two rotis"); await h.pass();
    expect(h.t.shown).toMatchObject({ state: "speaking", did: "Roti", reply: "Noted.", choices: [{ is: "undo" }] }); await h.pass(1000); expect(h.t.shown.state).toBe("listening");
    h.t.choose("undo"); expect(h.needs.undo).toHaveBeenCalledWith(["id0"]); expect(h.t.shown).toMatchObject({ did: "", choices: [] });
  });
  it("waits for a yes on what it isn't sure of", async () => {
    const h = home([heard("sugar 142"), { is: "lines", lines: [{ ...line, sure: "guess" }], ask: null }, say("Did I hear that right?"), end]); h.t.type("sugar 142"); await h.pass();
    expect(h.t.shown.choices.map((c) => c.is)).toEqual(["sure", "undo"]); h.t.choose("sure"); expect(h.needs.sure).toHaveBeenCalledWith(["id0"]); expect(h.t.shown.choices.map((c) => c.is)).toEqual(["undo"]);
  });
  it("remembers a like at once, asks before anything about health, and takes silence for a no", async () => {
    const it_: HomeEvent = { is: "remember", kind: "allergy", fact: "Allergic to peanuts", words: "allergic to peanuts" }, yes = vi.fn(async () => "Left out: peanuts"), back = vi.fn(async () => {});
    const like = home([heard("i hate burpees"), { ...it_, kind: "dislike" }, say("Fine, no burpees."), end], { remember: async () => ({ words: "I'll remember", back }) }); like.t.type("i hate burpees"); await like.pass();
    expect(like.t.shown).toMatchObject({ did: "I'll remember", choices: [{ is: "dont" }] }); like.t.choose("dont"); expect(back).toHaveBeenCalledTimes(1); expect(like.t.shown.choices).toEqual([]);
    const h = home([heard("two rotis, and i'm allergic to peanuts"), it_, { is: "lines", lines: [line], ask: null }, end], { remember: async () => ({ words: "Remember that?", yes, back }) }); h.t.type("two rotis, and i'm allergic to peanuts"); await h.pass();
    expect(h.t.shown.did).toBe("Roti. Remember that?"); expect(h.t.shown.choices.map((c) => c.is)).toEqual(["undo", "remember", "dont"]);
    h.t.choose("remember"); await h.pass(); expect(yes).toHaveBeenCalledTimes(1); expect(h.t.shown).toMatchObject({ did: "Roti. Left out: peanuts", choices: [{ is: "undo" }] });
    h.t.type("and allergic to peanuts"); await h.pass(); h.t.leave(); expect(back).toHaveBeenCalledTimes(2);
  });
  it("offers the answers to its own question, and writes down the one picked", async () => {
    const h = home([heard("took my tablet"), { is: "lines", lines: [], ask: { words: "Which one?", choices: [{ words: "Telma", lines: [line] }, { words: "Glycomet", lines: [line, line] }] } }, end]); h.t.type("took my tablet"); await h.pass();
    expect(h.t.shown).toMatchObject({ reply: "Which one?" }); h.t.choose("answer:1"); await h.pass(); expect(h.needs.keep).toHaveBeenLastCalledWith([line, line], "tap"); expect(h.t.shown.did).toBe("Roti");
  });
  it("says why when the rules refuse, never the model's yes", async () => {
    const h = home([heard("add a plank"), { is: "plan", wish: { do: "add", what: "plank", day: "2026-12-26" } }, say("Done, added."), sound, end], { change: async () => ({ ok: false, words: "Your belly needs a day." }) }); h.t.type("add a plank"); await h.pass();
    expect(h.t.shown.reply).toBe("Your belly needs a day."); expect(h.added).not.toHaveBeenCalled();
  });
  it("finds danger itself, with no signal and no server", async () => {
    const h = home([], { online: () => false }); h.t.type("I have chest pain"); expect(h.t.shown).toMatchObject({ state: "danger", danger: "emergency" }); expect(h.needs.ask).not.toHaveBeenCalled(); expect(h.needs.danger).toHaveBeenCalled();
    h.t.type("two rotis"); await h.pass(); expect(h.needs.later).not.toHaveBeenCalled();
  });
  /** Each thing said gets its own answer, half a second late. */
  const slow = (answers: Record<string, HomeEvent[]>, o: Partial<HomeNeeds> = {}) => home([], { ask: async function* (_a, s) { const w = (s as { words: string }).words; yield heard(w); await new Promise((r) => setTimeout(r, 500)); yield* answers[w]; }, ...o });
  it("is heard in the screen's language when there is no recording in their own", async () => {
    const words = fixed("emergency", "te"), own = fixed("emergency", "en"), h = home([{ is: "danger", sign: "emergency", words, call: [{ name: "Emergency", number: "112" }] }, end], { recorded: (w) => (w === own ? "/lines/en/x.mp3" : null) });
    h.t.type("something said in Telugu"); await h.pass(); expect(h.t.shown).toMatchObject({ state: "danger", reply: words }); expect(h.played).toEqual([own]);
  });
  it("begins with the buddy's nudge, one line after the other, and then listens", async () => {
    const h = home([], { hello: async () => ["Your buddy says:", "I'm with you."] }); await h.pass(1); expect(h.t.shown).toMatchObject({ state: "speaking", reply: "Your buddy says: I'm with you." }); expect(h.played).toEqual(["Your buddy says:"]);
    await h.pass(3000); expect(h.played).toEqual(["Your buddy says:", "I'm with you."]); await h.pass(3000); expect(h.t.shown.state).toBe("listening");
  });
  it("says no nudge to someone who has already spoken, and none beside a danger sign", async () => {
    const late = () => new Promise<string[]>((r) => setTimeout(() => r(["Your buddy says:", "I'm with you."]), 500));
    const talk = home([heard("two rotis"), say("Noted."), end], { hello: late }); talk.t.type("two rotis"); await talk.pass(2000); expect(talk.played).not.toContain("Your buddy says:");
    const sign = home([], { hello: late }); sign.t.type("I have chest pain"); await sign.pass(2000); expect(sign.t.shown.state).toBe("danger"); expect(sign.played).not.toContain("Your buddy says:");
    const mid = home([], { hello: async () => ["Your buddy says:", "I'm with you."] }); await mid.pass(1); mid.t.type("I have chest pain"); await mid.pass(3000); expect(mid.t.shown.state).toBe("danger"); expect(mid.played).not.toContain("I'm with you.");
  });
  it("still finishes the danger check, and the log, on words that were followed by more words", async () => {
    const sign: HomeEvent = { is: "danger", sign: "despair", words: "Please talk to someone now.", call: [{ name: "Tele-MANAS", number: "14416" }] };
    const m = slow({ "I feel like it's all over": [sign, end], "my mother is asleep": [say("Tell me more."), end] }, { realm: "mind" }); m.t.type("I feel like it's all over"); await m.pass(200); m.t.type("my mother is asleep"); await m.pass(2000);
    expect(m.t.shown).toMatchObject({ state: "danger", danger: "despair", calls: [{ number: "14416" }] }); expect(m.needs.danger).toHaveBeenCalledWith("despair");
    const f = slow({ "two rotis": [{ is: "lines", lines: [line], ask: null }, end], "and milk": [{ is: "lines", lines: [line, line], ask: null }, end] }); f.t.type("two rotis"); await f.pass(200); f.t.type("and milk"); await f.pass(1000);
    expect(f.needs.keep).toHaveBeenCalledTimes(2); expect(f.t.shown).toMatchObject({ did: "Roti. Roti", choices: [{ is: "undo" }] }); f.t.choose("undo"); await f.pass(); expect(f.needs.undo).toHaveBeenCalledTimes(2);
    const gone = slow({ "two rotis": [sign, end] }); gone.t.type("two rotis"); gone.t.leave(); gone.t.left(); await gone.pass(1000); expect(gone.t.shown.state).toBe("danger");
  });
  it("keeps the help on the screen, whatever is typed", async () => {
    const h = home([say("Sure!"), end]); h.t.danger("sharp_pain"); const { reply } = h.t.shown;
    for (const w of ["stop", "ruko", "louder", "what now"]) { h.t.type(w); await h.pass(); expect(h.t.shown).toMatchObject({ state: "danger", reply }); }
    h.t.type("I can't breathe"); expect(h.t.shown.danger).toBe("emergency");
  });
  it("leaves nobody in Mind without a number when live talk is resting or lost, and says nothing is kept", async () => {
    for (const e of [{ is: "resting", why: "day" }, { is: "lost", why: "down", words: "The buttons still work.", keep: false }] as HomeEvent[]) {
      const m = home([heard("everything feels pointless"), e, end], { realm: "mind" }); m.t.type("everything feels pointless"); await m.pass(); expect(m.t.shown).toMatchObject({ reply: "Call 14416.", note: null }); expect(m.needs.later).not.toHaveBeenCalled();
    }
    const spoken = home([{ is: "resting", why: "day" }, end]); spoken.ears.end(new Float32Array(1600)); await spoken.pass(); expect(spoken.t.shown.note).toBe("resting"); expect(spoken.needs.later).not.toHaveBeenCalled();
    const typed = home([heard("two rotis"), { is: "resting", why: "day" }, end]); typed.t.type("two rotis"); await typed.pass(); expect(typed.t.shown.note).toBe("resting_kept"); expect(typed.needs.later).toHaveBeenCalledTimes(1);
  });
  it("takes back everything one sentence did", async () => {
    const back = vi.fn(async () => {}), h = home([heard("walked, and move squats to friday"), { is: "plan", wish: { do: "shift", what: "squat", day: "2026-12-26" } }, { is: "lines", lines: [line], ask: null }, end], { change: async () => ({ ok: true, words: "Squats on Friday", back }) });
    h.t.type("walked, and move squats to friday"); await h.pass(); expect(h.t.shown.did).toBe("Squats on Friday. Roti"); h.t.choose("undo"); await h.pass(); expect(h.needs.undo).toHaveBeenCalledTimes(1); expect(back).toHaveBeenCalledTimes(1); expect(h.t.shown).toMatchObject({ did: "", choices: [] });
  });
  it("keeps typed words for later when there is no signal, and when nobody could read them", async () => {
    const off = home([], { online: () => false }); off.t.type("two rotis"); await off.pass(); expect(off.needs.later).toHaveBeenCalledWith("two rotis"); expect(off.t.shown).toMatchObject({ note: "later", state: "listening" });
    const lost = home([heard("two rotis"), { is: "lost", why: "down", words: "Sorry", keep: true }, end]); lost.t.type("two rotis"); await lost.pass(); expect(lost.needs.later).toHaveBeenCalledWith("two rotis");
    const cut = home([], { ask: async function* () { throw new Error("gone"); } }); cut.t.type("two rotis"); await cut.pass(); expect(cut.needs.later).toHaveBeenCalledWith("two rotis");
  });
  it("never keeps a word of Mind", async () => {
    for (const o of [{ online: () => false }, { ask: async function* () { throw new Error("gone"); } }] as Partial<HomeNeeds>[]) { const h = home([], { ...o, realm: "mind" }); h.t.type("work was too much"); await h.pass(); expect(h.needs.later).not.toHaveBeenCalled(); }
  });
  it("leaves for the place it was asked for, after it has spoken", async () => {
    const h = home([heard("start"), { is: "open", place: "workout" }, say("Let's go."), sound, end]); h.t.type("start my workout please"); await h.pass(); expect(h.needs.go).not.toHaveBeenCalled(); await h.pass(1500);
    expect(h.t.shown.state).toBe("leaving"); h.t.left(); expect(h.needs.go).toHaveBeenCalledWith("workout", undefined);
  });
  it("stops at once when the person speaks again", async () => {
    const h = home([heard("hi"), say("A long answer."), sound, end]); h.t.type("hello there"); await h.pass(); h.ears.sure(); expect(h.t.shown).toMatchObject({ state: "listening", heard: "" });
  });
  it("takes a command only where it means something at home", async () => {
    const h = home([]); h.t.type("let's go"); expect(h.t.shown.state).toBe("leaving"); h.t.left(); expect(h.needs.go).toHaveBeenCalledWith("workout"); expect(h.needs.ask).not.toHaveBeenCalled();
    const d = home([heard("done"), say("Nice."), end]); d.t.type("done"); await d.pass(); expect(d.needs.ask).toHaveBeenCalled(); const m = home([say("Tell me more."), end], { realm: "mind" }); m.t.type("go on"); await m.pass(); expect(m.needs.ask).toHaveBeenCalled(); expect(m.needs.go).not.toHaveBeenCalled();
  });

  describe("in setup", () => {
    const setup = (events: HomeEvent[], o: Partial<NonNullable<HomeNeeds["setup"]>> = {}) => {
      const back = vi.fn(async () => {}), take = vi.fn(async (f: Fill) => ({ did: f.skip ? "" : "At home", back: f.skip ? undefined : back, next: "How do you eat?", over: false })), h = home(events, { realm: "health", setup: { first: () => "Where will you exercise?", take, alone: () => false, ...o } });
      return { ...h, take, back, get shown() { return h.t.shown; } };
    };
    it("asks aloud, takes the answer, and asks the next one", async () => {
      const h = setup([heard("at home"), { is: "fill", fill: { place: "home" } }, end]); await h.pass(); expect(h.played).toEqual(["Where will you exercise?"]); expect(h.shown).toMatchObject({ state: "speaking", reply: "Where will you exercise?" });
      await h.pass(3000); h.t.type("at home"); await h.pass(); expect(h.take).toHaveBeenCalledWith({ place: "home" }); expect(h.shown).toMatchObject({ did: "At home", reply: "How do you eat?" }); expect(h.played.at(-1)).toBe("How do you eat?");
      h.t.choose("undo"); await h.pass(); expect(h.back).toHaveBeenCalledTimes(1);
    });
    it("takes a tap, and skips at a word, with no server", async () => {
      const h = setup([]); await h.pass(3000); h.t.give({ place: "gym" }); await h.pass(3000); h.t.type("skip"); await h.pass(); expect(h.take.mock.calls).toEqual([[{ place: "gym" }], [{ skip: true }]]); expect(h.needs.ask).not.toHaveBeenCalled();
    });
    it("puts danger before the answer, and takes nothing after it", async () => {
      const h = setup([]); await h.pass(3000); h.t.type("I have chest pain right now"); await h.pass(); expect(h.shown).toMatchObject({ state: "danger", danger: "emergency" }); expect(h.take).not.toHaveBeenCalled(); h.t.give({ health_done: true }); await h.pass(); expect(h.take).not.toHaveBeenCalled(); expect(h.shown.state).toBe("danger");
    });
    it("keeps nothing for later when there is no signal", async () => { const h = setup([]); (h.needs as { online: () => boolean }).online = () => false; await h.pass(3000); h.t.type("vegetarian"); await h.pass(); expect(h.needs.later).not.toHaveBeenCalled(); expect(h.take).not.toHaveBeenCalled(); });
    it("leaves by itself after the last answer", async () => { const h = setup([], { take: async () => ({ did: "A woman", next: "That is all.", over: true }) }); await h.pass(3000); h.t.give({ body: "woman" }); await h.pass(6000); expect(["leaving", "away"]).toContain(h.shown.state); });
  });
});
