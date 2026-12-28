import { describe, expect, it, vi } from "vitest";
import { RouterError } from "@taal/sarvam-router";
import type { HomeAsk, HomeEvent } from "@/home-turn.ts";
import { cards } from "../cards.ts";
import { keepOf, safeWords, talk, wishOf, type Form } from "./brain.ts";
import { homeTurn, type HomeTurn, type HomeVoices } from "./turn.ts";
import { listenFor } from "./voices.ts";

const all = cards();
const ask = (o: Partial<HomeAsk> = {}): HomeAsk => ({
  language: "en", realm: "food", now: "2026-12-26T09:00:00Z", zone: "Asia/Kolkata", only_log: false, aloud: true, said: [], medicines: [], lowers_sugar: false, meals: null, usual: {},
  about: { name: "Asha", goal: "Get stronger", gate: "go", careful: ["left knee hurts"], facts: ["Slept 6 hours."], knows: ["Can't stand burpees"], week: [{ day: "2026-12-26", name: "Saturday", moves: ["squat", "plank"], done: false }, { day: "2026-12-27", name: "Sunday", moves: [], done: false }] }, ...o,
});
const line = (kind: string, data: object, sure = "said") => ({ kind, data, happened_at: "2026-12-26T08:30:00.000Z", time: "now", sure, piece: "x" });
const voices = (o: Partial<HomeVoices> = {}): HomeVoices => ({
  hear: async () => ({ words: "two rotis and dal", language: "en", credits: 0.1 }), danger: async () => ({ sign: null, credits: 0.01 }),
  async *speak(words) { yield { mime: "audio/l16;rate=24000", bytes: new TextEncoder().encode(words) }; yield { credits: 0.03 }; },
  answer: async () => ({ form: { want: "log", say: "" }, credits: 0.02 }),
  read: async (_w, danger) => { await danger(); return { lines: [line("meal", { slot: "lunch", items: [{ dish: "roti", how_much: "2" }] })] as never }; }, ...o,
});
const run = async (words: string, v: HomeVoices, a: Partial<HomeAsk> = {}, said?: HomeTurn["said"]) => { const out: HomeEvent[] = []; for await (const e of homeTurn({ ask: ask(a), said: said ?? { words }, cards: all, today: "2026-12-26" }, v)) out.push(e); return out; };
const kinds = (l: HomeEvent[]) => l.map((e) => e.is);

