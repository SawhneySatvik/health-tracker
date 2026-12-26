import "server-only";
import type { PaperMeals } from "@/paper-turn.ts";
import { medicineIn } from "./medicines.ts";

/** "Walk after dinner" is no meal. */
const NOT_AFTER = "(?<!\\b(?:after|before|with|post|pre)[- ])";
const MEAL = { breakfast: new RegExp(`${NOT_AFTER}\\bbreakfast\\b|नाश्ता`, "iu"), lunch: new RegExp(`${NOT_AFTER}\\blunch\\b|दोपहर का (?:खाना|भोजन)|लंच`, "iu"), dinner: new RegExp(`${NOT_AFTER}\\b(?:dinner|supper)\\b|रात का (?:खाना|भोजन)|डिनर`, "iu") };
type Meal = keyof typeof MEAL;
const CHART = /\b(?:diet|meal|food) (?:chart|plan)\b|डाइट|आहार|खान-?पान/iu;
const CLOCK = /(?<![\d/.:-])(\d{1,2})(?:[:.]([0-5]\d))?\s*(a\.?m\b|p\.?m\b|बजे)?/giu;
/** The hours in which each meal can be, from and to. A time outside them was read wrongly, or belongs to something else. */
const HOURS: Record<Meal, [number, number]> = { breakfast: [5, 11.5], lunch: [11, 16.5], dinner: [17.5, 23.5] };

/** The first time in the line that fits the meal, as "13:15". */
function clockIn(line: string, meal: Meal): string | null {
  for (const [, h, m, half] of line.matchAll(CLOCK)) {
    if (m === undefined && !half) continue;
    let hour = Number(h); const pm = /^p/i.test(half ?? ""), am = /^a/i.test(half ?? ""); if (hour > 23) continue;
    if (pm && hour < 12) hour += 12; if (am && hour === 12) hour = 0;
    // "1:15" beside lunch is in the afternoon, and "8:00" beside dinner is in the evening.
    if (!pm && !am && hour < 12 && hour + Number(m ?? 0) / 60 < HOURS[meal][0]) hour += 12;
    const at = hour + Number(m ?? 0) / 60; if (at >= HOURS[meal][0] && at <= HOURS[meal][1]) return `${String(hour).padStart(2, "0")}:${m ?? "00"}`;
  }
  return null;
}

/** A diet chart: its lines to look at, and the three meal times when all three are there. Null when the paper isn't one. */
export function chartIn(lines: readonly string[]): { chart: string[]; meals: PaperMeals | null } | null {
  const about = lines.filter((l) => !medicineIn(l)), of = (meal: Meal) => about.filter((l) => MEAL[meal].test(l)), named = (Object.keys(MEAL) as Meal[]).filter((m) => of(m).length);
  if (named.length < 2 && !(CHART.test(lines.join("\n")) && named.length)) return null;
  const at = (meal: Meal) => of(meal).map((l) => clockIn(l, meal)).find(Boolean) ?? null, [breakfast, lunch, dinner] = [at("breakfast"), at("lunch"), at("dinner")];
  // From the first meal or time on, nothing is left out: "Sweets, fried snacks" means the opposite without the "Avoid" above it.
  const timed = (l: string) => !CHART.test(l) && [...l.matchAll(CLOCK)].some(([, , m, half]) => m !== undefined || half), from = about.findIndex((l) => timed(l) || Object.values(MEAL).some((r) => r.test(l))), chart = about.slice(from, from + 40);
  return { chart, meals: breakfast && lunch && dinner ? { breakfast, lunch, dinner } : null };
}
