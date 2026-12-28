// What the four specialists are told about someone, and what the rules make of what they say. Runs on the device.
import { allowed, canDo, decide, isTrue, mealStop, minutesFor, ON_REQUEST, readDose, rowOf, smallFits, tires, tooSoon, VERY_SHORT_SLEEP, type Idea, type Person } from "@taal/rules";
import { addDays, newId, type Council, type KeptIdea, type PlanItem } from "@taal/store";
import { MUSCLES, PARTS, PlanAsk, WHO, type PlanIdea, type Reason } from "@/plan-turn.ts";
import { cycleStart, personOf, planToday, shelfOf, toItem, toPlan, type Held } from "./person.ts";
import { withoutGoogle } from "./sleep.ts";

const within = <T extends string>(all: readonly T[], x: string): x is T => (all as readonly string[]).includes(x);
/** A reason on the wire is one word. Here it gets back what it is about, so that the rules can check it. */
function codes(why: Reason, who: Person, cards: Held["cards"], what: string): string[] {
  const f = who.facts;
  if (why === "sleep") return [`sleep:${f.sleep_hours}`];
  if (why === "pain") return f.pain.length ? f.pain.map((p) => `pain:${p.part}`) : ["pain"];
  // Only when this movement is for a muscle that is tired.
  if (why === "worked") { const card = cards.find((c) => c.id === what), own = card ? tires(card) : []; return recent(who).filter((m) => own.includes(m)).slice(0, 1).map((m) => `worked:${m}`); }
  return [why === "mood" ? `mood:${f.mood}` : why === "goal" ? `goal:${who.setup.goal}` : why];
}
const recent = ({ facts }: Person) => Object.entries(facts.worked).filter(([, d]) => d >= addDays(facts.day, -1)).map(([m]) => m);
/** Which reasons are so today. Little protein only means something once most of the day is over. */
function reasons(who: Person, now: Date, zone: string): Reason[] {
  const { facts: f } = who, hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: zone }).format(now));
  return [...(isTrue("sleep", who) ? ["sleep" as const] : []), ...(f.pain.length ? ["pain" as const] : []), ...(recent(who).length ? ["worked" as const] : []), ...(f.mood === "low" ? ["mood" as const] : []), ...(f.gate === "gentle" ? ["gentle" as const] : []), "goal", ...(hour >= 20 && !f.marks.includes("no_weight_goals") && isTrue("protein_low", who) ? ["protein_low" as const] : [])];
}
const idOf = (i: Pick<PlanItem, "what">) => readDose(i.what)?.id ?? i.what;
/** A line of the plan, by its day and what it is. */
export const mark = (i: Pick<PlanItem, "day" | "what">) => `${i.day} ${idOf(i)}`;
/** What the person took out since the specialists last looked. Nobody brings it back. */
const goneOn = (seen: readonly string[], plan: readonly PlanItem[], from: string, to = from) => { const has = new Set(plan.map(mark)); return seen.filter((s) => !has.has(s) && s.slice(0, 10) >= from && s.slice(0, 10) <= to).map((s) => s.slice(11)); };

/** What has been in this week's plan, with what the person took out. Kept until the week is over, however often they meet. */
export const seenNow = (held: Held, seen: readonly string[], plan: readonly PlanItem[]) => [...new Set([...seen, ...plan.map(mark)])].filter((s) => s.slice(0, 10) >= cycleStart(held));

/** Everything the specialists are told, made of what code worked out. No name, no words, no medicine, no illness, and nothing made of a night that came from Google: the rules on this device know of it, and look at every idea with it. */
export function askOf(whole: Held, plan: readonly PlanItem[], kept: Pick<Council, "seen">, about: "day" | "week", language: "en" | "hi"): PlanAsk {
  const held = withoutGoogle(whole), who = personOf(held), { setup, facts: f } = who, start = cycleStart(held), last = addDays(start, 6), today = planToday(held, plan).items, saved = new Set(plan.map((i) => `${i.id} ${i.what}`));
  const can = held.cards.filter((c) => rowOf(c.id) && !within(ON_REQUEST, c.id) && allowed(c, who).ok && canDo(c, setup.place, setup.kit) && !tooSoon(c.id, who)), meal = plan.find((i) => i.kind === "meal" && i.day >= start);
  // One a week. Whoever has done it, chosen it or taken it out isn't given another. Where food is for a doctor to plan, Food says nothing.
  const small = (held.small ?? []).filter((s) => smallFits(s, who)).map((s) => s.id), enough = mealStop(who) || meal?.why.includes("you_asked") || meal?.state === "done" || goneOn(kept.seen, plan, start, last).some((g) => held.small?.some((s) => s.id === g));
  const days = Array.from({ length: 7 }, (_, n) => addDays(f.day, n)).filter((d) => d <= last).map((day) => ({
    day, lines: (day === f.day ? today : plan.filter((i) => i.day === day)).filter((i) => i.state === "to_do" && (i.kind === "move" || i.kind === "breath")).flatMap((i) => { const d = readDose(i.what); return d && rowOf(d.id) ? [{ kind: i.kind as "move" | "breath", id: d.id, sets: d.sets, at: i.slot, kept: i.why.includes("you_asked") || !saved.has(`${i.id} ${i.what}`) }] : []; }),
    left: Math.max(0, Math.floor(setup.minutes - minutesFor((day === f.day ? today : plan.filter((i) => i.day === day)).filter((i) => i.kind === "move").map(toItem), [...held.cards]))),
  }));
  return PlanAsk.parse({
    language, about, days, reasons: reasons(who, held.now, held.zone), food: meal?.what ?? null, small: enough ? [] : small,
    facts: { goal: setup.goal, used_to_it: setup.screen[7] === true, minutes: setup.minutes, gate: f.gate, slept: f.sleep_hours, mood: f.mood, pain: [...new Set(f.pain.map((p) => (within(PARTS, p.part) ? p.part : "elsewhere")))], worked: recent(who).filter((m) => within(MUSCLES, m)), days_active: Math.min(7, f.beats) },
    moves: can.filter((c) => c.group !== "breath").map((c) => c.id), breaths: can.filter((c) => c.group === "breath").map((c) => c.id),
  });
}

