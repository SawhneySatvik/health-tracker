import type { Language } from "@taal/cards";
import file from "../../../content/safety/lines.json" with { type: "json" };
import { saysSugar, type Sign } from "./sort.ts";

export type Fixed = keyof (typeof file)["lines"]["en"];
export interface Call { name: string; number: string }
export interface Help { sign: Sign; words: string; call: Call[]; /** The set and the day are over. */ over: boolean }

/** A line no model may write or change. */
export const fixed = (key: Fixed, language: Language): string => file.lines[language][key];
const EVERY = new Set<string>(Object.values(file.lines).flatMap((l) => Object.values(l)));
/** One of these lines, in any language. Its words say what someone is going through, so they never stand in an address our server is asked for. */
export const isFixed = (words: string): boolean => EVERY.has(words);
/** Which languages someone who speaks them has read. The app marks the rest. */
export const readBySpeaker = (language: Language) => (file.read_by_a_speaker as string[]).includes(language);

/** What to say and who to call. Shaky and sweating means low sugar only for someone who takes medicine that lowers it, or who speaks of their sugar in `words`. */
export function help(sign: Sign, language: Language, lowersSugar: boolean, words = ""): Help {
  const shown = sign === "low_sugar" && !lowersSugar && !saysSugar(words) ? "dizzy" : sign;
  const kind: Call = { name: fixed("telemanas", language), number: file.numbers.telemanas };
  const emergency: Call = { name: fixed("emergency_number", language), number: file.numbers.emergency };
  const call = shown === "despair" ? [kind, emergency] : shown === "starving" ? [kind] : shown === "sharp_pain" ? [] : [emergency];
  return { sign: shown, words: fixed(shown, language), call, over: shown !== "sharp_pain" };
}
