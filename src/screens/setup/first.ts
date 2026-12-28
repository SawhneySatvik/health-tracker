// What setup needs once, at its end: the first week, what it left out for whom, and whether the next page can open.
import { allowed } from "@taal/rules";
import { dayOf, type PlanItem } from "@taal/store";
import { newWeek, overToday, personOf, type Held } from "@/device/person";
import { partsOf, WHERE } from "./steps";

/** The first seven days. After a danger sign today is over and has no movement in it, and the days after it are planned as they always are. */
export function firstWeek(held: Held): PlanItem[] {
  if (!overToday(held.profile, held.now)) return newWeek(held);
  const today = dayOf(held.now, held.zone);
  return newWeek({ ...held, profile: { ...held.profile, marks: held.profile.marks.filter((m) => m.kind !== "today_over") } }).filter((i) => i.day !== today || i.kind !== "move");
}
/** The named parts that keep some movement out of this person's week. A part that changes nothing isn't spoken of. */
export function heeded(held: Held): string[] {
  const who = personOf(held), bare = { ...who, concerns: who.concerns.filter((c) => c.kind !== "injury" || !(WHERE as readonly string[]).includes(c.what)) };
  return partsOf(held.profile).filter((w) => { const one = { ...bare, concerns: [...bare.concerns, ...who.concerns.filter((c) => c.kind === "injury" && c.what === w)] }; return held.cards.some((c) => allowed(c, bare).ok && !allowed(c, one).ok); });
}
/** Whether a page of ours would open now: it is kept on this device, or our server answers. Without this the browser shows its own error page, and setup is gone from the screen. */
export async function opens(path: string, patience = 6_000): Promise<boolean> {
  try { if (typeof caches !== "undefined" && (await caches.match(new URL(path, location.origin).href))) return true; } catch { /* a private window has none */ }
  try { return (await fetch(path, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(patience) })).ok; } catch { return false; }
}
