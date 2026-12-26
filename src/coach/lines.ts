import type { Card, Language } from "@taal/cards";
import { fixed, type Fixed } from "@taal/rules";
import en from "../../content/words/lines.en.json" with { type: "json" };
import hi from "../../content/words/lines.hi.json" with { type: "json" };

/** What the coach says without a model. Written by us, recorded once, and kept in `public/lines`. */
export type LineKey = keyof typeof en.say;
const LINES = { en, hi } satisfies Partial<Record<Language, { say: Record<LineKey, string>; numbers: string[]; counts: Record<string, string> }>>;
/** The languages the coach can count and teach in with no model. The live coach speaks all eleven. */
export type Taught = keyof typeof LINES;
export const taught = (l: Language): l is Taught => l in LINES;

const upper = (s: string) => s.replace(/(^|[.!?] )([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase());
export const lineOf = (key: LineKey, l: Taught, blanks: Record<string, string | number> = {}) => upper(LINES[l].say[key].replace(/\{(\w+)\}/g, (all, k: string) => String(blanks[k] ?? all)));
/** "Three", as the coach would say it. */
export const numberOf = (n: number, l: Taught) => LINES[l].numbers[n - 1] ?? String(n);
/** Told as a rep ends: which one it was, or how close the end is. */
export function repLine(rep: number, reps: number, l: Taught): string {
  const left = reps - rep;
  return left === 0 ? lineOf("last_done", l) : left === 1 && reps > 2 ? lineOf("one_more", l) : lineOf("rep", l, { n: numberOf(rep, l) });
}

const spoken = (count: string) => count.split(/[,.।]/).map((w) => w.trim()).filter(Boolean);
/**
 * The word for each second of a rep, from the card's own count: "Down, two, three. Hold. Up, two."
 */
export function countWord(card: Card, moment: string, n: number, l: Taught): string | null {
  const reps = card.moments.slice(1), at = reps.findIndex((m) => m.id === moment);
  if (at < 0) return null;
  const word = spoken(card.tempo.count)[reps.slice(0, at).reduce((sum, m) => sum + Math.ceil(m.seconds), 0) + n - 1];
  return word ? ((LINES[l].counts as Record<string, string>)[word.toLowerCase()] ?? null) : null;
}
/** Where the coach says which rep it was, in place of a count: the last short moment, when they are up and breathing. */
export const countsRep = (card: Card, moment: string) => (card.moments.findLast((m, i) => i > 0 && m.seconds <= 1) ?? card.moments.at(-1))?.id === moment;

const SAFETY: Fixed[] = ["despair", "emergency", "low_sugar", "dizzy", "sharp_pain", "starving", "slow", "lost", "unclear", "only_buttons", "resting"];
/** Everything worth recording for a movement in one language: how to teach it, how to count it, and the safety lines. */
export function toRecord(cards: Card[], l: Taught, reps: number): string[] {
  const all = [...Object.keys(LINES[l].say).filter((k) => !["rep", "your_turn", "all_done", "left", "left_one"].includes(k)).map((k) => lineOf(k as LineKey, l)), lineOf("your_turn", l, { n: numberOf(reps, l) }), lineOf("all_done", l, { n: numberOf(reps, l) }), ...SAFETY.map((k) => fixed(k, l))];
  for (let n = 1; n < reps; n++) all.push(repLine(n, reps, l), leftLine(n, l));
  for (const c of cards) { for (const m of c.moments) { all.push(c.say[m.id].action!); for (let n = 1; n <= Math.ceil(m.seconds); n++) { const w = countWord(c, m.id, n, l); if (w) all.push(w); } } }
  return [...new Set(all)];
}
export const leftLine = (left: number, l: Taught) => (left === 1 ? lineOf("left_one", l) : lineOf("left", l, { n: numberOf(left, l) }));
