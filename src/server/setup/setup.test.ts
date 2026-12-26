import { describe, expect, it, vi } from "vitest";
import { fixed } from "@taal/rules";
import type { HomeEvent } from "@/home-turn.ts";
import type { Asking, SetupAsk } from "@/setup-turn.ts";
import { fillOf, plainly, type Form } from "./brain.ts";
import { setupTurn, type SetupVoices } from "./turn.ts";

const ask = (asking: SetupAsk["asking"], o: Partial<SetupAsk> = {}): SetupAsk => ({ language: "en", asking, now: "2026-12-26T09:00:00Z", said: [], lowers_sugar: false, ...o });
const fact = (words: string, about: string, value: string) => ({ words, about, value });
const fill = (asking: SetupAsk["asking"], words: string, f: Form, o: Partial<SetupAsk> = {}) => fillOf(f, ask(asking, o), words);

describe("what an answer in setup means", () => {
  it("takes a no only for what it is a no to", () => {
    // "No medicines", said to the health list, once closed all six health questions.
    for (const [asking, words, fill] of [["health", "कोई दवा नहीं।", { medicines_done: true }], ["health", "मैं दवा नहीं लेती", { medicines_done: true }], ["medicines", "I don’t take any medicines", { medicines_done: true }], ["allergy", "नहीं, कोई allergy नहीं।", { allergies: [] }], ["allergy", "मुझे किसी चीज़ से एलर्जी नहीं है", { allergies: [] }], ["active", "नहीं, मैंने कभी कसरत नहीं की।", { active: false }], ["active", "I never exercise", { active: false }], ["medicines", "no allergies", { allergies: [] }]] as const)
      expect(plainly(asking, words, "hi"), words).toEqual(fill);
    for (const [asking, words] of [["medicines", "no, I take medicines"], ["medicines", "नहीं, मैं दवा लेती हूँ"], ["medicines", "main dawa leti hoon, aur kuch nahi"], ["medicines", "main dawa leti hoon, koi problem nahi"], ["medicines", "I have no medicine left"], ["allergy", "no food"], ["active", "I never skip exercise"], ["health", "no BP"], ["medicines", "no medicine or exercise"]] as const)
      expect(plainly(asking, words, "hi"), words).toBeNull();
  });
  it("closes the six health questions only on a no with nothing else in it", () => {
    const none = (asking: Asking, words: string) => fillOf({ meant: "none", facts: [] }, { language: "hi", asking, now: "2026-12-26T09:00:00+05:30", said: [], lowers_sugar: false } as SetupAsk, words);
    for (const w of ["no, I'm fine", "नहीं, मुझे इनमें से कोई बीमारी नहीं है", "nahi ji, sab theek hai", "none of that applies to me"]) expect(none("health", w), w).toEqual({ health_done: true });
    for (const w of ["no, I don't have BP", "नहीं, मुझे शुगर नहीं है", "no medicines at the moment", "I'm not pregnant"]) expect(none("health", w), w).toEqual({});
    expect(none("health_more", "that's all")).toEqual({ health_done: true }); expect(none("health", "that's all")).toEqual({}); expect(none("medicines", "no allergy to anything I know")).toEqual({});
  });
  it("takes several things from one sentence", () => {
    expect(fill("goal", "I'm Meena, 34, I want to lose weight at home, four days, half an hour", { meant: "answer", facts: [fact("Meena", "name", "Meena"), fact("34", "age", "34"), fact("lose weight", "goal", "lose"), fact("at home", "place", "home"), fact("four days", "days", "4"), fact("half an hour", "minutes", "30")] }))
      .toEqual({ name: "Meena", birth_year: 1992, goal: "lose", place: "home", days: 4, minutes: 30 });
  });
  it("drops what they never said, and values that make no sense", () => {
    expect(fill("medicines", "I take metformin", { meant: "answer", facts: [fact("metformin", "medicine", "metformin"), fact("glimepiride", "medicine", "glimepiride"), fact("I take", "age", "34"), fact("I take", "days", "40")] })).toEqual({ medicines: [{ name: "metformin", times: [], food: "any" }] });
  });
  it("closes the six health questions only for a clear no", () => {
    expect(fill("health", "none of these", { meant: "none", facts: [] })).toEqual({ health_done: true }); expect(fill("health", "कुछ नहीं", { meant: "none", facts: [] }, { language: "hi" })).toEqual({ health_done: true });
    expect(fill("health", "okay", { meant: "none", facts: [] })).toEqual({}); expect(fill("goal", "nothing", { meant: "none", facts: [] })).toEqual({ skip: true });
    // "Only diabetes, nothing else" is one yes. Whether that is all is asked once more.
    expect(fill("health", "only diabetes, nothing else", { meant: "none", facts: [fact("diabetes", "health", "diabetes")] })).toEqual({ health: [1] });
    expect(fill("health_more", "that's all", { meant: "none", facts: [] })).toEqual({ health_done: true });
  });
  it("knows which question each illness belongs to", () => {
    expect(fill("health", "type 2 diabetes, high bp and a bad knee", { meant: "answer", facts: [fact("type 2 diabetes", "health", "type_2_diabetes"), fact("high bp", "health", "blood_pressure"), fact("a bad knee", "injury", "knee")] })).toEqual({ health: [1, 2, 4], which: ["type_2_diabetes"], where: ["knee"] });
    expect(fill("health", "I have thyroid", { meant: "answer", facts: [fact("thyroid", "health", "other")] })).toEqual({ other: ["thyroid"] });
  });
  it("lets a doctor agree only when that was the question", () => {
    const f: Form = { meant: "answer", facts: [fact("doctor says it is fine", "doctor", "yes")] };
    expect(fill("goal", "my doctor says it is fine", f)).toEqual({}); expect(fill("doctor", "my doctor says it is fine", f)).toEqual({ doctor_agreed: true });
    expect(fill("doctor", "no he does not", { meant: "answer", facts: [fact("no he does not", "doctor", "yes")] })).toEqual({ doctor_agreed: false });
  });
  it("needs no model for a no, or for a woman or a man", () => {
    expect(plainly("health", "no", "en")).toEqual({ health_done: true }); expect(plainly("medicines", "नहीं, कुछ नहीं", "en")).toEqual({ medicines_done: true }); expect(plainly("person", "a woman please", "en")).toEqual({ body: "woman" }); expect(plainly("person", "आदमी", "en")).toEqual({ body: "man" });
    for (const w of ["all", "yes", "no, but my knee hurts", "कुछ", "never all"]) expect(plainly("health", w, "en"), w).toBeNull();
    expect(plainly("person", "a woman and a man", "en")).toBeNull(); expect(plainly("person", "no", "en")).toBeNull(); expect(plainly("goal", "no", "en")).toBeNull();
  });
  it("takes a no at the start for not active, the careful side", () => { expect(fill("active", "not really, I sit all day", { meant: "answer", facts: [] })).toEqual({ active: false }); expect(fill("active", "I sit all day", { meant: "answer", facts: [] })).toEqual({}); });
  it("reads days and minutes itself when the model leaves them out", () => {
    for (const [words, language, want] of [["stronger, at the gym, five days, 40 minutes", "en", { days: 5, minutes: 40 }], ["hafte mein char din, bees minute", "hi", { days: 4, minutes: 20 }], ["तीन दिन, आधा घंटा", "hi", { days: 3, minutes: 30 }], ["an hour", "en", { minutes: 60 }], ["ten days", "en", {}]] as const) expect(fill("time", words, { meant: "answer", facts: [] }, { language }), words).toEqual(want);
    expect(fill("health", "my knee hurt for three days", { meant: "answer", facts: [fact("knee", "injury", "knee")] })).toEqual({ health: [4], where: ["knee"] });
  });
  it("reads an answer of nothing but days and minutes without a model", () => {
    expect(plainly("time", "three days, half an hour", "en")).toEqual({ days: 3, minutes: 30 }); expect(plainly("time", "hafte mein char din, bees minute", "hi")).toEqual({ days: 4, minutes: 20 }); expect(plainly("time", "five days a week, 40 minutes", "en")).toEqual({ days: 5, minutes: 40 });
    for (const w of ["three days without food, 30 minutes", "three days", "3 days, 20 minutes, I feel faint"]) expect(plainly("time", w, "en"), w).toBeNull();
  });
  it("keeps only the hours they said", () => {
    expect(fill("medicine_time", "at 8 in the morning and 9 at night", { meant: "answer", facts: [] })).toEqual({ times: ["08:00", "21:00"] });
    expect(fill("medicine_time", "in the morning", { meant: "answer", facts: [] })).toEqual({}); expect(fill("medicine_time", "at 8", { meant: "answer", facts: [] })).toEqual({});
    for (const [words, language, want] of [["सुबह छह बजे और रात नौ बजे", "hi", ["06:00", "21:00"]], ["8 am and 8 pm", "en", ["08:00", "20:00"]], ["20:30", "en", ["20:30"]], ["dopahar do baje", "hi", ["14:00"]], ["raat ko das baje", "hi", ["22:00"]], ["9 at night", "en", ["21:00"]]] as const) expect(fill("medicine_time", words, { meant: "answer", facts: [] }, { language }).times, words).toEqual(want);
    for (const name of ["Telma 40", "Telma 40 at 9 in the morning"]) expect(fill("medicines", "Telma 40 at 9 in the morning", { meant: "answer", facts: [fact(name, "medicine", name)] })).toEqual({ medicines: [{ name: "Telma 40", times: ["09:00"], food: "any" }] });
  });
});

