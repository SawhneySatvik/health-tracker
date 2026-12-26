import type { Card, Contact } from "@taal/cards";
import { SIDES, tag } from "./bones.ts";
import { RAD, clamp, sub, unit } from "./math.ts";
import type { Measured } from "./measure.ts";
import type { Skeleton } from "./types.ts";

/** What the words claim, and how far the body is from it, in degrees. */
interface Claim { says: RegExp; about: string; off: (d: Measured, b: Skeleton, contacts: Contact[]) => number; room: number }

const level = (b: Skeleton, from: string, to: string, s: string) => Math.abs(Math.asin(clamp(unit(sub(b[`${to}_${s}`].at, b[`${from}_${s}`].at))[1], -1, 1))) / RAD;
/** A line like "right knee" is about one side. When it doesn't say, the side that fits best is meant, as in a lunge. */
const best = (f: (s: "l" | "r") => number) => Math.min(...SIDES.map((x) => f(tag(x))));
const both = (f: (s: "l" | "r") => number) => Math.max(...SIDES.map((x) => f(tag(x))));

/** English only: the other languages say the same thing, from the same card. */
const CLAIMS: Claim[] = [
  { says: /\bthighs (are |stay )?level\b|\blevel thighs\b/i, about: "thighs level", off: (_, b) => both((s) => level(b, "thigh", "calf", s)), room: 5 },
  { says: /\bthigh (is |stays )?level\b/i, about: "thigh level", off: (_, b) => best((s) => level(b, "thigh", "calf", s)), room: 5 },
  { says: /\bshins? (is |are |stays? )?(upright|straight up)\b/i, about: "shin upright", off: (_, b) => best((s) => 90 - level(b, "calf", "foot", s)), room: 5 },
  { says: /\barms (are |stay )?(level|at shoulder height)\b/i, about: "arms level", off: (_, b) => both((s) => level(b, "upperarm", "hand", s)), room: 5 },
  { says: /\b(legs|knees) (are |stay )?straight\b|\bstraight (legs|knees)\b/i, about: "legs straight", off: (d) => both((s) => d[`knee_bend_${s}`]), room: 8 },
  { says: /\b(arms|elbows) (are |stay )?straight\b|\bstraight arms\b/i, about: "arms straight", off: (d) => both((s) => d[`elbow_bend_${s}`]), room: 8 },
  { says: /\bknees?\b.{0,24}\b(right angle|ninety|90 degrees)\b/i, about: "knee at a right angle", off: (d) => best((s) => Math.abs(d[`knee_bend_${s}`] - 90)), room: 5 },
  { says: /\belbows?\b.{0,24}\b(right angle|ninety|90 degrees)\b/i, about: "elbow at a right angle", off: (d) => best((s) => Math.abs(d[`elbow_bend_${s}`] - 90)), room: 5 },
  { says: /\bheels? (stays? )?down\b|\bfeet (are |stay )?flat\b/i, about: "heels down", off: (_, __, contacts) => (contacts.some((c) => c.part === "heel") ? 0 : 90), room: 1 },
];
/** These turn a claim into a warning, a question or a hope. */
const HEDGE = /\b(not|don't|never|until|if|try|almost|nearly|towards?|can|higher|lower|less)\b|\?/i;

export interface Said { moment: string; line: string }
/** Every English line of a card that says how the body is, with the moment it is about. */
export function linesOf(card: Card): Said[] {
  const said: Said[] = card.moments.flatMap((m) => [...Object.values(card.say[m.id] ?? {}), m.feel].map((line) => ({ moment: m.id, line: line! })));
  for (const a of card.asks) if (a.show.do === "show") said.push({ moment: a.show.moment, line: a.say });
  for (const line of card.keep) for (const m of card.moments) said.push({ moment: m.id, line });
  return said.flatMap((s) => s.line.split(/(?<=[.!?])\s+/).map((line) => ({ moment: s.moment, line })));
}
export function untrue(said: Said, d: Measured, b: Skeleton, contacts: Contact[]): { what: string; by: number } | null {
  if (HEDGE.test(said.line)) return null;
  for (const c of CLAIMS) { if (!c.says.test(said.line)) continue; const off = c.off(d, b, contacts); if (off > c.room) return { what: `"${said.line}" but ${c.about} is ${Math.round(off)} degrees off`, by: off }; }
  return null;
}
