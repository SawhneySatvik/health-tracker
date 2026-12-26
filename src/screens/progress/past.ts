// What the squares on the progress page show, worked out from the logs. Nothing is stored twice, and nothing is filled in for a day without a log.
import { foodStop } from "@taal/rules";
import { addDays, dayOf, marksNow, type DataOf, type Entry, type PlanItem } from "@taal/store";
import { cycleStart, personOf, type Held } from "@/device/person";
import type { Beat, Beats } from "../parts";

/** Five beats complete a cycle. Rest that was planned is one of them. */
export const COMPLETE = 5;
export interface Cycle { start: string; beats: Beats; count: number; complete: boolean; now: boolean; sets: number }
export interface Night { day: string; hours: number | null }
export interface Mood { day: string; is: "low" | "okay" | "good" | null }
export interface Reading { day: string; words: { kind: "weight"; kg: number } | { kind: "pressure"; high: number; low: number } | { kind: "sugar"; mg_dl: number; when?: string } }

const real = (held: Held) => held.entries.filter((e) => !e.gone && e.kind !== "unread");
/** Something heard but not agreed to doesn't count. */
const sure = <K extends Entry["kind"]>(held: Held, kind: K) => real(held).filter((e) => e.kind === kind && e.sure !== "guess") as unknown as Entry<K>[];
const last = (today: string, n: number) => Array.from({ length: n }, (_, k) => addDays(today, k - n + 1));

/** The last cycles, the one we are in first. The first began on the day setup was finished. */
export function cycles(held: Held, plan: readonly PlanItem[], most = 8): Cycle[] {
  const today = dayOf(held.now, held.zone), begun = dayOf(new Date(held.profile.ready_at ?? held.now), held.zone), now = cycleStart(held), logged = new Set(real(held).map((e) => e.day)), sets = sure(held, "set"), out: Cycle[] = [];
  for (let start = now; start >= begun && out.length < most; start = addDays(start, -7)) {
    const beats = Array.from({ length: 7 }, (_, n): Beat => {
      const day = addDays(start, n), mine = plan.filter((i) => i.day === day);
      return logged.has(day) ? "done" : day <= today && mine.length > 0 && !mine.some((i) => i.kind === "move") ? "rest" : "open";
    }) as unknown as Beats;
    const count = beats.filter((b) => b !== "open").length;
    out.push({ start, beats, count, complete: count >= COMPLETE, now: start === now, sets: sets.filter((e) => e.day >= start && e.day < addDays(start, 7)).length });
  }
  return out;
}
export function nights(held: Held, n = 14): Night[] {
  const all = sure(held, "sleep");
  return last(dayOf(held.now, held.zone), n).map((day) => ({ day, hours: all.filter((e) => e.day === day).at(-1)?.data.hours ?? null }));
}
export function moods(held: Held, n = 28): Mood[] {
  const all = sure(held, "mood");
  return last(dayOf(held.now, held.zone), n).map((day) => ({ day, is: all.filter((e) => e.day === day).at(-1)?.data.is ?? null }));
}
/**
 * Whether weight stays out of sight. `silent`: talk of weight is off, so nothing says that any is kept. `kept`: someone else looks after
 * this person's food, so it isn't shown here, and the page may say that it isn't lost. Null: it can be shown.
 */
