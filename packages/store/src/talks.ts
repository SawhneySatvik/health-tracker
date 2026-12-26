import type { Realm } from "./facts.ts";

/** The words of a talk are kept this long. After that, only the talk's short note. */
export const WORDS_KEPT_DAYS = 30;

export interface Turn { talk_id: string; realm: Realm; n: number; who: "person" | "coach"; words: string; made_at: string }

/** What is left after the wipe. The database does the same each night, counting from when the words reached it. */
export const withoutOldWords = <T extends { made_at: string }>(turns: T[], now: Date | number): T[] =>
  turns.filter((t) => Date.parse(t.made_at) > +now - WORDS_KEPT_DAYS * 86_400_000);

/** The last turns the coach may read outside Mind, oldest first. */
export const forBrief = (turns: Turn[], now: Date | number, last = 8): Turn[] =>
  withoutOldWords(turns.filter((t) => t.realm !== "mind"), now).slice(-last);
