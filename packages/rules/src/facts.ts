// What the plans may know, worked out by code from the record. Guesses never count.
import type { Card } from "@taal/cards";
import { addDays, dayOf, type Entry } from "@taal/store";
import { bmiOf, dayNeed, restingNeed } from "./food.ts";
import { gateOf } from "./gate.ts";
import { tires } from "./library.ts";
import type { Facts, Person } from "./types.ts";

type Cards = (id: string) => Card | null;
const add = (a: [number, number] | null, b: [number, number] | undefined): [number, number] | null => (b ? [(a?.[0] ?? 0) + b[0], (a?.[1] ?? 0) + b[1]] : a);
/** Words people use for a part, as the cards name it. A part we can't place is kept as it is, and the day goes light. */
const PARTS: Record<string, string[]> = {
  back: ["lower_back", "upper_back"], waist: ["lower_back"], kamar: ["lower_back"], thigh: ["hip", "knee"], leg: ["hip", "knee"], shin: ["ankle", "knee"], calf: ["ankle"], foot: ["ankle"], heel: ["ankle"], toe: ["ankle"],
  hand: ["wrist"], finger: ["wrist"], thumb: ["wrist"], arm: ["elbow", "shoulder"], forearm: ["elbow", "wrist"], buttock: ["hip"], groin: ["hip"], neck: ["neck"], knees: ["knee"], hips: ["hip"], shoulders: ["shoulder"], wrists: ["wrist"], ankles: ["ankle"],
};
export const partsOf = (said: string): string[] => { const p = said.toLowerCase().trim().replace(/[\s-]+/g, "_"); return PARTS[p] ?? [p]; };

export function factsOf(who: Omit<Person, "facts">, entries: Entry[], now: Date, cards: Cards): Facts {
  const { setup } = who, day = dayOf(now, setup.time_zone), week = addDays(day, -6);
  const sure = entries.filter((e) => !e.gone && e.sure !== "guess" && +new Date(e.happened_at) <= +now + 60_000).sort((a, b) => a.happened_at.localeCompare(b.happened_at));
  const today = sure.filter((e) => e.day === day), last = <K extends Entry["kind"]>(kind: K, from = today) => (from.filter((e) => e.kind === kind).at(-1) as Entry<K> | undefined) ?? null;
  const meals = today.filter((e): e is Entry<"meal"> => e.kind === "meal"), dishes = meals.flatMap((m) => m.data.items);
  const load: Record<string, number> = {}, worked: Record<string, string> = {}, perDay: Record<string, number> = {};
  for (const e of sure) {
    if (e.kind !== "set" || e.day < week) continue;
    for (const muscle of tires(cards(e.data.move) ?? ({ moments: [] } as unknown as Card))) {
      load[muscle] = (load[muscle] ?? 0) + 1;
      // Two sets or more in a day is work that needs two days' rest.
      if ((perDay[`${muscle} ${e.day}`] = (perDay[`${muscle} ${e.day}`] ?? 0) + 1) >= 2) worked[muscle] = e.day;
    }
  }
  const { height_cm: cm, weight_kg } = setup, kg = last("weight", sure)?.data.kg ?? weight_kg;
  const resting = cm && kg && who.age && setup.sex ? restingNeed(setup.sex, kg, cm, who.age) : null;
  const yesterday = addDays(day, -1);
  return {
    day, sleep_hours: last("sleep")?.data.hours ?? null,
    protein_g: dishes.reduce<[number, number] | null>((t, d) => add(t, d.protein_g), null), energy_kcal: dishes.reduce<[number, number] | null>((t, d) => add(t, d.kcal), null),
    needs_kcal: resting && Math.round(dayNeed(resting, setup.screen[7] === true)), bmi: cm && kg ? Math.round(bmiOf(kg, cm) * 10) / 10 : null,
    last_meal: last("meal", sure)?.happened_at ?? null, marks: who.marks, load, worked,
    pain: sure.filter((e): e is Entry<"pain"> => e.kind === "pain" && e.day >= yesterday).flatMap((e) => partsOf(e.data.part).map((part) => ({ part, ...(e.data.side && { side: e.data.side }) }))),
    mood: last("mood")?.data.is ?? null,
    minutes: sure.filter((e) => e.day >= week).reduce((t, e) => t + (e.kind === "workout" || e.kind === "breath" ? e.data.minutes : 0), 0),
    beats: new Set(sure.filter((e) => e.day >= week && e.day <= day).map((e) => e.day)).size,
    gate: gateOf(setup.screen, setup.doctor_agreed, who.concerns), agreed: setup.doctor_agreed,
  };
}
