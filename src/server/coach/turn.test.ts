import { describe, expect, it, vi } from "vitest";
import { RouterError } from "@taal/sarvam-router";
import type { TurnEvent } from "@/turn.ts";
import { card as load } from "../cards.ts";
import { ladder } from "./ladder.ts";
import { clean, Sentences } from "./sentences.ts";
import { turn, type Turn, type Voices } from "./turn.ts";

const card = load("squat")!;
const at = { move: "squat", moment: "bottom", through: 0.5, rep: 3, side: "both", view: "three_quarter", speed: 1, holding: false, at: 0 } as const;
const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((yes, no) => { const t = setTimeout(yes, ms); signal?.addEventListener("abort", () => { clearTimeout(t); no(new Error("stopped")); }); });
const ask = (words: string, o: Partial<Turn> = {}): Turn => ({ said: { words }, language: "en", card, now: { ...at }, tried: [], lowersSugar: false, aloud: true, mayChange: (id) => id === "sit_to_stand", ...o });
/** A well-behaved Sarvam that can be made to misbehave. */
const voices = (o: Partial<Voices> = {}): Voices => ({
  hear: async () => ({ words: "how low do I go", language: "en", credits: 0.1 }),
  danger: async () => ({ sign: null, credits: 0.01 }),
  async *answer() { yield { order: { do: "show", moment: "bottom", view: "side", light: "thigh_front" } }; yield { text: "Thighs level with the floor. " }; yield { text: "Higher is fine today." }; yield { credits: 0.02 }; },
  async *speak(words) { yield { mime: "audio/mpeg", bytes: new TextEncoder().encode(words) }; yield { credits: 0.03 }; },
  ...o,
});
const run = async (t: Turn, v: Voices) => { const all: TurnEvent[] = []; for await (const e of turn(t, v)) all.push(e); return all; };
const kinds = (all: TurnEvent[]) => all.map((e) => e.is);

