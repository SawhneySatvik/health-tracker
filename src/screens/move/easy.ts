// Two ways to begin without the plan: three easy minutes, and a workout from before once more. The rules decide about each movement, as everywhere.
import { allowed, forToday, notRested, readDose, writeDose, type Dose, type Item } from "@taal/rules";
import type { Card } from "@taal/cards";
import { addDays, dayOf, type Entry, type PlanItem } from "@taal/store";
import { personOf, shelfOf, type Held } from "@/device/person";

/** Known to nearly everyone, light, and done with a chair, a wall or the floor. The first two that suit, and then a breath. Together about three minutes. */
export const LIGHT: readonly [string, Dose][] = [["sit_to_stand", { sets: 1, reps: 5 }], ["cat_cow", { sets: 1, reps: 4 }], ["wall_push_up", { sets: 1, reps: 5 }], ["arm_circles", { sets: 1, seconds: 30 }], ["mountain", { sets: 1, seconds: 40 }], ["easy_seat", { sets: 1, seconds: 30 }]];
const BREATH = "belly_breath", BREATHS = 60, ALONE = 180;

/** The three minutes, from the movements somebody may do. With none of the light ones there is only the breath, which suits everyone. */
export function threeMinutes(cards: readonly Card[], may: (card: Card) => boolean): { card: Card; dose: Dose }[] {
  const find = (id: string) => cards.find((c) => c.id === id && may(c)), light = LIGHT.flatMap(([id, dose]) => { const card = find(id); return card ? [{ card, dose }] : []; }).slice(0, 2), breath = find(BREATH);
  return [...light, ...(breath ? [{ card: breath, dose: { sets: 1, seconds: light.length ? BREATHS : ALONE } }] : [])];
}
export const easyItems = (held: Held): Item[] => {
  const who = personOf(held), day = dayOf(held.now, held.zone);
  return threeMinutes(held.cards, (c) => allowed(c, who).ok).map(({ card, dose }) => ({ day, slot: "18:00", kind: card.group === "breath" ? "breath" : "move", what: writeDose(card.id, dose), why: [] }));
};

const real = (entries: readonly Entry[]) => entries.filter((e) => !e.gone && e.sure !== "guess");
const MOVED = ["set", "workout", "breath"];
/** The days with a movement in them, the oldest first. */
export const daysMoved = (entries: readonly Entry[]): string[] => [...new Set(real(entries).filter((e) => MOVED.includes(e.kind)).map((e) => e.day))].toSorted();

/** Back after a while: nothing today, and three whole days or more since the last time, with a workout planned in them. Rest that was planned is no gap. */
export const GAP = 3, LONG = 7;
export function comingBack(held: Held, plan: readonly PlanItem[]): boolean {
  const today = dayOf(held.now, held.zone), last = daysMoved(held.entries).at(-1);
  if (!last || last >= addDays(today, -GAP)) return false;
  return last < addDays(today, -LONG) || plan.some((i) => i.kind === "move" && i.state === "to_do" && i.day > last && i.day < today);
}

/** What was done on one day, as a plan for today. Three sets of ten stay three sets of ten. */
export function doneOn(entries: readonly Entry[], day: string, today: string): Item[] {
  const all = new Map<string, Dose & { breath?: boolean }>();
  for (const e of real(entries).filter((x) => x.day === day)) {
    if (e.kind === "breath") { const had = all.get(e.data.which); all.set(e.data.which, { sets: 1, seconds: Math.min(300, Math.max(30, Math.round(e.data.minutes * 60) + (had?.seconds ?? 0))), breath: true }); }
    if (e.kind !== "set") continue;
    const { move, reps, seconds, kg } = e.data, had = all.get(move);
    // the least of what was done in one set, so that the second time is never harder than the first
    all.set(move, { sets: (had?.sets ?? 0) + 1, ...(seconds ? { seconds: Math.min(seconds, had?.seconds ?? seconds) } : { reps: Math.min(reps ?? 5, had?.reps ?? reps ?? 5) }), ...(kg && { kg: Math.min(kg, had?.kg ?? kg) }) });
  }
  return [...all].filter(([, d]) => (d.seconds ?? d.reps ?? 0) > 0).map(([id, { breath, ...d }]) => ({ day: today, slot: "18:00", kind: breath ? "breath" as const : "move" as const, what: writeDose(id, { ...d, sets: Math.min(d.sets, 5) }), why: ["you_asked"] }));
}
/** The same workout again, as the rules allow it today, or the rule that says no. */
export function againItems(held: Held, plan: readonly PlanItem[], day: string): { items: Item[]; why: string[]; bar: string | null } {
  const today = dayOf(held.now, held.zone), who = personOf(held), shelf = shelfOf(held), { items, why } = forToday(doneOn(held.entries, day, today), who, shelf);
  const next = plan.filter((i) => i.state === "to_do" && i.day === addDays(today, 1)) as unknown as Item[];
  // Done today already, a muscle that worked hard rests until the day after tomorrow, just as in the plan. So does one that is planned for tomorrow.
  const hard = Object.fromEntries(Object.entries(who.facts.worked).map(([m, d]) => [m, d === today ? addDays(today, -1) : d])), tired = items.map((i) => (i.kind === "move" ? notRested(next, i, { ...who, facts: { ...who.facts, worked: hard } }, shelf) : null));
  const left = items.filter((_, n) => !tired[n]), rest = tired.find(Boolean);
  return { items: left, why, bar: left.length ? null : rest ? `rest:${rest}` : why[0] ?? "nothing" };
}
/** The last days with a workout in them, the newest first, each with the movements that were done. */
export const workoutsDone = (held: Held, most = 4): { day: string; moves: string[] }[] => [...new Set(real(held.entries).filter((e) => e.kind === "set").map((e) => e.day))].toSorted().reverse().slice(0, most)
  .map((day) => ({ day, moves: doneOn(held.entries, day, day).flatMap((i) => readDose(i.what)?.id ?? []) }));
