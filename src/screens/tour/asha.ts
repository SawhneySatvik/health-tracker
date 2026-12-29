// Asha's day for the walk, held in memory only. No store is opened for it, so nothing of the visitor's is read or written. The rules plan it, as they would for anybody.
import type { Card } from "@taal/cards";
import { readDose, type MealDish } from "@taal/rules";
import { dayOf, type DataOf, type Entry, type Kind, type PlanItem } from "@taal/store";
import { newMeals, mealsNow } from "@/device/meals";
import { planToday, type Held } from "@/device/person";
import { exampleDays, type Log } from "../example/days";

/** What the table in content/food says about what she ate. A test compares them. */
export const LUNCH: DataOf["meal"]["items"] = [
  { dish: "roti", how_much: "2 roti", kcal: [170, 240], protein_g: [6.6, 9.2] }, { dish: "dal", how_much: "1 katori", kcal: [90, 135], protein_g: [4, 6] },
];
export interface Asha { /** Before her sentence, and after it. */ before: Held; after: Held; /** After her workout, which is what her buddy sees. */ evening: Held; plan: PlanItem[]; today: string }
/** It is always ten past two for her, so the walk is the same at any hour. */
const NOW = "14:10:00";
const as = (n: number) => `0e8a7f8e-3f5c-4c55-9a57-${String(n).padStart(12, "0")}`;

export function ashaOf(o: { name: string; tablet: string; date: Date; zone: string; cards: readonly Card[]; small?: Held["small"] }): Asha {
  const { zone, cards, small } = o, today = dayOf(o.date, zone), now = new Date(`${today}T${NOW}`), e = exampleDays({ name: o.name, now, zone, cards, small });
  const entry = (l: Log, n: number) => ({ id: as(n + 1), person_id: as(0), kind: l.kind, data: l.data, happened_at: l.at, day: dayOf(new Date(l.at), zone), source: "tap", sure: "said", replaces: null, gone: false }) as unknown as Entry;
  const at = (clock: string) => new Date(`${today}T${clock}:00`).toISOString(), say = <K extends Kind>(kind: K, clock: string, data: DataOf[K]): Log => ({ kind, at: at(clock), data });
  // with how tall and heavy she is, the rules say how much of a dish and not only which
  const profile = { ...e.profile, setup: { ...e.profile.setup, height_cm: 162, weight_kg: 60, sex: "woman" as const }, medicines: [{ id: as(900), name: o.tablet, ingredient: "", strength: null, times: ["14:00"], food: "any" as const, active: true }] };
  // her nights and days as far as yesterday, and then what the one sentence holds
  const were = e.logs.map(entry).filter((l) => l.day < today), said = [say("sleep", "06:40", { hours: 5 }), say("meal", "13:40", { slot: "lunch", items: LUNCH }), say("dose", "14:00", { medicine: o.tablet, taken: true })].map((l, i) => entry(l, 500 + i));
  const held = (entries: Entry[], at = now): Held => ({ profile, entries, now: at, zone, cards, small }), after = held([...were, ...said]);
  const did = planToday(after, e.plan).items.flatMap((i) => (i.kind === "move" ? [readDose(i.what)!] : [])).map((d, n) => entry(say("set", `18:${10 + n * 5}`, { move: d.id, card_version: cards.find((c) => c.id === d.id)?.version ?? 1, ...(d.seconds ? { seconds: d.seconds } : { reps: d.reps ?? 8 }), felt: "right" }), 600 + n));
  return { before: held(were), after, evening: held([...were, ...said, ...did], new Date(`${today}T19:00:00`)), plan: e.plan, today };
}
/** Today's workout as it stood, and as it stands after five hours of sleep. */
export function lighter({ before, after, plan }: Asha) {
  const moves = (h: Held) => planToday(h, plan).items.filter((i) => i.kind === "move" && i.state === "to_do");
  return { was: moves(before), now: moves(after), why: planToday(after, plan).why };
}
/** Tonight's dinner, from a week of meals that the rules make for her. */
export function dinner({ after, today }: Asha, dishes: MealDish[]) {
  const made = newMeals(after, dishes), week = made.ok ? mealsNow(after, made.meals, dishes) : null; if (week?.is !== "week") return null;
  const meal = week.meals.find((m) => m.day === today && m.slot === "dinner"); return meal ? { meal, counted: week.counted, time: week.times.dinner } : null;
}
