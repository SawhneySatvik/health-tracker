"use client";
import { overUntil } from "@taal/store/day";
import { useSyncExternalStore } from "react";
import { SWITCHES } from "@/switches";
import { inExample } from "./example";

// The quiet after a danger sign, as this browser keeps it: until when, and never why.
// A friend who has only a link needs it too, so nothing here loads the store. What the days on this device say about it is in buddy.ts.

const KEY = "taal.hold", zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export type How = "today" | "until_moved";
/** No word about moving from then on, until they have moved again after `until`. `moved` is the day they did. */
export interface Still { until: string; moved?: string }
/** Nothing cheerful before `until`. `still`: chest pain or fainting. `tell`: what the notifications haven't heard yet. */
export interface Hold { until: string; still?: Still; tell?: How }
/** Whether there is anything here that could ring or be shown. */
export const rings = () => SWITCHES.buddy || SWITCHES.push || SWITCHES.ring;

let hold: Hold | null = null;
const tellers = new Set<() => void>();
export const watchHold = (t: () => void) => { tellers.add(t); return () => void tellers.delete(t); };
/** In the example nothing real is read or written: what happens to somebody made up says nothing about whoever holds the phone. */
export const holdNow = (): Hold | null => { if (inExample()) return null; try { const h = JSON.parse(localStorage.getItem(KEY) ?? "null") as Hold | null; return h?.until ? h : hold; } catch { return hold; } };
export const keepHold = (h: Hold | null) => { hold = h; try { if (h) localStorage.setItem(KEY, JSON.stringify(h)); else localStorage.removeItem(KEY); } catch { /* then it lasts until this page closes, and the marks on the person hold */ } tellers.forEach((t) => t()); };
export const quietNow = (at: Date | number = Date.now()) => { const h = holdNow(); return h !== null && Date.parse(h.until) > +at; };
export const useQuiet = () => useSyncExternalStore(watchHold, () => quietNow(), () => false);

/** For a friend with only a link. Nothing on this phone would know when they have moved again, so every sign alike is quiet until it is over, and no longer. */
export function quietHere(): void {
  if (!rings() || inExample()) return;
  try { const h: Hold = { ...holdNow(), until: overUntil(new Date(), zone()) }; keepHold({ ...h, tell: h.tell ?? "today" }); tellWorker(h.until, null); } catch { /* nothing here may stand in the way of the danger screen */ }
}

const BOX = "taal-quiet-1";
let writing: Promise<unknown> = Promise.resolve();
/** The same for public/sw.js, which can't read the above: until when nothing cheerful is shown, and until when nothing about moving. */
export function tellWorker(until: string | null, moving: string | null): void {
  if (inExample() || typeof caches === "undefined") return;
  writing = writing.then(async () => { if (until || moving) await (await caches.open(BOX)).put("/quiet", new Response(JSON.stringify({ until, moving }))); else await caches.delete(BOX); }).catch(() => { /* then the notifications go by what our server knows */ });
}
