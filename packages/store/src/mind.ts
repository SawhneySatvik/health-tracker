/**
 * Mind's own way in. Only Mind's part of the coach may import this file (`@taal/store/mind`): what it gives must never reach another brief.
 * The rest of the app gets nothing from here. The main door, `@taal/store`, has no way to it.
 */
import { pick, type Fact } from "./facts.ts";
import { withoutOldWords, type Turn } from "./talks.ts";

const inMind = <T extends { realm: string }>(rows: T[]) => rows.filter((r) => r.realm === "mind");
export const mindFacts = (facts: Fact[], now: Date | number, most = 12) => pick(inMind(facts), now, most);
export const mindTurns = (turns: Turn[], now: Date | number, last = 8): Turn[] => withoutOldWords(inMind(turns), now).slice(-last);
