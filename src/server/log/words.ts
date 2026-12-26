import "server-only";
import type { Language } from "@taal/cards";
import { plain } from "@taal/rules";
import file from "../../../content/food/words.json" with { type: "json" };

/** One word or number of the sentence, with its place in it. */
export interface Token {
  raw: string;
  /** Folded, so that spellings meet. */ word: string;
  /** Set when it was written in digits. */ n?: number;
  from: number; to: number;
  /** A comma or a full stop stands before it. */ gap: boolean;
  /** A slash stands before it, as in 128/84. */ slash: boolean;
  /** Its part of the sentence ends in a question mark. */ asks: boolean;
}
/** From the first token up to, but not including, the last. */
export interface Span { from: number; to: number }
interface One { word: string; start: boolean; end: boolean }
interface Phrase { ones: One[]; language: string }
export type List = Phrase[];

export const WORDS = file;
/** Zero in each Indian script. The digits follow it. */
const ZEROS = [0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66];
const digits = (s: string) => s.replace(/\p{Nd}/gu, (c) => { const at = c.codePointAt(0)!, zero = ZEROS.find((z) => at >= z && at < z + 10); return zero ? String(at - zero) : c; });
const fold = (s: string) => plain(s).join("");
const LATIN = /[a-z]/;

const SOUTH = ["ta", "te", "kn", "ml"];
/** Languages whose Latin spellings count here. People mix their own with English; in the north, with Hindi too. */
const near = (language: Language) => ["all", language, "en", ...(SOUTH.includes(language) ? [] : ["hi"])];

/** Reads a list from the file. A star stands for any letters. The longest phrases come first. */
export function list(from: string | Partial<Record<string, string>>): List {
  const by = typeof from === "string" ? { all: from } : from;
  return Object.entries(by).flatMap(([language, words]) => words!.split(",").map((phrase) => ({
    language, ones: phrase.trim().split(/\s+/).map((w) => ({ word: fold(w.replaceAll("*", "")), start: w.startsWith("*"), end: w.endsWith("*") })).filter((o) => o.word),
  }))).filter((p) => p.ones.length).sort((a, b) => b.ones.length - a.ones.length);
}
/** `true` for the person's own language only: "he" is a man in English and "is" in Hindi. */
export interface In { language: Language; own?: boolean }
const fits = (have: string, o: One) => (o.start ? have.length > o.word.length && have.endsWith(o.word) : o.end ? have.startsWith(o.word) : have === o.word);

/** How many tokens of `t`, from `i`, make a phrase of this list. 0 when none do. */
export function at(l: List, t: Token[], i: number, { language, own }: In, end = t.length): number {
  const mine = own ? ["all", language] : near(language);
  const p = l.find((p) => i + p.ones.length <= end && p.ones.every((o, k) => fits(t[i + k].word, o)) && (!LATIN.test(p.ones[0].word) || mine.includes(p.language)));
  return p?.ones.length ?? 0;
}
/** Every place in `s` where the list is found. */
export function all(l: List, t: Token[], s: Span, o: In): Span[] {
  const found: Span[] = [];
  for (let i = s.from; i < s.to; i++) { const n = at(l, t, i, o, s.to); if (n) { found.push({ from: i, to: i + n }); i += n - 1; } }
  return found;
}
export const has = (l: List, t: Token[], s: Span, o: In) => all(l, t, s, o).length > 0;
/** Which of several lists is found first in `s`. The longest phrase wins where two start together. */
export function which<K extends string>(lists: Record<K, List>, t: Token[], s: Span, o: In): { key: K; span: Span } | null {
  let best: { key: K; span: Span } | null = null;
  for (const key of Object.keys(lists) as K[]) for (const span of all(lists[key], t, s, o))
    if (!best || span.from < best.span.from || (span.from === best.span.from && span.to > best.span.to)) best = { key, span };
  return best;
}
export const lists = <K extends string>(from: Record<K, string>) => Object.fromEntries(Object.entries(from).map(([k, v]) => [k, list(v as string)])) as Record<K, List>;

