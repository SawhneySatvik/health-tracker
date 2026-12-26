import { describe, expect, it } from "vitest";
import file from "../../../content/questions/logs.json" with { type: "json" };
import { dishesIn } from "./dishes.ts";
import { amountAt } from "./numbers.ts";
import { resolve } from "./resolve.ts";
import { invented, type Sentence } from "./score.ts";
import type { Asked, Thing } from "./shape.ts";
import { said, tokens } from "./words.ts";

const sentences = [...file.sentences, ...file.fresh, ...file.fresh_2, ...file.fresh_3] as unknown as Sentence[], { who } = file as unknown as { who: Omit<Asked, "words" | "language" | "now"> & { now: string } };
/** A model that says every food was eaten by this person, pairs every food and every reading with every number, and calls everything done. */
export function lies(words: string, language: Sentence["language"]): Thing[] {
  const t = tokens(words), whole = { from: 0, to: t.length };
  const amounts = ["", ...t.flatMap((_, i) => { const a = amountAt(t, i, language); return a ? [said(words, t, a)] : []; })], foods = dishesIn(t, whole, language).found.map((f) => said(words, t, f.span));
  const thing = (kind: Thing["kind"], what: string, amount: string): Thing => ({ kind, what, amount, time: "", how: "done" });
  return amounts.reverse().flatMap((a) => [...foods.map((f) => thing("meal", f, a)), ...t.flatMap((x) => (["water", "sleep", "weight", "pressure", "sugar", "medicine", "pain", "workout"] as const).map((k) => thing(k, x.raw, a)))]);
}

/** The one lie that gets through: only one word of a longer name was marked. We do know that word as a food, so it is kept, always as a guess. */
const HALF_A_NAME = ["en35 bread", "hi35 sabzi", "ta35 parotta", "hi-f07 dal", "en-g10 salad"];

describe("a model that lies", () => {
  for (const half of [1, 2, 3, 4, 5]) it(`can't put a food, a dose or a number into half ${half} that nobody told`, () => {
    const made_up = sentences.filter((q) => q.half === half && !q.expect.danger).flatMap((q) => {
      const r = resolve(lies(q.says, q.language), { ...who, words: q.says, language: q.language, now: new Date(who.now), usual: q.usual ? who.usual : undefined });
      return "danger" in r ? [`${q.id} danger`] : invented(q.expect.lines ?? [], r.lines.filter((l) => !(l.kind === "meal" && l.sure === "guess" && HALF_A_NAME.includes(`${q.id} ${l.data.items[0].dish}`)))).map((m) => `${q.id} ${q.says}: ${m}`);
    });
    expect(made_up).toEqual([]);
  }, 30_000);
});
