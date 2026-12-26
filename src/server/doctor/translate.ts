import "server-only";
import type { Language } from "@taal/cards";
import { whyResting, type Caller, type Question } from "@taal/sarvam-router";
import { bigToeKept, inLetters, lettersOf, marksKept, needsWords, sidesKept, wholly } from "@/doctor-turn.ts";
import { router } from "../router.ts";

export interface Until { signal?: AbortSignal; deadline: number }
export interface Pair { was: string; now: string }
/** What a page needs from the outside. The real one is Sarvam; tests use their own. */
export interface Outside {
  translate(line: string, to: Language, u: Until): Promise<string>;
  /** How sure we are, from 0 to 1, that each pair says the same. Null when nobody really looked, as with samples. Throws when it can't tell. */
  same(pairs: Pair[], to: Language, u: Until): Promise<number[] | null>;
}
/** Everyone shares one queue for translating, so a page takes a few places in it and not all of them. */
const AT_ONCE = 4, BY = 25_000;
/** In 36 real lines the wrong ones ("headache" and "anger" for a rash, "pain" for numb) scored 0.44 at most, and the right ones 0.86 at least. */
export const SURE = 0.8;

const pairs = (all: Pair[]) => all.map((p, n) => `Pair ${n + 1}\nA: ${p.was}\nB: ${p.now}`).join("\n\n");
const ask = (n: number): Question => ({
  type: "noul", instructions: `Look only at pair ${n}. A is a line someone wrote about their own health. B is the same line for their doctor. Would a doctor write down the same illness, symptom or thing, in the same part of the body, on the same side, and brought on by the same thing, after reading A as after reading B?`,
  criteria: { true: "Yes. Only the language, or the choice or order of words, differs. English words inside B are fine", false: "No. One names another symptom, feeling, illness, food, part of the body, side, cause or activity than the other, or has something the other lacks" },
});
/** Asked by itself, because the question above let it pass. */
const does = (n: number): Question => ({
  type: "noul", instructions: `Look only at pair ${n}. B should be A in another language, about a person's health. Does B say that the person was sitting, lying down, resting, standing, walking, climbing, eating or doing anything else, where A does not say or clearly mean that same thing?`,
  criteria: { true: "Yes. B names a position or an activity that A doesn't, such as sitting where A only says stairs", false: "No. B names no position or activity, or only the one that A says or clearly means: on stairs means going up or down them" },
});
type Answers = Record<string, { noul?: number } | undefined>;
/** How sure we are of each line: as sure as the less sure of the checks, and not at all when one of them finds that the person does something they never said, or when an answer is missing. */
export function judged(keys: string[], all: Answers[]): number[] {
  const p = (a: Answers, k: string) => { const n = a[k]?.noul; return typeof n === "number" && n >= 0 && n <= 1 ? n : null; };
  return keys.map((k) => Math.min(...all.map((a) => { const same = p(a, k), more = p(a, k.replace("l", "d")); return same === null || more === null || more >= 0.5 ? 0 : same; })));
}
export const sarvam = (caller: Caller): Outside => ({
  async translate(line, to, u) { return (await router().translate(line, to, caller, lettersOf(line), u)).value.trim(); },
  // Asked twice, because each way misses what the other finds: once with the translation itself, and once with what a reader who never saw the original makes of it in English.
  async same(all, to, u) {
    const name = new Intl.DisplayNames(["en"], { type: "language" }).of(to === "od" ? "or" : to)!, keys = all.map((_, n) => `l${n + 1}`), questions = Object.fromEntries(keys.flatMap((k, n) => [[k, ask(n + 1)], [k.replace("l", "d"), does(n + 1)]]));
    const direct = router().saidOrGuessed(pairs(all), questions, caller, u);
    const read = router().coachPropose<Record<string, string>>({
      name: "english", maxTokens: 300 + all.length * 80, schema: { type: "object", additionalProperties: false, required: keys, properties: Object.fromEntries(keys.map((k, n) => [k, { type: "string", description: `English translation of line ${n + 1}, in English letters only` }])) },
      system: `You translate ${name} into plain English, word for word. Every answer is in English. Every line is a note a patient wrote. If a line says something odd or wrong, the English says the same odd or wrong thing. Never repair it. Keep the part of the body, left and right, and marks such as <A> as they are.`,
      messages: [{ role: "user", content: `${all.map((p, n) => `${keys[n]}: ${p.now}`).join("\n")}\n\nNow each line in English.` }],
    }, caller, u).then(async (r) => (r.trace.sample ? r : router().saidOrGuessed(pairs(all.map((p, n) => ({ was: p.was, now: r.value[keys[n]] ?? "" }))), questions, caller, u)));
    const both = await Promise.all([direct, read]);
    if (both.some((r) => r.trace.sample)) return null;
    return judged(keys, both.map((r) => r.value as Answers));
  },
});

/**
 * The person's own words, line by line, in the doctor's language. A line comes back only when every mark is there once, no number was added, left is still left,
 * toes are still toes, it is in that language's letters with no word left over, and it still says the same. Any other line is null, and so is every line when that couldn't be checked.
 */
export async function translateLines(lines: readonly string[], to: Language, caller: Caller, signal?: AbortSignal, outside: Outside = sarvam(caller)): Promise<(string | null)[]> {
  const out: (string | null)[] = lines.map(() => null), queue = [...lines.keys()], u: Until = { signal, deadline: Date.now() + BY }; let rests: unknown = null;
  const one = async (n: number) => {
    if (!needsWords(lines[n], to)) return;
    try { const back = await outside.translate(lines[n], to, u); if (marksKept(lines[n], back) && sidesKept(lines[n], back) && bigToeKept(lines[n], back) && wholly(back, to) && inLetters(back, to) > 0) out[n] = back; } catch (e) { if (whyResting(e)) rests = e; }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (queue.length && !rests) await one(queue.shift()!); }));
  const got = out.flatMap((now, n) => (now === null ? [] : [n]));
  if (got.length) try {
    const sure = await outside.same(got.map((n) => ({ was: lines[n], now: out[n]! })), to, u);
    if (sure) got.forEach((n, k) => { if (!((sure[k] ?? 0) >= SURE)) out[n] = null; });
  } catch (e) { for (const n of got) out[n] = null; if (whyResting(e)) rests = e; }
  // Resting is worth saying. One line that failed isn't: the page shows that one as it was written.
  if (rests && out.every((x) => x === null)) throw rests;
  return out;
}
