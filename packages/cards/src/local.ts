import { parse } from "yaml";
import { z } from "zod";
import type { Card } from "./card.ts";
import { Style, type Language } from "./words.ts";

const text = z.string().trim().min(1);
/** A card's words in another language. Anything missing falls back to English. */
export const CardWords = z.strictObject({
  name: text, goal: text.optional(), keep: z.array(text).optional(),
  say: z.record(z.string(), z.partialRecord(Style, text)).default({}),
  checks: z.record(z.string(), text).default({}), fixes: z.record(z.string(), text).default({}), asks: z.record(z.string(), text).default({}),
});
export type CardWords = z.infer<typeof CardWords>;

/** Reads a card's words, and says what doesn't belong to the card. */
export function readWords(yaml: string, card: Card, file = "words"): CardWords {
  const read = CardWords.safeParse(parse(yaml));
  if (!read.success) throw new Error(`${file}: ${read.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  const w = read.data, has = (what: string, keys: string[], real: string[]) => { const odd = keys.find((k) => !real.includes(k)); if (odd) throw new Error(`${file}: ${what}.${odd} is not on the card`); };
  has("say", Object.keys(w.say), card.moments.map((m) => m.id));
  has("checks", Object.keys(w.checks), card.checks.map((c) => c.id));
  has("fixes", Object.keys(w.fixes), card.mistakes.map((m) => m.id));
  has("asks", Object.keys(w.asks), card.asks.map((a) => a.id));
  return w;
}

/** The same card, speaking another language. Ids, poses and meanings stay as they are. */
export function speak(card: Card, language: Language, w: CardWords | null): Card {
  if (!w) return card;
  return {
    ...card,
    names: { ...card.names, [language]: w.name }, goal: w.goal ?? card.goal, keep: w.keep ?? card.keep,
    say: Object.fromEntries(Object.entries(card.say).map(([m, by]) => [m, { ...by, ...w.say[m] }])),
    checks: card.checks.map((c) => ({ ...c, ask: w.checks[c.id] ?? c.ask })),
    mistakes: card.mistakes.map((m) => ({ ...m, fix: w.fixes[m.id] ?? m.fix })),
    asks: card.asks.map((a) => ({ ...a, say: w.asks[a.id] ?? a.say })),
  };
}
