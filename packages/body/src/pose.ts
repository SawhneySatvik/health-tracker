import type { Card, Contact, Hand, Moment, PoseKey, Side } from "@taal/cards";
import { tag } from "./bones.ts";
import { HEIGHT, TRUNK, balance, groundOf, guards, limbOf, marksOf, pinsOf, pullsOf, putDown, reading, type Ground, type Pin, type Surface } from "./contact.ts";
import { handTurns } from "./hands.ts";
import { mustBePossible } from "./limits.ts";
import { between, clamp, ease, mix, type Vec } from "./math.ts";
import { restOf, type Rest } from "./rest.ts";
import { onSkin, skinMoves } from "./skin.ts";
import { solve, type Pull } from "./solve.ts";
import { DEGREE_KEYS, degreesOf, localTurns, mirrored, type DegreeKey, type Degrees, type Placed, type Pose, type Turned } from "./turns.ts";
import type { Person, Skeleton } from "./types.ts";

export interface Clock { moment: string; through: number; side: Side | "both" }
/** The body at the end of a moment: what was asked, what it rests on, and where that put it. */
export interface Stand { id: string; degrees: Degrees; hand: Hand; pins: Pin[]; root: Vec; bones: Placed; first: Set<DegreeKey>; /** Where its weight may be. */ ground: Ground | null; /** Both sides are asked to do the same. */ even: boolean; /** In the air, on the way to somewhere else. */ goes: boolean }
export interface Plan { rest: Rest; stands: Stand[]; surfaces: Partial<Record<Pin["on"], Surface>> }

/** What `first` leads by, as a share of the phase. */
const LEAD = 0.15;
/** The share of a step spent moving the weight before a foot leaves, and after one lands. */
const SHIFT = 0.35;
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

const swapped = (c: Contact): Contact => (c.side ? { ...c, side: c.side === "left" ? "right" : "left" } : c);
function makePlan(card: Card, rest: Rest, flip: boolean, range?: Record<string, number>): Plan {
  const plan: Plan = { rest, stands: [], surfaces: {} }; let left = 0;
  for (const m of card.moments) {
    const asked = degreesAt(m, range), degrees = flip ? mirrored(asked) : asked, before = plan.stands.at(-1);
    const contacts = flip ? m.contacts.map(swapped) : m.contacts;
    const pins = pinsOf(contacts).map((p) => before?.pins.find((b) => b.key === p.key) ?? home(card, plan, plan.stands.length, p, flip) ?? p);
    const first = new Set((m.first ?? []).flatMap((k) => DEGREE_KEYS.filter((d) => d === k || d.replace(/_[lr]$/, "") === k).map((d) => (flip ? flipped(d) : d))));
    // Half of the way is behind the body at the top of the jump, the rest when it lands.
    const half = ((m.go ?? 0) * (flip ? -1 : 1)) / 2, root = before?.root ?? [0, 1, 0];
    plan.stands.push(settle(plan, { id: m.id, degrees, hand: m.hands ?? before?.hand ?? "open", pins, first, goes: half !== 0 }, half || left ? [root[0] + half + left, root[1], root[2]] : root)); left = half;
  }
  return plan;
}
/** A part that comes down for the last time in a rep goes back to where the rep began, so the next one starts in the same place. */
function home(card: Card, plan: Plan, from: number, p: Pin, flip: boolean): Pin | undefined {
  const stays = card.moments.slice(from).every((m) => pinsOf(flip ? m.contacts.map(swapped) : m.contacts).some((q) => q.key === p.key));
  return stays ? plan.stands[0]?.pins.find((q) => q.key === p.key) : undefined;
}
const flipped = (k: DegreeKey) => k.replace(/_([lr])$/, (_, s) => (s === "l" ? "_r" : "_l")) as DegreeKey;

