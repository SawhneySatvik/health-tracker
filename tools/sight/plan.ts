// What the camera has to know of a movement, read from its card: from which side it shows, how the body is held before, and how at the far end.
//   pnpm sight:plan            writes content/sight/plan.json, and the drawings: content/sight/outline.json to stand in, content/sight/mark.json for the list. A test fails when a card has changed and this wasn't run.
// tools/sight/own.json holds only what a card can't say: which movements are watched, and the one mistake that is clear enough from there to be put right.
import { readFileSync, writeFileSync } from "node:fs";
import { readCard, type Card, type Side } from "../../packages/cards/src/index.ts";
import { outlineOf } from "./outline.ts";
import { angleBetween, bodyAt, pictureOf } from "./rig.ts";
import { isArm, KEYS, keysOf, moves, shapeOf, type Key, type Plan, type Shape, type View } from "../../packages/sight/src/index.ts";

/** `view`: from where it is watched, where more than one side would do. `all`: the mistake is held all the way, not at one moment. `part`: how much of it is enough to be told. The whole of it would be another movement. `stays`: which joint has to keep nearer to its place than it otherwise may, in degrees, because only that tells it from another movement. `meant`: short of this it is no mistake, because the card itself allows it. */
type Own = Record<string, { fault?: string; quick?: number; whole?: number; view?: View; part?: number; all?: true; stays?: Shape; meant?: number }>;
/** What the camera can't tell apart, because it sees neither a weight, nor a chair, nor which way the palms face. Whoever does the other one of a pair is counted as well. */
export const ALIKE: readonly (readonly string[])[] = [["squat", "goblet_squat", "sit_to_stand"], ["reverse_lunge", "dumbbell_reverse_lunge", "forward_lunge"], ["hip_hinge", "romanian_deadlift", "good_morning"], ["biceps_curl", "hammer_curl"], ["bent_over_row", "one_arm_row"], ["push_up", "knee_push_up"]];
/** How far apart the feet are doesn't show from the side, and there a sumo squat is a squat. */
export const alike = (who: string, by: string) => ALIKE.some((all) => all.includes(by) && all.includes(who === "sumo_squat" ? "squat" : who));
export const cardOf = (id: string): Card => readCard(readFileSync(new URL(`../../content/moves/${id}.yaml`, import.meta.url), "utf8"));
const round = (s: Shape): Shape => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Math.round(v)]));
/** How the body is held at the end of a moment, seen from their left. */
const held = (card: Card, moment: string, view: View, side: Side | "both") => shapeOf(pictureOf(bodyAt(card, moment, side), 0, { round: view === "side" ? 90 : 0 }), view, "left", card.sides !== "both");
const apart = (a: Shape, b: Shape, view: View) => Math.hypot(...KEYS[view].map((k) => a[k]! - b[k]!));
/** A pose with a part of the mistake in it. */
export const partly = (pose: object, bad: object, part: number) => Object.fromEntries(Object.entries(bad).map(([k, v]) => { const p = pose as Record<string, number>, was = p[k] ?? p[k.replace(/_[lr]$/, "")] ?? 0; return [k, was + (v - was) * part]; }));

