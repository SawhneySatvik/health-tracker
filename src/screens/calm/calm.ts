// Winding down, as a clock: what is said when, how dark it is, and when it is over. It asks no model and keeps no words.
import type { Card } from "@taal/cards";
import { allowed, conditionsOf, readDose } from "@taal/rules";
import { dayOf, type PlanItem } from "@taal/store";
import type { LineKey } from "@/coach/lines";
import { personOf, type Held } from "@/device/person";
import { quiet } from "../shell/quiet";

export type Posture = "lie" | "sit";
export const LINES = { start: "calm_start", lie: "calm_lie", sit: "calm_sit", soft: "calm_soft", slow: "calm_slow", alone: "calm_alone", night: "calm_night" } as const satisfies Record<string, LineKey>;
type Line = Exclude<keyof typeof LINES, "lie" | "sit"> | "settle";

/** Seconds from the start. Between `slow` and `alone` the coach breathes along. After `night` there is only silence, and then the dark. */
export const CUES: readonly { at: number; line: Line }[] = [{ at: 1, line: "start" }, { at: 9, line: "settle" }, { at: 22, line: "soft" }, { at: 38, line: "slow" }, { at: 116, line: "alone" }, { at: 290, line: "night" }];
export const DONE = 480;
/** The cue that falls between two looks at the clock. After a sleep of the phone the old ones are left unsaid. */
export const cueAt = (was: number, now: number): Line | null => (now - was > 3 ? null : CUES.find((c) => c.at > was && c.at <= now)?.line ?? null);

const LED = [46, 104] as const, IN = 4, OUT = 6;
/** Whether the coach may start a breath now. */
export const breathing = (s: number) => s >= LED[0] && s < LED[1];
/** The breath by the clock, for when there is no body to follow. */
export const breathAt = (s: number): "in" | "out" => (s % (IN + OUT) < IN ? "in" : "out");

/** Which breath to say, given the one said last and where the body was and is. Only whole breaths: it begins as the body begins one, and ends after an out. */
export function cued(s: number, shown: "in" | "out" | null, was: "in" | "out" | null, at: "in" | "out"): "in" | "out" | null {
  if (!shown) return breathing(s) && was === "out" && at === "in" ? "in" : null;
  return breathing(s) || at === "out" || shown === "in" ? at : null;
}

/** How dark the screen is, from 0 to 1: light while someone settles, half dark by the last words, black at the end. */
const DARK: readonly [at: number, dark: number][] = [[LED[0], 0], [LED[1], 0.25], [290, 0.68], [420, 0.92], [DONE, 1]];
export function darkAt(s: number): number {
  const next = DARK.findIndex(([at]) => at > s);
  if (next < 0) return 1;
  if (!next) return 0;
  const [a, from] = DARK[next - 1], [b, to] = DARK[next];
  return from + ((to - from) * (s - a)) / (b - a);
}

/**
 * Whether someone may do it lying down. The cards say who shouldn't lie flat (shavasana) and who shouldn't hold their breath (box breath).
 * Someone we know too little about sits as well: a health question left open counts as a yes, here as everywhere.
 */
export function mayLie(held: Held | null): boolean {
  if (!held?.profile.ready_at) return false;
  const who = personOf(held), flat = held.cards.find((c) => c.id === "shavasana"), holds = held.cards.find((c) => c.id === "box_breath"), screen = who.setup.screen, has = conditionsOf(who);
  if (!flat || !holds || !allowed(flat, who).ok) return false;
  // "Heart, stroke, diabetes or kidney" with no illness named may be the heart
  const named = who.concerns.some((c) => c.kind === "condition" && c.state !== "gone");
  if ([0, 2, 3].some((n) => screen[n] !== false) || screen[1] === null || (screen[1] && !named)) return false;
  return !has.has("just_gave_birth") && ![...holds.caution.map((c) => c.who), ...holds.not_today].some((c) => has.has(c));
}

const made = new WeakMap<Card, Card>();
/** The body for it: on its back or on a chair, in the belly breath's own rhythm of four in and six out, with nothing held and no muscle lit. */
export function postureCard(cards: readonly Card[], how: Posture): Card | undefined {
  const breath = cards.find((c) => c.id === "belly_breath"), base = how === "sit" ? breath : cards.find((c) => c.id === "shavasana");
  if (!base || !breath) return undefined;
  const old = made.get(base);
  if (old) return old;
  const moves = breath.moments.filter((m) => m.breath === "in" || m.breath === "out"), rest = base.moments.find((m) => m.id === "rest");
  const card = quiet({ ...base, moments: how === "sit" || !rest ? moves : moves.map((m) => ({ ...rest, id: m.id, seconds: m.seconds, breath: m.breath })) });
  made.set(base, card);
  return card;
}

/** Whole minutes, or nothing for less than one. */
export const minutesOf = (seconds: number) => (seconds < 60 ? null : Math.round(Math.min(seconds, DONE) / 60));
const AWAY = 90;
/** The seconds really spent here. A phone that was locked in the middle adds nothing for the time it slept. */
export const spentOf = (spent: number, was: number, now: number) => (now - was > AWAY ? spent : spent + Math.max(0, now - was));

/** What to write down, and which of the plan's items it ticks. It belongs to the day it began in: people start this just before midnight. */
export function doneOf(began: number, spent: number, plan: readonly PlanItem[], zone: string) {
  const minutes = minutesOf(spent), day = dayOf(new Date(began), zone);
  if (!minutes) return null;
  const item = plan.find((i) => i.day === day && i.state === "to_do" && readDose(i.what)?.id === "belly_breath")?.id ?? null;
  return { log: { kind: "breath" as const, data: { which: "belly_breath", minutes }, source: "tap" as const, sure: "said" as const, happened_at: new Date(began).toISOString() }, item };
}
