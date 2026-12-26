// A week made by rules alone. No model is needed for it, and none can get past it.
import type { Card } from "@taal/cards";
import { addDays } from "@taal/store";
import { forHold, growth, MOST_GROWTH, nextDose, readDose, rowOf, timeOf, writeDose, type Dose, type Session, type Step } from "./dose.ts";
import { dishAllowed, onSugarMedicine, type Holds } from "./food.ts";
import { allowed, lowersSugar } from "./gate.ts";
import { canDo, isGentle, LIBRARY, ON_REQUEST, tires, tooSoon, type Pattern } from "./library.ts";
import { clockOf, minutesOf, placeMeals, USUAL_MEALS } from "./medicines.ts";
import type { Person, Setup } from "./types.ts";

export type ItemKind = "move" | "breath" | "walk" | "meal" | "rest";
/** One line of a plan. The same as a row of `plan_items`, before it has an id. Each `why` is a code that the screen turns into words. */
export interface Item { day: string; slot: string; kind: ItemKind; what: string; why: string[] }
/** One small food change, from content/food/small.json. */
export interface Small { id: string; holds: Holds[]; food_types: Setup["food_type"][]; helps: string }
export interface Shelf { cards: Card[]; small?: Small[]; past: (move: string) => Session[] }

/** May this food change be offered? Every way into a plan asks this one question. */
export function smallFits(s: Small, who: Pick<Person, "setup" | "concerns">): boolean {
  if (!s.food_types.includes(who.setup.food_type)) return false;
  if (s.helps === "protein" && who.concerns.some((c) => c.state !== "gone" && c.what === "kidney")) return false;
  return dishAllowed({ holds: s.holds, sure: true }, who).ok;
}

/** Seconds kept back for getting ready and an easy first round. */
export const WARM_UP = 120;
const SPREAD: Record<number, number[]> = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
type Kind = "whole_a" | "whole_b" | "upper" | "lower" | "yoga";
const SESSIONS: Record<Kind, Pattern[]> = {
  whole_a: ["legs", "push", "back", "hips", "middle", "arms", "pulse"], whole_b: ["hips", "back", "legs", "shoulders", "middle", "pulse", "arms"],
  upper: ["push", "back", "shoulders", "arms", "push", "back"], lower: ["legs", "hips", "middle", "pulse", "legs", "hips"],
  yoga: ["yoga", "yoga", "yoga", "yoga", "yoga", "yoga"],
};
/** Which kind of day follows which, so that hard muscles get two days. */
function shape(goal: Setup["goal"], days: number): Kind[] {
  if (goal === "calm") return SPREAD[days].map(() => "yoga");
  if (days <= 3) return (["whole_a", goal === "stronger" ? "whole_b" : days === 3 ? "yoga" : "whole_b", "whole_b"] as Kind[]).slice(0, days);
  return (["upper", "lower", ...(days === 4 ? [] : ["yoga"]), "upper", "lower", "yoga", "yoga"] as Kind[]).slice(0, days);
}
/** Sets for each move: 2 at the start and for a light day, 3 usually, 4 for someone active who wants strength. */
const setsFor = (s: Setup, light: boolean) => (light ? 2 : s.goal === "stronger" ? 4 : 3);

/** The move itself, or the easier one its card names, if this person may do it. */
export function fit(card: Card, who: Person, shelf: Shelf, tried: string[] = []): { card: Card; why: string[] } | null {
  const v = allowed(card, who);
  if (v.ok) return canDo(card, who.setup.place, who.setup.kit) ? { card, why: [] } : null;
  const next = v.use && !tried.includes(v.use) ? shelf.cards.find((c) => c.id === v.use) : null, found = next && fit(next, who, shelf, [...tried, card.id]);
  return found ? { card: found.card, why: [v.rule, ...found.why] } : null;
}

