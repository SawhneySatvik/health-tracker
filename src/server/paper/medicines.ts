import "server-only";
import { medicineRow } from "@taal/rules";
import type { PaperMedicine } from "@/paper-turn.ts";
import { inLatin } from "./spelled.ts";

// Which lines of a paper name a medicine. Rules only, no model: what is written on a paper can't tell anybody what to do, and a name that isn't on it can't come out.

/** What kind of medicine the next word is: "Tab.", "Cap", "सिरप". */
const KINDS = "tab(?:let)?s?|cap(?:sule)?s?|syp|syr|syrup|susp(?:ension)?|inj(?:ection)?|oint(?:ment)?|cream|gel|lotion|(?:eye |ear )?drops?|sachet|pow(?:der)?|inhaler|spray|टैब(?:लेट)?|टेब(?:लेट)?|टॅब(?:लेट)?|गोली|गोळी|कैप(?:्सूल)?|कॅप(?:्सूल)?|सिरप|सीरप|इंज(?:ेक्शन)?|मलहम|क्रीम|டேப்(?:லெட்)?|மாத்திரை|టాబ్(?:లెట్)?|ట్యాబ్(?:లెట్)?|మాత్ర|ট্যাব(?:লেট)?|বড়ি|ટેબ(?:લેટ)?|ગોળી|ಟ್ಯಾಬ್(?:ಲೆಟ್)?|ಮಾತ್ರೆ|ടാബ്(?:ലെറ്റ്)?|ഗുളിക|ਟੈਬ(?:ਲੇਟ)?|ਗੋਲੀ|ଟାବ(?:ଲେଟ)?|ବଟିକା";
const KIND = new RegExp(`^(?:${KINDS})(?:[.:]\\s*|\\s+)(?=\\S)`, "iu"), EACH = new RegExp(`(?<=[\\s,;+&(])(?:${KINDS})(?:[.:]\\s*|\\s+)(\\p{L}[\\p{L}\\p{M}]{2,})`, "giu");
/** Alone, "T." and "C." could be somebody's name, so they need a dose too. */
const LETTER = /^[TC]\.\s*(?=\p{Lu})/u;
const NUMBER = /^(?:[([]?(?:\d{1,2}|[०-९]{1,2}|[ivx]{1,4})[.):\]]\s*|[-•●▪→>✓]\s*|\d{1,2},?\s+(?=\p{L}))+/iu, VERB = /^(?:continue|cont\.?|start|add|take|give|use|plus|new|also)\s+(?=\S)/i;

const AMOUNT = "\\d+(?:[.,/]\\d+)*\\s*(?:mg|mcg|µg|μg|ug|gm?|ml|iu|units?|k|lakh|मि\\.?\\s?ग्रा|मि\\.?\\s?ली|मिग्रा|मिली|एमजी|एमएल|यूनिट)(?![\\p{L}])";
const STRENGTH = new RegExp(`${AMOUNT}(?!\\s*/\\s*d)`, "iu");
/** Nobody measures a drink in milligrams, but water comes in ml. */
const SMALL = /\d\s*(?:mg|mcg|µg|μg|iu|units?)(?!\s*\/\s*d)(?!\p{L})/iu;
const COUNT = /(?:^|[^\d-])[\doOxX½¼]{1,2}\s*[-–+]\s*[\doOxX½¼]{1,2}\s*[-–+]\s*[\doOxX½¼]{1,2}(?![\d-])/u;
const OFTEN = /\b(?:od|o\.d|bd|b\.d|bid|tds|tid|qid|qds|hs|h\.s|sos|prn|stat|once|twice|thrice|daily|weekly|at (?:night|bedtime)|(?:before|after|with) (?:food|meals?|breakfast|lunch|dinner)|empty stomach|a day)\b|सुबह|शाम|रात|दोपहर|रोज़|दिन में|खाने (?:के|से)|नाश्ते|खाली पेट/iu;
/** What a reader puts where it could not see a count. It was guessing, and so would we be. */
const GUESSED = /(?:^|\s)x\s*[-–]\s*x\s*[-–]\s*x(?!\p{L})/iu;

