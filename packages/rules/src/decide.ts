// Who wins when wishes clash: safety, then pain and sleep, then your days and time, then your goal.
import { forHold, readDose, rowOf, writeDose } from "./dose.ts";
import { onSugarMedicine } from "./food.ts";
import { allowed } from "./gate.ts";
import { canDo, isGentle, tooSoon } from "./library.ts";
import { fit, minutesFor, notRested, smallFits, type Item, type Shelf } from "./week.ts";
import type { Decision, Idea, Person, PlanChange, Verdict } from "./types.ts";

export const SHORT_SLEEP = 6, VERY_SHORT_SLEEP = 5;

/** Today's plan, after last night and whatever hurts. Gives back what changed and why. */
export function forToday(items: Item[], who: Person, shelf: Shelf): { items: Item[]; why: string[] } {
  const { facts } = who, why = new Set<string>(), out: Item[] = [];
  const slept = facts.sleep_hours, veryShort = slept !== null && slept < VERY_SHORT_SLEEP, short = slept !== null && slept < SHORT_SLEEP;
  // A pain we can't place on the body: nothing hard, because we can't tell what it touches. So a card must not name a part, such as the upper back, unless every card it matters to names it too.
  const lost = facts.pain.some((p) => !shelf.cards.some((c) => c.not_today.includes(p.part as never) || c.caution.some((x) => x.who === p.part)));
  for (const item of items) {
    if (item.day !== facts.day || (item.kind !== "move" && item.kind !== "walk" && item.kind !== "breath")) { out.push(item); continue; }
    if (item.kind === "walk") { if (facts.marks.includes("today_over") || facts.gate === "doctor") why.add(facts.gate === "doctor" ? "doctor_first" : "today_over"); else out.push(item); continue; }
    const d = readDose(item.what), card = d && shelf.cards.find((c) => c.id === d.id);
    if (!d || !card) continue;
    const f = fit(card, who, shelf);
    if (!f) { const v = allowed(card, who); why.add(v.ok ? "kit" : v.rule); continue; }
    let dose = d; const reasons = [...item.why];
    if (f.card.id !== card.id) {
      if (out.some((o) => o.day === item.day && readDose(o.what)?.id === f.card.id)) { why.add(f.why[0]); continue; }
      const row = rowOf(f.card.id);
      dose = { id: f.card.id, sets: Math.min(2, d.sets), ...(row?.seconds ? { seconds: row.seconds[0] } : { reps: row?.reps?.[0] ?? 8 }) };
      reasons.push(...f.why); f.why.forEach((w) => why.add(w));
    }
    if (item.kind === "move" && (veryShort || lost) && !isGentle(dose.id) && rowOf(dose.id)?.level !== 1 && f.card.group !== "yoga") { why.add(lost ? "pain_unknown" : `sleep:${slept}`); continue; }
    if (item.kind === "move" && short && dose.sets > 1) { dose = { ...dose, sets: dose.sets - 1 }; reasons.push(`sleep:${slept}`); why.add(`sleep:${slept}`); }
    dose = forHold(f.card, dose, who);
    out.push({ ...item, what: writeDose(dose.id, dose), why: [...new Set(reasons)] });
  }
  return { items: out, why: [...why] };
}

/** Which of the person's own numbers a change must fit inside. */
const tooLong = (items: Item[], day: string, who: Person, shelf: Shelf) => minutesFor(items.filter((i) => i.day === day), shelf.cards) > who.setup.minutes;
const same = (i: Item, what: string) => i.what === what || readDose(i.what)?.id === what;

/**
 * One change to a plan, by voice, by tap, or as a specialist's idea. It is made only if the plan it leaves would be allowed.
 * `day` is the day it is about. Ids that don't exist are refused, never guessed at.
 */