describe("a turn at home", () => {
  it("writes down what was told, and says only that", async () => {
    const out = await run("two rotis and dal", voices());
    expect(kinds(out)).toEqual(["heard", "lines", "say", "sound", "end"]); expect(out[2]).toEqual({ is: "say", words: "Noted." }); expect(out.at(-1)).toMatchObject({ credits: 0.06 });
  });
  it("asks about a tablet or a reading before it counts", async () => {
    const out = await run("sugar 142", voices({ read: async () => ({ lines: [line("sugar", { mg_dl: 142, when: "other" }), line("dose", { medicine: "Telma", taken: true })] as never }) }));
    expect(out.find((e) => e.is === "lines")).toMatchObject({ lines: [{ sure: "guess" }, { sure: "guess" }] }); expect(out.find((e) => e.is === "say")).toEqual({ is: "say", words: "Did I hear that right?" });
  });
  it("stops at danger found by the words, with no model and no log", async () => {
    const v = voices({ answer: vi.fn(voices().answer), read: vi.fn(voices().read) }), out = await run("chest pain after dinner", v);
    expect(kinds(out)).toEqual(["heard", "danger", "end"]); expect(v.answer).not.toHaveBeenCalled(); expect(v.read).not.toHaveBeenCalled();
  });
  it("gives nothing of what it made when the model check finds danger, or can't be made", async () => {
    expect(kinds(await run("two rotis and dal", voices({ danger: async () => ({ sign: "despair", credits: 0 }) })))).toEqual(["heard", "danger", "end"]);
    const down = await run("two rotis and dal", voices({ danger: async () => { throw new Error("no answer"); } })); expect(kinds(down)).toEqual(["heard", "lost", "end"]); expect(down[1]).toMatchObject({ keep: true });
    expect(kinds(await run("two rotis and dal", voices({ danger: async () => { throw new RouterError("cap_reached", "x", { limit: "day" }); } })))).toEqual(["heard", "resting", "end"]);
  });
  it("sends a change to the device, where the rules decide", async () => {
    const out = await run("not today, move it to tomorrow", voices({ read: async () => ({ lines: [] }), answer: async () => ({ form: { want: "later", named: "", movement: "whole_workout", day: "today", to_named: "tomorrow", to_day: "tomorrow", say: "Tomorrow, then." }, credits: 0 }) }));
    expect(kinds(out)).toEqual(["heard", "plan", "say", "sound", "end"]); expect(out[1]).toMatchObject({ wish: { do: "shift", what: "all", to_day: "2026-12-27" } });
  });
  it("answers a question and still writes down what came with it", async () => {
    const out = await run("I had two rotis, what is my workout?", voices({ answer: async () => ({ form: { want: "answer", say: "Squats and a plank." }, credits: 0 }) }));
    expect(kinds(out)).toEqual(["heard", "say", "sound", "lines", "end"]);
  });
  it("passes on what is worth remembering, with or without something for the log", async () => {
    const form = { want: "answer", say: "No burpees, then.", keep_words: "I hate burpees", keep_kind: "dislike", keep: "Can't stand burpees" };
    expect(kinds(await run("I hate burpees", voices({ read: async () => ({ lines: [] }), answer: async () => ({ form, credits: 0 }) })))).toEqual(["heard", "say", "sound", "remember", "end"]);
    expect(kinds(await run("two rotis. I hate burpees", voices({ answer: async () => ({ form: { ...form, want: "log" }, credits: 0 }) })))).toEqual(["heard", "remember", "lines", "say", "sound", "end"]);
    expect(kinds(await run("I hate burpees", voices({ danger: async () => ({ sign: "despair", credits: 0 }), answer: async () => ({ form, credits: 0 }) })))).toEqual(["heard", "danger", "end"]);
  });
  it("sends the names of medicines along to be heard right, and none from Mind", () => {
    const pill = (name: string, active = true) => ({ name, active }) as HomeAsk["medicines"][number], medicines = [pill("Metformin 500"), pill("Aspirin", false)];
    expect(listenFor({ realm: "food", medicines })).toEqual(["Metformin"]); expect(listenFor({ realm: "mind", medicines })).toEqual([]);
  });
  it("in Mind, reads nothing for the log and tells the model nothing about the day", async () => {
    const read = vi.fn(voices().read), answer = vi.fn(async (_t: ReturnType<typeof talk>) => ({ form: { want: "answer", say: "That sounds heavy." }, credits: 0 })), out = await run("work was too much today", voices({ read, answer }), { realm: "mind" });
    expect(kinds(out)).toEqual(["heard", "say", "sound", "end"]); expect(read).not.toHaveBeenCalled(); expect(JSON.stringify(answer.mock.calls[0][0])).not.toMatch(/knee|Slept|squat/i);
  });
  it("keeps the words when the log couldn't be read, and says so when nothing made sense", async () => {
    expect((await run("two rotis", voices({ read: async () => ({ unread: true, checked: true }) }))).find((e) => e.is === "lost")).toMatchObject({ keep: true });
    expect((await run("hmm the thing", voices({ read: async () => ({ lines: [] }) }))).find((e) => e.is === "lost")).toMatchObject({ why: "unclear", keep: false });
  });
  it("hears sound first, and only reads the log when that is all it is asked", async () => {
    expect(kinds(await run("", voices(), {}, { sound: { bytes: new Uint8Array(200), mime: "audio/wav" } }))).toEqual(["heard", "lines", "say", "sound", "end"]);
    const answer = vi.fn(voices().answer); await run("two rotis", voices({ answer }), { only_log: true, aloud: false }); expect(answer).not.toHaveBeenCalled();
  });
});
describe("what is worth remembering", () => {
  const form = (f: Partial<Form>) => ({ want: "answer", say: "", keep_words: "allergic to peanuts", keep_kind: "allergy", keep: "Allergic to peanuts.", ...f }) as Form, words = "By the way, I'm allergic to peanuts!";
  it("rests on their own words", () => {
    expect(keepOf(form({}), ask(), words)).toEqual({ is: "remember", kind: "allergy", fact: "Allergic to peanuts", words: "allergic to peanuts" });
    for (const f of [{ keep_words: "allergic to milk" }, { keep_words: "" }, { keep_words: "peanuts" }, { keep_kind: "none" }, { keep_kind: "religion" }, { keep: "" }, { keep: "Allergic to peanuts since 2019" }]) expect(keepOf(form(f), ask(), words)).toBeNull();
  });
  it("is nothing in Mind", () => { expect(keepOf(form({}), ask({ realm: "mind" }), words)).toBeNull(); expect(JSON.stringify(talk(ask({ realm: "mind" }), words, all, "2026-12-26"))).not.toMatch(/burpees|keep_words/); });
  it("tells the coach what is known", () => { expect(talk(ask(), "hi", all, "2026-12-26").system).toMatch(/FROM BEFORE\nCan't stand burpees/); });
});
describe("what the model may do and say", () => {
  const wish = (f: object, a: Partial<HomeAsk> = {}) => wishOf({ say: "", named: "it", instead_named: "that", to_named: "then", ...f } as Form, ask(a), all, "2026-12-26"), none = { is: "none" };
  it("only names what it was given", () => {
    for (const f of [{ want: "skip", movement: "handstand", day: "today" }, { want: "skip", movement: "squat", day: "friday" }, { want: "swap", movement: "whole_workout", instead: "plank", day: "today" }, { want: "add", movement: "whole_workout", day: "today" }, { want: "fly" }, { want: "toString" }]) expect(wish(f), JSON.stringify(f)).toEqual(none);
    expect(wish({ want: "skip", movement: "squat", day: "today" }, { realm: "mind" })).toEqual(none); expect(wish({ want: "start", movement: "squat" })).toEqual({ is: "open", place: "workout", move: "squat" });
    expect(wish({ want: "start", movement: "whole_workout" })).toEqual({ is: "open", place: "workout" }); expect(wish({ want: "breathe" }, { realm: "mind" })).toEqual({ is: "open", place: "breathe" }); expect(wish({ want: "mood", mood: "none" }, { realm: "mind" })).toEqual(none);
  });
  it("turns the names of days into days", () => {
    const shift = { do: "shift", day: "2026-12-26" };
    expect(wish({ want: "later", movement: "whole_workout", day: "today", to_day: "any_day" })).toEqual({ is: "plan", wish: { ...shift, what: "all" } }); expect(wish({ want: "later", movement: "squat", day: "saturday", to_day: "sunday" })).toEqual({ is: "plan", wish: { ...shift, what: "squat", to_day: "2026-12-27" } });
    expect(wish({ want: "later", movement: "whole_workout", day: "today", to_day: "today" })).toEqual({ is: "plan", wish: { ...shift, what: "all" } }); expect(wish({ want: "lighter", movement: "whole_workout", day: "tomorrow" })).toMatchObject({ wish: { do: "lighten", day: "2026-12-27" } });
  });
  it("takes no movement and no day that wasn't spoken of", () => {
    expect(wish({ want: "later", named: "", movement: "squat", day: "today", to_named: " ", to_day: "sunday" })).toEqual({ is: "plan", wish: { do: "shift", what: "all", day: "2026-12-26" } }); expect(wish({ want: "start", named: "", movement: "squat" })).toEqual({ is: "open", place: "workout" });
    expect(wish({ want: "swap", movement: "push_up", instead: "squat", day: "today" })).toEqual({ is: "plan", wish: { do: "swap", what: "squat", to: "push_up", day: "2026-12-26" } });
    expect(wish({ want: "swap", movement: "squat", instead_named: "", instead: "plank", day: "today" })).toEqual({ is: "plan", wish: { do: "swap", what: "squat", day: "2026-12-26" } });
    expect(wish({ want: "see_week" })).toEqual({ is: "open", place: "week" }); expect(wish({ want: "week" })).toEqual(none);
  });
  it("loses a sentence with a number nobody gave it, in any script", () => {
    expect(safeWords("You slept 6 hours. That is 340 calories.", "Slept 6 hours", "en")).toBe("You slept 6 hours."); expect(safeWords("यह ३४० कैलोरी है। आराम कीजिए।", "", "hi")).toBe("आराम कीजिए।"); expect(safeWords("आप ६ घंटे सोए।", "Slept 6 hours", "hi")).toBe("आप ६ घंटे सोए।");
  });
  it("turns advice about a dose into asking a doctor", () => { expect(safeWords("You can skip the tablet tonight.", "", "en")).toMatch(/doctor/); expect(safeWords("इंसुलिन थोड़ा बढ़ा लीजिए।", "", "hi")).toMatch(/डॉक्टर/); });
});