const voices = (o: Partial<SetupVoices> = {}): SetupVoices => ({ hear: async () => ({ words: "at home", language: "en", credits: 0.1 }), danger: async () => ({ sign: null, credits: 0.01 }), async *speak() { yield { credits: 0 }; }, answer: async () => ({ form: { meant: "answer", facts: [fact("at home", "place", "home")], say: "" }, credits: 0.02 }), ...o });
const run = async (said: { words: string } | { sound: { bytes: Uint8Array; mime: string } }, v = voices(), a = ask("place")) => { const out: HomeEvent[] = []; for await (const e of setupTurn({ ask: a, said }, v)) out.push(e); return out; };
const kinds = (l: HomeEvent[]) => l.map((e) => e.is);

describe("one answer in setup", () => {
  it("hears it, checks it, and fills it in", async () => { const out = await run({ sound: { bytes: new Uint8Array(4), mime: "audio/wav" } }); expect(kinds(out)).toEqual(["heard", "fill", "end"]); expect(out[1]).toEqual({ is: "fill", fill: { place: "home" } }); });
  it("puts danger before every answer, by the words and by the model", async () => {
    const answer = vi.fn(voices().answer); expect(kinds(await run({ words: "I have chest pain right now" }, voices({ answer }), ask("health")))).toEqual(["heard", "danger", "end"]); expect(answer).not.toHaveBeenCalled();
    expect(kinds(await run({ words: "I can't go on" }, voices({ danger: async () => ({ sign: "despair", credits: 0 }) })))).toEqual(["heard", "danger", "end"]);
    expect(kinds(await run({ words: "at home" }, voices({ danger: async () => { throw new Error("no answer"); } })))).toEqual(["heard", "lost", "end"]);
  });
  it("asks again when it made no sense, and answers a question of theirs", async () => {
    const lost = await run({ words: "blue" }, voices({ answer: async () => ({ form: { meant: "answer", facts: [], say: "" }, credits: 0 }) })); expect(lost[1]).toMatchObject({ is: "lost", why: "unclear", words: fixed("unclear", "en") });
    expect(kinds(await run({ words: "why do you ask" }, voices({ answer: async () => ({ form: { meant: "question", facts: [], say: "To plan what is safe for you." }, credits: 0 }) })))).toEqual(["heard", "say", "end"]);
  });
  it("looks for danger words even in the shortest answer", async () => { const v = voices({ answer: vi.fn(voices().answer), danger: vi.fn(voices().danger) }); expect(kinds(await run({ words: "none" }, v, ask("health")))).toEqual(["heard", "fill", "end"]); expect(v.answer).not.toHaveBeenCalled(); expect(kinds(await run({ words: "no, chest pain" }, v, ask("health")))).toEqual(["heard", "danger", "end"]); });
  it("skips a question at a word, with no model", async () => { const answer = vi.fn(voices().answer), out = await run({ words: "skip" }, voices({ answer })); expect(out[1]).toEqual({ is: "fill", fill: { skip: true } }); expect(answer).not.toHaveBeenCalled(); });
  it("drops its own voice, but not an answer in its own words", async () => {
    const saying = "How do you eat? Vegetarian, with eggs, everything, Jain, or vegan?";
    expect(kinds(await run({ words: "vegetarian with eggs everything jain or vegan" }, voices(), ask("food", { saying })))).toEqual(["end"]); expect(kinds(await run({ words: "with eggs" }, voices(), ask("food", { saying })))[0]).toBe("heard");
  });
});