export function change(items: Item[], c: PlanChange, day: string, who: Person, shelf: Shelf): { verdict: Verdict; items: Item[] } {
  const no = (rule: string, use?: string) => ({ verdict: { ok: false as const, rule, ...(use && { use }) }, items });
  const ok = (next: Item[]) => ({ verdict: { ok: true as const }, items: next });
  const at = items.findIndex((i) => i.day === day && same(i, c.what)), here = items[at];
  const put = (next: Item | null) => items.flatMap((i, n) => (n === at ? (next ? [next] : []) : [i]));
  const settle = (next: Item[], item: Item) => {
    const tired = item.kind === "move" && notRested(next, item, who, shelf);
    return tired ? no(`rest:${tired}`) : item.kind === "move" && tooLong(next, item.day, who, shelf) ? no("minutes") : ok(next);
  };
  const cardOf = (id: string | undefined) => shelf.cards.find((x) => x.id === id);
  if (c.do === "add") {
    if (c.on === "meal") {
      const s = shelf.small?.find((x) => x.id === c.what);
      if (!s) return no("unknown_id");
      if (here) return no("already_there");
      return smallFits(s, who) ? ok([...items, { day, slot: "meal", kind: "meal", what: s.id, why: ["you_asked"] }]) : no("food");
    }
    const card = cardOf(c.what), row = card && rowOf(card.id);
    if (!card || !row || (c.on !== "move" && c.on !== "breath") || (c.on === "breath") !== (card.group === "breath")) return no("unknown_id");
    const v = allowed(card, who);
    if (!v.ok) return { verdict: v, items };
    if (tooSoon(card.id, who)) return no("too_soon");
    if (!canDo(card, who.setup.place, who.setup.kit)) return no("kit");
    if (here) return no("already_there");
    const slot = items.find((i) => i.day === day && i.kind === "move")?.slot ?? "18:00";
    const added: Item = { day, slot, kind: c.on === "breath" ? "breath" : "move", what: writeDose(card.id, { sets: card.group === "gym" || card.group === "dumbbell" ? 2 : 1, ...(row.seconds ? { seconds: row.seconds[0] } : { reps: row.reps![0] }) }), why: ["you_asked"] };
    return settle([...items, added], added);
  }
  if (!here) return no("not_in_plan");
  if (c.do === "remove") return ok(put(null));
  if (c.do === "shift") {
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(c.to ?? "")) return ok(put({ ...here, slot: c.to!, why: [...new Set([...here.why, "you_asked"])] }));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.to ?? "") || !items.some((i) => i.day === c.to)) return no("unknown_day");
    const moved = { ...here, day: c.to!, why: [...new Set([...here.why, "you_asked"])] };
    // A missed day is never piled onto the next.
    return settle(put(moved), moved);
  }
  if (here.kind === "meal" && c.do === "swap") {
    const s = shelf.small?.find((x) => x.id === c.to);
    return !s ? no("unknown_id") : s.id === here.what ? no("already_there") : smallFits(s, who) ? ok(put({ ...here, what: s.id, why: ["you_asked"] })) : no("food");
  }
  const d = readDose(here.what);
  if (!d) return no("cant_change");
  if (c.do === "lighten") return d.sets > 1 ? ok(put({ ...here, what: writeDose(d.id, { ...d, sets: d.sets - 1 }), why: [...new Set([...here.why, "you_asked"])] })) : no("already_light");
  const to = cardOf(c.to), row = to && rowOf(to.id);
  if (!to || !row) return no("unknown_id");
  // A breath stays a breath. A movement in its place would escape the minutes and the rest days.
  if ((to.group === "breath") !== (here.kind === "breath")) return no("cant_change");
  const v = allowed(to, who);
  if (!v.ok) return { verdict: v, items };
  if (tooSoon(to.id, who)) return no("too_soon");
  if (!canDo(to, who.setup.place, who.setup.kit)) return no("kit");
  if (items.some((i) => i.day === day && same(i, to.id))) return no("already_there");
  const swapped = { ...here, what: writeDose(to.id, { sets: d.sets, ...(row.seconds ? { seconds: row.seconds[0] } : { reps: row.reps![0] }) }), why: [...new Set([...here.why.filter((w) => !["went_well", "was_hard", "first_time"].includes(w)), "you_asked"])] };
  return settle(put(swapped), swapped);
}

const FIRST: Record<Idea["from"], number> = { health: 0, mind: 1, move: 2, food: 3 };
/** Is this reason a fact? A specialist may only point at things that are so. */
export function isTrue(why: string, who: Person): boolean {
  const [id, value] = why.split(":"), f = who.facts;
  switch (id) {
    case "sleep": return f.sleep_hours !== null && f.sleep_hours < SHORT_SLEEP && (value === undefined || Number(value) === f.sleep_hours);
    case "pain": return value ? f.pain.some((p) => p.part === value) || who.concerns.some((c) => c.state !== "gone" && c.what === value) : f.pain.length > 0;
    case "mood": return f.mood !== null && (value === undefined || value === f.mood);
    case "goal": return value === who.setup.goal;
    case "gentle": return f.gate === "gentle";
    case "medicine": return who.medicines.some((m) => m.active);
    case "protein_low": return f.protein_g !== null && !!who.setup.weight_kg && f.protein_g[1] < 0.8 * who.setup.weight_kg;
    case "worked": return !!value && value in f.worked;
    case "you_asked": return true;
    default: return false;
  }
}