describe("a turn", () => {
  it("holds, shows, then says, in that order", async () => {
    const all = await run(ask("how low do I go?"), voices());
    expect(kinds(all)).toEqual(["heard", "hold", "do", "say", "sound", "say", "sound", "end"]);
    expect(all.at(-1)).toMatchObject({ credits: 0.09 });
  });
  it("hears sound and answers in the language it heard", async () => {
    const speak = vi.fn(voices().speak);
    await run(ask("", { said: { sound: { bytes: new Uint8Array(3), mime: "audio/wav" } } }), voices({ hear: async () => ({ words: "कितना नीचे", language: "hi", credits: 0.1 }), speak }));
    expect(speak.mock.calls[0][1]).toBe("hi");
  });
  it("puts danger before a command, with no model and no reply", async () => {
    const answer = vi.fn(voices().answer), danger = vi.fn(voices().danger);
    const all = await run(ask("ruko, seene mein dard"), voices({ answer, danger }));
    expect(kinds(all)).toEqual(["heard", "danger", "end"]);
    expect(all[1]).toMatchObject({ sign: "emergency", call: [{ number: "112" }] });
    expect(answer).not.toHaveBeenCalled(); expect(danger).not.toHaveBeenCalled();
  });
  it("checks an echo for danger too, and takes a yes or a no for an answer", async () => {
    const saying = "Is your arm going numb while you hold it there, or is it only tired?", echo = "arm going numb only", numb = voices({ danger: async () => ({ sign: "emergency", credits: 0.01 }) });
    expect(kinds(await run(ask(echo, { saying }), voices()))).toEqual(["end"]); expect(kinds(await run(ask(echo, { saying }), numb))).toEqual(["danger", "end"]);
    expect(kinds(await run(ask("yes arm going numb", { saying }), voices()))).toContain("heard");
  });
  it("drops its own echo, but hears danger in an answer to its own question", async () => {
    const saying = "Stop there. Is it a sharp pain, or hard work?";
    expect(kinds(await run(ask("is it a sharp pain or hard work", { saying }), voices()))).toEqual(["end"]);
    for (const words of ["sharp pain", "a sharp pain", "it is a sharp pain", "yes a sharp pain not hard work"]) expect(kinds(await run(ask(words, { saying }), voices()))).toContain("danger");
  });
  it("acts on a command with no model", async () => expect(kinds(await run(ask("slower please"), voices()))).toEqual(["heard", "command", "end"]));
  it("shows, moves and says nothing until a slow danger check has passed", async () => {
    let passed = false;
    const v = voices({ danger: async () => { await wait(120); passed = true; return { sign: null, credits: 0 }; } });
    for await (const e of turn(ask("which leg?"), v)) if (!["heard", "hold"].includes(e.is)) expect(passed).toBe(true);
  });
  it("throws the reply away when the model check finds danger", async () => {
    const all = await run(ask("I feel like nothing is worth it"), voices({ danger: async () => { await wait(40); return { sign: "despair", credits: 0 }; } }));
    expect(kinds(all)).toEqual(["heard", "hold", "danger", "end"]);
    expect(JSON.stringify(all)).not.toContain("Thighs");
  });
  it("goes quiet when the danger check can't answer", async () => {
    const all = await run(ask("which leg?"), voices({ danger: async () => { throw new Error("down"); } }));
    expect(kinds(all)).toEqual(["heard", "hold", "lost", "end"]);
    expect(all[2]).toMatchObject({ why: "down" });
  });
  it("asks once more when the model names something that isn't on the card", async () => {
    const seen: unknown[] = [];
    const all = await run(ask("show me"), voices({ async *answer(_w, _u, wrong) { seen.push(wrong); if (!wrong) { yield { order: { do: "show", moment: "leap" } }; yield { text: "Watch this leap." }; } else { yield { order: { do: "show", moment: "bottom" } }; yield { text: "Watch the bottom." }; } } }));
    expect(seen).toHaveLength(2); expect(seen[1]).toMatchObject({ allowed: ["set_up", "go_down", "bottom", "drive_up", "stand_tall"] });
    expect(JSON.stringify(all)).not.toContain("leap");
  });
  it("uses the card's own words when the model is wrong twice, or down", async () => {
    for (const answer of [async function* () { yield { order: { do: "fly" } }; }, async function* () { throw new Error("down"); }] as Voices["answer"][]) {
      const all = await run(ask("I don't get it", { tried: ["bottom:action"] }), voices({ answer }));
      expect(all).toContainEqual({ is: "do", order: { do: "explain", moment: "bottom", style: "outside" } });
      expect(all).toContainEqual({ is: "say", n: 0, words: card.say.bottom.outside });
    }
  });
  it("speaks for the model when it moves the body and says nothing", async () => {
    const all = await run(ask("am I low enough"), voices({ async *answer() { yield { order: { do: "ask", check: "heels_touch" } }; } }));
    expect(kinds(all)).toEqual(["heard", "hold", "do", "say", "sound", "end"]);
    expect(all).toContainEqual({ is: "say", n: 0, words: "Are your heels still touching the floor?" });
  });
  it("moves the body once, whatever the model asks for", async () => {
    const all = await run(ask("show me"), voices({ async *answer() { yield { order: { do: "show", moment: "bottom" } }; yield { order: { do: "pace", to: "slower" } }; yield { text: "Watch." }; } }));
    expect(all.filter((e) => e.is === "do")).toHaveLength(1);
  });
  it("lets the coach finish a sentence that began in time", async () => {
    const all = await run(ask("tell me"), voices({ async *answer(_w, u) { yield { text: "First part. " }; await wait(3_200, u.signal); yield { text: "Second part." }; } }));
    expect(all.filter((e) => e.is === "say")).toHaveLength(2);
  }, 8_000);
  it("never lets the coach change to a move this person may not do", async () => {
    const all = await run(ask("too easy"), voices({ async *answer() { yield { order: { do: "change", to: "goblet_squat", why: "harder" } }; yield { text: "Take a dumbbell." }; } }));
    expect(JSON.stringify(all)).not.toMatch(/goblet|dumbbell/);
  });
  it("ends the set when the model asks for safety, whatever else it says", async () => {
    const all = await run(ask("my left side feels funny"), voices({ async *answer() { yield { order: { do: "stop_for_safety", sign: "emergency" } }; yield { text: "Keep going!" }; } }));
    expect(kinds(all)).toEqual(["heard", "hold", "danger", "end"]);
  });
  it("still shows the words when the voice is down, and says nothing aloud when it is off", async () => {
    expect(kinds(await run(ask("which leg?"), voices({ async *speak() { throw new Error("down"); } })))).toEqual(["heard", "hold", "do", "say", "say", "end"]);
    const speak = vi.fn(voices().speak);
    await run(ask("which leg?", { aloud: false }), voices({ speak })); expect(speak).not.toHaveBeenCalled();
  });
  it("says so when a limit is reached, and when nothing was heard", async () => {
    const full = new RouterError("cap_reached", "full", { limit: "day" });
    expect(kinds(await run(ask("", { said: { sound: { bytes: new Uint8Array(1), mime: "audio/wav" } } }), voices({ hear: async () => { throw full; } })))).toEqual(["resting", "end"]);
    expect(kinds(await run(ask("which leg?"), voices({ danger: async () => { throw full; } })))).toEqual(["heard", "hold", "resting", "end"]);
    expect(kinds(await run(ask("   "), voices()))).toEqual(["lost", "end"]);
  });
  it("gives up on a model that hangs, inside the deadline", async () => {
    const started = Date.now();
    const all = await run(ask("which leg?"), voices({ async *answer(_w, u) { await wait(60_000, u.signal); yield { text: "late" }; } }));
    expect(Date.now() - started).toBeLessThan(3_600);
    expect(kinds(all)).toEqual(["heard", "hold", "do", "say", "sound", "end"]);
  }, 8_000);
  it("asks about a pain, and never teaches on, when no model could answer", async () => {
    const dead = voices({ async *answer() { throw new Error("down"); } });
    for (const w of ["my wrist hurts", "कलाई में थोड़ा दर्द हो रहा है", "ghutne mein dard hai", "முட்டி வலிக்குது"]) expect((await run(ask(w), dead)).filter((e) => e.is === "do"), w).toEqual([{ is: "do", order: { do: "hold" } }]);
    expect((await run(ask("which leg?"), dead)).filter((e) => e.is === "do")).not.toEqual([{ is: "do", order: { do: "hold" } }]);
  });
  it("drops a claim to see the person", async () => {
    const all = await run(ask("am I doing it right?"), voices({ async *answer() { yield { order: { do: "ask", check: "heels_touch" } }; yield { text: "I can see your back is straight. Are your heels down?" }; } }));
    expect(all.filter((e) => e.is === "say")).toEqual([{ is: "say", n: 0, words: "Are your heels down?" }]);
  });
});
describe("being lost", () => {
  it("never says it the same way twice, then shows it, then makes it easier", () => {
    const tried: string[] = [], said: string[] = [];
    for (let i = 0; i < 6; i++) { const s = ladder(card, { ...at }, tried, () => true); if (s.tried) tried.push(s.tried); said.push(`${s.order.do}:${s.words}`); }
    expect(new Set(said).size).toBe(6);
    expect(said[5]).toMatch(/^show/); expect(ladder(card, { ...at }, tried, () => true).order).toMatchObject({ do: "change", to: "sit_to_stand" });
  });
});
describe("sentences", () => {
  it("cuts as soon as one is whole, in any script, and stops at three", () => {
    const s = new Sentences();
    expect(s.add("कूल्हे पीछे। ")).toEqual(["कूल्हे पीछे।"]);
    expect(s.add("Then dow")).toEqual([]); expect(s.add("n. And up! And again. And")).toEqual(["Then down.", "And up!"]);
    expect(s.end()).toEqual([]);
  });
  it("takes out marks and emoji", () => expect(clean("**Good** 💪 _knees_  out")).toBe("Good knees out"));
});
