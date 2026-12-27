import type { Command, Language } from "@taal/cards";
import commands from "../../../content/commands.json" with { type: "json" };
import signs from "../../../content/safety/signs.json" with { type: "json" };

export const SIGNS = ["despair", "emergency", "low_sugar", "starving", "dizzy", "sharp_pain"] as const;
export type Sign = (typeof SIGNS)[number];
export type Sorted = { is: "danger"; sign: Sign } | { is: "command"; command: Command } | { is: "talk"; hold: boolean };

const LATIN = /^[a-z0-9]+$/;
/** People spell Indian words in Latin letters in many ways. This brings the common ones together. */
const fold = (w: string) => !LATIN.test(w) || /^\d+$/.test(w) ? w : w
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

const signIn = (words: string[]) => DANGER.find(([, lines]) => lines.some((l) => matches(words, l.line)))?.[0] ?? null;
const SLEEPLESS = signs.sleepless.map((s) => plain(s));
/** "Can't sleep, do the breathing one": the "can't" is about sleep. Only these words, side by side, are left out. */
function awake(words: string[]): string[] {
  for (const p of SLEEPLESS) for (let i = 0; i + p.length <= words.length; i++) if (p.every((w, k) => words[i + k] === w)) return awake([...words.slice(0, i), "·", ...words.slice(i + p.length)]);
  return words;
}
const ASIDE = signs.harmless.aside.map(plain), ALONE = signs.harmless.alone.map(plain).sort((a, b) => b.length - a.length), BESIDE = new Set(signs.harmless.beside.flatMap(plain));
const cut = (words: string[], phrases: string[][]): string[] => {
  for (const p of phrases) for (let i = 0; i + p.length <= words.length; i++) if (p.every((w, k) => words[i + k] === w)) return cut([...words.slice(0, i), "·", ...words.slice(i + p.length)], phrases);
  return words;
};
/** "Two rounds" and "when do I breathe in" hold a danger word and are none. They stand aside only when nothing else is said: "I can't breathe in" and "two rounds and my head is spinning" stop. */
function harmless(words: string[]): string[] {
  const left = cut(words, ASIDE), rest = cut(left, ALONE);
  return rest !== left && rest.every((w) => w === "·" || BESIDE.has(w)) ? [] : left;
}
// A meter under 70 is a sign by itself. The number has to belong to the sugar: "tea with sugar and 20 push-ups" doesn't.
const SUGAR = new Set(["sugar", "sugars", "suger", "shugar", "glucose", "glukoj", "शुगर", "शूगर", "ग्लूकोज", "ग्लूकोस", "சுகர்", "సుగర్", "షుగర్", "ಶುಗರ್", "ഷുഗർ", "সুগার", "શુગર", "ਸ਼ੂਗਰ", "ਸ਼ੁਗਰ", "ସୁଗାର"].flatMap(plain));
const BETWEEN = new Set(`my the its it blood level levels reading reads read is was are came comes coming at of now just today only about around right from to dropped dropping fell gone went down low checked tested showing shows show says said fasting random before after food meal eating breakfast lunch dinner morning evening night
  hai tha thi aaya aayi aya ayi aa raha rahi gaya gayi ho meri mera ki ka abhi sirf bas aaj subah khali pet khane ke baad pehle
  है था थी आया आई आयी आ रहा रही गया गई हो मेरी मेरा की का अभी सिर्फ बस आज सुबह खाली पेट खाने के बाद पहले`.split(/\s+/).flatMap(plain));
const UNIT = new Set("g gm gms gram grams kg kilo kilos ml litre litres percent % cal calories kcal min mins minute minutes hour hours day days week weeks month months year years rs rupees points point times spoon spoons teaspoon teaspoons reps push squats steps ग्राम किलो मिनट घंटे दिन साल रुपये चम्मच".split(" ").flatMap(plain));
export const saysSugar = (text: string) => plain(text).some((w) => SUGAR.has(w) || /^hypo/.test(w));
function lowReading(text: string): boolean {
  // "7:30", "5.6" and "120/80" are not a reading. Other scripts write the same digits.
  const words = plain(text.replace(/[\u0966-\u096f\u09e6-\u09ef\u0a66-\u0a6f\u0ae6-\u0aef\u0b66-\u0b6f\u0be6-\u0bef\u0c66-\u0c6f\u0ce6-\u0cef\u0d66-\u0d6f]/g, (d) => String((d.charCodeAt(0) - 0x966) % 0x80 % 10)).replace(/\d+(?:[.:/]\d+)+/g, "·"));
  const low = (i: number) => /^\d\d$/.test(words[i] ?? "") && +words[i] >= 20 && +words[i] < 70 && !UNIT.has(words[i + 1] ?? ""), number = (w: string) => /^\d+$/.test(w);
  return words.some((w, i) => {
    if (!SUGAR.has(w)) return false;
    for (let k = i + 1; k <= i + 8 && k < words.length; k++) { if (low(k)) return true; if (!BETWEEN.has(words[k]) && !number(words[k]) && !(words[k] === "and" && ["it", "nov"].includes(words[k + 1]))) break; }
    const next = words[i + 1];
    if (next !== undefined && !BETWEEN.has(next)) return false;
    for (let k = i - 1; k >= i - 4 && k >= 0; k--) { if (low(k)) return true; if (!BETWEEN.has(words[k])) break; }
    return false;
  });
}
/** Looks for a sign of danger, whatever else is said. Every language is tried, because people mix them. */
export function danger(text: string): Sign | null {
  const words = plain(text), sign = signIn(words);
  return (sign && signIn(awake(harmless(words)))) ?? (lowReading(text) ? "low_sugar" : null);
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