/** Reasons to do less. A goal is not one of them. */
const REST = ["sleep", "pain", "mood", "gentle", "medicine", "worked"];
/** The hours in which a specialist may put a workout. */
const EARLIEST = "05:00", LATEST = "21:30";

/** What a specialist may not do, though the person may: the same plan, held to a stricter rule. Null when nothing stands in the way. */
function barred({ change: c, why }: Idea, items: Item[], day: string, who: Person, shelf: Shelf, gone: readonly string[]): string | null {
  // The person's own words are theirs. No specialist can say that they asked.
  const lie = why.length ? why.find((w) => w === "you_asked" || !isTrue(w, who)) : "none";
  if (lie) return `reason:${lie}`;
  const here = items.find((i) => i.day === day && same(i, c.what)), slept = who.facts.sleep_hours, short = slept !== null && slept < SHORT_SLEEP;
  // What the person changed, or took out, stays that way.
  if (here ? here.why.includes("you_asked") : c.do === "add" && gone.includes(c.what)) return "you_asked";
  if (c.do === "swap" && c.to && gone.includes(c.to)) return "you_asked";
  if (c.do === "remove" && !why.some((w) => REST.includes(w.split(":")[0]))) return `reason:${why[0]}`;
  if (c.do === "add") {
    // Work may only be added when nothing says to rest, and food changes come one at a time.
    if (c.on === "move" && short) return `sleep:${slept}`;
    if (c.on === "meal" && shelf.small?.some((x) => x.id === c.what && smallFits(x, who)) && items.some((i) => i.kind === "meal")) return "one_change";
    return null;
  }
  if (!here) return null;
  if (c.on !== here.kind && !(c.on === "move" && (here.kind === "walk" || here.kind === "rest"))) return "not_in_plan";
  const level = (id: string | undefined) => (id && rowOf(id)?.level) || 0, card = shelf.cards.find((x) => x.id === readDose(here.what)?.id);
  if (c.do === "swap" && here.kind === "move" && short && level(c.to) > level(card?.id)) return `sleep:${slept}`;
  if (c.do === "shift" && here.kind !== "breath") {
    if (/^\d{2}:/.test(c.to ?? "")) return onSugarMedicine(who.medicines) || here.why.includes("after_food") ? "after_food" : c.to! < EARLIEST || c.to! > LATEST ? "too_late" : null;
    if ((c.to ?? "") < who.facts.day) return "unknown_day";
    if (c.to === who.facts.day && short && here.kind === "move") return `sleep:${slept}`;
    const v = card && allowed(card, who);
    if (v && !v.ok) return v.rule;
  }
  return null;
}

/** Takes the specialists' ideas in order of who matters most, and keeps what became of each. `gone` is what the person took out of that day. */
export function decide(ideas: Idea[], items: Item[], who: Person, shelf: Shelf, day = who.facts.day, gone: readonly string[] = []): { items: Item[]; decision: Decision } {
  const decision: Decision = { taken: [], trimmed: [], dropped: [] };
  let now = items;
  /** The plan with this change in it, saying the specialist's reasons and not "you asked". */
  const take = (next: Item[], why: string[]) => { now = next.map((i) => (now.includes(i) ? i : { ...i, why: [...new Set([...i.why.filter((w) => w !== "you_asked"), ...why])] })); };
  for (const idea of [...ideas].sort((a, b) => FIRST[a.from] - FIRST[b.from])) {
    // The one food change is for the whole week. It is kept on the day the week began.
    const at = (idea.change.on === "meal" && now.find((i) => i.kind === "meal")?.day) || day, bar = barred(idea, now, at, who, shelf, gone);
    if (bar) { decision.dropped.push({ idea, rule: bar }); continue; }
    const r = change(now, idea.change, at, who, shelf);
    if (r.verdict.ok) { take(r.items, idea.why); decision.taken.push(idea); continue; }
    const { rule, use } = r.verdict, easier: Idea | null = use && idea.change.do !== "shift" ? { ...idea, change: { ...idea.change, ...(idea.change.do === "add" ? { what: use } : { to: use }) } } : null;
    const second = easier && !barred(easier, now, at, who, shelf, gone) ? change(now, easier.change, at, who, shelf) : null;
    if (second?.verdict.ok) { take(second.items, idea.why); decision.trimmed.push({ idea, rule }); } else decision.dropped.push({ idea, rule });
  }
  return { items: now, decision };
}
