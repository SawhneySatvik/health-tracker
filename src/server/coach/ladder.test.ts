import { describe, expect, it } from "vitest";
import { card as load } from "../cards.ts";
import { agree } from "./ladder.ts";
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
  it("writes no long dash, which nobody can hear", () => {
    expect(clean("The back rounds — stop higher.")).toBe("The back rounds, stop higher."); expect(clean("8 – 10 reps")).toBe("8-10 reps");
  });
});