/** The paper says not to take it, or it brings a rash. It is never offered. */
const STOP = /\b(?:stop(?:ped)?|discontinued?|withh(?:old|eld)|hold|allerg\w*|(?:do not|don['’]?t|never) (?:take|use)|not to (?:take|be taken))\b|बंद|(?:न|ना|नहीं) (?:लें|लेना|लेनी)|एलर्जी|^\W*avoid\b/iu;
const STOP_HERE = /^(?:stop(?:ped)?|discontinued?|do not take|avoid|allerg(?:y|ies)(?: to)?|बंद(?: करें)?|एलर्जी)\W*$/iu;
const LIST_HERE = /^(?:rx|r\/x|℞|medicines?|medications?|treatment|दवा(?:एँ|एं|इयाँ|ई)?|औषधि)\W*$|^(?:(?:s\.?\s?r?\.?\s?no\.?|no\.?),?\s*)?(?:name of )?(?:medicines?|medications?|drugs?|दवा)[^,]{0,10},/iu;
const REST_HERE = /^(?:advice|diet|review|follow[- ]?up|investigations?|tests?|notes?|सलाह|जाँच|जांच|परहेज़?)\W*$/iu;

/** What stands for something that could not be read. Nobody writes it in a name. */
const HALF = /[?…\ufffd*_~#[\]{}<>]|\.{2,}|illegible|unclear|unreadable|अस्पष्ट/iu;
/** Not a name, though it can stand where a name does. */
const NOT_NAME = /^(?:od|bd|bid|tds|tid|qid|qds|hs|sos|prn|stat|ac|pc|x|for|after|before|with|at|on|in|is|the|and|once|twice|thrice|daily|weekly|morning|evening|night|noon|bedtime|empty|food|meals?|days?|weeks?|months?|per|as|to|from|take|give|one|two|half|same|dose|सुबह|शाम|रात|दोपहर|रोज़|दिन|खाने|नाश्ते|खाली|को|के|से|और|एक|दो|आधी|गोली)$/iu, UNIT = /^(?:mg|mcg|µg|μg|ug|gm?|ml|iu|units?|मि\.?ग्रा\.?|मि\.?ली\.?|मिग्रा|मिली|एमजी|यूनिट)$/iu;
/** Measured, and not a medicine. */
const TESTS = /^(?:sugar|glucose|cholesterol|creatinine|urea|sodium|salt|protein|calories|caffeine|triglycerides|calcium intake)\b/i;
/** The few names that have a number of their own. In every other name a number is a strength. */
const OWN_NUMBER = /^(?:b1|b2|b3|b5|b6|b7|b9|b12|d2|d3|k1|k2|q10|omega-?3)$/i;
/** What comes after the strength and still belongs to the name: "Glycomet 500 GP". */
const TAIL = /^[A-Z]{1,3}\d{0,3}$/, WORD = /^(\p{L}[\p{L}\p{M}]*(?:[-'’.+/]\p{L}[\p{L}\p{M}]*)*)[-/]?(\d[\d./]*)?$/u;

type Here = "list" | "stop" | "rest" | null;
export type Found = { is: "medicine"; medicine: PaperMedicine } | { is: "unsure" | "stop" };

/** The name alone, and where it ends. Null when it can't be made out, and then nothing is offered in its place. */
function nameIn(text: string): { name: string; next: string } | null {
  const words: string[] = [], all = text.split(/\s+/); let strength = false, at = 0;
  for (; at < all.length && words.length < 5; at++) {
    const raw = all[at], w = raw.replace(/^['"‘’“”.]+|['"‘’“”.,;:]+$/gu, ""), ends = /[,;:]$/.test(raw); if (!w || /^[(（]/.test(raw) || /^[-–—:=+]+$/.test(raw)) break;
    if (HALF.test(w)) return null;
    if (strength && UNIT.test(w)) { if (ends) break; continue; }
    if (words.length && !strength && /^\d/.test(w)) { strength = true; if (ends) break; continue; }
    if ((strength && !TAIL.test(w)) || NOT_NAME.test(w.replace(/\./g, "").normalize("NFC"))) break;
    if (words.length && OWN_NUMBER.test(w)) { words.push(w); if (ends) break; continue; }
    // "Te1ma": one of its letters was read as a number.
    if (/\p{L}\d+\p{L}/u.test(w)) return null;
    const [, letters, number] = WORD.exec(w) ?? []; if (!letters) break;
    words.push(letters); strength ||= Boolean(number); if (ends) { at++; break; }
  }
  const name = words.join(" ");
  // "Me" with a blot after it is not a name.
  return (words[0]?.match(/\p{L}/gu)?.length ?? 0) >= 3 && name.length <= 60 ? { name, next: text.slice(text.indexOf(words.at(-1)!) + words.at(-1)!.length) } : null;
}

/** What is in it, when the paper puts that in brackets: "(Glimepiride 2 mg + Metformin 500 mg)". */
const inBrackets = (text: string) => [...text.matchAll(/[(（]([^)）]{3,120})[)）]/gu)].map((m) => m[1].replace(new RegExp(AMOUNT, "giu"), " ").replace(/\d+/g, " ").replace(/\s+/g, " ").trim()).filter((s) => /\p{L}{3}/u.test(s) && !OFTEN.test(s) && !HALF.test(s)).join(" + ").slice(0, 80);
const rowOf = (name: string, ingredient: string) => medicineRow({ name, ingredient });
/** The part before how often it is taken. After it, "4 hours before iron" is about something else. */
const label = (text: string) => { const at = Math.min(...[COUNT, OFTEN].map((r) => text.search(r)).filter((n) => n >= 0), text.length); return text.slice(0, at); };

/** One line of the paper: a medicine, one that could not be read, one to stop, or none of these. */
export function medicineIn(line: string, here: Here = null): Found | null {
  const text = line.normalize("NFC").replace(NUMBER, "").replace(VERB, ""), kind = KIND.exec(text), letter = !kind && LETTER.test(text), rest = kind ? text.slice(kind[0].length) : letter ? text.replace(LETTER, "") : text;
  const read = nameIn(rest), said = `${read?.name ?? ""} ${label(rest)}`, table = rowOf(said, inLatin(said)), often = COUNT.test(rest) || OFTEN.test(rest), dosed = often || STRENGTH.test(rest);
  const known = table && (table.id !== "iron" || kind || STRENGTH.test(rest) || COUNT.test(rest)) && (dosed || here === "list");
  if ((STOP.test(line) || here === "stop") && (kind || new RegExp(EACH).test(line) || rowOf(line, inLatin(line)) || (here === "stop" && dosed))) return { is: "stop" };
  if (!kind && (TESTS.test(rest) || !(known || (letter && dosed) || (SMALL.test(rest) && often) || (here === "list" && COUNT.test(rest))))) return null;
  if (GUESSED.test(rest)) return { is: "unsure" };
  if (!read) return { is: "unsure" };
  const { name } = read; let ingredient = [inLatin(name), inBrackets(rest)].filter(Boolean).join(" + ").slice(0, 120);
  // With no "Tab." before it, a word is a name only if our table has it, or a number comes right after it. "Patient on Telma 40" doesn't make a medicine of "Patient".
  if (!kind && !rowOf(name, inLatin(name)) && (known || !/^\W*\d/u.test(read.next))) return { is: "unsure" };
  // The table must say the same about the name we hand over as about the paper's own words, or a caution would be lost on the way.
  if (table && rowOf(name, ingredient)?.id !== table.id) {
    ingredient = rowOf(name, "") ? "" : table.match.filter((m) => label(rest).toLowerCase().includes(m)).sort((a, b) => b.length - a.length)[0] ?? "";
    if (rowOf(name, ingredient)?.id !== table.id) return { is: "unsure" };
  }
  return { is: "medicine", medicine: { name, ingredient, row: rowOf(name, ingredient)?.id ?? null, words: line } };
}

/** "Tab Telma 40 OD, Tab Pan 40 BD" is two lines. "1 tab daily" is not. */
function apart(line: string): string[] {
  const cuts = [...line.matchAll(EACH)].filter((m) => !NOT_NAME.test(m[1])).map((m) => m.index); if (!cuts.length) return [line];
  const first = KIND.test(line.replace(NUMBER, "")) ? [0, ...cuts] : cuts.length > 1 ? [0, ...cuts.slice(1)] : [0];
  return first.map((from, i) => line.slice(from, first[i + 1]).replace(/[\s,;+&(]+$/u, "").trim()).filter(Boolean);
}
const letters = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{M}]+/gu, " ").trim()} `;
export interface Medicines { medicines: PaperMedicine[]; unsure: string[]; stop: string[]; /** The paper has a list of medicines, whether or not one could be read. */ list: boolean }
export function medicinesIn(lines: readonly string[]): Medicines {
  const out: Medicines = { medicines: [], unsure: [], stop: [], list: false }; let here: Here = null;
  for (const whole of lines) {
    if (LIST_HERE.test(whole)) { here = "list"; out.list = true; continue; }
    if (STOP_HERE.test(whole)) { here = "stop"; continue; }
    if (REST_HERE.test(whole)) { here = "rest"; continue; }
    for (const line of STOP.test(whole) ? [whole] : apart(whole)) {
      const found = medicineIn(line, here); if (!found) continue;
      if (found.is !== "medicine") { if (out[found.is].length < 12 && !out[found.is].includes(line)) out[found.is].push(line); continue; }
      const { medicine } = found; if (out.medicines.length < 12 && !out.medicines.some((m) => letters(m.name) === letters(medicine.name))) out.medicines.push(medicine);
    }
  }
  // One that is on both lists is not offered.
  out.medicines = out.medicines.filter((m) => !out.stop.some((s) => letters(s).includes(letters(m.name))));
  return out;
}
