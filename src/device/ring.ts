"use client";
import type { BuddyAsk, Why } from "@/buddy/shapes";
import type { RingAsk, RingStanding } from "@/ring/shapes";
import { askServer } from "@/screens/buddy/ask";
import { shownNow } from "@/screens/shell/languages";
import { zoneHere } from "./taal";

// The reminder call, as this device sees it. The device tells our server when none is wanted, and never why.

const ask = async (a?: RingAsk): Promise<RingStanding | Why> => { const r = await askServer<RingStanding>("/api/ring", a); return "why" in r ? r.why : r.ok; };
export const ringLook = () => ask();
let told = "";
/** Our server knows of no day before the yes, so today is looked at once more by whoever switches it on. */
export const ringOn = (at: string) => { told = ""; return ask({ do: "on", at, language: shownNow(), zone: zoneHere() }); };
export const ringOff = () => ask({ do: "off" });

type Days = Extract<BuddyAsk, { do: "show" }>["days"];
/**
 * Who has moved or rests today isn't called, and neither is anybody in the `quiet` after a danger sign. Said once, and again later if it didn't get through.
 * After chest pain or fainting there are no calls until they have moved again: `still` is then when that began.
 */
export async function keepRing(days: Days, still: string | null, quiet: boolean, today: string): Promise<void> {
  const want = still ? `off ${still}` : quiet || days.some((d) => d.day === today) ? `spare ${today}` : "";
  if (!want || want === told) return;
  const a = await ask({ do: still ? "off" : "spare" }); if (typeof a !== "string" || a === "closed" || a === "out") told = want;
}
