// The three minutes that two people do side by side. Both devices work out the same times from the same start, and nothing passes between them while they move.
import type { Card } from "@taal/cards";
import { rowOf } from "@taal/rules";

/** Two movements that ask for a chair and a floor, and then a breath. All three are among the gentle ones in packages/rules/src/gate.ts. */
export const USUAL = ["sit_to_stand", "cat_cow", "belly_breath"] as const;
/** For somebody whose own rules say no to one of the two. It fills the same time, so the two of them stay together. */
export const INSTEAD = ["wall_push_up", "mountain", "arm_circles"] as const;
export const ALL = [...USUAL, ...INSTEAD];
/** How often each is done, and the seconds to get into place first. From a chair down to the floor takes longest. */
const TIMES = [{ reps: 5, ready: 8 }, { reps: 5, ready: 12 }, { reps: 6, ready: 8 }] as const;

/** One part, in seconds from the start: shown from `from`, done from `go`, over at `to`. */
export interface Slot { card: Card; reps: number; from: number; go: number; to: number }
const settles = (card: Card) => card.moments.length > 1 && /^(set_up|sit_tall|start|ready)/.test(card.moments[0].id);
const lead = (card: Card) => (settles(card) ? card.moments[0].seconds : 0);
const once = (card: Card) => (settles(card) ? card.moments.slice(1) : card.moments).reduce((s, m) => s + m.seconds, 0);
/** How many whole ones fit into so many seconds. */
export const fits = (card: Card, seconds: number) => Math.max(0, Math.floor((seconds - lead(card)) / once(card)));

/** The parts of one person. The times never depend on them, only what fills the times. With not even the breath allowed there is nothing at all. */
export function slotsOf(cards: Readonly<Record<string, Card>>, may: (card: Card) => boolean): Slot[] {
  const breath = cards[USUAL[2]]; if (!breath || !may(breath)) return [];
  const spare = INSTEAD.flatMap((id) => (cards[id] && may(cards[id]) ? [cards[id]] : [])); let at = 0;
  return USUAL.map((id, n) => {
    const usual = cards[id], { reps, ready } = TIMES[n], from = at, go = from + ready, to = Math.ceil(go + lead(usual) + reps * once(usual)); at = to;
    const card = may(usual) ? usual : spare.shift() ?? breath;
    return { card, reps: card === usual ? reps : Math.max(1, Math.min(fits(card, to - go), card === breath ? 99 : rowOf(card.id)?.reps?.[0] ?? 5)), from, go, to };
  });
}
export const wholeOf = (slots: readonly Slot[]) => slots.at(-1)?.to ?? 0;
/** Where they are, so many seconds after the start. Before it, and after the end, it is null. */
export function slotAt(slots: readonly Slot[], t: number): { slot: Slot; n: number; doing: boolean } | null {
  const n = slots.findIndex((s) => t >= s.from && t < s.to);
  return n < 0 ? null : { slot: slots[n], n, doing: t >= slots[n].go };
}
/** The row of squares: how many stand for each part, about one for every six seconds. */
export const squaresOf = (slots: readonly Slot[]) => slots.map((s) => Math.round((s.to - s.from) / 6));
/** How many squares of the row are behind them. */
export function filled(slots: readonly Slot[], t: number): number {
  const all = squaresOf(slots); let sum = 0;
  for (const [n, s] of slots.entries()) { if (t >= s.to) { sum += all[n]; continue; } if (t > s.from) sum += Math.floor(((t - s.from) / (s.to - s.from)) * all[n]); break; }
  return sum;
}
/** The start by this device's own clock. `asked` and `came` are when the question went out and when the answer was here. */
export const startHere = (room: { now: number; start: number | null }, asked: number, came: number) => (room.start === null ? null : room.start - room.now + (asked + came) / 2);
