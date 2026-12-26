// The mistakes we show have to look like something a person could do: no hand through the floor, and no weight through the head.
import { readdirSync, readFileSync } from "node:fs";
import { faults } from "@taal/body";
import { readCard, type Card } from "@taal/cards";
import { describe, expect, it } from "vitest";
import { PEOPLE } from "../packages/body/test/people";
import { mistaken } from "../src/stage/wrong";

const read = (dir: string) => readdirSync(`content/${dir}`).filter((f) => /^[a-z0-9_]+\.yaml$/.test(f)).map((f) => readCard(readFileSync(`content/${dir}/${f}`, "utf8"), f.slice(0, -5)));
const cards: Card[] = [...read("moves"), ...read("breaths")];

/** How deep is too deep, in metres: 3. into the floor or a wall, 4. one part into another, 10. a weight into the body. */
const DEEP: Record<number, number> = { 3: 0.02, 4: 0.075, 10: 0.05 };
/** Only the moment that is shown, and only what the mistake adds to the right way. */
function bad(card: Card, id: string, moment: string) {
  const only = (c: Card): Card => ({ ...c, moments: c.moments.filter((m) => m.id === moment) }), out: string[] = [];
  for (const [who, person] of Object.entries(PEOPLE)) {
    // Two shins that cross are as deep in each other from the left as from the right.
    const kind = (what: string) => what.replace(/\d+/g, "#").replace(/\b(left|right)\b/g, "one");
    const deep = (c: Card) => new Map(faults(only(c), person, 1).filter((f) => DEEP[f.check]).map((f) => [kind(f.what), f] as const)), right = deep(card);
    for (const [what, f] of deep(mistaken(card, id))) if (Math.abs(f.by) > DEEP[f.check] && Math.abs(f.by) - Math.abs(right.get(what)?.by ?? 0) > 0.015) out.push(`${who}: ${f.what}`);
  }
  return out;
}

describe.each(cards.map((c) => [c.id, c] as const))("%s", (_, card) => {
  it.each(card.mistakes.map((m) => [m.id, m.moment] as const))("%s keeps out of the floor and the body", (id, moment) => expect(bad(card, id, moment)).toEqual([]));
});