/** Of two that suit someone equally, the one listed first in the library: a sit-to-stand before a calf raise. */
const ORDER = Object.keys(LIBRARY);
interface Found { card: Card; why: string[] }
function choose(pattern: Pattern, who: Person, shelf: Shelf, used: string[], light: boolean, tired: ReadonlySet<string>): Found | null {
  const want = light ? 1 : who.setup.goal === "stronger" ? 2 : 1.6, weights = who.setup.goal === "stronger" || who.setup.place === "gym";
  const score = (c: Card) => {
    const row = LIBRARY[c.id];
    // Someone who has been doing a move keeps it: that is how it grows.
    return Math.abs(row.level - want) - (shelf.past(c.id).length ? 0.7 : 0) - (weights && c.group === "dumbbell" ? 0.8 : 0) + (row.level === 3 && !shelf.past(c.id).length ? 1 : 0);
  };
  const open = shelf.cards.filter((c) => LIBRARY[c.id]?.pattern === pattern && !used.includes(c.id) && !ON_REQUEST.includes(c.id) && !tooSoon(c.id, who)).sort((a, b) => score(a) - score(b) || ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  for (const c of open) {
    const f = fit(c, who, shelf);
    // Hard yesterday or the day before: rest it, and look for another one.
    if (f && !used.includes(f.card.id) && !tires(f.card).some((m) => tired.has(m))) return f;
  }
  return null;
}

/** Warm the back first, stand, sit, then lie down. */
const YOGA_ORDER = ["cat_cow", "surya_namaskar", "mountain", "downward_dog", "warrior_two", "triangle", "tree", "cobra", "bridge", "vajrasana", "bound_angle", "easy_seat", "child_pose", "shavasana"];

const STEP_WHY: Partial<Record<Step, string>> = { more_reps: "went_well", more_time: "went_well", heavier: "went_well", less: "was_hard", start: "first_time" };

/** One session that fits the minutes. Moves come first, then more sets, so a short day still covers the body. */
function session(kind: Kind, who: Person, shelf: Shelf, light: boolean, tired: Set<string>, grown: number[]): { card: Card; dose: Dose; why: string[] }[] {
  const room = who.setup.minutes * 60 - WARM_UP, most = setsFor(who.setup, light), out: { card: Card; dose: Dose; why: string[] }[] = [];
  const spent = () => out.reduce((t, x) => t + timeOf(x.card, x.dose), 0);
  for (const pattern of SESSIONS[kind]) {
    if (light && pattern === "pulse") continue;
    const p = choose(pattern, who, shelf, out.map((x) => x.card.id), light, tired);
    if (!p) continue;
    const past = shelf.past(p.card.id), step = nextDose(rowOf(p.card.id)!, past, 2);
    let { dose } = step, why = STEP_WHY[step.step];
    const g = growth(dose, past, 2);
    if (g > 1 && (grown.reduce((a, b) => a + b, 0) + g) / (grown.length + 1) > MOST_GROWTH) { dose = keep(past, dose); why = undefined; }
    if (LIBRARY[p.card.id].pattern === "yoga") dose = { ...dose, sets: 1 };
    const more = { card: p.card, dose, why: [...p.why, ...(why ? [why] : [])] };
    if (spent() + timeOf(p.card, dose) > room) {
      const one = { ...dose, sets: 1 };
      if (spent() + timeOf(p.card, one) > room) continue;
      more.dose = one;
    }
    out.push(more); if (past.length) grown.push(growth(more.dose, past, more.dose.sets));
  }
  if (kind === "yoga") {
    out.sort((a, b) => YOGA_ORDER.indexOf(a.card.id) - YOGA_ORDER.indexOf(b.card.id));
    // Time left over goes into staying longer, half way up the range on a light day.
    for (const x of out) {
      const row = LIBRARY[x.card.id], key = row.reps ? "reps" : "seconds", [low, high] = (row.reps ?? row.seconds)!, before = x.dose;
      for (const share of light ? [0.5, 0.25] : [1, 0.5, 0.25]) {
        x.dose = { ...before, [key]: Math.max(before[key] ?? low, Math.round(low + (high - low) * share)) };
        if (spent() <= room) break;
        x.dose = before;
      }
    }
  }
  for (const x of out) x.dose = forHold(x.card, x.dose, who);
  for (let sets = 3; sets <= most; sets++) for (const x of out) {
    if (LIBRARY[x.card.id].pattern === "yoga" || x.dose.sets !== sets - 1 || x.why.includes("was_hard")) continue;
    const before = x.dose; x.dose = { ...before, sets };
    if (spent() > room) x.dose = before;
  }
  return out;
}
const keep = (past: Session[], d: Dose): Dose => {
  const key = d.reps ? "reps" : "seconds", low = (k: "reps" | "seconds" | "kg") => Math.min(...past[0].sets.map((s) => s[k] ?? 0));
  return { sets: d.sets, [key]: Math.max(1, low(key)), ...(low("kg") && { kg: low("kg") }) };
};

/** When to train. After a meal for someone whose sugar can drop, or who takes something we don't know. Otherwise the early evening. */
export function trainAt(who: Person): { at: string; why: string[] } {
  const { meals } = placeMeals(who.medicines, who.setup.meal_times ?? USUAL_MEALS);
  if (lowersSugar(who.medicines)) return { at: clockOf(minutesOf(meals.breakfast) + 75), why: [onSugarMedicine(who.medicines) ? "after_food" : "not_known"] };
  return { at: clockOf(Math.min(18 * 60, minutesOf(meals.dinner) - 90)), why: [] };
}

/** Seven days from `start`. Everything in it has passed the one gate, fits the minutes, and carries its reasons. */
export function makeWeek(who: Person, start: string, shelf: Shelf): Item[] {
  const { setup, facts } = who, items: Item[] = [], evening = clockOf(Math.max(21 * 60, minutesOf((setup.meal_times ?? USUAL_MEALS).dinner) + 45));
  const light = setup.screen[7] !== true || facts.gate !== "go", train = trainAt(who), goal = `goal:${setup.goal}`;
  const on = new Map(SPREAD[Math.min(7, Math.max(1, setup.days))].map((d, i) => [d, shape(setup.goal, setup.days)[i]])), grown: number[] = [];
  const hard = new Map<string, string>(Object.entries(facts.worked)), met = new Set<string>();
  const breaths = shelf.cards.filter((c) => c.group === "breath" && allowed(c, who).ok && (LIBRARY[c.id]?.level ?? 9) === 1);
  const small = (shelf.small ?? []).filter((x) => smallFits(x, who));
  for (let n = 0; n < 7; n++) {
    const day = addDays(start, n), kind = on.get(n);
    if (kind && facts.gate !== "doctor") {
      const tired = new Set([...hard].filter(([, d]) => d >= addDays(day, -1)).map(([m]) => m));
      const moves = facts.gate === "gentle" ? gentleSession(who, shelf, tired) : session(kind, who, shelf, light, tired, grown);
      for (const m of moves) {
        const fresh = !met.has(m.card.id); met.add(m.card.id);
        items.push({ day, slot: train.at, kind: "move", what: writeDose(m.card.id, m.dose), why: [...new Set([facts.gate === "gentle" ? "gentle" : goal, ...(light && facts.gate === "go" ? ["start_light"] : []), ...m.why.filter((w) => w !== "first_time" || fresh), ...train.why])] });
        if (m.dose.sets >= 2 && m.card.group !== "yoga") for (const x of tires(m.card)) hard.set(x, day);
      }
    } else if (facts.gate !== "doctor" && ["move", "lose", "manage"].includes(setup.goal)) {
      items.push({ day, slot: train.at, kind: "walk", what: `walk ${Math.min(setup.minutes, light ? 10 : 20)}`, why: ["easy_day", ...train.why] });
    } else if (facts.gate !== "doctor") items.push({ day, slot: train.at, kind: "rest", what: "rest", why: ["muscles_rest"] });
    if (breaths.length && (setup.goal === "calm" || n % 2 === 0)) items.push({ day, slot: evening, kind: "breath", what: windDown(breaths[(n >> 1) % breaths.length]), why: ["wind_down"] });
  }
  // One small change for the whole week, not seven.
  if (small.length) items.push({ day: start, slot: "meal", kind: "meal", what: small[Math.abs(Date.parse(start) / 604_800_000 | 0) % small.length].id, why: ["one_change"] });
  return items.sort((a, b) => a.day.localeCompare(b.day));
}

/** About three minutes, both sides together. */
const windDown = (c: Card) => writeDose(c.id, { sets: 1, seconds: c.sides === "one_then_other" ? 90 : 180 });

/** Until a doctor has agreed: the easy ones only, two sets, one on the day after, nothing held. */
function gentleSession(who: Person, shelf: Shelf, tired: Set<string>): { card: Card; dose: Dose; why: string[] }[] {
  const out: { card: Card; dose: Dose; why: string[] }[] = [];
  let left = who.setup.minutes * 60 - WARM_UP;
  for (const c of shelf.cards.filter((x) => isGentle(x.id) && LIBRARY[x.id]).sort((a, b) => Object.keys(LIBRARY).indexOf(a.id) - Object.keys(LIBRARY).indexOf(b.id))) {
    if (!allowed(c, who).ok || !canDo(c, who.setup.place, who.setup.kit)) continue;
    const row = LIBRARY[c.id], dose: Dose = { sets: row.pattern === "yoga" || tires(c).some((m) => tired.has(m)) ? 1 : 2, ...(row.reps ? { reps: row.reps[0] } : { seconds: row.seconds![0] }) };
    if (timeOf(c, dose) > left) continue;
    left -= timeOf(c, dose); out.push({ card: c, dose, why: [] });
  }
  return out;
}

/** Two sets or more on a muscle is hard work, and it rests the next day. Gives the muscle that isn't rested yet. */
export function notRested(items: Item[], item: Item, who: Person, shelf: Shelf): string | null {
  const hard = (i: Item) => { const d = i.kind === "move" ? readDose(i.what) : null, c = d && shelf.cards.find((x) => x.id === d.id); return c && c.group !== "yoga" && d.sets >= 2 ? tires(c) : []; };
  const mine = hard(item), near = [addDays(item.day, -1), addDays(item.day, 1)];
  const busy = new Set([...items.filter((i) => near.includes(i.day)).flatMap(hard), ...Object.entries(who.facts.worked).filter(([, d]) => near.includes(d)).map(([m]) => m)]);
  return mine.find((m) => busy.has(m)) ?? null;
}

/** Minutes a day's moves take, warm-up included. */
export function minutesFor(items: Item[], cards: Card[]): number {
  const s = items.reduce((t, i) => { const d = i.kind === "move" ? readDose(i.what) : null, c = d && cards.find((x) => x.id === d.id); return c ? t + timeOf(c, d) : t; }, 0);
  return s ? Math.ceil((s + WARM_UP) / 60) : 0;
}
