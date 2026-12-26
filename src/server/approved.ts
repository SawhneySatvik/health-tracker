import "server-only";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Card } from "@taal/cards";
import { z } from "zod";

/** What Satvik said about one movement. `of` is the movement he looked at: when a pose changes, he is asked again. */
export const Said = z.strictObject({ say: z.enum(["yes", "fix"]), of: z.string(), on: z.iso.date(), note: z.string().max(400).optional() });
export type Said = z.infer<typeof Said>;
const at = () => join(/* turbopackIgnore: true */ process.cwd(), "content/approved.json");
export const allSaid = (): Record<string, Said> => z.record(z.string(), Said).parse(JSON.parse(readFileSync(at(), "utf8")));

/** The live site and its previews. Everywhere else is the builder's own computer. */
export const isLive = () => Boolean(process.env.VERCEL);

/** Short name for exactly what the body does, mistakes included. Words may be put right without asking again. */
export function lookOf(card: Card): string {
  const seen = [card.sides, card.moments.map(({ id, pose, range, contacts, go, hands, seconds, first }) => ({ id, pose, range, contacts, go, hands, seconds, first })), card.mistakes.map(({ id, moment, view, pose }) => ({ id, moment, view, pose }))];
  return createHash("sha256").update(JSON.stringify(seen)).digest("hex").slice(0, 12);
}
export const isApproved = (card: Card, said = allSaid()): boolean => said[card.id]?.say === "yes" && said[card.id].of === lookOf(card);

/** Keeps one answer. Only on the builder's own computer. */
export function keepSaid(card: Card, say: Said["say"], note?: string): Record<string, Said> {
  if (isLive()) throw new Error("Movements are approved on the builder's own computer");
  const next = { ...allSaid(), [card.id]: { say, of: lookOf(card), on: new Date().toLocaleDateString("en-CA"), ...(note ? { note } : {}) } };
  writeFileSync(at(), `${JSON.stringify(Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b))), null, 2)}\n`);
  return next;
}

/** The card without its ways to movements that aren't here. An easier one that isn't here means: leave this out. */
export function onlyTo(card: Card, has: (id: string) => boolean): Card {
  const here = <T extends { to: string }>(list: T[]) => list.filter((x) => has(x.to));
  return { ...card, not_same_as: card.not_same_as.filter(has), easier: here(card.easier), harder: here(card.harder), swap: here(card.swap), caution: card.caution.map((c) => (c.use && !has(c.use) ? { who: c.who, do: c.do === "easier" ? "avoid" : c.do } : c)) };
}
