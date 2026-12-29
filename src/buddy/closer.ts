import { dayOf, type Entry, type Medicine } from "@taal/store";
import { CLOSE, DISHES_MOST, MOVES_MOST, OTHER, SLOTS, type Close, type Show, type Slot } from "./lists.ts";
import type { Closer, Shown } from "./shapes.ts";

// What leaves a device for somebody you really trust, and the only place where it is put together. The preview before a tick is made by the same lines.
// Each part has a function of its own, and it is called only for what is ticked. None of them can give back a word that somebody said: only our own ids, and small numbers.

/** Ways of moving that have no card. They are what the diary writes down for "I walked". Anything else somebody said is counted, and not named. */
export const ACTS = ["walk", "run", "yoga", "gym", "cycling", "swim", "dance", "stretch"] as const;
export type Act = (typeof ACTS)[number];
export const isAct = (id: string): id is Act => (ACTS as readonly string[]).includes(id);

export interface Today {
  entries: readonly Entry[]; medicines: readonly Pick<Medicine, "name" | "times" | "active">[];
  /** Whether a dish is in our own table. */ dish: (id: string) => boolean;
  now: Date; zone: string; /** A workout is going on on this device. */ on: boolean;
}
/** A guess isn't shown to anybody, and neither is what was taken back. */
const real = (e: Entry) => !e.gone && e.sure !== "guess";
const of = <K extends Entry["kind"]>(mine: readonly Entry[], kind: K) => (mine.filter((e) => e.kind === kind) as Entry<K>[]).sort((a, b) => Date.parse(a.happened_at) - Date.parse(b.happened_at));
/** Sets further apart than this belong to two workouts, and the time between them isn't counted. */
const APART = 10 * 60_000;

const PARTS: { [K in Close]: (mine: readonly Entry[], t: Today) => NonNullable<Closer[K]> | null } = {
  /** Which movements, about how long, how many repetitions, and that it is going on now. How it went, and why it ended, isn't looked at. */
  workout(mine, { on }) {
    const sets = of(mine, "set").filter((e) => (e.data.reps ?? 1) > 0), acts = of(mine, "workout"); if (!on && !sets.length && !acts.length) return null;
    const ends = sets.map((e) => Date.parse(e.happened_at)), between = ends.slice(1).reduce((sum, at, n) => sum + (at - ends[n] <= APART ? at - ends[n] : 60_000), sets.length ? 60_000 : 0);
    const moves = [...new Set([...sets.map((e) => e.data.move).filter((id) => /^[a-z0-9_]{1,60}$/.test(id)), ...acts.map((e) => e.data.name).filter(isAct)])];
    return { moves: moves.slice(0, MOVES_MOST), minutes: Math.min(1440, Math.round(between / 60_000 + acts.reduce((n, e) => n + e.data.minutes, 0))), reps: Math.min(9999, sets.reduce((n, e) => n + Math.round(e.data.reps ?? 0), 0)), on };
  },
  /** Which meals are written down, and the dishes, as ids of our own table. Whatever isn't in it goes as "other": what somebody called it could be a letter to the other one, or a medicine. */
  meals(mine, { dish }) {
    const found = new Map<Slot, Set<string>>();
    for (const e of of(mine, "meal")) { const slot = e.data.slot === "other" ? "snack" : e.data.slot, has = found.get(slot) ?? new Set(); for (const i of e.data.items) has.add(dish(i.dish) ? i.dish : OTHER); found.set(slot, has); }
    const each = Math.floor(DISHES_MOST / Math.max(1, found.size));
    return found.size ? Object.fromEntries(SLOTS.flatMap((s) => (found.has(s) ? [[s, [...found.get(s)!].slice(0, each)]] : []))) : null;
  },
  /** Hours, to the half, and nothing else. A night from Google Health isn't passed on: it was let in for this person only. */
  sleep(mine) { const last = of(mine, "sleep").filter((e) => e.source !== "google_health").at(-1); return last ? Math.round(last.data.hours * 2) / 2 : null; },
  /** How many of today's are taken, by the times of day they are due. If that can't be told for sure, nothing is said: a medicine without a time, two of one name, or more taken than due. */
  meds(mine, { medicines }) {
    const due = medicines.filter((m) => m.active), plain = (name: string) => name.trim().toLowerCase(), names = due.map((m) => plain(m.name)); if (!due.length || new Set(names).size < due.length || due.some((m) => !m.times.length)) return null;
    const had = due.map((m) => of(mine, "dose").filter((e) => e.data.taken && plain(e.data.medicine) === plain(m.name)).length); if (had.some((n, i) => n > due[i].times.length)) return null;
    return { taken: had.reduce((a, b) => a + b, 0), of: due.reduce((n, m) => n + m.times.length, 0) };
  },
};

/** Where the names come from. Null: we have no such movement, or no such dish. */
export interface Names { move: (id: string) => string | null; act: (id: Act) => string; dish: (id: string) => string | null; /** "something else" */ other: string }
/** The same with names, as the other one reads it. Our server says it with this, and so does the preview before a tick, so the two can't differ. The first three movements stand by name, and the rest is a number. */
export function named({ workout, meals, sleep, meds }: Partial<Closer>, { move, act, dish, other }: Names): Pick<Shown, Close> {
  const moved = (w: NonNullable<typeof workout>) => { const all = w.moves.flatMap((id) => (isAct(id) ? act(id) : move(id)) ?? []); return { names: all.slice(0, 3), more: Math.max(0, all.length - 3), minutes: w.minutes, reps: w.reps, on: w.on }; };
  const eaten = (ids: readonly string[]) => [...new Map(ids.map((id) => { const name = dish(id), d = name ? { id, name } : { id: OTHER, name: other }; return [d.id, d] as const; })).values()];
  return {
    ...(workout !== undefined && { workout: workout && moved(workout) }), ...(sleep !== undefined && { sleep }), ...(meds !== undefined && { meds }),
    ...(meals !== undefined && { meals: meals && Object.fromEntries(SLOTS.flatMap((s) => (meals[s] ? [[s, eaten(meals[s])]] : []))) }),
  };
}

/** Today, and of it only what is ticked. A part that isn't ticked isn't even looked at. */
export function closerOf(ticked: readonly Show[], t: Today): Closer {
  const day = dayOf(t.now, t.zone), mine = t.entries.filter((e) => real(e) && e.day === day), out: Record<string, unknown> = { day };
  for (const part of CLOSE) if (ticked.includes(part)) out[part] = PARTS[part](mine, t);
  return out as Closer;
}
