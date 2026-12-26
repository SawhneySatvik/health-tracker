import type { Command, Language } from "@taal/cards";
import commands from "../../../content/commands.json" with { type: "json" };
import signs from "../../../content/safety/signs.json" with { type: "json" };

export const SIGNS = ["despair", "emergency", "low_sugar", "starving", "dizzy", "sharp_pain"] as const;
export type Sign = (typeof SIGNS)[number];
export type Sorted = { is: "danger"; sign: Sign } | { is: "command"; command: Command } | { is: "talk"; hold: boolean };

const LATIN = /^[a-z0-9]+$/;
/** People spell Indian words in Latin letters in many ways. This brings the common ones together. */
const fold = (w: string) => !LATIN.test(w) ? w : w
  .replace(/ee/g, "i").replace(/oo/g, "u").replace(/(.)\1+/g, "$1").replace(/ph/g, "f").replace(/w/g, "v").replace(/z/g, "j").replace(/q/g, "k").replace(/(?<=[a-z])h(?=n)/g, "");

/** Same words, however they were typed: quotes, joiners, dots under letters, stretched vowels. */
export function plain(text: string): string[] {
  return text.normalize("NFD").replace(/[\u0300-\u036f\u093c\u09bc\u0a3c\u0abc\u0b3c]/g, "").normalize("NFC").toLowerCase()
    .replace(/[\u200b-\u200d\ufeff]/g, "").replace(/['’‘`´ʼ′]/g, "").replace(/\u0901/g, "\u0902")
    .replace(/[^\p{L}\p{M}\p{N}*_|]+/gu, " ").replace(/(\p{L})\1{2,}/gu, "$1$1").trim().split(/\s+/).filter(Boolean).map(fold);
}

interface One { words: string[]; start: boolean; end: boolean }
interface Line { parts: One[][]; not: One[] }
const one = (s: string): One => ({ start: s.startsWith("*"), end: s.endsWith("*"), words: s.replaceAll("*", "").split("_").flatMap((w) => plain(w)) });
const choice = (part: string) => part.split("|").filter(Boolean).map(one);
/** Parts apart by spaces, all needed. A part that begins with `!` may not be there: "get my sugar down" is a wish, not a sign. */
const line = (s: string): Line => { const all = s.trim().split(/\s+/); return { parts: all.filter((p) => !p.startsWith("!")).map(choice), not: all.filter((p) => p.startsWith("!")).flatMap((p) => choice(p.slice(1))) }; };

const word = (have: string, want: string, start: boolean, end: boolean) => start && end ? have.includes(want) : end ? have.startsWith(want) : start ? have.endsWith(want) : have === want;
/** Every place this part is found: where it starts and where it ends. */
function find(words: string[], part: One[]): [number, number][] {
  const at: [number, number][] = [];
  for (const o of part) for (let i = 0; o.words.length && i + o.words.length <= words.length; i++)
    if (o.words.every((w, k) => word(words[i + k], w, o.start && k === 0, o.end && k === o.words.length - 1))) at.push([i, i + o.words.length - 1]);
  return at;
}
/** True when every part is there, each in its own place, with at most five other words mixed in. */
function matches(words: string[], { parts, not }: Line): boolean {
  if (find(words, not).length) return false;
  const places = parts.map((p) => find(words, p));
  if (places.some((p) => !p.length)) return false;
  const go = (i: number, used: [number, number][], low: number, high: number): boolean => i === places.length
    ? high - low + 1 - used.reduce((n, [a, b]) => n + b - a + 1, 0) <= 5
    : places[i].some((p) => used.every(([a, b]) => p[1] < a || p[0] > b) && go(i + 1, [...used, p], Math.min(low, p[0]), Math.max(high, p[1])));
  return go(0, [], Infinity, -Infinity);
}

const DANGER = SIGNS.map((sign) => [sign, Object.entries(signs.signs[sign]).flatMap(([lang, lines]) => lines.map((l) => ({ lang, line: line(l) })))] as const);
const phrase = (s: string) => plain(s).join(" ");
const POLITE = [...new Set(Object.values(commands.polite).flat().map(phrase))].sort((a, b) => b.length - a.length);
const COMMAND = new Map<string, Command>();
for (const [command, byLanguage] of Object.entries(commands.commands)) for (const s of Object.values(byLanguage).flat()) COMMAND.set(phrase(s), command as Command);
const STOPS = Object.values(commands.commands.stop).flat().map(one);

/** Looks for a sign of danger, whatever else is said. Every language is tried, because people mix them. */
export function danger(text: string): Sign | null {
  const words = plain(text);
  return DANGER.find(([, lines]) => lines.some((l) => matches(words, l.line)))?.[0] ?? null;
}

const strip = (s: string) => {
  let left = ` ${s} `, before = "";
  while (left !== before) { before = left; for (const p of POLITE) left = left.replace(` ${p} `, " "); }
  return left.trim();
};

/** What a sentence is. Danger is looked for first, in every sentence, whatever else it holds. */
export function sort(text: string, _language: Language = "en"): Sorted {
  const sign = danger(text);
  if (sign) return { is: "danger", sign };
  const words = plain(text), whole = words.join(" ");
  const command = COMMAND.get(whole) ?? COMMAND.get(strip(whole)) ?? twice(strip(whole));
  if (command) return { is: "command", command };
  return { is: "talk", hold: find(words, STOPS).length > 0 };
}
/** "ruko ruko", "slower, slower" */
function twice(s: string): Command | undefined {
  const words = s.split(" "), half = words.length / 2;
  return Number.isInteger(half) && half > 0 && words.slice(0, half).join(" ") === words.slice(half).join(" ") ? COMMAND.get(words.slice(0, half).join(" ")) : undefined;
}
