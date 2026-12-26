// What the doctor's page and our server say to each other. Only the person's own words are sent, and never a name, a medicine, a number or a date:
// those stay on the device, and a mark such as <A> stands in their place until the words are back.
import { Language } from "@taal/cards";
import { z } from "zod";

/** One line, and all of them together, in letters. An allergy or an illness is 80 at most, so this is plenty. */
export const LONGEST_LINE = 200, MOST_LINES = 24, MOST_LETTERS = 1_200;
/** Digits of any script. */
const DIGIT = /\p{Nd}/u, MARK = /<([A-Z])>/g;
export const DoctorAsk = z.strictObject({
  to: Language,
  lines: z.array(z.string().trim().min(1).max(LONGEST_LINE).refine((l) => !DIGIT.test(l), "Numbers stay on the device")).min(1).max(MOST_LINES).refine((all) => all.join("").length <= MOST_LETTERS, "Too much at once"),
});
export type DoctorAsk = z.infer<typeof DoctorAsk>;
/** A line that couldn't be translated for certain is null, and the page shows the original. */
export const DoctorBack = z.strictObject({ lines: z.array(z.string().nullable()).max(MOST_LINES) });
export type DoctorBack = z.infer<typeof DoctorBack>;

/** Zero in each Indian script. The other nine follow it. */
const ZEROS = [0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66];
export const ordinary = (s: string) => s.replace(/\p{Nd}/gu, (c) => { const at = c.codePointAt(0)!, zero = ZEROS.find((z) => at >= z && at < z + 10); return zero === undefined ? c : String(at - zero); });
/** Every number in a line, in order of size, so that a language may put them in another place. */
export const numbersIn = (s: string) => [...ordinary(s).matchAll(/\d+(?:[.,:/]\d+)*/g)].map((m) => m[0]).sort();
export const sameNumbers = (a: string, b: string) => { const [x, y] = [numbersIn(a), numbersIn(b)]; return x.length === y.length && x.every((n, i) => n === y[i]); };

/** The language whose letters a line is mostly in. Hindi stands for Marathi too: they share them. */
export const lettersOf = (line: string): Language => (Object.keys(LETTERS) as Language[]).reduce((best, l) => (inLetters(line, l) > inLetters(line, best) ? l : best));

const marksIn = (s: string) => [...s.matchAll(MARK)].map((m) => m[1]).sort().join("");
/** True when what came back holds the same marks, each exactly once, and nothing that looks like a broken one or a new number. */
export const marksKept = (sent: string, back: string) => { const m = marksIn(sent); return m === marksIn(back) && new Set(m).size === m.length && !/[<>]/.test(back.replace(MARK, "")) && !DIGIT.test(back); };

/** How the words for left and right begin, in every language. */
const SIDES = [/(?<![\p{L}\p{M}])(?:left(?![\p{L}\p{M}])|बा[एईय]|डाव|বাঁ|বাম|இட[துப]|ఎడమ|ડાબ|ಎಡ|ഇടത|ਖੱਬ|ବାମ|ବାଁ)/iu, /(?<![\p{L}\p{M}])(?:right(?![\p{L}\p{M}])|दा[एईयह]|उजव|ডান|வல[துப]|కుడి|જમણ|ಬಲ|വലത|ਸੱਜ|ଡାହାଣ)/iu];
/** True when both name the same sides of the body. A side that is lost is a wrong line, however well the rest reads. */
export const sidesKept = (was: string, now: string) => SIDES.every((s) => s.test(was.normalize("NFC")) === s.test(now.normalize("NFC")));
/** The big toe or the thumb. Several languages use one word for both, and "toes" came back as "big toes". */
const BIG = /big toe|great toe|thumb|अ[ंँ]गूठ|अंगठ|বুড়ো ?আঙ|বৃদ্ধা ?ঙ্গ|বৃদ্ধাঙ্গ|பெருவிரல்|கட்டை ?விரல்|బొటన|અંગૂઠ|ಹೆಬ್ಬೆ|തള്ളവിരൽ|പെരുവിരൽ|ਅੰਗੂਠ|ବୁଢ଼ା ?ଆଙ୍ଗ/iu;
export const bigToeKept = (was: string, now: string) => BIG.test(was.normalize("NFC")) === BIG.test(now.normalize("NFC"));

