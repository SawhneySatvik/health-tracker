// How much: sets, repetitions, seconds and kilos, and when any of them may grow.
import type { Card } from "@taal/cards";
import type { Entry } from "@taal/store";
import { holdsShort } from "./gate.ts";
import { LIBRARY, type Row } from "./library.ts";

export interface Dose { sets: number; reps?: number; seconds?: number; kg?: number }
/** How a plan writes it: "squat 3x8", "plank 2x20s", "goblet_squat 3x10 8kg". */
export const writeDose = (id: string, d: Dose) => `${id} ${d.sets}x${d.seconds ? `${d.seconds}s` : d.reps}${d.kg ? ` ${d.kg}kg` : ""}`;
export function readDose(what: string): ({ id: string } & Dose) | null {
  const m = /^([a-z][a-z0-9_]*) (\d{1,2})x(\d{1,3})(s?)(?: (\d+(?:\.\d+)?)kg)?$/.exec(what);
  if (!m) return null;
  return { id: m[1], sets: Number(m[2]), ...(m[4] ? { seconds: Number(m[3]) } : { reps: Number(m[3]) }), ...(m[5] && { kg: Number(m[5]) }) };
}

const REST = 60, SETTLE = 25;
/** How long it takes, in seconds, with rests. Both sides, when the card does one and then the other. */
export function timeOf(card: Card, d: Dose): number {
  const once = d.seconds ?? (d.reps ?? 1) * Math.max(2, card.moments.reduce((s, m) => s + m.seconds, 0));
  // A flow's moments already hold everything between them.
  return Math.round(d.sets * (once * (card.sides === "one_then_other" ? 2 : 1) + REST) + SETTLE);
}

/** The same amount, but held no longer than where everyone starts, when a card asks for that with something this person has. */
export function forHold<D extends Dose>(card: Card, d: D, who: Parameters<typeof holdsShort>[1]): D {
  const low = LIBRARY[card.id]?.seconds?.[0];
  return low && d.seconds && d.seconds > low && holdsShort(card, who) ? { ...d, seconds: low } : d;
}

/** One day of one movement, as it was done. */
export interface Session { day: string; sets: { reps?: number; seconds?: number; kg?: number; felt?: "easy" | "right" | "hard" }[] }
/** Past sessions of one movement, newest first. Guesses don't count. */
export function sessionsOf(entries: Entry[], move: string): Session[] {
  const days = new Map<string, Session>();
  for (const e of entries) {
    if (e.kind !== "set" || e.gone || e.sure === "guess" || e.data.move !== move) continue;
    const s = days.get(e.day) ?? { day: e.day, sets: [] };
    s.sets.push({ reps: e.data.reps, seconds: e.data.seconds, kg: e.data.kg, felt: e.data.felt }); days.set(e.day, s);
  }
  return [...days.values()].sort((a, b) => b.day.localeCompare(a.day));
}

/** Dumbbells as they are sold. */
export const DUMBBELLS = [1, 2, 3, 4, 5, 6, 7.5, 8, 9, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 32.5, 35, 40];
const least = (s: Session, key: "reps" | "seconds" | "kg") => Math.min(...s.sets.map((x) => x[key] ?? 0));
export type Step = "start" | "same" | "more_reps" | "more_time" | "heavier" | "harder" | "less";
/** The next amount for one movement, from how the last two went. Two good ones earn a step, one hard one earns none. */
export function nextDose(row: Row, past: Session[], sets: number): { dose: Dose; step: Step } {
  const key = row.reps ? "reps" : "seconds", [low, high] = (row.reps ?? row.seconds)!;
  if (!past.length) return { dose: { sets, [key]: low }, step: "start" };
  const last = past[0], did = Math.max(1, least(last, key)), kg = least(last, "kg") || undefined;
  const base: Dose = { sets, [key]: Math.min(high, did), ...(kg && { kg }) };
  const good = (s: Session | undefined) => !!s && s.sets.length >= Math.min(2, sets) && s.sets.every((x) => x.felt !== "hard") && least(s, key) >= Math.min(low, did);
  if (last.sets.filter((x) => x.felt === "hard").length * 2 > last.sets.length) return { dose: { ...base, sets: Math.max(1, sets - 1) }, step: "less" };
  if (!good(last) || !good(past[1]) || least(past[1], key) < did) return { dose: base, step: "same" };
  if (did < high) return { dose: { ...base, [key]: Math.min(high, did + (row.reps ? 1 : 5)) }, step: row.reps ? "more_reps" : "more_time" };
  if (kg) {
    const up = DUMBBELLS.find((x) => x > kg);
    // A bigger dumbbell comes with fewer repetitions, so the work as a whole grows by a tenth at most.
    if (up && up <= kg * 1.5) return { dose: { ...base, kg: up, [key]: Math.max(1, Math.min(high, Math.floor((did * kg * 1.1) / up))) }, step: "heavier" };
  }
  return { dose: base, step: kg ? "same" : "harder" };
}
/** How much more work this is than last time. 1 is the same. */
export function growth(d: Dose, past: Session[], sets: number): number {
  if (!past.length) return 1;
  const key = d.reps ? "reps" : "seconds", before = least(past[0], key) * (least(past[0], "kg") || 1) * sets;
  return before ? ((d[key] ?? 0) * (d.kg ?? 1) * d.sets) / before : 1;
}
/** A week's work may grow by a tenth, taken over all its movements. */
export const MOST_GROWTH = 1.1;
export const rowOf = (id: string): Row | null => LIBRARY[id] ?? null;
