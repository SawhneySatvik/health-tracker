"use client";
// What the meals still to come need, as it is bought. Worked out on this device from our own recipes, and nothing of it is sent.
import type { PlannedMeal } from "@taal/store";
import { inExample } from "./example";

export const AISLES = ["grain", "dal", "veg", "fruit", "milk", "egg", "meat", "nuts", "home"] as const;
export type Aisle = (typeof AISLES)[number];
/** `unit` is "-" for what nobody weighs, such as salt or oil. `piece`: what one of it weighs. */
export interface Shelf { items: Record<string, { aisle: Aisle; unit: "g" | "ml" | "piece" | "slice" | "-"; piece?: number; names: Record<string, string> }> }
/** Raw grams of each thing in one measure of a dish. */
export type Needs = Record<string, Record<string, number>>;
export interface Thing { id: string; aisle: Aisle; /** How much is needed, in grams or millilitres, or 0 where nobody weighs it. What is ticked is ticked for this much. */ need: number; /** Null: no number, only the name. */ much: { n: number; unit: "g" | "kg" | "ml" | "l" | "piece" | "slice" } | null }

/** The peel, the stones, and what goes soft. */
const LOST: Partial<Record<Aisle, number>> = { veg: 1.15, fruit: 1.15 };
/** Up to the next amount somebody would ask for: 25 g steps for a little, 250 g for a lot. */
export function rounded(g: number): number { const step = g <= 100 ? 25 : g <= 500 ? 50 : g <= 1000 ? 100 : 250; return Math.ceil((g - 0.5) / step) * step; }

/** What needs no shopping: the dishes of a meal that are eaten, and a meal whose hour has passed. */
export interface Over { eaten(m: PlannedMeal): ReadonlySet<string>; past(m: PlannedMeal): boolean }
const toCome = (meals: readonly PlannedMeal[], today: string, over: Over) => meals.filter((m) => m.day >= today && !over.past(m)).map((m) => { const had = over.eaten(m); return { ...m, parts: m.parts.filter((p) => !had.has(p.dish)) }; }).filter((m) => m.parts.length);

/** Every dish from `today` on that is still to come, for one person. Dishes that nobody wrote a recipe for are left out. */
export function shopping(meals: readonly PlannedMeal[], today: string, needs: Needs, shelf: Shelf, over: Over): Thing[] {
  const sum = new Map<string, number>();
  for (const m of toCome(meals, today, over)) for (const p of m.parts) for (const [id, g] of Object.entries(needs[p.dish] ?? {})) sum.set(id, (sum.get(id) ?? 0) + g * p.n);
  return [...sum].filter(([id]) => shelf.items[id]).map(([id, g]): Thing => {
    const { aisle, unit, piece } = shelf.items[id];
    if (unit === "-") return { id, aisle, need: 0, much: null };
    // whoever needs one apple buys one apple, with its peel
    if (unit === "piece" || unit === "slice") { const n = Math.max(1, Math.ceil(g / (piece ?? 100) - 0.1)); return { id, aisle, need: n * (piece ?? 100), much: { n, unit } }; }
    const n = rounded(g * (LOST[aisle] ?? 1)); return { id, aisle, need: n, much: n >= 1000 ? { n: n / 1000, unit: unit === "g" ? "kg" : "l" } : { n, unit } };
  }).sort((a, b) => AISLES.indexOf(a.aisle) - AISLES.indexOf(b.aisle));
}
/** The last day the list is for. */
export const shopUntil = (meals: readonly PlannedMeal[], today: string, over: Over): string | null => toCome(meals, today, over).map((m) => m.day).sort().at(-1) ?? null;

// ---- what is in the bag already, on this device only, until the week is another one
const KEY = "taal.shop";
type Got = Record<string, number>;
let bag: { week: string; got: Got } | null = null;
const read = () => { if (inExample()) return bag; try { const b = JSON.parse(localStorage.getItem(KEY) ?? "null") as typeof bag; return b && typeof b.week === "string" && b.got && typeof b.got === "object" && !Array.isArray(b.got) ? b : bag; } catch { return bag; } };
/** `week` names the plan the list was made from: its first day. */
export const gotOf = (week: string): Readonly<Got> => { const b = read(); return b?.week === week ? b.got : {}; };
/** It is in the bag, and as much of it as is needed now. A swap can make it more. */
export const hasIt = (got: Readonly<Got>, t: Pick<Thing, "id" | "need">) => (got[t.id] ?? -1) >= t.need;
export function tick(week: string, t: Pick<Thing, "id" | "need">, on: boolean): Readonly<Got> {
  const got = { ...gotOf(week) }; if (on) got[t.id] = t.need; else delete got[t.id];
  bag = { week, got }; if (!inExample()) try { localStorage.setItem(KEY, JSON.stringify(bag)); } catch { /* a private window: it lasts until the page closes */ }
  return got;
}
/** Whoever comes next on this device doesn't inherit it. */
export function forgetShop() { bag = null; if (inExample()) return; try { localStorage.removeItem(KEY); } catch { /* there was nothing */ } }
