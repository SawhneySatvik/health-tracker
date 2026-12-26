import "server-only";
import type { Language } from "@taal/cards";
import { clockOf, minutesOf, USUAL_MEALS, type MealTimes } from "@taal/rules";
import { addDays, dayOf } from "@taal/store";
import { lengths, numberAt } from "./numbers.ts";
import { all, at, CLOCK, has, list, lists, WORDS, which, type Span, type Token } from "./words.ts";

/** The person's clock: what time it is, where they are, and when they usually eat. */
export interface Clock { now: Date; zone: string; meals: MealTimes }
export type Part = keyof typeof WORDS.part;
export type Slot = keyof typeof WORDS.meal;
/** What the words say about when. Nothing here is worked out yet. */
export interface Said {
  /** Minutes before now. */ ago?: number;
  /** Minutes since midnight, and whether morning or evening was said. */ clock?: number; half?: "am" | "pm";
  /** 0 is today, -1 yesterday. */ day?: number;
  part?: Part; meal?: Slot;
  /** Minutes before (less than 0) or after the meal. */ off?: number;
  /** Too long ago to file, or a weekday: we don't guess which. */ old?: boolean;
}
/** `said`: a clock time or "an hour ago". `part`: "this morning". `now`: nobody said when. */
export interface When { at: Date; how: "said" | "part" | "now" }

const DAY = lists(WORDS.day), MEALS = lists(WORDS.meal), AROUND = lists(WORDS.around);
export const PARTS = lists(WORDS.part);
const AT = list(WORDS.at), SMALL = list(WORDS.small);
/** The middle of each part of the day. */
const MIDDLE: Record<Part, number> = { morning: 510, noon: 780, afternoon: 900, evening: 1050, night: 1260 };

/** Clock times in a part of the sentence: "3 pm", "saadhe das baje", "5:30", "around 6", "midnight". */
export function clocks(t: Token[], s: Span, language: Language, bare = false): { minutes: number; half?: "am" | "pm"; span: Span }[] {
  const o = { language }, out: { minutes: number; half?: "am" | "pm"; span: Span }[] = [], taken = lengths(t, s, language);
  for (let i = s.from; i < s.to; i++) {
    const zero = at(CLOCK.midnight, t, i, o, s.to); if (zero) { out.push({ minutes: 0, half: "am", span: { from: i, to: i + zero } }); i += zero - 1; continue; }
    if (taken.some((x) => i >= x.from && i < x.to)) continue;
    const written = /^(\d{1,2}):(\d{2})$/.exec(t[i].raw), n = written ? null : numberAt(t, i, language, s.to);
    if (!written && !n) continue;
    const end = written ? i + 1 : n!.to, next = end < s.to && !t[end].gap;
    const half = next && at(CLOCK.am, t, end, o, s.to) ? "am" as const : next && at(CLOCK.pm, t, end, o, s.to) ? "pm" as const : undefined;
    const oclock = next ? at(CLOCK.oclock, t, end, o, s.to) : 0, before = i > s.from && at(AT, t, i - 1, o, s.to) > 0;
    // "at 7.30 pm": people write the colon as a dot.
    const dotted = !written && t[i].n !== undefined && /^\d{1,2}\.\d{2}$/.test(t[i].raw) && (half || oclock || before);
    const minutes = written ? Number(written[1]) * 60 + Number(written[2]) : dotted ? Number(t[i].raw.split(".")[0]) * 60 + Number(t[i].raw.split(".")[1]) : n!.n * 60;
    const plain = before && (end >= s.to || t[end].gap || !lengthOrUnit(end));
    if ((written || half || oclock || plain || bare) && minutes >= 0 && minutes < 1440 && Number.isInteger(minutes)) { out.push({ minutes, ...(half && { half }), span: { from: i, to: end + (half ? 1 : oclock) } }); }
    i = Math.max(i, end - 1);
  }
  return out;
  /** "around 6" is a time. "about 6 rotis" isn't, so only small words may follow. */
  function lengthOrUnit(k: number) { return !at(SMALL, t, k, o, s.to) && !has(PARTS.morning, t, { from: k, to: s.to }, o) && !has(PARTS.evening, t, { from: k, to: s.to }, o) && !has(PARTS.night, t, { from: k, to: s.to }, o); }
}

/** What a part of the sentence says about time. */
export function timeIn(t: Token[], s: Span, language: Language): Said {
  const o = { language }, out: Said = {}, long = lengths(t, s, language);
  if (has(DAY.too_old, t, s, o)) return { old: true };
  for (const l of long) { if (at(CLOCK.ago, t, l.to, o, s.to)) { out.ago = l.n; return out; } }
  if (has(DAY.last_night, t, s, o)) { out.day = -1; out.part = "night"; }
  else if (has(DAY.day_before, t, s, o)) out.day = -2;
  else if (has(DAY.yesterday, t, s, o)) out.day = -1;
  else if (has(DAY.today, t, s, o)) out.day = 0;
  const c = clocks(t, s, language)[0]; if (c) { out.clock = c.minutes; if (c.half) out.half = c.half; }
  out.part ??= which(PARTS, t, s, o)?.key;
  const meal = which(MEALS, t, s, o);
  if (meal) {
    out.meal = meal.key;
    const near = { from: Math.max(s.from, meal.span.from - 1), to: Math.min(s.to, meal.span.to + 4) };
    const after = all(AROUND.after, t, near, o)[0], before = all(AROUND.before, t, near, o)[0];
    // "Two hours after lunch" is two hours. "After lunch" is about half of one.
    const gap = long.find((l) => l.to === meal.span.from || (after ?? before)?.from === l.to || (l.from >= meal.span.to && l.to <= (after ?? before)?.from));
    if (after) out.off = gap?.n ?? 30; else if (before) out.off = -(gap?.n ?? 30);
  }
  return out;
}
export const saysWhen = (s: Said) => s.old || s.ago !== undefined || s.clock !== undefined || s.day !== undefined || s.part !== undefined || s.meal !== undefined;

