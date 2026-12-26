import type { Card, Hand, Moment, PoseKey, Side } from "@taal/cards";
import { tag } from "./bones.ts";
import { HEIGHT, TRUNK, limbOf, marksOf, pinsOf, pullsOf, putDown, reading, type Pin, type Surface } from "./contact.ts";
import { handTurns } from "./hands.ts";
import { mustBePossible } from "./limits.ts";
import { between, clamp, ease, mix, type Vec } from "./math.ts";
import { restOf, type Rest } from "./rest.ts";
import { onSkin, skinMoves } from "./skin.ts";
import { solve } from "./solve.ts";
import { DEGREE_KEYS, degreesOf, localTurns, mirrored, type DegreeKey, type Degrees, type Placed, type Pose, type Turned } from "./turns.ts";
import type { Person, Skeleton } from "./types.ts";

export interface Clock { moment: string; through: number; side: Side | "both" }
/** The body at the end of a moment: what was asked, what it rests on, and where that put it. */
export interface Stand { id: string; degrees: Degrees; hand: Hand; pins: Pin[]; root: Vec; bones: Placed; first: Set<DegreeKey> }
export interface Plan { rest: Rest; stands: Stand[]; surfaces: Partial<Record<Pin["on"], Surface>> }

/** What `first` leads by, as a share of the phase. */
const LEAD = 0.15;
/** A moment with nothing touching is a small hop. */
const HOP = 0.06;

export function degreesAt(m: Pick<Moment, "pose" | "range">, range?: Record<string, number>): Degrees {
  const pose: Pose = { ...m.pose };
  // A person's own nudges are added only where the card allows a range, and never past it.
  for (const [k, by] of Object.entries(range ?? {})) { const r = m.range?.[k as PoseKey]; if (r) pose[k as PoseKey] = clamp((pose[k as PoseKey] ?? 0) + by, r[0], r[1]); }
  return degreesOf(pose);
}

const plans = new WeakMap<Card, Map<string, Plan>>();
/** Walks through the card once, end to end, and works out where hands and feet are put down. Kept, because every frame needs it. */
export function planOf(card: Card, person: Person, side: Side | "both", range?: Record<string, number>): Plan {
  let kept = plans.get(card);
  if (!kept) plans.set(card, (kept = new Map()));
  const key = JSON.stringify([person.shape, person.height_cm, person.build, person.muscle, person.curves, side === "right", range ?? null]);
  let plan = kept.get(key);
  if (!plan) { if (kept.size > 24) kept.clear(); kept.set(key, (plan = makePlan(card, restOf(person), side === "right", range))); }
  return plan;
}

const other = (s: Side | null): Side | null => (s === "left" ? "right" : s === "right" ? "left" : null);
function makePlan(card: Card, rest: Rest, flip: boolean, range?: Record<string, number>): Plan {
  const plan: Plan = { rest, stands: [], surfaces: {} };
  for (const m of card.moments) {
    const asked = degreesAt(m, range), degrees = flip ? mirrored(asked) : asked, before = plan.stands.at(-1);
    const contacts = flip ? m.contacts.map((c) => (c.side ? { ...c, side: other(c.side)! } : c)) : m.contacts;
    const pins = pinsOf(contacts).map((p) => before?.pins.find((b) => b.key === p.key) ?? p);
    const first = new Set((m.first ?? []).flatMap((k) => DEGREE_KEYS.filter((d) => d === k || d.replace(/_[lr]$/, "") === k).map((d) => (flip ? flipped(d) : d))));
    plan.stands.push(settle(plan, { id: m.id, degrees, hand: m.hands ?? before?.hand ?? "open", pins, first }, before?.root ?? [0, 1, 0]));
  }
  return plan;
}
const flipped = (k: DegreeKey) => k.replace(/_([lr])$/, (_, s) => (s === "l" ? "_r" : "_l")) as DegreeKey;

