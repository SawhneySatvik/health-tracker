import "server-only";
import type { Language } from "@taal/cards";
import { all, at, has, list, lists, WORDS, type Span, type Token } from "./words.ts";

/** A part of the sentence that says one thing about one person. What it rules out holds for everything in it. */
export interface Part extends Span {
  /** Not eaten, not taken, not done. */ no: boolean;
  /** Hasn't happened yet, or was only bought, or is what someone does on most days. */ will: boolean;
  /** Someone else did it. */ other: boolean;
  /** Someone else is named at all: "mummy ka BP" is hers, though "mummy ke haath ki roti" was mine to eat. */ theirs: boolean;
  /** "I" is said out loud. */ me: boolean;
  /** A question about food isn't a meal. */ asks: boolean;
}
const NO = list(WORDS.no), NOT_A_NO = list(WORDS.not_a_no), WILL = list(WORDS.will), PEOPLE = list(WORDS.people), ME = list(WORDS.me), BUT = list(WORDS.but), ONLY = list(WORDS.only), AND = list(WORDS.and), DID = list(WORDS.did), ASKING = list(WORDS.asking), TOMORROW = list(WORDS.day.tomorrow);
const BEFORE = list(WORDS.not_the_eater.before), AFTER = list(WORDS.not_the_eater.after);

const GAVE = lists(WORDS.gave), FILL = list(WORDS.fill), ATE = list(WORDS.ate), BOUGHT = list(WORDS.bought), HABIT = list(WORDS.habit), USUAL = list(WORDS.usual);

const no = (t: Token[], s: Span, language: Language) => { const fine = all(NOT_A_NO, t, s, { language }); return all(NO, t, s, { language }).some((n) => !fine.some((f) => n.from >= f.from && n.to <= f.to)); };
const me = (t: Token[], s: Span, language: Language) => has(ME, t, s, { language, own: language !== "en" }) || has(ME, t, s, { language: "en", own: true });
const named = (t: Token[], s: Span, language: Language) => all(PEOPLE, t, s, { language, own: true }).filter((p) => !(p.from > s.from && at(BEFORE, t, p.from - 1, { language })));
/** Someone else, as the one who eats. "With my wife" and "at aunty's place" still mean me. */
const people = (t: Token[], s: Span, language: Language) => all(PEOPLE, t, s, { language, own: true }).filter((p) => !(p.from > s.from && (at(BEFORE, t, p.from - 1, { language }) || (p.from > s.from + 1 && at(BEFORE, t, p.from - 2, { language })))) && !(p.to < t.length && at(AFTER, t, p.to, { language })));

/** "I gave my daughter 2 idlis", "beti ko do idli di": said by me, eaten by her. "My mother gave me two" is still mine. */
function given(t: Token[], s: Span, language: Language): boolean {
  const o = { language }, i_gave = has(GAVE.i_gave, t, s, o), handed = has(GAVE.handed, t, s, o);
  return all(PEOPLE, t, s, { language, own: true }).some((p) => {
    let k = p.from - 1; while (k > s.from && at(FILL, t, k, o)) k--;
    return i_gave || (k >= s.from && at(GAVE.then_who, t, k, o) > 0) || (handed && p.to < s.to && at(GAVE.who_first, t, p.to, o) > 0);
  });
}

/** Cuts the sentence where a "no", a "will" or another person stops counting. */
export function parts(t: Token[], language: Language): Part[] {
  const o = { language }, cuts = new Set<number>([0]);
  let from = 0; const cut = (i: number) => { cuts.add(i); from = i; };
  for (let i = 1; i < t.length; i++) {
    const so_far = { from, to: i };
    if (t[i].gap || at(BUT, t, i, o)) { cut(i); continue; }
    if (at(ONLY, t, i, o) && no(t, so_far, language)) { cut(i); continue; }
    if (at(ME, t, i, { language, own: true }) && people(t, so_far, language).length) { cut(i); continue; }
    // "Had roti and didn't eat rice": two things, each with its own verb.
    if (at(AND, t, i, o) && (has(DID, t, so_far, o) || given(t, so_far, language))) {
      const next = t.findIndex((x, k) => k > i && x.gap), rest = { from: i + 1, to: next < 0 ? t.length : next };
      if (has(DID, t, rest, o) || no(t, rest, language) || me(t, rest, language) || people(t, rest, language).length) cut(i);
    }
  }
  const starts = [...cuts].sort((a, b) => a - b);
  return starts.map((from, k) => {
    const s = { from, to: starts[k + 1] ?? t.length }, hers = given(t, s, language), mine = me(t, s, language) && !hers;
    return { ...s, no: no(t, s, language), will: has(WILL, t, s, o) || has(TOMORROW, t, s, o) || (has(HABIT, t, s, o) && !has(USUAL, t, s, o)) || (has(BOUGHT, t, s, o) && !has(ATE, t, s, o)), other: hers || (!mine && people(t, s, language).length > 0), theirs: hers || (!mine && named(t, s, language).length > 0), me: mine, asks: has(ASKING, t, s, o) || t.slice(s.from, s.to).some((x) => x.asks) };
  }).filter((p) => p.to > p.from);
}
export const partOf = (p: Part[], s: Span) => p.find((x) => s.from >= x.from && s.from < x.to)!;
