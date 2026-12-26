import type { Card, Condition } from "@taal/cards";
import table from "../../../content/medicines/table.json" with { type: "json" };
import { JUMPS, NO_JUMPS_WITH } from "./library.ts";
import type { Concern, Facts, Gate, Medicine, Screen, Verdict } from "./types.ts";

/** What someone may do until a doctor has agreed: easy, slow, and nothing held. */
export const GENTLE = ["sit_to_stand", "wall_push_up", "easy_seat", "cat_cow", "child_pose", "shavasana"];

/** "Glycomet-GP2" and "glycomet gp 2" are the same box. */
const boxed = (s: string) => ` ${s.toLowerCase().replace(/([a-z])(?=\d)|(\d)(?=[a-z])/g, "$1$2 ").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim()} `;
/** Looks a medicine up by its name or what is in it, by whole words: "spironolactone" is not iron. Unknown ones give nothing: a reminder only. */
export const medicineRow = (m: Pick<Medicine, "name" | "ingredient">) => {
  const said = boxed(`${m.name} ${m.ingredient}`);
  // The longest name wins, so "Glycomet GP" is not read as plain Glycomet.
  return table.medicines.map((row) => ({ row, hit: Math.max(0, ...row.match.filter((n) => said.includes(boxed(n))).map((n) => n.length)) })).filter((x) => x.hit).sort((a, b) => b.hit - a.hit)[0]?.row ?? null;
};
/** Whether "shaky and sweating" may be low sugar. A medicine we don't know might lower it, so it counts too. */
export const lowersSugar = (medicines: Medicine[]) => medicines.some((m) => { const row = m.active && medicineRow(m); return m.active && (!row || row.condition === "sugar_lowering_medicine"); });

/** The eight health questions, turned into one of three answers. A question left open counts as a yes. So does an injury nobody has put a place to: we can't tell what it touches. */
export function gateOf(screen: Screen, doctorAgreed: boolean, concerns: readonly Concern[] = []): Gate {
  const yes = (n: number) => screen[n - 1] !== false, placed = concerns.some((c) => c.kind === "injury" && c.state !== "gone");
  if (yes(1)) return "doctor";
  return (yes(2) || yes(3) || yes(4) || yes(6) || (yes(5) && !placed)) && !doctorAgreed ? "gentle" : "go";
}

/** Everything about this person that a card may warn about. */
export function conditionsOf(who: { facts: Facts; concerns: Concern[]; medicines: Medicine[] }): Set<Condition | string> {
  const found = new Set<Condition | string>(who.facts.pain.map((p) => p.part));
  for (const c of who.concerns) if (c.state !== "gone" && c.kind !== "allergy") found.add(c.kind === "pregnancy" ? "pregnant" : c.what);
  for (const m of who.medicines) { const c = m.active && medicineRow(m)?.condition; if (c) found.add(c); }
  // Type 1 is always treated with insulin, whether or not it was listed.
  if (found.has("type_1_diabetes")) found.add("sugar_lowering_medicine");
  return found;
}

/** The one gate. The plan, library, start, every change by the coach and the player all ask it. */
export function allowed(card: Card, who: { facts: Facts; concerns: Concern[]; medicines: Medicine[] }): Verdict {
  const breath = card.group === "breath", gentle = breath || GENTLE.includes(card.id);
  if (who.facts.marks.includes("today_over") && !breath) return { ok: false, rule: "today_over" };
  if (who.facts.gate === "doctor" && !breath) return { ok: false, rule: "doctor_first" };
  if (who.facts.gate === "gentle" && !gentle) return { ok: false, rule: "gentle_only", use: card.easier.find((e) => GENTLE.includes(e.to))?.to };
  const has = conditionsOf(who);
  const jump = JUMPS.includes(card.id) && NO_JUMPS_WITH.find((c) => has.has(c));
  if (jump) return { ok: false, rule: `caution:${jump}` };
  const bar = card.not_today.find((c) => has.has(c));
  if (bar) return { ok: false, rule: `not_today:${bar}` };
  for (const c of card.caution) {
    if (!has.has(c.who)) continue;
    if (c.do === "avoid" || c.do === "easier") return { ok: false, rule: `caution:${c.who}`, ...(c.use && { use: c.use }) };
    if (c.do === "ask_doctor" && !who.facts.agreed) return { ok: false, rule: `ask_doctor:${c.who}` };
  }
  return { ok: true };
}

/** This person should not stay long in it. */
export const holdsShort = (card: Card, who: Parameters<typeof conditionsOf>[0]): boolean => { const has = conditionsOf(who); return card.caution.some((c) => c.do === "short_hold" && has.has(c.who)); };

/** Nothing known yet: a first visit, before any setup. */
export const noFacts = (day: string, gate: Gate = "go"): Facts => ({ day, sleep_hours: null, protein_g: null, energy_kcal: null, needs_kcal: null, bmi: null, last_meal: null, marks: [], load: {}, worked: {}, pain: [], mood: null, minutes: 0, beats: 0, gate, agreed: false });
