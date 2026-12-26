import "server-only";
import type { Language } from "@taal/cards";
import { all, at, CLOCK, list, lists, UNITS, WORDS, which, type In, type List, type Span, type Token } from "./words.ts";

export type Unit = keyof typeof UNITS;
export interface Num extends Span { n: number }
/** `n` of something. `two` when a second number followed, as in "two or three rotis". */
export interface Amount extends Num { unit: Unit | null; two?: boolean }

/** Each value with every word for it, by language. */
const VALUES = new Map<number, List>();
for (const [language, by] of Object.entries(WORDS.numbers)) for (const [n, words] of Object.entries(by)) VALUES.set(Number(n), [...(VALUES.get(Number(n)) ?? []), ...list({ [language]: words })]);
/** The person's own language is asked first: "aaru" is six in Tamil, and nothing in Hindi. */
export const value = (t: Token[], i: number, language: Language): number | null => {
  if (t[i]?.n !== undefined) return t[i].n!;
  for (const o of [{ language, own: true }, { language }] as In[]) for (const [n, words] of VALUES) if (at(words, t, i, o)) return n;
  return null;
};
const EXTRA = lists(WORDS.and_a);
/** In these languages thirty and five make thirty-five. In Hindi each number has a word of its own. */
const ADDS = /[a-z]|[\u0b80-\u0dff]/;
const AND = list("and"), A = list(WORDS.a), MEASURE = list(WORDS.of_a_size);

