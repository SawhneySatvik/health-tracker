import { foodTarget } from "@taal/rules";
import { addDays, dayOf, type Profile } from "@taal/store";
import { personOf, type Held } from "@/device/person";
import { screenOf } from "../setup/steps";

/** What setup didn't ask, or was left open there. */
export type LaterId = "health" | "medicine_time" | "meals" | "year" | "size" | "coach";
const ORDER: readonly LaterId[] = ["health", "medicine_time", "meals", "year", "size", "coach"];
/** Put off once, a question may come back after two weeks. Put off twice, it never does. */
const AGAIN = 14, TWICE = 2;

const open = (id: LaterId, p: Profile, held: Held): boolean => {
  switch (id) {
    case "health": return screenOf(p).slice(0, 6).some((a) => a === null);
    case "medicine_time": return p.medicines.some((m) => m.active && !m.times.length);
    case "meals": return !p.setup.meal_times;
    case "year": return !p.birth_year;
    // Height and weight are only asked of someone for whom we may work out food at all, and never once weight talk is off.
    case "size": { const t = foodTarget(personOf(held)); return !t.ok && (t.rule === "ask:height_weight" || t.rule === "ask:sex"); }
    case "coach": return p.talk_level === "full";
  }
};
/** Today's question, or none. One a day at most, never on the day someone joins, and never the same thing over and over. */
export function laterAsk(held: Held, asked: Readonly<Record<string, readonly string[]>>): LaterId | null {
  const { profile: p } = held, today = dayOf(held.now, held.zone);
  if (!p.ready_at || dayOf(new Date(p.ready_at), held.zone) >= today || Object.values(asked).some((days) => days.includes(today))) return null;
  return ORDER.find((id) => { const days = asked[id] ?? [], last = days.at(-1); return open(id, p, held) && days.length < TWICE && (!last || addDays(last, AGAIN) <= today); }) ?? null;
}