export function weightOff(held: Held): "silent" | "kept" | null {
  return marksNow(held.profile.marks, +held.now).includes("no_weight_goals") ? "silent" : foodStop(personOf(held)) ? "kept" : null;
}
/** The newest first. Weight stays out while it is off for this person. */
export function readings(held: Held, most = 12): Reading[] {
  const noWeight = weightOff(held) !== null;
  const all: (Reading & { at: string })[] = [
    ...(noWeight ? [] : sure(held, "weight").map((e) => ({ at: e.happened_at, day: e.day, words: { kind: "weight" as const, kg: e.data.kg } }))),
    ...sure(held, "pressure").map((e) => ({ at: e.happened_at, day: e.day, words: { kind: "pressure" as const, high: e.data.high, low: e.data.low } })),
    ...sure(held, "sugar").map((e) => ({ at: e.happened_at, day: e.day, words: { kind: "sugar" as const, mg_dl: e.data.mg_dl, ...(e.data.when && { when: e.data.when }) } })),
  ];
  return all.sort((a, b) => b.at.localeCompare(a.at)).slice(0, most).map(({ day, words }) => ({ day, words }));
}
export const MEASURED = ["pressure", "sugar", "weight"] as const;
export type Measured = (typeof MEASURED)[number];
/** One reading as it was told. Pressure has two numbers, everything else has the same one twice. */
export interface Told { id: string; day: string; /** The time where the person is, as 08:05. */ at: string; low: number; high: number; when?: DataOf["sugar"]["when"]; guess: boolean }
/** Every reading of one kind, the oldest first, with the guesses marked. Two on one day are both here. */
export function told(held: Held, kind: Measured): Told[] {
  if (kind === "weight" && weightOff(held)) return [];
  const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: held.zone });
  return real(held).filter((e) => e.kind === kind).sort((a, b) => Date.parse(a.happened_at) - Date.parse(b.happened_at)).map((e) => {
    const [low, high] = e.kind === "pressure" ? [e.data.low, e.data.high] : e.kind === "sugar" ? [e.data.mg_dl, e.data.mg_dl] : e.kind === "weight" ? [e.data.kg, e.data.kg] : [0, 0];
    return { id: e.id, day: e.day, at: clock.format(new Date(e.happened_at)), low, high, ...(e.kind === "sugar" && { when: e.data.when }), guess: e.sure === "guess" };
  });
}
/** How much one square stands for: the first of these with which the drawing isn't taller than `TALLEST`. */
const STEPS: Record<Measured, readonly number[]> = { pressure: [10, 20, 50], sugar: [10, 20, 50, 100], weight: [0.5, 1, 2, 5, 10, 50] };
const TALLEST = 12;
export interface Mark { id: string; from: number; to: number; guess: boolean }
/** Squares for a number of days up to today. A mark's rows count from 0 at the bottom. `low` and `high` are the person's own numbers, never a goal. */
export interface Ladder { step: number; rows: number; low: number; high: number; days: { day: string; marks: Mark[] }[] }
export function ladder(all: readonly Told[], today: string, days: number, kind: Measured): Ladder | null {
  const from = addDays(today, 1 - days), mine = all.filter((r) => r.day >= from && r.day <= today);
  if (!mine.length) return null;
  const low = Math.min(...mine.map((r) => r.low)), high = Math.max(...mine.map((r) => r.high)), row = (n: number, step: number) => Math.floor(n / step + 1e-9), tall = (step: number) => row(high, step) - row(low, step) + 1;
  const step = STEPS[kind].find((s) => tall(s) <= TALLEST) ?? STEPS[kind].at(-1)!, base = row(low, step);
  return { step, rows: tall(step), low, high, days: last(today, days).map((day) => ({ day, marks: mine.filter((r) => r.day === day).map((r) => ({ id: r.id, from: row(r.low, step) - base, to: row(r.high, step) - base, guess: r.guess })) })) };
}
/** How many of the doses that were due in the last days were marked as taken. Only days since the medicine was added can be known, so this counts what was logged. */
export function doses(held: Held, n = 30): { name: string; taken: number; missed: number }[] {
  const from = addDays(dayOf(held.now, held.zone), 1 - n), all = sure(held, "dose").filter((e) => e.day >= from);
  return held.profile.medicines.filter((m) => m.active).map((m) => { const mine = all.filter((e) => e.data.medicine === m.name); return { name: m.name, taken: mine.filter((e) => e.data.taken).length, missed: mine.filter((e) => !e.data.taken).length }; });
}
export function pains(held: Held, n = 30): { day: string; part: string; side?: string }[] {
  const from = addDays(dayOf(held.now, held.zone), 1 - n);
  return sure(held, "pain").filter((e) => e.day >= from).map((e) => ({ day: e.day, part: e.data.part, ...(e.data.side && { side: e.data.side }) })).reverse().slice(0, 10);
}