export interface Hidden { line: string; kept: string[] }
const UNIT = "(?:mg/dl|mmol/l|mm\\s?hg|mg|mcg|µg|kg|gm|g|ml|cm|mm|km|iu|units?|bpm|kcal|am|pm|%|°c|°f)(?![\\p{L}\\p{M}])";
const NUMBER = new RegExp(`\\p{Nd}+(?:[.,:/\\-–]\\p{Nd}+)*(?:\\s?${UNIT})?`, "giu");
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * Takes out what must not change, and what is nobody's business: names, medicines, and numbers with their units.
 * Null when it can't be done safely; then the line stays as it was written.
 */
export function hide(text: string, names: readonly string[] = [], isMedicine: (word: string) => boolean = () => false): Hidden | null {
  if (/[<>]/.test(text)) return null;
  const spans: [number, number][] = [], add = (from: number, to: number) => { if (!spans.some(([a, b]) => from < b && to > a)) spans.push([from, to]); };
  for (const name of [...names].sort((a, b) => b.length - a.length)) if (name.trim()) for (const m of text.matchAll(new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escaped(name.trim())}(?![\\p{L}\\p{M}\\p{N}])`, "giu"))) add(m.index, m.index + m[0].length);
  for (const m of text.matchAll(NUMBER)) add(m.index, m.index + m[0].length);
  for (const m of text.matchAll(/[\p{L}\p{M}]{4,}/gu)) if (isMedicine(m[0])) add(m.index, m.index + m[0].length);
  spans.sort((a, b) => a[0] - b[0]);
  if (spans.length > 26) return null;
  let line = "", at = 0; const kept: string[] = [];
  for (const [from, to] of spans) { line += `${text.slice(at, from)}<${String.fromCharCode(65 + kept.length)}>`; kept.push(text.slice(from, to)); at = to; }
  return { line: line + text.slice(at), kept };
}
/** Puts everything back. Null when a mark is gone, came twice or was changed, or when any number would differ from the original. */
export function unhide(original: string, { line, kept }: Hidden, back: string | null): string | null {
  if (!back || !marksKept(line, back)) return null;
  const whole = back.replace(MARK, (_, l: string) => kept[l.charCodeAt(0) - 65]);
  return sameNumbers(original, whole) ? whole : null;
}

/** The letters each language is written in. */
const LETTERS: Record<Language, RegExp> = {
  en: /[a-z]/gi, hi: /[\u0904-\u0939\u0958-\u0961\u0972-\u097f]/g, mr: /[\u0904-\u0939\u0958-\u0961\u0972-\u097f]/g, bn: /[\u0985-\u09b9\u09dc-\u09e1\u09f0\u09f1]/g, pa: /[\u0a05-\u0a39\u0a59-\u0a5e\u0a72-\u0a74]/g, gu: /[\u0a85-\u0ab9\u0ae0\u0ae1]/g,
  od: /[\u0b05-\u0b39\u0b5c-\u0b61\u0b71]/g, ta: /[\u0b85-\u0bb9]/g, te: /[\u0c05-\u0c39\u0c58-\u0c61]/g, kn: /[\u0c85-\u0cb9\u0cde-\u0ce1]/g, ml: /[\u0d05-\u0d39\u0d60\u0d61\u0d7a-\u0d7f]/g,
};
/** How much of a line is in the letters of a language, 0 to 1. Marks and vowel signs don't count. */
export function inLetters(s: string, l: Language): number { const plain = s.replace(MARK, ""), all = plain.match(/\p{L}/gu)?.length ?? 0; return all ? (plain.match(LETTERS[l])?.length ?? 0) / all : 0; }
/** Each Indian script has 128 places of its own. */
const BLOCK: Partial<Record<Language, number>> = { hi: 0x12, mr: 0x12, bn: 0x13, pa: 0x14, gu: 0x15, od: 0x16, ta: 0x17, te: 0x18, kn: 0x19, ml: 0x1a };
/** Letters of a third script mean that a word was left as it was: "चक्कर after <A>" tells an English reader nothing. English words are fine in every language. */
export const wholly = (now: string, to: Language) => [...now.matchAll(/\p{L}/gu)].every(([c]) => { const at = c.codePointAt(0)!; return at < 0x900 || at > 0xd7f || at >> 7 === BLOCK[to]; });
/** Worth sending at all: it holds letters, and isn't in this language's letters already. */
export const needsWords = (line: string, to: Language) => /\p{L}/u.test(line.replace(MARK, "")) && inLetters(line, to) < 0.5;
