import "server-only";
import { LENT_LANGUAGES, lentWords, type LendNo } from "@/lend-turn.ts";

// Did the speaker read their yes? Tolerant of how things are spelled, because the same name can come back in another script. Strict about the number.

/** The letters of all our scripts stand in the same order, 128 apart, so one table reads them all. */
const LETTERS: Record<number, string> = Object.fromEntries("क k ख kh ग g घ gh ङ n च ch छ ch ज j झ jh ञ n ट t ठ th ड d ढ dh ण n त t थ th द d ध dh न n ऩ n प p फ ph ब b भ bh म m य y र r ऱ r ल l ळ l ऴ l व v श sh ष sh स s ह h".split(" ").reduce<[number, string][]>((all, x, i, l) => (i % 2 ? all : [...all, [x.charCodeAt(0) & 0x7f, l[i + 1]]]), []));
const VOWELS: Record<number, string> = Object.fromEntries("अ a आ a इ i ई i उ u ऊ u ऋ ri ऎ e ए e ऐ ai ऒ o ओ o औ au".split(" ").reduce<[number, string][]>((all, x, i, l) => (i % 2 ? all : [...all, [x.charCodeAt(0) & 0x7f, l[i + 1]]]), []));
/** Vowel signs stand 56 places after their vowels. A vowel letter with none of these has the short "a" in it. */
const SIGN = 0x38, SILENT = 0x4d, NASAL = 0x02;
const indic = (c: number) => c >= 0x0900 && c <= 0x0d7f;
function inLatin(word: string): string {
  let out = ""; const all = [...word.normalize("NFD")].map((x) => x.codePointAt(0)!);
  all.forEach((c, i) => {
    if (!indic(c)) { out += String.fromCodePoint(c); return; }
    const at = c & 0x7f, next = all.slice(i + 1).find((n) => (n & 0x7f) !== 0x3c), n = next !== undefined && indic(next) ? next & 0x7f : -1;
    if (LETTERS[at]) out += LETTERS[at] + (n === SILENT || (n >= 0x3e && n <= 0x4c) || next === undefined ? "" : "a");
    else if (VOWELS[at]) out += VOWELS[at];
    else if (at >= 0x3e && at <= 0x4c) out += VOWELS[at - SIGN] ?? (at === 0x43 ? "ri" : "");
    else if (at === NASAL) out += "n";
  });
  return out;
}
/** How a word sounds, near enough: "Meena", "Mina" and "मीना" come out the same. */
export function sounds(word: string): string {
  return inLatin(word).normalize("NFD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")
    .replace(/ph/g, "f").replace(/sh/g, "s").replace(/ch/g, "ç").replace(/ck/g, "k").replace(/([kgjtdb])h/g, "$1").replace(/c|q/g, "k").replace(/x/g, "ks").replace(/z/g, "j").replace(/w/g, "v")
    .replace(/ee/g, "i").replace(/oo|ou/g, "u").replace(/ai|ay|ei/g, "e").replace(/au|(?:ao|av|ov)$/g, "o").replace(/y/g, "i").replace(/(.)\1+/gu, "$1").replace(/(?<=.)h$/, "");
}
function apart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) row = row.reduce<number[]>((now, _, j) => [...now, j ? Math.min(row[j] + 1, now[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) : i], []);
  return row[b.length];
}
/** A short word has to be right. A longer one may be a letter or two off, but it begins the same: "Leena" isn't "Meena". */
const same = (a: string, b: string) => a === b || (b.length > 3 && a[0] === b[0] && apart(a, b) <= (b.length > 6 ? 2 : 1));

const wordsIn = (text: string) => text.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}'’]+/gu) ?? [];
/** Every part of the name, each as one word or as two that were heard apart. */
const holds = (heard: string[], name: string) => wordsIn(name).map(sounds).filter(Boolean).every((part) => heard.some((w, i) => same(w, part) || same(w + (heard[i + 1] ?? ""), part)));

const DIGITS = new Map(LENT_LANGUAGES.flatMap((l) => lentWords(l)!.heard.digits.flatMap((all, i) => all.map((w) => [w.normalize("NFC"), String(i + 1)] as const))));
/** A no in any language takes the yes away. */
const NO = new Set(LENT_LANGUAGES.flatMap((l) => lentWords(l)!.heard.none.map((w) => w.normalize("NFC"))));
const digitsOf = (word: string) => DIGITS.get(word) ?? (/^\p{Nd}+$/u.test(word) ? [...word].map((d) => { const c = d.codePointAt(0)!; return indic(c) ? (c & 0x7f) - 0x66 : d; }).join("") : null);
/** The numbers in it, however they were written: "4827", "4 8 2 7", "four eight two seven", "चार आठ दो सात". */
export function numbersIn(text: string): string[] {
  const runs = [""]; for (const w of wordsIn(text)) { const d = digitsOf(w); if (d === null) runs.push(""); else runs[runs.length - 1] += d; }
  return runs.filter(Boolean);
}

export interface Expected { speaker: string; person: string; number: string; language: string }
/** Null when they said it. Otherwise what was missing. */
export function missing(text: string, e: Expected): Extract<LendNo, "quiet" | "number" | "names" | "yes"> | null {
  const all = wordsIn(text); if (all.length < 3) return "quiet";
  // A short number may stand in the sentence by itself, such as "18". Of the long ones there is one, and it is the one on the screen.
  const long = numbersIn(text).filter((n) => n.length > 2); if (long.length !== 1 || long[0] !== e.number) return "number";
  const heard = all.map(sounds), { all: groups } = lentWords(e.language)!.heard; if (!holds(heard, e.speaker) || !holds(heard, e.person)) return "names";
  const said = (w: string) => heard.some((h) => same(h, sounds(w)));
  return all.some((w) => NO.has(w.replace("’", "'"))) || !groups.every((group) => group.some(said)) ? "yes" : null;
}
