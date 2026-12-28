// What the talk at home may know, and what it may do to this device. Everything the server is told is put together here, by code.
import { addDays, DATA, dayOf, KINDS, type DataOf, type Entry, type Kind, type PlanItem } from "@taal/store";
import { readDose, type PlanChange } from "@taal/rules";
import type { HomeAsk, LogLine, PlanWish } from "@/home-turn";
import { changePlan, cycleStart, forLesson, swapsFor, type Held } from "./person";
import { withoutGoogle } from "./sleep";

type Told = Omit<HomeAsk, "words" | "language" | "realm" | "said" | "saying" | "aloud" | "only_log" | "now">;
const live = (held: Held) => held.entries.filter((e) => !e.gone);

/** What someone has on most days, by meal, so that "same as usual" can be read. At least three days, and more than half of them. */
export function usualOf(entries: readonly Entry[], today: string): HomeAsk["usual"] {
  const out: HomeAsk["usual"] = {}, from = addDays(today, -21), meals = entries.filter((e): e is Entry<"meal"> => e.kind === "meal" && !e.gone && e.sure !== "guess" && e.day >= from);
  for (const slot of ["breakfast", "lunch", "snack", "dinner"] as const) {
    const mine = meals.filter((m) => m.data.slot === slot), days = new Set(mine.map((m) => m.day)).size, seen = new Map<string, { days: Set<string>; much: string }>();
    for (const m of mine) for (const i of m.data.items) { const s = seen.get(i.dish) ?? { days: new Set(), much: i.how_much }; s.days.add(m.day); s.much = i.how_much; seen.set(i.dish, s); }
    const often = [...seen].filter(([, s]) => s.days.size >= 3 && s.days.size > days / 2).slice(0, 6);
    if (often.length) out[slot] = often.map(([dish, s]) => ({ dish, how_much: s.much }));
  }
  return out;
}

/** The person and their day, in as few words as the coach needs. Never why they gave a health answer, never anything from Mind, and never a night that came from Google. */
export function toldAtHome(held: Held, plan: readonly PlanItem[], line: (e: Entry) => string | null, weekday: (day: string) => string, knows: string[] = []): Told {
  const today = dayOf(held.now, held.zone), start = cycleStart(held), l = forLesson(held), logs = live(withoutGoogle(held));
  const facts = (day: string, when: string) => logs.filter((e) => e.day === day && !["mood", "note", "unread", "set", "breath"].includes(e.kind)).map((e) => { const w = line(e); return w && `${when}: ${w}${e.sure === "guess" ? " (not sure)" : ""}`; });
  const sets = new Map<string, number>(); for (const e of logs) if (e.kind === "set" && e.day === today) { const w = line(e); if (w) sets.set(w, (sets.get(w) ?? 0) + 1); }
  return {
    zone: held.zone, medicines: held.profile.medicines, lowers_sugar: l.lowersSugar, meals: held.profile.setup.meal_times ?? null, usual: usualOf(held.entries, today),
    about: {
      name: l.name ?? null, goal: l.goal ?? null, gate: l.gate, careful: l.careful.slice(0, 16),
      knows,
      facts: [...facts(addDays(today, -1), "Yesterday"), ...facts(today, "Today"), ...[...sets].map(([w, n]) => `Today: ${w}${n > 1 ? `, ${n} times` : ""}`)].filter((x): x is string => Boolean(x)).map((x) => x.slice(0, 200)).slice(-24),
      week: Array.from({ length: 7 }, (_, n) => addDays(start, n)).map((day) => {
        const mine = plan.filter((i) => i.day === day && (i.kind === "move" || i.kind === "breath"));
        return { day, name: weekday(day), moves: mine.map((i) => readDose(i.what)?.id).filter((x): x is string => Boolean(x)).slice(0, 16), done: mine.length > 0 && mine.every((i) => i.state === "done") };
      }),
    },
  };
}

/** A line from the server as a log for this device, or null when it isn't one of ours or holds something that can't be. */
export function toLog(l: LogLine, source: Entry["source"]): { kind: Kind; data: DataOf[Kind]; source: Entry["source"]; sure: Entry["sure"]; happened_at: string } | null {
  if (!(KINDS as string[]).includes(l.kind) || ["note", "unread", "set", "breath"].includes(l.kind)) return null;
  const kind = l.kind as Kind, data = DATA[kind].safeParse(l.data);
  return data.success ? { kind, data: data.data as DataOf[Kind], source, sure: l.sure, happened_at: l.happened_at } : null;
}

type Granted = { plan: PlanItem[]; no: string | null };
/** Carries out what was asked of the plan, as far as the rules allow. "All" goes one movement at a time: if one may not, nothing changes. */
export function grant(held: Held, plan: readonly PlanItem[], w: PlanWish): Granted {
  const today = dayOf(held.now, held.zone), no = (rule: string): Granted => ({ plan: [...plan], no: rule });
  if (w.day < today || (w.to_day && w.to_day < today)) return no("unknown_day");
  const ids = w.what === "all" ? plan.filter((i) => i.day === w.day && i.kind === "move" && i.state === "to_do").map((i) => readDose(i.what)?.id).filter((x): x is string => Boolean(x)) : [w.what];
  if (!ids.length) return no("not_in_plan");
  if (w.do !== "shift" || w.to_day) return each(held, plan, w, ids, w.do === "shift" ? w.to_day : w.to);
  // No day was named: the first day without a workout where everything may go.
  const start = cycleStart(held), free = Array.from({ length: 7 }, (_, n) => addDays(start, n)).filter((d) => d > w.day && !plan.some((i) => i.day === d && i.kind === "move"));
  const all = free.map((d) => each(held, plan, w, ids, d));
  return all.find((r) => !r.no) ?? all[0] ?? no("unknown_day");
}
function each(held: Held, plan: readonly PlanItem[], w: PlanWish, ids: string[], to?: string): Granted {
  let next: PlanItem[] = [...plan];
  for (const what of ids) {
    // Nothing was named to come instead: the easiest one that trains the same and may go there.
    if (w.do === "swap" && !to) { const item = next.find((i) => i.day === w.day && i.kind === "move" && readDose(i.what)?.id === what); to = item && swapsFor(held, next, item)[0]?.id; if (!to) return { plan: [...plan], no: item ? "nothing_fits" : "not_in_plan" }; }
    const on = held.cards.find((c) => c.id === what)?.group === "breath" ? "breath" : "move", r = changePlan(held, next, { on, do: w.do, what, ...(to && { to }) } as PlanChange, w.day);
    if (!r.verdict.ok) return { plan: [...plan], no: r.verdict.rule };
    next = r.plan;
  }
  return { plan: next, no: null };
}
