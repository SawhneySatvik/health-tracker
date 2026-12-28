// What a workout is made of, before it begins: the parts, what must be asked first, and whether it may start at all.
import { allowed, beforeWorkout, forHold, isGentle, LIBRARY, nextDose, readDose, rowOf, sessionsOf, writeDose, type Before, type Dose } from "@taal/rules";
import type { Card } from "@taal/cards";
import type { PlanItem } from "@taal/store";
import { SWITCHES } from "@/switches";
import type { Part, TalkLevel } from "@/coach/parts";
import { personOf, planToday, underAge, type Held } from "@/device/person";
import { againItems, easyItems } from "./easy";

export interface Workout {
  parts: Part[];
  /** The line of the plan each part ticks off. Null for a warm-up, or for something asked for by name. */
  items: (string | null)[];
  before: Before[];
  /** Codes that say why it is like this, or why there is nothing. */
  why: string[];
  /** It may not start, and this is the rule that says so. */
  bar: string | null;
}
const REST = 60, SHORT_REST = 10;
/** The first two that suit: something light that moves the whole body. */
const WARM = ["cat_cow", "sit_to_stand"];

/** Everything the first time, then less by itself. Someone who chose "only count" always gets that. */
export const talkFor = (chosen: TalkLevel, times: number): TalkLevel => (chosen === "counts" ? "counts" : times === 0 ? "full" : chosen === "less" || times > 1 ? "less" : "full");

/** How much of a movement to do when no plan says so: where to start, or a little on from last time. */
export function usualDose(card: Card, held: Pick<Held, "entries">, who?: ReturnType<typeof personOf>): Dose | null {
  const row = rowOf(card.id), dose = row && nextDose(row, sessionsOf(held.entries, card.id), row.pattern === "yoga" || row.pattern === "breath" ? 1 : 2).dose;
  return dose && who ? forHold(card, dose, who) : dose;
}
/** What the address asks for: one movement by name, three easy minutes, or the workout of a day before. With none of them it is today's plan. */
export type Asked = { move: string } | { easy: true } | { again: string } | null;
export function askedIn(search: string): Asked {
  const q = new URLSearchParams(search), move = q.get("do"), day = q.get("again");
  return move ? { move } : SWITCHES.welcome && q.has("easy") ? { easy: true } : SWITCHES.replan && day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? { again: day } : null;
}
/** Today's workout, or what was asked for. */
export function workoutOf(held: Held, plan: readonly PlanItem[], asked: Asked | string = null): Workout {
  const only = typeof asked === "string" ? asked : asked && "move" in asked ? asked.move : null, light = asked !== null && typeof asked === "object" && "easy" in asked, day = asked !== null && typeof asked === "object" && "again" in asked ? asked.again : null;
  const who = personOf(held), { cards, entries, profile } = held, find = (id: string) => cards.find((c) => c.id === id);
  const part = (card: Card, d: { sets: number; reps?: number; seconds?: number; kg?: number }): Part => {
    const past = sessionsOf(entries, card.id);
    return { move: card.id, sets: d.sets, ...(d.seconds ? { seconds: d.seconds } : { reps: d.reps ?? 5 }), ...(d.kg && { kg: d.kg }), rest: card.group === "yoga" || card.group === "breath" ? SHORT_REST : REST, talk: talkFor(profile.talk_level, past.length) };
  };
  const from = (list: { card: Card; item: string | null; part: Part }[], why: string[], stop: string | null): Workout => {
    const bar = stop === "doctor_first" && underAge(profile, held.now) ? "adults" : stop;
    const works = list.some((x) => x.card.group !== "breath");
    return { parts: list.map((x) => x.part), items: list.map((x) => x.item), why, bar, before: works && !bar ? beforeWorkout(who.medicines, who.facts.last_meal, held.now) : [] };
  };
  if (only) {
    const card = find(only), row = card && rowOf(card.id);
    if (!card || !row) return from([], [], "unknown_id");
    const v = allowed(card, who), { items } = planToday(held, plan), mine = items.find((i) => i.state === "to_do" && readDose(i.what)?.id === card.id), d = mine ? readDose(mine.what)! : null;
    const dose = d ?? usualDose(card, held, who)!;
    return from([{ card, item: mine?.id ?? null, part: part(card, dose) }], v.ok ? [] : [v.rule], v.ok ? null : v.rule);
  }
  if (light || day) {
    const { items, why, bar } = light ? { items: easyItems(held), why: [], bar: null } : againItems(held, plan, day!), open = planToday(held, plan).items.filter((i) => i.state === "to_do");
    const all = items.flatMap((i) => {
      const d = readDose(i.what), card = d && find(d.id); if (!d || !card || !allowed(card, who).ok) return [];
      const mine = day ? open.find((o) => readDose(o.what)?.id === card.id)?.id : undefined;
      return [{ card, item: mine ?? null, part: { ...part(card, d), ...(light && { rest: SHORT_REST }) } }];
    });
    return from(all, why, all.length ? null : bar ?? "nothing");
  }
  const { items, why } = planToday(held, plan), list = items.filter((i) => i.kind === "move" && i.state === "to_do").flatMap((i) => { const d = readDose(i.what), card = d && find(d.id); return d && card && allowed(card, who).ok ? [{ card, item: i.id as string | null, part: part(card, d) }] : []; });
  if (!list.length) return from([], why, who.facts.gate === "doctor" ? "doctor_first" : who.facts.marks.includes("today_over") ? "today_over" : "nothing");
  // Two easy minutes first, unless the day is gentle already.
  const warm = list.every((x) => isGentle(x.card.id) || x.card.group === "yoga") ? undefined : WARM.map(find).find((c) => c && allowed(c, who).ok && !list.some((x) => x.card.id === c.id) && LIBRARY[c.id]);
  if (warm) { const row = rowOf(warm.id)!; list.unshift({ card: warm, item: null, part: { ...part(warm, { sets: 1, ...(row.seconds ? { seconds: 45 } : { reps: 5 }) }), talk: "less", warm: true } }); }
  return from(list, [...new Set([...items.filter((i) => i.kind === "move").flatMap((i) => i.why), ...why])], null);
}

/** The line of the plan after the coach has put another movement in its place. */
export const swappedItem = (i: PlanItem, part: Part): PlanItem => ({ ...i, what: writeDose(part.move, part), why: [...new Set([...i.why.filter((w) => !["went_well", "was_hard", "first_time"].includes(w)), "you_asked"])] });
export const kilosFor = (card: Card) => (card.load ? [1, 2, 3, 4, 5, 6, 7.5, 8, 10, 12.5, 15, 17.5, 20, 22.5, 25, 30] : []);
/** Yoga and breathing are at the lake, everything else in the gym. */
export const placeFor = (card?: Card | null) => (card && (card.group === "yoga" || card.group === "breath") ? "lake" as const : "gym" as const);
