import "server-only";
import type { Card, Language } from "@taal/cards";
import { card } from "./cards.ts";

export type Lesson = Partial<Record<Language, Record<string, Card>>>;
/** These movements, and every movement the coach may change them to, in one language. */
export function lessonIn(moves: readonly string[], l: Language): Record<string, Card> {
  const all = moves.flatMap((move) => { const c = card(move, l); return c ? [move, ...[...c.easier, ...c.harder, ...c.swap].map((x) => x.to)] : []; });
  return Object.fromEntries([...new Set(all)].flatMap((id) => { const c = card(id, l); return c ? [[id, c]] : []; }));
}
/** One movement for a page, in English and Hindi. The other languages are fetched by whoever reads them, so the page stays small. */
export const lesson = (move: string): Lesson => (card(move) ? { en: lessonIn([move], "en"), hi: lessonIn([move], "hi") } : {});