/** Puts the body down at the end of a moment, and remembers where each new part landed. */
function settle(plan: Plan, s: Omit<Stand, "root" | "bones" | "ground" | "even">, from: Vec): Stand {
  const { rest, surfaces } = plan, even = isEven(s.degrees, s.pins), turns = handsOn(rest, localTurns(rest, s.degrees, s.hand), s.pins, () => 1);
  // A body with both sides alike stands midway between its feet, wherever the step before left it.
  const across = s.pins.flatMap((p) => (p.side && p.held ? [p.held[0]] : []));
  if (even && across.length) from = [across.reduce((a, b) => a + b, 0) / across.length, from[1], from[2]];
  let pins = s.pins, done = fit(plan, turns, from, pins.filter((p) => p.on !== "wall" || surfaces.wall), { even });
  if (!pins.length) {
    const moves = skinMoves(rest, done.bones), low = Math.min(...rest.marks.map((m) => onSkin(moves, m)[1]));
    done = fit(plan, turns, [from[0], done.root[1] - low + HOP, from[2]], []);
  }
  const wall = pins.filter((p) => p.on === "wall");
  if (wall.length && !surfaces.wall) {
    // The wall stands where the card's pose first reaches it: in front of a hand, behind a back.
    const ahead = wall.some((p) => ["hand", "forearm", "elbow"].includes(p.part)), out: Vec = [0, 0, ahead ? -1 : 1], moves = skinMoves(rest, done.bones);
    const at = Math.min(...wall.flatMap((p) => marksOf(rest, p.side ? `${p.part}_${tag(p.side)}` : p.part)).map((i) => onSkin(moves, rest.marks[i])[2] * out[2]));
    surfaces.wall = { out, at }; done = fit(plan, turns, done.root, pins, { even });
  }
  const moves = skinMoves(rest, done.bones);
  pins = pins.map((p) => (p.held ? p : putDown(p, rest, surfaceOf(plan, p.on), moves)));
  // Now that everything is down, the body leans until its weight is over what holds it.
  const ground = groundOf(pins, rest, moves);
  if (ground) done = fit(plan, turns, done.root, pins, { ground, even });
  return { ...s, pins, root: done.root, bones: done.bones, ground, even };
}

function surfaceOf(plan: Plan, on: Pin["on"]): Surface {
  if (on === "wall") return plan.surfaces.wall!;
  return (plan.surfaces[on] ??= { out: [0, 1, 0], at: HEIGHT[on] });
}

/** Whether the left and the right do the same. */
const isEven = (d: Degrees, pins: Pin[]) => DEGREE_KEYS.every((k) => (/^(root_(yaw|roll)|back_(side|twist)|neck_(side|twist))$/.test(k) ? d[k] === 0 : !k.endsWith("_l") || d[k] === d[flipped(k)])) && pins.every((p) => !p.side || pins.some((q) => q.part === p.part && q.on === p.on && q.side !== p.side));
/** Leaning the whole body is cheap when it lies or props itself on something, and dear when it stands: there the lean is the pose. */
function tiltCost(pins: Pin[]) {
  const trunk = new Set(pins.filter((p) => TRUNK.includes(p.part)).map((p) => p.part)).size, arms = pins.some((p) => limbOf(p)?.startsWith("arm")), legs = pins.some((p) => limbOf(p)?.startsWith("leg"));
  return trunk > 1 || (arms && (legs || trunk > 0)) ? 0.3 : 5;
}
interface Fit { tilt?: number; aims?: Map<Pin, Pull[]>; ground?: Ground | null; even?: boolean; landing?: boolean }
function fit(plan: Plan, local: Turned, root: Vec, pins: Pin[], { tilt = tiltCost(pins), aims, ground, even = false, landing = false }: Fit = {}) {
  const { rest } = plan, on = (o: Pin["on"]) => surfaceOf(plan, o), down = pins.filter((p) => !aims?.has(p));
  const pulls = [...pins.flatMap((p) => aims?.get(p) ?? pullsOf(p, rest, on(p.on))), ...guards(down, rest, on), ...(ground ? balance(rest, ground) : [])];
  const limbs = new Set([...pins.map(limbOf).filter((l): l is string => !!l), ...(pins.length ? ["leg_l", "leg_r"] : [])]);
  if (new Set(pins.filter((p) => TRUNK.includes(p.part)).map((p) => p.part)).size > 1) limbs.add("trunk");
  if (pins.some((p) => p.part === "head" || p.part === "back" || p.part === "shoulders")) limbs.add("neck");
  return solve({ rest, local, root, pulls, limbs: [...limbs], tilt, flat: pins.filter((p) => p.part === "heel" || p.part === "ball").map((p) => tag(p.side!)), even, landing });
}

/** A hand that carries weight lies flat, whatever shape it had. `how` says how much, for hands on their way. */
function handsOn(rest: Rest, local: Turned, pins: Pin[], how: (p: Pin) => number): Turned {
  const out = { ...local };
  for (const p of pins) if (p.part === "hand" && p.side) for (const [bone, turn] of Object.entries(handTurns(rest, tag(p.side), "flat"))) out[bone] = between(out[bone], turn, how(p));
  return out;
}

/** A body that jumps to one side is at its fastest in the middle of the jump, not standing still there. */
const across = (a: Stand, b: Stand, t: number, root: Vec): Vec => (!a.goes && !b.goes ? root : [a.root[0] + (b.root[0] - a.root[0]) * (a.goes && b.goes ? t : b.goes ? t * t : 1 - (1 - t) ** 2), root[1], root[2]]);

