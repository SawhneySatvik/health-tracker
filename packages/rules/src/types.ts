import type { Card } from "@taal/cards";

/** What someone may do after the health questions: everything, easy movements only, or see a doctor first. */
export type Gate = "go" | "gentle" | "doctor";
export type Verdict = { ok: true } | { ok: false; rule: string };

/** What someone may do until a doctor has agreed: easy, slow, and nothing held. */
const GENTLE = ["sit_to_stand"];
/** The one gate. Every change by the coach asks it. `has` is what this person told us: a part that hurts, or a condition. */
export function allowed(card: Card, gate: Gate, has: readonly string[] = []): Verdict {
  if (gate === "doctor") return { ok: false, rule: "doctor_first" };
  if (gate === "gentle" && !GENTLE.includes(card.id)) return { ok: false, rule: "gentle_only" };
  const bar = card.not_today.find((c) => has.includes(c)) ?? card.caution.find((c) => has.includes(c.who) && (c.do === "avoid" || c.do === "easier" || (c.do === "ask_doctor" && gate !== "go")))?.who;
  return bar ? { ok: false, rule: `caution:${bar}` } : { ok: true };
}
