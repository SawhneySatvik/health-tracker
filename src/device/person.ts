// Who the rules are planning for, put together from what this device holds. Nothing here leaves the device.
import type { Card } from "@taal/cards";
import { allowed, change, conditionsOf, factsOf, forToday, makeWeek, ON_REQUEST, readDose, rowOf, sessionsOf, type Item, type Person, type PlanChange, type Shelf, type Small, type Verdict } from "@taal/rules";
import { addDays, dayOf, marksNow, newId, overUntil, wholeSetup, type Entry, type PlanItem, type Profile } from "@taal/store";

export interface Held { profile: Profile; entries: Entry[]; now: Date; zone: string; cards: readonly Card[]; small?: Small[] }
const find = (cards: readonly Card[]) => (id: string) => cards.find((c) => c.id === id) ?? null;

/** By the year alone, the way it was asked. */
export const underAge = (p: Pick<Profile, "birth_year"> | null | undefined, now: Date): boolean => typeof p?.birth_year === "number" && now.getFullYear() - p.birth_year < 18;
export function personOf({ profile, entries, now, zone, cards }: Held): Person {
  const who = {
    setup: wholeSetup(profile.setup, zone), concerns: profile.concerns, medicines: profile.medicines, marks: marksNow(profile.marks, +now).filter((m) => m !== "quiet" && m !== "still"), // those two are about what rings, and no rule asks for them
    age: profile.birth_year ? now.getFullYear() - profile.birth_year : null,
  };
  const facts = factsOf(who, entries, now, find(cards));
  // Taal is for adults. A plan made before the year was put right offers nothing but breathing, on every page.
  return { ...who, facts: underAge(profile, now) ? { ...facts, gate: "doctor" } : facts };
}
export const shelfOf = ({ entries, cards, small }: Held): Shelf => ({ cards: [...cards], small, past: (move) => sessionsOf(entries, move) });

export const toPlan = (items: Item[]): PlanItem[] => items.map((i) => ({ ...i, id: newId(), state: "to_do", entry_id: null }));
export const toItem = ({ day, slot, kind, what, why }: PlanItem): Item => ({ day, slot, kind: kind as Item["kind"], what, why });

/** After a danger sign no page offers movement any more that day, and the body on it stands still. */
export const overToday = (p: Pick<Profile, "marks"> | null | undefined, now: Date): boolean => Boolean(p && marksNow(p.marks, +now).includes("today_over"));

/** Seven days from today, by rules alone. */
export const newWeek = (held: Held, start = dayOf(held.now, held.zone)): PlanItem[] => toPlan(makeWeek(personOf(held), start, shelfOf(held)));
/** After something about the person has changed: what was done stays, and the days still to come in this cycle are made again. */
export function remake(held: Held, plan: readonly PlanItem[]): PlanItem[] {
  const today = dayOf(held.now, held.zone), kept = plan.filter((i) => i.day < today || i.state === "done"), moved = kept.some((i) => i.day === today && i.kind === "move");
  return [...kept, ...newWeek(held, cycleStart(held)).filter((i) => i.day >= today && !(i.day === today && ((moved && i.kind === "move") || kept.some((k) => k.day === today && k.kind === i.kind && k.what === i.what))))].toSorted((a, b) => a.day.localeCompare(b.day));
}
/** Whether a change to the person means that the days to come should be made again: other movements are allowed, or the week would look different. */
export function weekChanges(before: Held, after: Held): boolean {
  const view = (h: Held) => { const who = personOf(h); return JSON.stringify([who.facts.gate, [...conditionsOf(who)].sort(), makeWeek(who, cycleStart(h), shelfOf(h))]); };
  return view(before) !== view(after);
}
/** The week has run out, or its shape no longer fits what the person told us. */
export const weekIsOver = (plan: readonly PlanItem[], day: string) => !plan.some((i) => i.day >= day);

/** Today's plan as it stands after last night and whatever hurts. What is already done stays done. */
export function planToday(held: Held, plan: readonly PlanItem[]): { items: PlanItem[]; why: string[] } {
  const day = dayOf(held.now, held.zone), mine = plan.filter((i) => i.day === day), open = mine.filter((i) => i.state === "to_do"), who = personOf(held);
  // The rules carry each line along, so one that was changed keeps its own id, and ticking it off still ticks the plan.
  const { items, why } = forToday(open as (PlanItem & Item)[], who, shelfOf(held));
  return { items: [...mine.filter((i) => i.state === "done"), ...(items as PlanItem[])], why };
}

