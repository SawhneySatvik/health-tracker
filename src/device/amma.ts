"use client";
import { useSyncExternalStore } from "react";
import { SWITCHES } from "@/switches";
import { inExample } from "./example";

// One person of someone's own to ring, below 112. It stays in this browser: it is never sent to our server, to a model or to the account.
const KEY = "taal.amma";
export interface Amma { name: string; number: string }

/** Digits, and a plus in front, as a phone wants them. Null when it can't be a person's number: too short, too long, or an emergency number that has its own button. */
export function numberOf(typed: string): string | null {
  const plain = typed.normalize("NFKC").replace(/[\s().-]/g, "");
  return /^\+?\d{7,15}$/.test(plain) ? plain : null;
}
/** At most this many letters, so that the button holds it. */
export const NAME_MOST = 24;
export const ammaOf = (name: string, number: string): Amma | null => { const n = numberOf(number), who = [...name.trim().replace(/\s+/g, " ")].slice(0, NAME_MOST).join(""); return n && who ? { name: who, number: n } : null; };

const tellers = new Set<() => void>();
let read: { raw: string | null; it: Amma | null } = { raw: null, it: null };
function now(): Amma | null {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { /* a private window keeps nothing */ }
  if (raw !== read.raw) { let it: Amma | null = null; try { const { name, number } = JSON.parse(raw ?? "{}") as Partial<Amma>; it = ammaOf(name ?? "", number ?? ""); } catch { /* as if there were none */ } read = { raw, it }; }
  return read.it;
}
/** Says whether it could be kept. Null takes it away. */
export function keepAmma(it: Amma | null): boolean {
  try { if (it) localStorage.setItem(KEY, JSON.stringify(it)); else localStorage.removeItem(KEY); } catch { return false; }
  tellers.forEach((t) => t());
  return true;
}
const watch = (t: () => void) => { tellers.add(t); addEventListener("storage", t); return () => { tellers.delete(t); removeEventListener("storage", t); }; };
/** The person to ring, or null: none chosen, or the switch is off. */
export const useAmma = (): Amma | null => useSyncExternalStore(watch, SWITCHES.amma && !inExample() ? now : () => null, () => null);
/** Who to ring on a danger screen: the numbers the rules give, in their order, and then this one. It never comes first, and never comes alone. */
export const withAmma = <T extends { name: string; number: string }>(calls: readonly T[], amma: Amma | null): (T | Amma)[] => (amma && calls.length && !calls.some((c) => c.number === amma.number) ? [...calls, amma] : [...calls]);