/** Puts the body down at the end of a moment, and remembers where each new part landed. */
function settle(plan: Plan, s: Omit<Stand, "root" | "bones">, from: Vec): Stand {
  const { rest, surfaces } = plan, turns = handsOn(rest, localTurns(rest, s.degrees, s.hand), s.pins, () => 1);
  let pins = s.pins, done = fit(plan, turns, from, pins.filter((p) => p.on !== "wall" || surfaces.wall));
  if (!pins.length) {
    const moves = skinMoves(rest, done.bones), low = Math.min(...rest.marks.map((m) => onSkin(moves, m)[1]));
    done = fit(plan, turns, [from[0], done.root[1] - low + HOP, from[2]], []);
  }
  const wall = pins.filter((p) => p.on === "wall");
  if (wall.length && !surfaces.wall) {
    // The wall stands where the card's pose first reaches it: in front of a hand, behind a back.
    const ahead = wall.some((p) => ["hand", "forearm", "elbow"].includes(p.part)), out: Vec = [0, 0, ahead ? -1 : 1], moves = skinMoves(rest, done.bones);
    const at = Math.min(...wall.flatMap((p) => marksOf(rest, p.side ? `${p.part}_${tag(p.side)}` : p.part)).map((i) => onSkin(moves, rest.marks[i])[2] * out[2]));
    surfaces.wall = { out, at }; done = fit(plan, turns, done.root, pins);
  }
  const moves = skinMoves(rest, done.bones);
  pins = pins.map((p) => (p.held ? p : putDown(p, rest, surfaceOf(plan, p.on), moves)));
  return { ...s, pins, root: done.root, bones: done.bones };
}

function surfaceOf(plan: Plan, on: Pin["on"]): Surface {
  if (on === "wall") return plan.surfaces.wall!;
  return (plan.surfaces[on] ??= { out: [0, 1, 0], at: HEIGHT[on] });
}

/** Leaning the whole body is cheap when it lies or props itself on something, and dear when it stands: there the lean is the pose. */
function tiltCost(pins: Pin[]) {
  const trunk = new Set(pins.filter((p) => TRUNK.includes(p.part)).map((p) => p.part)).size, arms = pins.some((p) => limbOf(p)?.startsWith("arm")), legs = pins.some((p) => limbOf(p)?.startsWith("leg"));
  return trunk > 1 || (arms && (legs || trunk > 0)) ? 0.3 : 12;
}
function fit(plan: Plan, local: Turned, root: Vec, pins: Pin[], tilt = tiltCost(pins), aim?: (p: Pin) => number[] | null) {
  const pulls = pins.flatMap((p) => { const all = pullsOf(p, plan.rest, surfaceOf(plan, p.on)), to = aim?.(p); return to ? all.map((x, i) => ({ ...x, to: to[i] })) : all; });
  const limbs = [...new Set(pins.map(limbOf).filter((l): l is string => !!l))];
  if (new Set(pins.filter((p) => TRUNK.includes(p.part)).map((p) => p.part)).size > 1) limbs.push("trunk");
  if (pins.some((p) => p.part === "head")) limbs.push("neck");
  return solve({ rest: plan.rest, local, root, pulls, limbs, tilt });
}

/** A hand that carries weight lies flat, whatever shape it had. `how` says how much, for hands on their way. */
function handsOn(rest: Rest, local: Turned, pins: Pin[], how: (p: Pin) => number): Turned {
  const out = { ...local };
  for (const p of pins) if (p.part === "hand" && p.side) for (const [bone, turn] of Object.entries(handTurns(rest, tag(p.side), "flat"))) out[bone] = between(out[bone], turn, how(p));
  return out;
}

