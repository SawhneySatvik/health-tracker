import "server-only";
import type { Language } from "@taal/cards";
import { medicineRow, plain, type Medicine } from "@taal/rules";
import { all, at, has, list, WORDS, type Span, type Token } from "./words.ts";

const MEDICINE = list(WORDS.is_about.medicine);
const CATEGORY = Object.entries(WORDS.category).map(([rows, words]) => ({ rows: rows.split(","), words: list(words) }));
const NOISE = list(WORDS.fill);
/** Consonants in the order every Indian script keeps them, from "ka" to "ha". Letters that sound alike share a mark. */
const SOUNDS = "KKGGNSSSSNTTDDNTTDDNNPPBBMYRRLLLVSSSH";
/** Malayalam letters that stand for a consonant with no vowel. */
const CHILLU: Record<string, string> = { "ൺ": "N", "ൻ": "N", "ർ": "R", "ൽ": "L", "ൾ": "L" };
const LATIN: [RegExp, string][] = [[/ch|sh/g, "S"], [/ph|f/g, "P"], [/x/g, "KS"], [/c(?=[eiy])/g, "S"], [/[cqk]/g, "K"], [/[jsz]/g, "S"], [/w/g, "V"]];

interface Letter { sound: string; /** 2: a vowel is written after it. 1: only a short one, which people add or leave out: "gilaikomet". */ vowel: 0 | 1 | 2 }
/** The consonants of a word, so that "टेल्मा" finds Telma. h and y are left out: people write them in too many ways. */
function letters(word: string): Letter[] {
  const out: Letter[] = [];
  const add = (sound: string) => { const last = out.at(-1); if (last?.sound !== sound || last.vowel) out.push({ sound, vowel: 0 }); };
  const vowel = (v: 1 | 2) => { const last = out.at(-1); if (last && last.vowel < v) last.vowel = v; };
  for (const c of LATIN.reduce((w, [from, to]) => w.replace(from, to), word).replace(/[gtdpbvmnrl]/g, (x) => x.toUpperCase())) {
    const code = c.codePointAt(0)!, at = code & 0x7f, indian = code >= 0x900 && code < 0xd80;
    if (CHILLU[c]) add(CHILLU[c]);
    else if (indian && at === 2) add("N");
    else if (indian && at >= 0x15 && at <= 0x39) { if (!/[HY]/.test(SOUNDS[at - 0x15])) add(SOUNDS[at - 0x15]); }
    else if (indian ? (at >= 5 && at < 0x15) || (at >= 0x3e && at < 0x4d) : /[eiouy]/.test(c)) vowel(at === 0x3f || at === 0x41 ? (indian ? 1 : 2) : 2);
    else if (c === "a") vowel(1);
    else if (/[A-Z]/.test(c)) add(c);
  }
  return out;
}
const TAMIL = /[\u0b80-\u0bff]/, EAST = /[\u0980-\u09ff\u0b00-\u0b7f]/, HARD: Record<string, string> = { G: "K", D: "T", B: "P" };
/** The same name, as somebody heard it. "দিলাম" (I gave) is close to Telma, but it starts softly, and has a vowel where the name has none. */
export function sameName(heard: string, name: string): boolean {
  // Tamil writes g like k, d like t and b like p. Bengali and Odia write v like b.
  const both = heard + name, sound = ({ sound: s }: Letter) => (TAMIL.test(both) ? HARD[s] ?? s : EAST.test(both) && s === "V" ? "B" : s), a = letters(heard), b = letters(name);
  return a.length >= 3 && a.length === b.length && a.every((l, i) => sound(l) === sound(b[i]) && (i === a.length - 1 || l.vowel < 2 || b[i].vowel > 0));
}
/** Words everyone uses. None of them is a medicine, whatever it sounds like. */
const COMMON = [WORDS.did, WORDS.ate, WORDS.will, WORDS.no, WORDS.people, WORDS.me, WORDS.fill, WORDS.is_about.medicine, ...Object.values(WORDS.gave)].flatMap((l) => list(l as string)).filter((p) => p.ones.length === 1);
const common = (t: Token, language: Language) => at(COMMON, [t], 0, { language }) > 0;
const own = (m: Medicine) => `${m.name} ${m.ingredient}`.split(/[^\p{L}\p{M}]+/u).filter((w) => w.length >= 4);

export type Which = { is: "one"; medicine: Medicine; sure: "said" | "guess" } | { is: "several"; medicines: Medicine[] } | { is: "new" } | { is: "none" };
/** Which of the person's own medicines was meant. Never one that isn't on their list. */
export function whichMedicine(t: Token[], s: Span, medicines: Medicine[], language: Language, near = s): Which {
  const active = medicines.filter((m) => m.active), o = { language };
  const plainWords = all(MEDICINE, t, s, o), rest = t.slice(s.from, s.to).filter((x, k) => x.n === undefined && !plainWords.some((p) => s.from + k >= p.from && s.from + k < p.to));
  const by = (same: (said: string, name: string) => boolean, words = rest) => active.filter((m) => own(m).some((w) => words.some((x) => same(x.word, w.toLowerCase()))));
  const exact = by((a, b) => a === plain(b).join("")), found = exact.length ? exact : by(sameName, rest.filter((x) => !common(x, language)));
  if (found.length === 1) return { is: "one", medicine: found[0], sure: "said" };
  if (found.length) return { is: "several", medicines: found };
  const kind = CATEGORY.find((c) => has(c.words, t, s, o)), spoken = has(MEDICINE, t, near, o);
  // "BP ki goli" is a kind of medicine, not a name. "My BP is 142" is no medicine at all: somebody has to say the word.
  if (kind && spoken) { const mine = active.filter((m) => kind.rows.includes(medicineRow(m)?.id ?? "")); return mine.length === 1 ? { is: "one", medicine: mine[0], sure: "guess" } : mine.length ? { is: "several", medicines: mine } : { is: "new" }; }
  const named = !kind && rest.some((x) => !has(NOISE, [x], { from: 0, to: 1 }, o) && x.word.length > 2);
  if (named) return { is: "new" };
  if (!spoken) return { is: "none" };
  if (!active.length) return { is: "new" };
  return active.length === 1 ? { is: "one", medicine: active[0], sure: "guess" } : { is: "several", medicines: active };
}
