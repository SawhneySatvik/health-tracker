"use client";
import { useEffect } from "react";
import { FILMED, still as filmed } from "@/field/places";
import { shownNow } from "./languages";
import { DATA, later, PAGES } from "./pages";

const LIGHTS = ["day", "night"] as const;
/** The languages with so many recorded lines that a short list says which to keep. The others keep all of theirs. */
export const SHORT = ["en", "hi"];
/** Still pictures of every place, the two bodies, the coach's recorded lines for the open movements in English, Hindi and the language on screen, and the first lesson in that language. About 4 MB, once. */
async function files(): Promise<string[]> {
  const { BODY, PLACES, still } = await import("@/stage/looks"), stages = Object.keys(PLACES) as (keyof typeof PLACES)[];
  const lines = await Promise.all([...new Set(["en", "hi", shownNow()])].map(async (l) => { const all = await fetch(`/lines/${l}/index.json`).then((r) => r.json() as Promise<Record<string, string>>), first = SHORT.includes(l) ? await fetch(`/lines/${l}/first.json`).then((r) => (r.ok ? r.json() as Promise<string[]> : null)).catch(() => null) : null; return [`/lines/${l}/index.json`, ...(first ?? Object.values(all)).map((f) => `/lines/${l}/${f}`)]; })).catch(() => []);
  return [...LIGHTS.flatMap((l) => [...stages.map((p) => still(p, l)), ...FILMED.map((p) => filmed(p, l))]), BODY, "/body/person.json", ...DATA, ...(["en", "hi"].includes(shownNow()) ? [] : [`/api/lesson/${shownNow()}`]), ...lines.flat()];
}
/**
 * Lets the app open with no signal. `public/sw.js` keeps our own files, never anything about the person.
 * Only on a built site: while building, a kept file would hide the change just made.
 */
export function useKept() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let gone = false;
    // After the page has settled, so that nothing here slows the first look.
    const wait = setTimeout(() => void (async () => {
      await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      const { active } = await navigator.serviceWorker.ready;
      await later();
      const ours = await files();
      if (gone || !active) return;
      active.postMessage({ files: [...performance.getEntriesByType("resource").map((e) => e.name), ...ours], pages: PAGES });
    })().catch(() => { /* a private window: it still works, only not without a signal */ }), 4_000);
    return () => { gone = true; clearTimeout(wait); };
  }, []);
}
