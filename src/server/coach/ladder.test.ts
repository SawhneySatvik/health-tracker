import { describe, expect, it } from "vitest";
import { card as load } from "../cards.ts";
import { agree, obey, unpad } from "./ladder.ts";
import { clean } from "./sentences.ts";

const card = load("squat")!;
const show = (view?: string) => ({ do: "show", moment: "bottom", ...(view && { view }) });
describe("what is shown and what is said", () => {
  it.each([["behind", "From the side. Watch the hips.", "side"], ["front", "साइड से देखिए।", "side"], [undefined, "Side se dekho, kamar seedhi.", "side"], ["side", "पीछे से देखिए।", "back"], ["behind", "Watch the hips.", "back"], ["side", "Watch the hips.", "side"]])("turns %s to what the words say: %s", (view, words, want) => {
    expect(agree(show(view), words, card).view).toBe(want);
  });
  it("leaves it alone when the words name two views, or it isn't a showing", () => {
    expect(agree(show("side"), "Not from the front, from the side.", card).view).toBe("side");
    expect(agree({ do: "hold" }, "From the side.", card)).toEqual({ do: "hold" });
  });
  it("shows the wrong way when that is what it says", () => {
    const m = card.mistakes.find((x) => /back/.test(x.looks))!;
    expect(agree(show("side"), `From the side. Now the wrong way: ${m.looks}`, card)).toEqual({ do: "show_mistake", id: m.id });
    expect(agree(show("side"), "There is no wrong way to rest.", card)).toMatchObject({ do: "show", moment: "bottom" });
  });
  it("answers a question about the wrong way with the wrong way", () => {
    expect(agree(show("side"), "From the side. Watch the back round at the bottom.", card, "what does a bad back look like")).toEqual({ do: "show_mistake", id: "back_rounds" });
    expect(agree(show("side"), "Hips back first.", card, "is that bad?")).toMatchObject({ do: "show" });
  });
  it("lets the body do what the line says, when the order was something else", () => {
    const press = load("shoulder_press")!;
    expect(agree({ do: "change", to: "wall_push_up", why: "a chair" }, "Yes. Sit tall, feet flat, same press.", press)).toMatchObject({ do: "show", moment: "set_up" });
    expect(agree({ do: "nudge", what: "lower" }, "Put your knees down and carry on.", load("push_up")!)).toMatchObject({ do: "change", to: "knee_push_up" });
    // A hold is there because something hurts, or because they asked for it.
    expect(agree({ do: "hold" }, "Yes. Sit tall, feet flat, same press.", press)).toEqual({ do: "hold" });
    expect(agree({ do: "nudge", what: "lower" }, "A little lower, then.", press)).toEqual({ do: "nudge", what: "lower" });
  });
  it("leaves out a check hung on the end of an answer, and keeps one that is the answer", () => {
    expect(unpad({ do: "ask", check: "toes_free" }, "Both legs, together. Can you wiggle your toes right now?", card)).toMatchObject({ order: { do: "show", moment: "go_down" }, words: "Both legs, together." });
    for (const w of ["I can't see you. Can you wiggle your toes right now?", "Can you wiggle your toes right now?"]) expect(unpad({ do: "ask", check: "toes_free" }, w, card)).toEqual({ order: { do: "ask", check: "toes_free" }, words: w });
  });
  it("in any language, but only for a question: trouble may well be met with a check", () => {
    const te = "రెండు కాళ్లు కలిపి వాడాలి. మీ కాలి వేళ్లు కదపగలరా?", order = { do: "ask", check: "toes_free" };
    expect(unpad(order, te, card, "ఇక్కడ ఏ కాలు వాడాలి?")).toEqual({ order: null, words: "రెండు కాళ్లు కలిపి వాడాలి." });
    expect(unpad(order, te, card, "నా మడమలు పైకి లేస్తున్నాయి.")).toEqual({ order, words: te });
  });
  it("obeys the half of a sentence that is a command", () => {
    for (const w of ["Hold on, someone is at the door.", "एक मिनट रुको, दरवाज़े पर कोई है।", "ஒரு நிமிஷம் இரு, வாசல்ல யாரோ வந்திருக்காங்க.", "ఒక్క నిమిషం ఆగు, తలుపు దగ్గర ఎవరో ఉన్నారు."]) expect(obey(null, w), w).toEqual({ do: "hold" });
    for (const w of ["Okay I'm back, let's go on.", "हाँ मैं आ गया, चलो आगे करते हैं।", "நான் வந்துட்டேன், தொடரலாம்.", "నేను వచ్చేశాను, కొనసాగిద్దాం."]) expect(obey({ do: "explain", moment: "drive_up" }, w), w).toEqual({ do: "carry_on" });
    expect(obey(show("side"), "Wait, my heels come up.")).toEqual(show("side")); expect(obey(show("side"), "Wait, which leg?")).toEqual(show("side"));
    expect(obey({ do: "stop_for_safety" }, "My chest is tight, carry on.")).toEqual({ do: "stop_for_safety" }); expect(obey({ do: "hold" }, "My knee hurts, go on.")).toEqual({ do: "hold" });
  });
  it("writes no long dash, which nobody can hear", () => {
    expect(clean("The back rounds — stop higher.")).toBe("The back rounds, stop higher."); expect(clean("8 – 10 reps")).toBe("8-10 reps");
    // The name of a moment, said by mistake.
    expect(clean("Go to stand_tall and hold there.")).toBe("Go to stand tall and hold there.");
  });
});