/** The body part way between two moments. */
export function onTheWay(plan: Plan, index: number, through: number, life?: Partial<Degrees>): Placed {
  const { stands, rest } = plan, b = stands[index], a = stands[(index + stands.length - 1) % stands.length], t = clamp(through, 0, 1), s = ease(t);
  const pace = (k: DegreeKey) => (!b.first.size ? s : ease(b.first.has(k) ? t / (1 - LEAD) : (t - LEAD) / (1 - LEAD)));
  const degrees = Object.fromEntries(DEGREE_KEYS.map((k) => [k, a.degrees[k] + (b.degrees[k] - a.degrees[k]) * pace(k) + (life?.[k] ?? 0)])) as Degrees;
  leanWithTheLegs(degrees, a, b, s);
  let local = localTurns(rest, degrees, b.hand);
  if (a.hand !== b.hand) { const was = localTurns(rest, degrees, a.hand); local = Object.fromEntries(Object.entries(local).map(([k, q]) => [k, between(was[k], q, s)])); }

  const stay = b.pins.filter((p) => a.pins.some((q) => q.key === p.key && same(p, q)));
  const landing = b.pins.filter((p) => !stay.includes(p)), leaving = a.pins.filter((p) => !b.pins.some((q) => q.key === p.key));
  // The weight moves first, and only then does a part let go. The other way round when one comes down.
  const weight = (p: Pin) => (landing.includes(p) ? (a.pins.some((q) => q.key === p.key) ? s : clamp(s / (1 - SHIFT), 0, 1)) : leaving.includes(p) ? 1 - clamp((s - SHIFT) / (1 - SHIFT), 0, 1) : 1), all = [...stay, ...leaving, ...landing];
  local = handsOn(rest, local, all, weight);
  const even = a.even && b.even && !life, root = across(a, b, t, mix(a.root, b.root, s)), tilt = Math.exp(Math.log(tiltCost(a.pins)) * (1 - s) + Math.log(tiltCost(b.pins)) * s);
  const middle = stay.length ? held(plan, stay, a) : null, ground = !a.ground || !b.ground ? null : !middle ? blend(a.ground, b.ground, s) : s < 0.5 ? blend(a.ground, middle, clamp(s / SHIFT, 0, 1)) : blend(middle, b.ground, clamp((s - 1 + SHIFT) / SHIFT, 0, 1));
  const free = fit(plan, local, root, stay, { tilt, ground, even });
  if (stay.length === all.length) return free.bones;
  // Parts on their way go from where the pose alone would carry them to where they were, or will be, put down.
  // What stays put always wins over what is still moving.
  const moves = skinMoves(rest, free.bones), aims = new Map<Pin, Pull[]>();
  for (const p of [...leaving, ...landing]) {
    const was = a.pins.find((q) => landing.includes(p) && q.key === p.key), from = was && pullsOf(was, rest, surfaceOf(plan, p.on));
    aims.set(p, pullsOf(p, rest, surfaceOf(plan, p.on)).map((x, i) => { const now = from ? from[i].to : reading(x, rest, moves); return { ...x, to: now + (x.to - now) * weight(p), firm: from ? 1 : weight(p) ** 3 }; }));
  }
  return fit(plan, local, root, all, { tilt, aims, ground, even, landing: a.goes || b.goes }).bones;
}
/**
 * With a foot flat on the floor the trunk's lean isn't free: it is what hip, knee and ankle leave over. So when one of them
 * leads, the trunk goes with it. Without this, a squat that starts at the hips would fall backwards half way down.
 */
function leanWithTheLegs(d: Degrees, a: Stand, b: Stand, s: number) {
  const stay = b.pins.filter((p) => a.pins.some((q) => q.key === p.key)), flat = (["l", "r"] as const).filter((x) => [a, b].every((st) => ["heel", "ball"].every((p) => st.pins.some((q) => q.key === `${p}_${x}:floor`))));
  if (!flat.length || b.first.has("root_pitch") || stay.some((p) => limbOf(p)?.startsWith("arm") || TRUNK.includes(p.part))) return;
  const legs = (g: Degrees) => flat.reduce((sum, x) => sum + g[`hip_bend_${x}`] - g[`knee_bend_${x}`] + g[`ankle_up_${x}`], 0) / flat.length, over = (st: Stand) => st.degrees.root_pitch - legs(st.degrees);
  d.root_pitch = legs(d) + over(a) * (1 - s) + over(b) * s;
}
const blend = (a: Ground, b: Ground, t: number) => a.map((x, i) => x + (b[i] - x) * t);
const grounds = new WeakMap<Stand, Map<string, Ground | null>>();
/** What the parts that stay down can hold on their own. They haven't moved, so any moment they share will do. */
function held(plan: Plan, stay: Pin[], a: Stand): Ground | null {
  let kept = grounds.get(a);
  if (!kept) grounds.set(a, (kept = new Map()));
  const key = stay.map((p) => p.key).join();
  let g = kept.get(key);
  if (g === undefined) kept.set(key, (g = groundOf(stay, plan.rest, skinMoves(plan.rest, a.bones))));
  return g;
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