/** The number that begins at `i`: digits, or words in the person's language, English or (in the north) Hindi. */
export function numberAt(t: Token[], i: number, language: Language, end = t.length): Num | null {
  const o = { language }, from = i;
  const free = (k: number) => k < end && !t[k].gap && !t[k].slash;
  const more = at(EXTRA.half_more, t, i, o, end) ? 0.5 : at(EXTRA.quarter_more, t, i, o, end) ? 0.25 : at(EXTRA.quarter_less, t, i, o, end) ? -0.25 : 0;
  if (more) i++;
  if (i >= end || (more && !free(i))) return more === 0.25 ? { n: 1.25, from, to: i } : null;
  let n = value(t, i, language);
  if (n === null) return more === 0.25 ? { n: 1.25, from, to: i } : null;
  // "a couple", "a half", "a hundred"
  if (at(A, t, i, o, end) && free(i + 1)) { const next = value(t, i + 1, language); if (next !== null && t[i + 1].n === undefined && [0.25, 0.5, 2, 12, 100].includes(next)) { n = next; i++; } }
  i++; n += more;
  const digits = t[i - 1].n !== undefined;
  // "half a katori": the "a" belongs to the half.
  if (n < 1 && free(i) && at(A, t, i, o, end)) i++;
  if (!digits && free(i) && n < 10 && n >= 1 && t[i].n === undefined && value(t, i, language) === 100) { n *= 100; i++; }
  if (!digits && n >= 100 && n % 100 === 0) {
    const k = free(i) && at(AND, t, i, o, end) ? i + 1 : i, rest = free(k) && t[k].n === undefined ? value(t, k, language) : null;
    if (rest !== null && rest >= 1 && rest < 100 && Number.isInteger(rest)) { const small = tens(rest, k + 1); n += small.n; i = small.i; }
  } else if (!digits) { const all = tens(n, i); n = all.n; i = all.i; }
  if (free(i)) { const half = at(EXTRA.after_half, t, i, o, end), quarter = at(EXTRA.after_quarter, t, i, o, end); if (half) { n += 0.5; i += half; } else if (quarter) { n += 0.25; i += quarter; } }
  return { n, from, to: i };

  function tens(n: number, i: number) {
    if (n < 20 || n > 90 || n % 10 || !free(i) || t[i].n !== undefined || !ADDS.test(t[i - 1].word)) return { n, i };
    const one = value(t, i, language);
    return one !== null && one >= 1 && one <= 9 && Number.isInteger(one) && !at(A, t, i, o, end) ? { n: n + one, i: i + 1 } : { n, i };
  }
}
/** Every number in a part of the sentence, from left to right. */
export function numbersIn(t: Token[], s: Span, language: Language): Num[] {
  const out: Num[] = [];
  for (let i = s.from; i < s.to; i++) { const n = numberAt(t, i, language, s.to); if (n) { out.push(n); i = n.to - 1; } }
  return out;
}
export const unitAt = (t: Token[], i: number, language: Language, end = t.length) => {
  const u = i < end ? which(UNITS, t, { from: i, to: Math.min(end, i + 3) }, { language }) : null;
  return u && u.span.from === i ? { unit: u.key, to: u.span.to } : null;
};
/** "2", "aadha katori", "a big glass", "200 ml", or a measure with no number, which means one of it. */
export function amountAt(t: Token[], i: number, language: Language, end = t.length): Amount | null {
  const n = numberAt(t, i, language, end); let k = n?.to ?? i, two = false;
  if (n && k < end && !t[k].gap) { const next = numberAt(t, k, language, end); if (next && !t[k].slash && !at(A, t, k, { language })) { two = true; k = next.to; } }
  const skip = n && k < end && !t[k].gap ? at(MEASURE, t, k, { language }, end) : 0;
  const u = k + skip < end && (!n || !t[k + skip].gap) ? unitAt(t, k + skip, language, end) : null;
  if (!n && !u) return null;
  // On its own, a single letter is no measure.
  if (!n && u && t[i].word.length < 2) return null;
  return { n: n?.n ?? 1, unit: u?.unit ?? null, from: i, to: u?.to ?? k, ...(two && { two }) };
}
/** Every amount in the sentence, read once from left to right, so that "katori" is never taken out of "half a katori". */
export function amountsIn(t: Token[], language: Language): Amount[] {
  const out: Amount[] = [];
  for (let i = 0; i < t.length; i++) { const a = amountAt(t, i, language); if (a) { out.push(a); i = a.to - 1; } }
  return out;
}
/** Minutes said as a length of time: "half an hour", "6 ghante", "40 minutes", "1 hour 20 minutes". */
export function lengths(t: Token[], s: Span, language: Language): Num[] {
  const o = { language }, out: Num[] = [];
  for (let i = s.from; i < s.to; i++) {
    const whole = at(CLOCK.half_hour, t, i, o, s.to); if (whole) { out.push({ n: 30, from: i, to: i + whole }); i += whole - 1; continue; }
    const n = numberAt(t, i, language, s.to), k = n?.to ?? i; if (k >= s.to || (n && t[k].gap)) { if (n) i = n.to - 1; continue; }
    // "gantale" is hours and "gantalaku" is o'clock, so the longer word wins.
    const u = which({ hour: CLOCK.hour, minute: CLOCK.minute, oclock: CLOCK.oclock }, t, { from: k, to: Math.min(s.to, k + 3) }, o);
    if (!u || u.span.from !== k || u.key === "oclock") { if (n) i = n.to - 1; continue; }
    // "An hour ago" is an hour. "Hours of sleep" is no number at all.
    if (!n && !at(CLOCK.ago, t, u.span.to, o, s.to)) { i = u.span.to - 1; continue; }
    // "7 hours and a half"
    const half = u.span.to < s.to ? at(EXTRA.after_half, t, u.span.to, o, s.to) : 0;
    const minutes = ((n?.n ?? 1) + (half ? 0.5 : 0)) * (u.key === "hour" ? 60 : 1), last = out.at(-1);
    if (last && last.to === (n?.from ?? i) && last.n >= 60 && u.key === "minute") { last.n += minutes; last.to = u.span.to; } else out.push({ n: minutes, from: n?.from ?? i, to: u.span.to + half });
    i = u.span.to + half - 1;
  }
  return out;
}
export const contains = (l: List, t: Token[], s: Span, language: Language) => all(l, t, s, { language }).length > 0;
