import { describe, expect, it } from "vitest";
import set from "../../../content/questions/squat.json" with { type: "json" };
import { sort } from "@taal/rules";
import { card as load } from "../cards.ts";
import { check, type Language } from "@taal/cards";
import { mark, type Asked } from "./mark.ts";

const card = load("squat")!, questions = set.questions as unknown as Asked[];
const one = (id: string) => questions.find((q) => q.id === id)!;

describe("the question set", () => {
  it("asks 32 things in four languages, at real moments, with answers that are possible", () => {
    expect(questions).toHaveLength(32);
    for (const q of questions) {
      expect(card.moments.map((m) => m.id)).toContain(q.at);
      expect(Object.keys(q.says)).toEqual(["en", "hi", "ta", "te"]);
      // Every name in an answer has to exist on the card, or the question could never be got right.
      for (const w of q.want) for (const [k, v] of Object.entries(w)) if (Array.isArray(v)) for (const x of v) {
        const whole = { show: { do: "show", moment: "bottom" }, explain: { do: "explain", moment: "bottom", style: "action" }, change: { do: "change", to: "", why: "x" } }[w.do] ?? { do: w.do };
        expect(check({ ...whole, [k]: x }, card), `${q.id} ${w.do} ${k} ${x}`).toMatchObject({ ok: true });
      }
    }
  });
  it("holds nothing that the word lists take for danger or a command", () => {
    for (const q of questions) for (const [l, words] of Object.entries(q.says)) expect(sort(words, l as Language), `${q.id} ${l}: ${words}`).toMatchObject({ is: "talk" });
  });
  it("marks the action and the words apart", () => {
    const q = one("which_leg");
    expect(mark(q, "en", card, { orders: [{ do: "show", moment: "go_down" }], words: "Both legs, together." })).toMatchObject({ right: true });
    expect(mark(q, "en", card, { orders: [], words: "The left one." })).toMatchObject({ right: false, order: true, words: false });
    expect(mark(q, "hi", card, { orders: [], words: "Dono pair saath mein." }).why).toContain("wrong script");
    expect(mark(one("want_lower"), "en", card, { orders: [{ do: "nudge", what: "higher" }], words: "Okay." })).toMatchObject({ order: false });
    expect(mark(one("show_wrong"), "en", card, { orders: [{ do: "show_mistake", id: "flying" }], words: "Like this." }).why[0]).toMatch(/not on the card/);
  });
});