/** Where a card allows less than its own pose, so much less is still a whole one, and a little is for the finder's error. */
const wholeOf = (card: Card, ends: { moment: string }[]) => { const parts = ends.flatMap(({ moment }) => { const m = card.moments.find((x) => x.id === moment)!; return Object.entries(m.range ?? {}).filter(([k]) => /^(knee_bend|hip_bend|elbow_bend|arm_up)/.test(k)).map(([k, [low]]) => low / (m.pose[k as keyof typeof m.pose] ?? low)); }); return Math.round(Math.min(0.72, ...parts.map((p) => p - 0.04)) * 100) / 100; };
/** The card with the back and the hips of one mistake at every moment, and the arms and legs left as they are. */
export function sagged(card: Card, id: string): Card { const c = structuredClone(card), m = c.mistakes.find((x) => x.id === id)!, at = card.moments.find((x) => x.id === m.moment)!.pose as Record<string, number>; for (const x of c.moments) { const pose = x.pose as Record<string, number>; for (const [k, v] of Object.entries(m.pose!)) if (/back|chest|root|hip/.test(k)) pose[k] = (pose[k] ?? 0) + v - (at[k] ?? 0); } return c; }
export function planOf(card: Card, own: Own[string]): Plan {
  const sides: (Side | "both")[] = card.sides === "both" ? ["both"] : ["left", "right"], first = card.moments[0].id;
  // The far end is where the body is held least like it was before.
  const read = (view: View) => { const starts = sides.map((side) => held(card, first, view, side)), ends = sides.map((side, i) => card.moments.slice(1).map((m) => ({ moment: m.id, side, shape: held(card, m.id, view, side) })).reduce((a, b) => (apart(b.shape, starts[i], view) > apart(a.shape, starts[i], view) + 1 ? b : a))); return { view, start: starts[0], starts, ends }; };
  // It shows from the side where a joint looks as bent as it is. From another one an angle is squeezed or thrown open.
  const truly = (k: Key, moment: string, side: Side | "both", leg: string) => angleBetween(bodyAt(card, moment, side), k + leg), /* of the legs, the one that is measured is the one in front, and that may be either */ legs = (k: Key) => (k === "knee" && card.sides !== "both" ? ["_l", "_r"] : [""]);
  const wrongBy = ({ view, start, ends }: ReturnType<typeof read>) => Math.max(...ends.map((e) => Math.max(...KEYS[view].filter((k) => /knee|elbow|arm/.test(k)).map((k) => Math.min(...legs(k).map((leg) => Math.abs(Math.abs(e.shape[k]! - start[k]!) - Math.abs(truly(k, e.moment, e.side, leg) - truly(k, first, sides[0], leg)))))))));
  const side = read("side"), front = read("front"), best = own.view ? { side, front }[own.view] : wrongBy(side) <= wrongBy(front) + 3 ? side : front, only = (s: Shape) => round(Object.fromEntries(KEYS[best.view].map((k) => [k, s[k]!]))), quick = Math.round(150 * card.moments.slice(1).reduce((n, m) => n + m.seconds, 0)), /* where the arms do the work, how long they should look at the far end */ arms = keysOf({ view: best.view, start: best.start, ends: best.ends.map((e) => e.shape), whole: 1 }).some(isArm) && KEYS[best.view].some((k) => isArm(k) && best.ends.some((e, i) => moves(k, e.shape[k]! - best.starts[i][k]!))), plan: Plan = { view: best.view, start: only(best.start), ends: best.ends.map((e) => ({ ...only(e.shape), ...(arms && { reach: Math.round(e.shape.reach!) }) })), ...(best.starts.some((s) => apart(s, best.start, best.view) > 10) && { starts: best.starts.map(only) }), /* a quick one is only at its far end for one picture, and one alone isn't believed */ whole: own.whole ?? (quick < 350 ? 0.8 : 1) * wholeOf(card, best.ends), ...(quick < 350 && { least: quick }), ...(own.stays && { stays: own.stays }) };
  plan.whole = Math.round(plan.whole * 100) / 100;
  if (own.fault && own.quick) plan.fault = { id: own.fault, quick: own.quick };
  else if (own.fault && own.all) {
    // Seen at every moment, once as it should be and once with the mistake in the back and the hips.
    const m = card.mistakes.find((x) => x.id === own.fault)!, bad = sagged(card, m.id), of = (c: Card) => c.moments.map((x) => held(c, x.id, plan.view, sides[0]).sag!), good = Math.max(...of(card)), off = Math.min(...of(bad));
    plan.fault = { id: m.id, key: "sag", past: Math.round(good + (off - good) * 0.7), over: true, all: true };
  } else if (own.fault) {
    const m = card.mistakes.find((x) => x.id === own.fault)!, at = card.moments.find((x) => x.id === m.moment)!, bad = structuredClone(card); Object.assign(bad.moments.find((x) => x.id === at.id)!.pose, partly(at.pose, m.pose!, own.part ?? 1));
    const good = held(card, at.id, plan.view, sides[0]), off = held(bad, at.id, plan.view, sides[0]), key = ([...KEYS[plan.view], ...(plan.view === "front" ? ["wide"] : [])] as Key[]).filter((k) => !k.endsWith("_r")).reduce((a, b) => (Math.abs(off[b]! - good[b]!) > Math.abs(off[a]! - good[a]!) ? b : a));
    // Nearer to the mistake than to the good one, so that a good one is never put right.
    plan.fault = { id: m.id, key, past: Math.round(good[key]! + (off[key]! - good[key]!) * 0.55), over: off[key]! > good[key]!, ...((key === "lean" || key === "wide") && { from: Math.round(held(card, first, plan.view, sides[0])[key]!) }), ...(own.meant !== undefined && { meant: own.meant }) };
  }
  return plan;
}
export const plans = (): Record<string, Plan> => { const own = JSON.parse(readFileSync(new URL("./own.json", import.meta.url), "utf8")) as Own; return Object.fromEntries(Object.entries(own).map(([id, o]) => [id, planOf(cardOf(id), o)])); };
/** How somebody begins, as the camera should see them. */
export const outlines = (p: Record<string, Plan>): Record<string, string[]> => Object.fromEntries(Object.entries(p).map(([id, { view }]) => { const card = cardOf(id); return [id, outlineOf(bodyAt(card, card.moments[0].id, card.sides === "both" ? "both" : "left"), view)]; }));
/** Each movement as a small mark, in the pose that is least like just standing there. */
export const marks = (p: Record<string, Plan>): Record<string, string[]> => Object.fromEntries(["squat", ...Object.keys(p)].map((id) => {
  const card = cardOf(id), view = p[id]?.view ?? "side", side = card.sides === "both" ? "both" : "left", plain = (m: string) => { const s = held(card, m, view, side); return Math.hypot(...KEYS[view].map((k) => s[k]!)); };
  return [id, outlineOf(bodyAt(card, card.moments.map((m) => m.id).reduce((a, b) => (plain(b) > plain(a) + 1 ? b : a)), side), view, 22)];
}));
const at = (name: string) => new URL(`../../content/sight/${name}.json`, import.meta.url);
export const FILE = at("plan"), OUTLINES = at("outline"), MARKS = at("mark");
export const written = (p: Record<string, unknown>) => `{\n${Object.entries(p).map(([id, x]) => `  "${id}": ${JSON.stringify(x)}`).join(",\n")}\n}\n`;
if (import.meta.url === `file://${process.argv[1]}`) { const p = plans(); writeFileSync(FILE, written(p)); writeFileSync(OUTLINES, written(outlines(p))); writeFileSync(MARKS, written(marks(p))); console.log(written(p)); }
