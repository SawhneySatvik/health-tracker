// The doctor's page in a language the app itself may not speak yet, and the person's own words on it.
// Its fixed words were written once by Sarvam's model, checked by code and read back in English (DoctorWords.json), so the page costs nothing,
// works without a signal, and no fixed line can go missing. Only what the person wrote themselves is translated when it is asked for.
import type { Language } from "@taal/cards";
import table from "../../../content/medicines/table.json";
import { DoctorBack, hide, LONGEST_LINE, MOST_LETTERS, MOST_LINES, needsWords, ordinary, sameNumbers, unhide, type DoctorAsk, type Hidden } from "@/doctor-turn";
import { fill, type Say, type WordKey } from "../shell/words";
import en from "../../../content/words/en.json";
import kept from "./DoctorWords.json";

export type PaperWords = Partial<Record<WordKey, string>>;
/** English comes from the app itself. */
export const paperWords = (l: Language): PaperWords => (l === "en" ? en : (kept as Record<Exclude<Language, "en">, PaperWords>)[l]);

/** `say` for another language. A line that is missing, or whose numbers aren't the ones on the original, shows the original. */
export function sayIn(words: PaperWords, original: Say): Say {
  return (key, blanks) => { const was = original(key, blanks), text = words[key], now = text === undefined ? was : ordinary(fill(text, blanks)); return sameNumbers(was, now) ? now : was; };
}

/** Medicines people here are often allergic to, or take without a strip in hand. The person's own list and the table of cautions are added to it. */
const OFTEN = "paracetamol crocin dolo calpol combiflam disprin aspirin ecosprin ibuprofen brufen diclofenac voveran nimesulide penicillin amoxicillin amoxycillin augmentin ampicillin azithromycin azithral cefixime ciprofloxacin norfloxacin ofloxacin metronidazole flagyl doxycycline sulfa septran bactrim cetirizine levocetirizine allegra montelukast avil omeprazole omez pantoprazole pantop pan rantac ranitidine digene gelusil telmisartan telma amlodipine losartan ramipril atenolol metoprolol atorvastatin atorva rosuvastatin clopidogrel thyronorm eltroxin thyroxine levothyroxine prednisolone wysolone cortisone tramadol codeine morphine iodine";
const MEDICINES = new Set([...OFTEN.split(" "), ...table.medicines.flatMap((m) => m.match)].map((w) => w.toLowerCase()));
export const isMedicine = (word: string) => MEDICINES.has(word.toLowerCase());

/** What came of asking. `words` holds a translation for each line that passed every check. */
export type Own = { is: "done"; words: Record<string, string>; left: number } | { is: "offline" | "resting" | "lost" };
/** The lines that have to be sent, with everything private or exact taken out of them. A line that can't be sent safely counts as left. */
export function toSend(lines: readonly string[], to: Language, names: readonly string[]): { sent: { was: string; hidden: Hidden }[]; left: number } {
  const all = [...new Set(lines)].map((was) => ({ was, hidden: hide(was, names, isMedicine) })), need = all.filter((x) => !x.hidden || needsWords(x.hidden.line, to));
  const sent: { was: string; hidden: Hidden }[] = []; let letters = 0;
  for (const { was, hidden } of need) if (hidden && hidden.line.length <= LONGEST_LINE && sent.length < MOST_LINES && letters + hidden.line.length <= MOST_LETTERS) { sent.push({ was, hidden }); letters += hidden.line.length; }
  return { sent, left: need.length - sent.length };
}
export async function askOwn(lines: readonly string[], to: Language, names: readonly string[], signal?: AbortSignal): Promise<Own> {
  const { sent, left } = toSend(lines, to, names);
  if (!sent.length) return { is: "done", words: {}, left };
  if (!navigator.onLine) return { is: "offline" };
  try {
    const ask: DoctorAsk = { to, lines: sent.map((s) => s.hidden.line) };
    const r = await fetch("/api/doctor", { method: "POST", body: JSON.stringify(ask), signal: AbortSignal.any([AbortSignal.timeout(28_000), ...(signal ? [signal] : [])]) });
    if (!r.ok) return { is: ((await r.json().catch(() => ({}))) as { resting?: string }).resting ? "resting" : "lost" };
    const back = DoctorBack.parse(await r.json()).lines, words = Object.fromEntries(sent.flatMap((s, n) => { const now = unhide(s.was, s.hidden, back[n] ?? null); return now ? [[s.was, now]] : []; }));
    return { is: "done", words, left: left + sent.length - Object.keys(words).length };
  } catch { return { is: navigator.onLine ? "lost" : "offline" }; }
}