/** The body part way between two moments. */
export function onTheWay(plan: Plan, index: number, through: number, life?: Partial<Degrees>): Placed {
  const { stands, rest } = plan, b = stands[index], a = stands[(index + stands.length - 1) % stands.length], t = clamp(through, 0, 1), s = ease(t);
  const pace = (k: DegreeKey) => (!b.first.size ? s : ease(b.first.has(k) ? t / (1 - LEAD) : (t - LEAD) / (1 - LEAD)));
  const degrees = Object.fromEntries(DEGREE_KEYS.map((k) => [k, a.degrees[k] + (b.degrees[k] - a.degrees[k]) * pace(k) + (life?.[k] ?? 0)])) as Degrees;
  leanWithTheLegs(degrees, a, b, s);
  let local = localTurns(rest, degrees, b.hand);
  if (a.hand !== b.hand) { const was = localTurns(rest, degrees, a.hand); local = Object.fromEntries(Object.entries(local).map(([k, q]) => [k, between(was[k], q, s)])); }

  const stay = b.pins.filter((p) => a.pins.some((q) => q.key === p.key && same(p, q)));
  const landing = b.pins.filter((p) => !stay.includes(p)), leaving = a.pins.filter((p) => !stay.some((q) => q.key === p.key));
  const weight = (p: Pin) => (landing.includes(p) ? s : leaving.includes(p) ? 1 - s : 1), all = [...stay, ...leaving, ...landing];
  local = handsOn(rest, local, all, weight);
  const root = mix(a.root, b.root, s), tilt = Math.exp(Math.log(tiltCost(a.pins)) * (1 - s) + Math.log(tiltCost(b.pins)) * s);
  const free = fit(plan, local, root, stay, tilt);
  if (stay.length === all.length) return free.bones;
  // Parts on their way go from where the pose alone would carry them to where they were, or will be, put down.
  const moves = skinMoves(rest, free.bones), aims = new Map<Pin, number[]>();
  for (const p of [...leaving, ...landing]) aims.set(p, pullsOf(p, rest, surfaceOf(plan, p.on)).map((x) => { const now = reading(x, rest, moves); return now + (x.to - now) * weight(p); }));
  return fit(plan, local, root, all, tilt, (p) => aims.get(p) ?? null).bones;
}
/**
 * With a foot flat on the floor the trunk's lean isn't free: it is what hip, knee and ankle leave over. So when one of them
 * leads, the trunk goes with it. Without this, a squat that starts at the hips would fall backwards half way down.
 */
function leanWithTheLegs(d: Degrees, a: Stand, b: Stand, s: number) {
  const pins = [...a.pins, ...b.pins], flat = (["l", "r"] as const).filter((x) => [a, b].every((st) => ["heel", "ball"].every((p) => st.pins.some((q) => q.key === `${p}_${x}:floor`))));
  if (!flat.length || b.first.has("root_pitch") || pins.some((p) => limbOf(p)?.startsWith("arm") || TRUNK.includes(p.part))) return;
  const legs = (g: Degrees) => flat.reduce((sum, x) => sum + g[`hip_bend_${x}`] - g[`knee_bend_${x}`] + g[`ankle_up_${x}`], 0) / flat.length, over = (st: Stand) => st.degrees.root_pitch - legs(st.degrees);
  d.root_pitch = legs(d) + over(a) * (1 - s) + over(b) * s;
}
const same = (p: Pin, q: Pin) => p.held!.every((x, i) => Math.abs(x - q.held![i]) < 1e-6);

/** One frame of the skeleton. Pure: the same input always gives the same pose. `life` adds small degrees from `alive`. */
export function poseAt(card: Card, clock: Clock, person: Person, range?: Record<string, number>, life?: Partial<Degrees>): Skeleton {
  const index = card.moments.findIndex((m) => m.id === clock.moment);
  if (index < 0) throw new Error(`${card.id} has no moment called ${clock.moment}`);
  const plan = planOf(card, person, clock.side, range);
  mustBePossible(plan.stands[index].degrees, `${card.id}, ${clock.moment}`);
  return onTheWay(plan, index, clock.through, life);
}
