// Finds movements by name, by part of the body, or by what is in the room. Plain word matching, so it works with no signal.
import { LIBRARY, PATTERNS, rowOf, worksOn, type Pattern } from "@taal/rules";
import type { Card } from "@taal/cards";
import words from "../../../content/words/find.json";

export const GROUPS = ["all", "legs", "push", "back", "middle", "arms", "pulse", "loosen", "yoga", "breath"] as const;
export type Group = (typeof GROUPS)[number];
const HOLDS: Partial<Record<Group, readonly Pattern[]>> = { legs: ["legs", "hips"], arms: ["shoulders", "arms"] };

const plain = (s: string) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
/** The things whose words are in the question. A word still being typed counts from its third letter. */
const named = (list: Record<string, string[]>, asked: string, tokens: readonly string[]) => Object.keys(list).filter((k) => list[k].some((w) => (w.includes(" ") ? asked.includes(w) : tokens.some((t) => t === w || (t.length > 2 && w.startsWith(t))))));

/** Easier ones first, in the order a body is usually worked. */
export const inOrder = (cards: readonly Card[]) => cards.filter((c) => LIBRARY[c.id]).toSorted((a, b) => { const [x, y] = [rowOf(a.id)!, rowOf(b.id)!]; return PATTERNS.indexOf(x.pattern) - PATTERNS.indexOf(y.pattern) || x.level - y.level; });
export const inGroup = (card: Card, g: Group) => { const p = rowOf(card.id)?.pattern; return g === "all" || p === g || (p !== undefined && Boolean(HOLDS[g]?.includes(p))); };

export function findMoves(cards: readonly Card[], group: Group, question: string): Card[] {
  const all = inOrder(cards).filter((c) => inGroup(c, group)), asked = plain(question);
  if (!asked) return all;
  const tokens = asked.split(" ").filter((t) => !words.skip.includes(t));
  if (!tokens.length) return all;
  const names = (c: Card) => plain([...Object.values(c.names), ...c.heard_as].join(" ")).split(" ");
  const byName = all.filter((c) => { const has = names(c); return tokens.every((t) => has.some((w) => w.startsWith(t))); });
  const kit = named(words.kit, asked, tokens), body = named(words.body, asked, tokens), bare = words.nothing.some((w) => asked.includes(w));
  const byThing = !kit.length && !body.length && !bare ? [] : all.filter((c) => (!bare || c.kit.every((k) => k === "mat")) && kit.every((k) => c.kit.some((have) => have === k || have.startsWith(k) || have.endsWith(k))) && (!body.length || worksOn(c).some((m) => body.includes(m))));
  // "wall push up" is a name. "chair" is a thing, even where someone calls a squat a chair squat.
  if (tokens.length > 1 && byName.length) return byName;
  return tokens.length === 1 && kit.length ? byThing : [...new Set([...byName, ...byThing])];
}
