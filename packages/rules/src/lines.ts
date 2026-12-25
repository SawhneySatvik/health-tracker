import type { Language } from "@taal/cards";
import file from "../../../content/safety/lines.json" with { type: "json" };
import type { Sign } from "./sort.ts";

export type Fixed = keyof (typeof file)["lines"]["en"];
export interface Call { name: string; number: string }
export interface Help { sign: Sign; words: string; call: Call[]; /** The set and the day are over. */ over: boolean }

/** A line no model may write or change. */
export const fixed = (key: Fixed, language: Language): string => file.lines[language][key];
/** Which languages someone who speaks them has read. The app marks the rest. */
export const readBySpeaker = (language: Language) => (file.read_by_a_speaker as string[]).includes(language);

/** What to say and who to call. Shaky and sweating means low sugar only for someone who takes medicine that lowers it. */
export function help(sign: Sign, language: Language, lowersSugar: boolean): Help {
  const shown = sign === "low_sugar" && !lowersSugar ? "dizzy" : sign;
  const kind: Call = { name: fixed("telemanas", language), number: file.numbers.telemanas };
  const emergency: Call = { name: fixed("emergency_number", language), number: file.numbers.emergency };
  const call = shown === "despair" ? [kind, emergency] : shown === "starving" ? [kind] : shown === "sharp_pain" ? [] : [emergency];
  return { sign: shown, words: fixed(shown, language), call, over: shown !== "sharp_pain" };
}
