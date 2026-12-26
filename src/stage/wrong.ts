import type { Card } from "@taal/cards";

const made = new WeakMap<Card, Map<string, Card>>();
/** The same movement with one mistake in it, for showing what to avoid. */
export function mistaken(card: Card, id: string): Card {
  const wrong = card.mistakes.find((m) => m.id === id);
  if (!wrong) return card;
  let kept = made.get(card);
  if (!kept) made.set(card, (kept = new Map()));
  let out = kept.get(id);
  // A foot that lifts is not held down any more.
  const lifts = (wrong.pose.toes_up ?? 0) > 5;
  if (!out) kept.set(id, (out = { ...card, moments: card.moments.map((m) => (m.id !== wrong.moment ? m : { ...m, range: undefined, pose: { ...m.pose, ...wrong.pose }, contacts: lifts ? m.contacts.filter((c) => c.part !== "heel") : m.contacts })) }));
  return out;
}
/** Which parts to mark while a mistake is shown: the ones that moved. */
export function partsOf(card: Card, id: string): string[] {
  const keys = Object.keys(card.mistakes.find((m) => m.id === id)?.pose ?? {}), has = (r: RegExp) => keys.some((k) => r.test(k));
  const out: string[] = [];
  if (has(/^(ankle|toes)/)) out.push("feet");
  if (has(/^(hip_out|hip_turn|knee)/)) out.push("knees");
  if (has(/^(low|mid)_back|^chest|^back/) || (has(/^root_pitch/) && !out.length)) out.push("back");
  if (has(/^neck/)) out.push("neck");
  if (has(/^(shrug|arm)/)) out.push("shoulders");
  if (has(/^elbow/)) out.push("elbows");
  if (has(/^wrist/)) out.push("wrists");
  return out.length ? out : ["hips"];
}
