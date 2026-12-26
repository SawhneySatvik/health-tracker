// What the pages and our server say to each other about a voice from home, and the few words that voice may ever say.
import type { Sign } from "@taal/rules";
import { z } from "zod";
import file from "../content/words/lent.json" with { type: "json" };

/** Everything a lent voice can say, by name. The words are in content/words/lent.json. A page can only ever send a name. */
export const LENT_LINES = ["hello", "one_more", "last_one", "well_done", "time_to_move"] as const;
export type LentLine = (typeof LENT_LINES)[number];
export interface LentWords {
  lines: Record<LentLine, string>;
  /** The coach says this in its own voice before the lent one is heard. */
  whose: string;
  /** What the speaker reads aloud. It is their yes. */
  yes: string;
  /** How that yes is known again: one word of each group in `all`, none of `none`, and how the numbers 1 to 9 are said. */
  heard: { all: string[][]; none: string[]; digits: string[][] };
}
const WORDS: Record<string, LentWords> = file;
/** A language with no words of its own yet has no lent voice in it. It never falls back to another. */
export const lentWords = (language: string): LentWords | null => (Object.hasOwn(WORDS, language) ? WORDS[language] : null);
export const LENT_LANGUAGES = Object.keys(WORDS);

/** A name as people write it: letters of any script, and what may stand between them. No digits, so that a name can't hold the number. */
const name = z.string().trim().min(2).max(40).regex(/^\p{L}[\p{L}\p{M} .'’-]*$/u), language = z.string().refine((l) => lentWords(l) !== null);

export const LendAsk = z.discriminatedUnion("do", [
  /** Who will read, and for whom. Gives the sentence and the number to read. */
  z.strictObject({ do: z.literal("number"), speaker: name, person: name, language }),
  z.strictObject({ do: z.literal("delete") }),
]);
export type LendAsk = z.infer<typeof LendAsk>;
export const goodName = (s: string) => name.safeParse(s).success;

export interface LendNumber { ticket: string; number: string; sentence: string; until: number }
/** One line, in one language. Nothing else can be asked for: no words, and not whose voice. */
export const LineAsk = z.strictObject({ line: z.enum(LENT_LINES), language });
export const WhoseAsk = z.strictObject({ language });

/** Shorter or longer than this can't be the sentence, or can't make a voice. */
export const LENGTH = { least: 8, most: 20 };
/** Whose voice this person may hear. `id` is our own number for it. Sarvam's never leaves the server. */
export interface LentVoice { id: string; speaker: string; person: string; language: string; since: string }
export type LendNow =
  | { open: false } | { open: true; in: false }
  /** `rests`: Sarvam can't be asked at the moment. `leaving`: an older voice is silent, and still has to be deleted at Sarvam. */
  | { open: true; in: true; rests: boolean; leaving: boolean; voice: LentVoice | null };
/** Why no voice was made. The sound is gone either way. */
export type LendNo = "old" | "length" | "quiet" | "number" | "names" | "yes" | "sound";
/** `danger`: what was heard instead was a sign of it. That comes before everything else. */
export type LendBack = { voice: LentVoice } | { no: LendNo } | { danger: Sign };
/** Stands on every sound, so that a device never keeps one under the wrong voice. */
export const VOICE_HEADER = "x-lent-voice";
