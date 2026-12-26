import "server-only";
import type { Language } from "@taal/cards";
import { plain } from "@taal/rules";
import { lengths, numbersIn } from "../log/numbers.ts";
import { clocks, PARTS, type Part } from "../log/times.ts";
import { all, list, tokens, WORDS, type Span } from "../log/words.ts";

const HOUR: Record<Part, (m: number) => number> = { morning: (m) => m % 720, noon: (m) => (m % 720) + 720, afternoon: (m) => (m % 720) + 720, evening: (m) => (m % 720) + 720, /** "Two at night" is after midnight. */ night: (m) => (m % 720 < 300 ? m % 720 : (m % 720) + 720) };
/**
 * The hours at which someone takes a medicine, read by code and never by the model: a wrong one would be a wrong reminder.
 * "At 8" alone could be either half of the day, so it is left out and asked again.
 */
export function hoursIn(words: string, language: Language, bare: boolean): string[] {
  const t = tokens(words), whole: Span = { from: 0, to: t.length }, found = clocks(t, whole, language, bare);
  const parts = (Object.keys(PARTS) as Part[]).flatMap((part) => all(PARTS[part], t, whole, { language }).map((span) => ({ part, span }))).sort((a, b) => a.span.from - b.span.from);
  // "Subah chhe baje, raat nau baje", or "8 in the morning and 9 at night": the part comes before every hour, or after every one.
  const before = parts.length > 0 && found.length > 0 && parts[0].span.from < found[0].span.from;
  const of = (i: number) => { const s = found[i].span; return before ? parts.findLast((p) => p.span.from < s.from) : parts.find((p) => p.span.from >= s.from && (!found[i + 1] || p.span.from < found[i + 1].span.from)) ?? parts.find((p) => p.span.from >= s.from); };
  const minutes = found.map((c, i) => {
    if (c.half) return (c.minutes % 720) + (c.half === "pm" ? 720 : 0);
    if (c.minutes >= 780 || /^0\d:/.test(t[c.span.from].raw)) return c.minutes;
    const p = of(i); return p ? HOUR[p.part](c.minutes) : null;
  });
  return [...new Set(minutes.filter((m): m is number => m !== null))].sort((a, b) => a - b).slice(0, 8).map((m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
}
const AT = list(WORDS.at);
/** "Telma 40 at 9 in the morning" is a name and an hour. Only the name is kept, strength and all. */
export function nameOnly(words: string, language: Language): string {
  const t = tokens(words), whole: Span = { from: 0, to: t.length }, cut = Math.min(...[...clocks(t, whole, language), ...(Object.keys(PARTS) as Part[]).flatMap((p) => all(PARTS[p], t, whole, { language }).map((span) => ({ span }))), ...all(AT, t, whole, { language }).map((span) => ({ span }))].map((x) => x.span.from));
  return (cut < t.length ? words.slice(0, t[cut].from) : words).trim().replace(/[,\s]+$/, "");
}
const DAY = new Set("day days din dino dinon दिन दिनों நாள் நாட்கள் நாளு రోజు రోజులు ದಿನ ದಿನಗಳು ദിവസം दिवस દિવસ দিন ਦਿਨ ଦିନ".split(" ").flatMap(plain));
const UNIT = new Set("a an and in of week each minutes minute min mins hour hours about hafte hafta mein aur roz har ek ghanta ghante minat हफ़्ते हफ्ते में और रोज़ रोज हर एक घंटा घंटे मिनट".split(" ").flatMap(plain));
/** "Five days, 40 minutes", read by code: a model left one of the two out now and then. */
export function howLong(words: string, language: Language): { days?: number; minutes?: number; only: boolean } {
  const t = tokens(words), whole: Span = { from: 0, to: t.length };
  const days = numbersIn(t, whole, language).filter((n) => n.to < t.length && !t[n.to].gap && plain(t[n.to].raw).some((w) => DAY.has(w)) && Number.isInteger(n.n) && n.n >= 1 && n.n <= 7), long = lengths(t, whole, language).filter((l) => l.n >= 5 && l.n <= 180);
  // Nothing but numbers, days and minutes in it.
  const only = t.every((x) => x.n !== undefined || plain(x.raw).every((w) => DAY.has(w) || UNIT.has(w)) || [...long, ...days].some((l) => t.indexOf(x) >= l.from && t.indexOf(x) < l.to));
  return { only, ...(days.length === 1 && { days: days[0].n }), ...(long.length === 1 && { minutes: Math.round(long[0].n) }) };
}