/** One change to the saved plan, by tap or by voice. What is already done is never touched. A refusal says which rule, and leaves the plan alone. */
export function changePlan(held: Held, plan: readonly PlanItem[], c: PlanChange, day: string): { verdict: Verdict; plan: PlanItem[] } {
  const all = [...plan], open = all.filter((i) => i.state === "to_do"), r = change(open as (PlanItem & Item)[], c, day, personOf(held), shelfOf(held));
  if (!r.verdict.ok) return { verdict: r.verdict, plan: all };
  // The rules carry each line along, so its id comes back with it. Only a line that is new needs one.
  const next = r.items.map((i) => ("id" in i ? (i as PlanItem) : toPlan([i])[0]));
  return { verdict: r.verdict, plan: [...all.filter((i) => i.state !== "to_do"), ...next].toSorted((a, b) => a.day.localeCompare(b.day)) };
}
/** The seven days we are in. They began on the day setup was finished. */
export function cycleStart(held: Pick<Held, "profile" | "now" | "zone">): string {
  const today = dayOf(held.now, held.zone), first = dayOf(new Date(held.profile.ready_at ?? held.now), held.zone);
  return addDays(today, -(Math.max(0, Math.round((Date.parse(today) - Date.parse(first)) / 86_400_000)) % 7));
}
/** What could stand in for a movement: the same part of the body, allowed for this person, with what they have. Easier ones first. */
export function swapsFor(held: Held, plan: readonly PlanItem[], item: PlanItem): Card[] {
  const id = readDose(item.what)?.id, row = id ? rowOf(id) : null, who = personOf(held), there = new Set(plan.filter((i) => i.day === item.day).map((i) => readDose(i.what)?.id));
  if (!row) return [];
  return held.cards.filter((c) => rowOf(c.id)?.pattern === row.pattern && !there.has(c.id) && !ON_REQUEST.includes(c.id) && changePlan(held, plan, { on: "move", do: "swap", what: id!, to: c.id }, item.day).verdict.ok && allowed(c, who).ok)
    .toSorted((a, b) => rowOf(a.id)!.level - rowOf(b.id)!.level).slice(0, 5);
}

/**
 * The plan when some of what is still to come isn't in this language, as after someone changes it: another for the same part of the body takes its place, or it goes. Null when all of it is there.
 * Without this it would be left out of the day without a word, or stand there in English.
 */
export function onlyHere(held: Held, plan: readonly PlanItem[]): PlanItem[] | null {
  const today = dayOf(held.now, held.zone), here = new Set(held.cards.map((c) => c.id)), lost = plan.filter((i) => i.day >= today && i.state === "to_do" && (i.kind === "move" || i.kind === "breath") && !here.has(readDose(i.what)?.id ?? ""));
  if (!lost.length || !here.size) return null;
  let next = [...plan];
  for (const item of lost) {
    const id = readDose(item.what)?.id, level = (id && rowOf(id)?.level) || 1, to = swapsFor(held, next, item).toSorted((a, b) => Math.abs(rowOf(a.id)!.level - level) - Math.abs(rowOf(b.id)!.level - level))[0];
    const made = to && changePlan(held, next, { on: item.kind as PlanChange["on"], do: "swap", what: id!, to: to.id }, item.day);
    // Nobody asked for this one, so it keeps the reasons it had.
    next = made?.verdict.ok ? made.plan.map((i) => (i.id === item.id ? { ...i, why: item.why } : i)) : next.filter((i) => i.id !== item.id);
  }
  return next;
}

/** What the coach may know in a lesson: careful points, never a diagnosis and never the reason someone gave. */
export function forLesson(held: Held): { gate: Person["facts"]["gate"]; careful: string[]; conditions: string[]; lowersSugar: boolean; name?: string; goal?: string } {
  const who = personOf(held), conditions = [...conditionsOf(who)].map(String);
  return {
    gate: who.facts.gate, careful: who.facts.pain.slice(0, 6).map((p) => `${p.side ? `${p.side} ` : ""}${p.part.replaceAll("_", " ")} hurts today`), conditions: conditions.slice(0, 20),
    lowersSugar: conditions.includes("sugar_lowering_medicine"), ...(held.profile.name && { name: held.profile.name.slice(0, 40) }), goal: who.setup.goal,
  };
}

/** Ends today's workouts until the day turns over at 4 am, and for 8 hours at least. */
export { overUntil };