export const UNITS = lists(file.units), CLOCK = lists(file.clock);
const GLUED = [...Object.values(UNITS), ...Object.values(CLOCK)].flat().filter((p) => p.ones.length === 1).map((p) => p.ones[0].word);
const BEFORE_DIGITS = [...list(file.is_about.pressure), ...list(file.is_about.sugar)].map((p) => p.ones[0].word);
const PIECE = /\d+(?:,\d{3})+|\d+(?:[.:]\d+)?|[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}\u200b-\u200d'’`´]*|[^\s]/gu;

/** Cuts a sentence into words and numbers, and remembers where each one stood. */
export function tokens(text: string): Token[] {
  const s = digits(text).replace(/½/g, " 1/2").replace(/¼/g, " 1/4").replace(/¾/g, " 3/4"), out: Token[] = [];
  let gap = false, slash = false;
  const add = (raw: string, from: number, n?: number) => { out.push({ raw, word: n === undefined ? fold(raw) : raw, n, from, to: from + raw.length, gap: gap && out.length > 0, slash, asks: false }); gap = slash = false; };
  const pieces = [...s.matchAll(PIECE)];
  for (let i = 0; i < pieces.length; i++) {
    const raw = pieces[i][0], from = pieces[i].index, next = pieces[i + 1];
    if (/^\d/.test(raw)) {
      // Half and quarter written with a slash. Every other slash keeps two numbers apart.
      const part = /^([13])\/([24])(?!\d)/.exec(s.slice(from)), glued = next && next.index === from + raw.length ? fold(next[0]) : "";
      if (part && raw.length === 1 && Number(part[1]) < Number(part[2])) { const before = out.at(-1), v = Number(part[1]) / Number(part[2]); if (before?.n !== undefined && !gap && Number.isInteger(before.n)) { before.n += v; before.to = from + 3; } else add(part[0], from, v); i += 2; continue; }
      // "23C" is a bus and "500ml" is an amount.
      if (glued && /^[a-z]/i.test(next[0]) && !GLUED.includes(glued)) { add(raw + next[0], from); i++; continue; }
      if (raw.includes(":")) add(raw, from); else add(raw, from, Number(raw.replaceAll(",", "")));
    } else if (/^[\p{L}\p{M}\p{N}]/u.test(raw)) {
      const cut = /^(\D+?)(\d+(?:\.\d+)?)$/u.exec(raw), own = /^(.+)['’`´](s|ll)$/i.exec(raw);
      if (cut && BEFORE_DIGITS.includes(fold(cut[1]))) { add(cut[1], from); add(cut[2], from + cut[1].length, Number(cut[2])); }
      // "my son's" is about a thing he has, and "I'll" is a plan.
      else if (own) { add(own[1], from); out.push({ raw: own[2], word: own[2].toLowerCase() === "ll" ? "will" : "s", from: from + own[1].length, to: from + raw.length, gap: false, slash: false, asks: false }); }
      else if (fold(raw)) add(raw, from);
    } else if (raw === "/") slash = true;
    else if (/[,;.!।|\n]/.test(raw) || (raw === "-" && /\s/.test(s[from - 1] ?? " "))) gap = true;
    else if (raw === "?") { gap = true; for (let k = out.length - 1; k >= 0; k--) { out[k].asks = true; if (out[k].gap) break; } }
  }
  return out;
}
/** Where a piece that was copied out of the sentence stands in it. Nothing when it isn't there. */
export function places(piece: string, t: Token[]): Span[] {
  const p = tokens(piece); if (!p.length) return [];
  return t.map((_, i) => ({ from: i, to: i + p.length })).filter((s) => s.to <= t.length && p.every((x, k) => x.word === t[s.from + k].word));
}
export const said = (text: string, t: Token[], s: Span) => (s.to > s.from ? text.slice(t[s.from].from, t[s.to - 1].to) : "");
export const inside = (a: Span, b: Span) => a.from >= b.from && a.to <= b.to;
