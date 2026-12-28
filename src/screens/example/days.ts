// The made-up days of the example. The rules plan them, as they would for anybody: only what was slept, eaten and done is made up.
import type { Card } from "@taal/cards";
import { readDose } from "@taal/rules";
import { addDays, dayOf, NOBODY, type DataOf, type Entry, type Kind, type PlanItem, type Profile } from "@taal/store";
import { newWeek, type Held } from "@/device/person";
import { FIRST_LOOK } from "../setup/PersonStep";

export interface Log { kind: Kind; data: DataOf[Kind]; at: string }
export interface Example { profile: Profile; plan: PlanItem[]; logs: Log[] }
/** Today is the fifth day of her second week. */
const DAY = 4, BEFORE = 7;
type Dish = DataOf["meal"]["items"][number];
/** What the table in content/food says about these amounts. A test compares them. */
export const EATEN = {
  poha: { dish: "poha", how_much: "1 plate", kcal: [290, 400], protein_g: [5.5, 8] }, curd: { dish: "curd", how_much: "1 katori", kcal: [60, 90], protein_g: [3.6, 5] },
  rice: { dish: "rice", how_much: "1 katori", kcal: [135, 190], protein_g: [2.7, 3.7] }, rajma: { dish: "rajma", how_much: "1 katori", kcal: [115, 175], protein_g: [5, 7.5] },
} satisfies Record<string, Dish>;

/** `clock` is a time of the day in the person's own place, as this device's clock has it. */
const at = (day: string, clock: string) => new Date(`${day}T${clock}:00`).toISOString();

export function exampleDays(o: { name: string; now: Date; zone: string; cards: readonly Card[]; small?: Held["small"] }): Example {
  const { now, zone, cards } = o, today = dayOf(now, zone), start = addDays(today, -DAY), first = addDays(start, -BEFORE);
  const profile: Profile = {
    ...NOBODY, name: o.name, birth_year: 1994, look: FIRST_LOOK.woman, ready_at: at(first, "09:00"),
    setup: { goal: "stronger", days: 4, minutes: 20, place: "home", kit: ["dumbbell"], food_type: "veg", screen: [false, false, false, false, false, false, false, true], doctor_agreed: false, time_zone: zone, meal_times: { breakfast: "08:30", lunch: "13:30", dinner: "20:30" } },
  };
  const held: Held = { profile, entries: [], now, zone, cards, small: o.small }, logs: Log[] = [], versions = new Map(cards.map((c) => [c.id, c.version]));
  const meal = (day: string, slot: DataOf["meal"]["slot"], clock: string, ...items: (keyof typeof EATEN)[]) => logs.push({ kind: "meal", at: at(day, clock), data: { slot, items: items.map((i) => ({ ...EATEN[i] })) } });
  const sets = (day: string, items: PlanItem[]) => items.filter((i) => i.kind === "move").forEach((i, k) => {
    const dose = readDose(i.what); if (!dose) return;
    for (let n = 0; n < Math.min(2, dose.sets ?? 2); n++) logs.push({ kind: "set", at: at(day, `18:${String(10 + k * 6 + n * 2).padStart(2, "0")}`), data: { move: dose.id, card_version: versions.get(dose.id) ?? 1, ...(dose.seconds ? { seconds: dose.seconds } : { reps: dose.reps ?? 8 }), felt: n ? "right" : "easy" } });
  });
  // The week before, and this one as far as yesterday: what was planned was done, and rest days were for resting.
  const week = newWeek(held, start), before = newWeek(held, first);
  for (const plan of [before, week]) for (const day of [...new Set(plan.map((i) => i.day))]) {
    const mine = plan.filter((i) => i.day === day); if (day >= today || !mine.some((i) => i.kind === "move")) continue;
    logs.push({ kind: "sleep", at: at(day, "07:10"), data: { hours: day < start ? 7 : 6.5 } }); sets(day, mine); meal(day, "lunch", "13:40", "rice", "rajma");
  }
  // This morning, after a short night.
  logs.push({ kind: "sleep", at: at(today, "06:40"), data: { hours: 5 } }); meal(today, "breakfast", "08:35", "poha", "curd");
  const early = +now; // nothing may have happened later than now
  return { profile, plan: week.map((i) => (i.day < today ? { ...i, state: "done" as const } : i)), logs: logs.map((l) => (Date.parse(l.at) > early ? { ...l, at: new Date(early - 60_000).toISOString() } : l)) };
}
export type { Entry };
