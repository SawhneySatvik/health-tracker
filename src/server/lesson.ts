import "server-only";
import type { Card, Language } from "@taal/cards";
import { card } from "./cards.ts";

export type Lesson = Partial<Record<Language, Record<string, Card>>>;
/** One movement, and every movement the coach may change it to, in the languages the coach can teach in by itself. */
export function lesson(move: string): Lesson {
  const first = card(move);
  if (!first) return {};
  const all = [move, ...[...first.easier, ...first.harder, ...first.swap].map((c) => c.to)];
  return Object.fromEntries((["en", "hi"] as const).map((l) => [l, Object.fromEntries(all.flatMap((id) => { const c = card(id, l); return c ? [[id, c]] : []; }))]));
}
