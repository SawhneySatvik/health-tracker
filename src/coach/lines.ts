import type { Card } from "@taal/cards";
import { fixed, type Fixed } from "@taal/rules";
import type { Taught } from "../screens/shell/languages.ts";
import { isFlow, playOf } from "./parts.ts";
import en from "../../content/words/lines.en.json" with { type: "json" };
import hi from "../../content/words/lines.hi.json" with { type: "json" };
import te from "../../content/words/lines.te.json" with { type: "json" };
import bn from "../../content/words/lines.bn.json" with { type: "json" };
import mr from "../../content/words/lines.mr.json" with { type: "json" };
import ta from "../../content/words/lines.ta.json" with { type: "json" };
import gu from "../../content/words/lines.gu.json" with { type: "json" };
import kn from "../../content/words/lines.kn.json" with { type: "json" };
import od from "../../content/words/lines.od.json" with { type: "json" };
import ml from "../../content/words/lines.ml.json" with { type: "json" };

export { taught, type Taught } from "../screens/shell/languages.ts";

/** What the coach says without a model. Written by us, recorded once, and kept in `public/lines`. */
export type LineKey = keyof typeof en.say;
/** What it asks in setup. */
export type SetupLine = keyof typeof en.setup;
/** The languages the coach can count and teach in with no model. The live coach speaks all eleven. */
export const LINES: Record<Taught, { say: Record<LineKey, string>; setup: Record<SetupLine, string>; numbers: string[]; counts: Record<string, string> }> = { en, hi, te, bn, mr, ta, gu, kn, od, ml };

const upper = (s: string) => s.replace(/(^|[.!?] )([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase());
export const lineOf = (key: LineKey, l: Taught, blanks: Record<string, string | number> = {}) => upper(LINES[l].say[key].replace(/\{(\w+)\}/g, (all, k: string) => String(blanks[k] ?? all)));
export const setupLine = (key: SetupLine, l: Taught) => LINES[l].setup[key];
/** What the coach calls a movement, in its own language. */
export const nameOf = (card: Card, l: Taught) => card.names[l] ?? card.names.en;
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
const WITH_BLANKS = (Object.keys(en.say) as LineKey[]).filter((k) => en.say[k].includes("{"));
/** Everything worth recording for a movement in one language: how to teach it, how to count it, and the safety lines. */
export function toRecord(cards: Card[], l: Taught, reps: number): string[] {
  const all = [...(Object.keys(LINES[l].say) as LineKey[]).filter((k) => !WITH_BLANKS.includes(k) && k !== "left_one").map((k) => lineOf(k, l)), lineOf("your_turn", l, { n: numberOf(reps, l) }), lineOf("your_turn_tap", l, { n: numberOf(reps, l) }), lineOf("all_done", l, { n: numberOf(reps, l) }), ...SAFETY.map((k) => fixed(k, l))];
  for (let n = 1; n < reps; n++) all.push(repLine(n, reps, l), leftLine(n, l));
  for (const c of cards) { for (const m of c.moments) { all.push(c.say[m.id].action!); for (let n = 1; n <= Math.ceil(m.seconds); n++) { const w = countWord(c, m.id, n, l); if (w) all.push(w); } } }
  return [...new Set(all)];
}
export const leftLine = (left: number, l: Taught) => (left === 1 ? lineOf("left_one", l) : lineOf("left", l, { n: numberOf(left, l) }));

/** What the coach may say in a movement, before anyone speaks to it. The page fetches these ahead, so nothing comes late. */
export function linesFor(card: Card, part: { reps?: number; seconds?: number; sets: number }, l: Taught): string[] {
  const { reps, hold } = playOf(card, part), name = nameOf(card, l), breath = card.group === "breath", flow = isFlow(card), n = numberOf(part.seconds ?? reps, l);
  const all = [lineOf("next_move", l, { name }), lineOf("name_only", l, { name }), ...(breath ? ["your_turn_breath", "your_turn_breath_tap"] as const : part.seconds ? ["your_turn_time", "your_turn_time_tap"] as const : ["your_turn", "your_turn_tap"] as const).map((k) => lineOf(k, l, { n })), ...card.moments.map((m) => card.say[m.id].action!), lineOf("how_was", l)];
  if (part.sets > 1) all.push(lineOf(card.load ? "weights_down" : "rest", l), lineOf("last_set", l), ...(part.sets > 2 ? [lineOf("set_next", l)] : []));
  if (card.sides === "one_then_other") all.push(lineOf("other_side", l));
  if (hold) all.push(lineOf("hold_start", l), lineOf("half_way", l), lineOf("last_five", l));
  if (breath) all.push(...(["breathe_in", "breathe_out", "breathe_pause"] as const).map((k) => lineOf(k, l)));
  if (!breath && !flow && !hold) {
    for (let i = 1; i <= reps; i++) all.push(repLine(i, reps, l));
    for (const m of card.moments) for (let i = 1; i <= Math.ceil(m.seconds); i++) { const w = countWord(card, m.id, i, l); if (w) all.push(w); }
  }
  return [...new Set(all)];
}
const MOST_REPS = 30, MOST_SECONDS = 300;
/** Every line there can be, for the server to know its own words by. */
export function everyLine(cards: Card[], l: Taught): Set<string> {
  const all = new Set(toRecord(cards, l, MOST_REPS));
  for (const w of Object.values(LINES[l].setup)) all.add(w);
  for (const c of cards) for (const k of ["next_move", "name_only"] as const) all.add(lineOf(k, l, { name: nameOf(c, l) }));
  for (let n = 1; n <= MOST_REPS; n++) for (const k of ["your_turn", "your_turn_tap", "all_done", "hello_many"] as const) all.add(lineOf(k, l, { n: numberOf(n, l) }));
  for (let n = 1; n <= MOST_SECONDS; n++) { for (const k of ["your_turn_time", "your_turn_time_tap"] as const) all.add(lineOf(k, l, { n: numberOf(n, l) })); all.add(leftLine(n, l)); }
  return all;
}