/** What the rules make of the ideas, against the plan as it is now. */
export function settle(held: Held, plan: readonly PlanItem[], said: readonly PlanIdea[], kept: Pick<Council, "seen">): { plan: PlanItem[]; ideas: KeptIdea[] } {
  const who = personOf(held), shelf = shelfOf(held), today = who.facts.day, now = planToday(held, plan).items, ideas: KeptIdea[] = [], start = cycleStart(held), ours = (i: PlanItem) => i.state === "to_do" && i.day >= start;
  // Lines from weeks gone by are still kept, and one of them may be a food change. Only this week is up for change.
  let open = plan.filter(ours);
  const so = (all: string[]) => all.length > 0 && all.every((c) => isTrue(c, who));
  const made = said.map((i) => ({ i, idea: { from: i.from, change: i.change, why: codes(i.why, who, held.cards, i.change.what) } satisfies Idea }));
  const keep = ({ i, idea }: (typeof made)[number], outcome: KeptIdea["outcome"], rule: string | null) => ideas.push({ id: newId(), day: i.day, from: i.from, round: i.round, words: i.words, change: idea.change, why: idea.why, outcome, rule });
  for (const day of [...new Set(said.map((i) => i.day))].sort()) {
    const mine = made.filter((m) => m.i.day === day).filter((m) => {
      const no = m.i.against.find((a) => WHO.indexOf(a.by) < WHO.indexOf(m.i.from) && a.why !== "goal" && so(codes(a.why, who, held.cards, m.i.change.what)));
      const line = open.find((x) => x.day === day && idOf(x) === m.idea.change.what), changed = day === today && line && now.find((x) => x.id === line.id)?.what !== line.what;
      const rule = day < today ? "unknown_day" : no ? `against:${no.by}` : changed && m.idea.change.do !== "add" ? "already_done" : null;
      if (rule) keep(m, "dropped", rule); return !rule;
    });
    const r = decide(mine.map((m) => m.idea), open.map((i) => ({ ...toItem(i), id: i.id, state: i.state, entry_id: i.entry_id })), who, shelf, day, goneOn(kept.seen, plan, day));
    open = r.items.map((i) => ("id" in i ? (i as PlanItem) : toPlan([i])[0]));
    for (const m of mine) { const t = r.decision.trimmed.find((x) => x.idea === m.idea), d = r.decision.dropped.find((x) => x.idea === m.idea); keep(m, t ? "trimmed" : d ? "dropped" : "taken", (t ?? d)?.rule ?? null); }
  }
  return { plan: ideas.some((i) => i.outcome !== "dropped") ? [...plan.filter((i) => !ours(i)), ...open].toSorted((a, b) => a.day.localeCompare(b.day)) : [...plan], ideas };
}

/** What they haven't been asked about yet: this day, this week, a very short night, a pain. Nothing when there is no plan to look at, or when a workout ended in danger today. */
export function due(held: Held, plan: readonly PlanItem[], tried: readonly string[]): string[] {
  const { facts: f } = personOf(held), slept = personOf(withoutGoogle(held)).facts.sleep_hours;
  if (!held.profile.ready_at || !held.cards.length || f.marks.includes("today_over") || !plan.some((i) => i.day >= f.day)) return [];
  return [`week:${cycleStart(held)}`, `day:${f.day}`, ...(slept !== null && slept < VERY_SHORT_SLEEP ? [`sleep:${f.day}`] : []), ...(f.pain.length ? [`pain:${f.day}`] : [])].filter((m) => !tried.includes(m));
}
