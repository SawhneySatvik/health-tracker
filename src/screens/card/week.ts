import { addDays, type Entry, type PlanItem } from "@taal/store";
import type { Came } from "@/buddy/shapes";
import { shownOf } from "@/device/buddy";
import type { Filmed } from "@/field/places";

/** The two numbers of the card, from the last seven days with today. Days moved are counted as they are for a buddy, so the two never say different things. */
export function numbersOf(entries: readonly Entry[], plan: readonly PlanItem[], came: readonly Came[], now: Date, zone: string, today: string) {
  const from = addDays(today, -6);
  return { from, to: today, days: shownOf(entries, plan, now, zone).days.filter((d) => d.what === "moved").length, cheers: came.filter((n) => n.day >= from && n.day <= today).length };
}
/** Another place each week, so that no two cards in a row look the same. */
export const SEEN: readonly Filmed[] = ["lake", "temple", "bank", "gym"];
export const placeOf = (today: string, moved: number): Filmed => SEEN[(((Math.floor(Date.parse(`${today}T00:00:00Z`) / 604_800_000) + moved) % SEEN.length) + SEEN.length) % SEEN.length];