/** The moment when a day's clock shows these minutes, in the person's zone. Past 1,440 it is the next morning. */
export function moment(day: string, minutes: number, zone: string): Date {
  const want = Date.parse(`${day}T00:00:00Z`) + minutes * 60_000;
  // Two rounds, because the clocks may change between the first guess and the answer.
  let t = want; for (let i = 0; i < 2; i++) t += want - Date.parse(`${local(new Date(t), zone)}Z`);
  return new Date(t);
}
/** "2026-12-26T21:30:00" as the person's own clock shows it. */
export const local = (d: Date, zone: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: zone, dateStyle: "short", timeStyle: "medium", hourCycle: "h23" }).format(d).replace(" ", "T");
/** A time after midnight and before 4 belongs to the evening before it. */
const late = (m: number) => (m < 240 ? m + 1440 : m);
const SOON = 150 * 60_000;

/** A time in the past, or nothing when the words don't give one. Never later than now. */
export function when(s: Said, c: Clock, fallback?: Part): When | null {
  if (s.old) return null;
  const now = c.now.getTime(), today = dayOf(c.now, c.zone), day = addDays(today, s.day ?? 0), free = s.day === undefined;
  const past = (d: Date) => (d.getTime() > now ? c.now : d);
  if (s.ago !== undefined) return s.ago > 7 * 1440 ? null : { at: new Date(now - s.ago * 60_000), how: "said" };
  const meal = s.meal && (s.meal === "snack" ? MIDDLE.evening : minutesOf(c.meals[s.meal]) + (s.off ?? 0));
  const part = meal ?? (s.part && MIDDLE[s.part]);
  if (s.clock !== undefined) {
    const h = s.clock >= 780 ? [s.clock] : s.half ? [(s.clock % 720) + (s.half === "pm" ? 720 : 0)] : [s.clock % 720, (s.clock % 720) + 720];
    const tries = h.map(late).flatMap((m) => (free ? [0, -1] : [0]).map((d) => ({ m, at: moment(addDays(day, d), m, c.zone).getTime() }))).filter((x) => x.at <= now + 10 * 60_000);
    // Near the part of the day that was named, or else the latest one that has already been.
    const off = (m: number) => (part === undefined ? 0 : Math.round(Math.abs(m - part) / 360));
    const best = tries.sort((a, b) => off(a.m) - off(b.m) || (free || s.day === 0 ? b.at - a.at : daytime(b.m) - daytime(a.m)))[0];
    return best ? { at: past(new Date(best.at)), how: "said" } : null;
  }
  const middle = part ?? (free || s.day === 0 ? undefined : MIDDLE[fallback ?? "noon"]);
  if (middle === undefined) return { at: c.now, how: "now" };
  const d = moment(day, middle, c.zone);
  if (d.getTime() <= now) return { at: d, how: "part" };
  // "This evening", said at five. But "at night", said at eight in the morning, was last night.
  if (!free || d.getTime() - now <= SOON) return { at: c.now, how: "part" };
  return { at: moment(addDays(day, -1), middle, c.zone), how: "part" };
}
const daytime = (m: number) => Number(m >= 420 && m < 1380);

/** Which meal it was: the one that was named, or the one that fits the time. */
export function slotOf(s: Said, at: Date, zone: string): Slot {
  if (s.meal && s.off === undefined) return s.meal;
  const h = Number(local(at, zone).slice(11, 13));
  return h >= 4 && h < 11 ? "breakfast" : h >= 11 && h < 16 ? "lunch" : h >= 16 && h < 19 ? "snack" : "dinner";
}
/** From one clock time to the other, for sleep. "11 to 5:30" is a night, "2 to 4 in the afternoon" is a nap. */
export function nightOf(a: { minutes: number; half?: "am" | "pm" }, b: { minutes: number; half?: "am" | "pm" }, nap: boolean): { hours: number; from: string; to: string } | null {
  const h12 = (x: { minutes: number; half?: "am" | "pm" }, pm: boolean) => (x.minutes >= 780 ? x.minutes : x.half ? (x.minutes % 720) + (x.half === "pm" ? 720 : 0) : (x.minutes % 720) + (pm ? 720 : 0));
  // Nobody says am or pm: bed is in the evening from six on, or after midnight.
  const from = h12(a, nap || a.minutes % 720 >= 360), to = h12(b, nap), hours = ((to - from + 1440) % 1440) / 60;
  return hours >= 0.25 && hours <= 16 ? { hours: Math.round(hours * 100) / 100, from: clockOf(from), to: clockOf(to) } : null;
}
export { USUAL_MEALS };
