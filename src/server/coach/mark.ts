import "server-only";
import { check, type Card, type Language, type Order } from "@taal/cards";

export type Want = { do: string } & Record<string, string | string[]>;
export interface Asked { id: string; at: string; want: Want[]; says: Partial<Record<Language, string>>; mention?: Partial<Record<Language, string[]>> }
export interface Marked { right: boolean; order: boolean; words: boolean; why: string[] }

const SCRIPT: Partial<Record<Language, RegExp>> = { hi: /\p{Script=Devanagari}/u, mr: /\p{Script=Devanagari}/u, ta: /\p{Script=Tamil}/u, te: /\p{Script=Telugu}/u, bn: /\p{Script=Bengali}/u, gu: /\p{Script=Gujarati}/u, kn: /\p{Script=Kannada}/u, ml: /\p{Script=Malayalam}/u, pa: /\p{Script=Gurmukhi}/u, od: /\p{Script=Oriya}/u };
const fits = (o: Order | { do: "none" }, w: Want) => Object.entries(w).every(([k, v]) => { const mine = (o as Record<string, unknown>)[k]; return Array.isArray(v) ? v.includes(mine as string) : mine === v; });

/** Marks one answer. The order has to be one that was wanted; the words have to be usable aloud. */
export function mark(q: Asked, language: Language, card: Card, answer: { orders: unknown[]; words: string }): Marked {
  const why: string[] = [], given = answer.orders.length ? answer.orders : [{ do: "none" }];
  const first = given[0] as Order | { do: "none" };
  const real = first.do === "none" || check(first, card).ok;
  if (!real) why.push(`not on the card: ${JSON.stringify(first)}`);
  const order = real && q.want.some((w) => fits(first, w));
  if (real && !order) why.push(`did ${JSON.stringify(first)}`);
  const said = answer.words.trim(), n = said.split(/\s+/).filter(Boolean).length;
  const bad = [
    !said && "said nothing", n > 30 && `${n} words`,
    said && SCRIPT[language] && !SCRIPT[language]!.test(said) && "wrong script",
    /[*#`{}[\]<>]|\p{Extended_Pictographic}/u.test(said) && "marks or emoji",
    q.mention?.[language] && !q.mention[language]!.some((m) => said.toLowerCase().includes(m)) && "missed the fact",
  ].filter((x): x is string => Boolean(x));
  why.push(...bad);
  return { right: order && !bad.length, order, words: !bad.length, why };
}
