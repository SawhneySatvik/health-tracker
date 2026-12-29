"use client";
// Where the walk is. The stop stands in the address and nowhere else: a reload goes on there, the browser's own Back works, and nothing is left behind.
import { useSyncExternalStore } from "react";
import { SWITCHES } from "@/switches";

const ALL = ["ask", "wrong", "sees", "say", "lighter", "plate", "buddy"] as const;
export type Stop = (typeof ALL)[number];
/** A part that is switched off has no stop. */
const THERE: Partial<Record<Stop, boolean>> = { sees: SWITCHES.camera && SWITCHES.watch, plate: SWITCHES.meals, buddy: SWITCHES.buddy };
export const STOPS: readonly Stop[] = ALL.filter((s) => THERE[s] ?? true);
/** After the last stop. */
export const END = STOPS.length;

/** "#3" is the third stop. Anything else is the first one. */
export const stopIn = (hash: string): number => { const n = /^#\d{1,2}$/.test(hash) ? Number(hash.slice(1)) : 1; return n >= 1 && n <= END + 1 ? n - 1 : 0; };
export const nameOf = (stop: number) => `#${Math.min(END, Math.max(0, stop)) + 1}`;

const tellers = new Set<() => void>(), tell = () => tellers.forEach((t) => t());
const watch = (t: () => void) => { tellers.add(t); addEventListener("popstate", t); addEventListener("hashchange", t); return () => { tellers.delete(t); removeEventListener("popstate", t); removeEventListener("hashchange", t); }; };
export const useStop = () => useSyncExternalStore(watch, () => stopIn(location.hash), () => 0);
/** Next keeps its own note in the history with each address, so its way back from another page still works. */
export function goTo(stop: number) { if (stopIn(location.hash) === Math.min(END, Math.max(0, stop)) && location.hash) return; history.pushState(null, "", nameOf(stop)); scrollTo({ top: 0, behavior: "instant" }); tell(); }
