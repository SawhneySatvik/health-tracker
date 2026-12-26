import { EIGHT, check, type Card } from "@taal/cards";
import { BONES, PARENT, SIDES, hand, tag } from "./bones.ts";
import { middleOf, underOf, type Pin } from "./contact.ts";
import { BAR } from "./hands.ts";
import { FOOT_SIDE, HAND_SIDE, pastLimits } from "./limits.ts";
import { RAD, add, apart, dot, far, mix, scale, sub, times, turned, undo, type Vec } from "./math.ts";
import { measure, type Measured } from "./measure.ts";
import { onTheWay, planOf, type Plan } from "./pose.ts";
import { SKIN_BONES, onSkin, skinMoves, type Move } from "./skin.ts";
import type { Fault, Person, Skeleton } from "./types.ts";
import { inHead, inRod, inTrunk, outside, volumeOf, weightCentre } from "./volume.ts";
import { linesOf, untrue } from "./words.ts";

/** Poses looked at in one rep. */
const POSES = 60;
/** How much each check forgives. Metres and degrees. */
const ROOM = { limit: 2, slide: 0.01, floor: 0.005, seat: 0.02, inside: 0.02, balance: 0.01, step: 0.05, near: 0.03, sides: 0.01, seam: 0.01, asked: 10, weight: 0.012 };
/** Degrees a second. Well under what athletes reach, well over what a coached rep needs. Ours. */
const FASTEST: [RegExp, number][] = [[/^(pelvis|spine|neck|head|clavicle)/, 260], [/^(thigh|foot|ball)/, 480], [/^calf/, 620], [/^(upperarm|lowerarm|hand)/, 800]];
/** A first moment called `set_up` is done once. Every rep after it starts at the second moment. */
export const repStart = (card: Card) => (card.moments.length > 1 && card.moments[0].id === "set_up" ? 1 : 0);

interface Frame { index: number; through: number; seconds: number; bones: Skeleton; moves: Move[]; degrees: Measured; skin: Vec[] }

function framesOf(card: Card, plan: Plan, poses: number): Frame[] {
  const whole = card.moments.reduce((a, m) => a + m.seconds, 0);
  return card.moments.flatMap((m, index) => {
    const n = poses < 6 ? 1 : Math.max(6, Math.round((poses * m.seconds) / whole));
    return Array.from({ length: n + 1 }, (_, i): Frame => {
      const bones = onTheWay(plan, index, i / n), moves = skinMoves(plan.rest, bones);
      return { index, through: i / n, seconds: m.seconds / n, bones, moves, degrees: measure(bones, plan.stands[index].degrees), skin: plan.rest.marks.map((k) => onSkin(moves, k)) };
    });
  });
}

/** The eleven checks on one body. An empty list is a pass. With `poses` at 1, only where each moment starts and ends. */
export function faults(card: Card, person: Person, poses = POSES): Fault[] {
  const found = new Map<string, Fault>();
  /** Keeps only the worst of each kind in each moment, so a list can be read. */
  const say = (check: number, f: Pick<Frame, "index" | "through">, kind: string, what: string, by: number) => {
    const key = `${check}:${f.index}:${kind}`, had = found.get(key);
    if (!had || Math.abs(had.by) < Math.abs(by)) found.set(key, { check, moment: card.moments[f.index].id, through: Math.round(f.through * 100) / 100, what, by: Math.round(by * 1000) / 1000 });
  };
  const plan = planOf(card, person, card.sides === "both" ? "both" : "left"), frames = framesOf(card, plan, poses), end = (i: number) => frames.findLast((f) => f.index === i)!;

  limits(plan, frames, say);
  touching(plan, frames, say);
  through(plan, frames, say);
  balance(plan, frames, say);
  sides(card, person, frames, say);
  seam(card, plan, end, say);
  speed(frames, say);
  weights(card, plan, frames, say);
  // Furniture has its own height, so there the degrees follow the body. On a floor they must be what the card says.
  plan.stands.forEach((s, index) => { if (s.pins.some((p) => p.on !== "floor")) return; const d = end(index).degrees; for (const k of ["knee_bend", "hip_bend", "elbow_bend"] as const) for (const x of ["l", "r"] as const) { const off = d[`${k}_${x}`] - s.degrees[`${k}_${x}`]; if (Math.abs(off) > ROOM.asked) say(9, end(index), k, `The card says ${k}_${x} ${Math.round(s.degrees[`${k}_${x}`])}, but reaching the floor makes it ${Math.round(d[`${k}_${x}`])}`, off); } });
  for (const line of linesOf(card)) { const index = card.moments.findIndex((m) => m.id === line.moment); if (index < 0) continue; const f = end(index), wrong = untrue(line, f.degrees, f.bones, card.moments[index].contacts); if (wrong) say(9, f, line.line, wrong.what, wrong.by); }
  for (const q of EIGHT) {
    const a = card.asks.find((x) => x.id === q), start = { index: 0, through: 0 };
    if (!a || !a.say.trim()) say(11, start, q, `No answer to ${q}`, 1);
    else if (!a.show || !check(a.show, card).ok) say(11, start, q, `Nothing to show for ${q}`, 1);
  }
  return [...found.values()].sort((a, b) => a.check - b.check);
}
type Say = (check: number, f: Pick<Frame, "index" | "through">, kind: string, what: string, by: number) => void;

/** 1. Nothing past its limit, in the card or once the feet are down. And the card's own numbers are close to what the body does. */
function limits(plan: Plan, frames: Frame[], say: Say) {
  plan.stands.forEach((s, index) => { for (const p of pastLimits(s.degrees)) say(1, { index, through: 1 }, p.key, `${p.key} is asked for ${p.is} degrees and stops at ${p.limit}`, p.is - p.limit); });
  for (const f of frames) {
    for (const p of pastLimits(f.degrees)) {
      // An arm that hangs or points straight up has no clear direction to go round or turn from.
      const s = p.key.slice(-1) as "l" | "r";
      if (/^arm_(round|turn)/.test(p.key) && Math.sin(f.degrees[`arm_up_${s}`] * RAD) < 0.35) continue;
      if (Math.abs(p.is - p.limit) > ROOM.limit) say(1, f, p.key, `${p.key} has to go to ${Math.round(p.is)} degrees and stops at ${p.limit}`, p.is - p.limit);
    }
    for (const x of SIDES) { const s = tag(x);
      if (f.degrees[`foot_side_${s}`] > FOOT_SIDE) say(1, f, `foot_${s}`, `The ${x} foot tips ${Math.round(f.degrees[`foot_side_${s}`])} degrees sideways to lie flat`, f.degrees[`foot_side_${s}`] - FOOT_SIDE);
      if (Math.abs(f.degrees[`hand_side_${s}`]) > HAND_SIDE) say(1, f, `hand_${s}`, `The ${x} hand tips ${Math.round(Math.abs(f.degrees[`hand_side_${s}`]))} degrees sideways to lie flat`, Math.abs(f.degrees[`hand_side_${s}`]) - HAND_SIDE);
    }
  }
}

/** 2 and 3. Pinned parts stay, and touch. Nothing sinks into the floor or the wall. */
function touching(plan: Plan, frames: Frame[], say: Say) {
  const where = new Map<string, Vec>();
  let last = new Set(plan.stands.at(-1)!.pins.map((p) => p.key));
  for (const f of frames) {
    const pins = plan.stands[f.index].pins, before = plan.stands[(f.index + plan.stands.length - 1) % plan.stands.length].pins, settled = f.through === 1;
    for (const p of pins) {
      const steady = before.some((b) => b.key === p.key && b.held!.every((h, i) => Math.abs(h - p.held![i]) < 1e-6));
      if (!steady && !settled) continue;
      // Only along the surface, and both hips as one: flesh may roll, press and spread where it sits.
      const s = plan.surfaces[p.on]!, seat = p.part === "hip" ? pins.filter((q) => q.part === "hip") : [p], mid = scale(seat.map((q) => middleOf(q, plan.rest, f.moves)).reduce(add), 1 / seat.length), now = sub(mid, scale(s.out, dot(mid, s.out))), was = where.get(p.key);
      if (was && last.has(p.key) && far(now, was) > ROOM.slide) say(2, f, p.key, `${name(p)} slides ${Math.round(far(now, was) * 100)} cm`, far(now, was));
      if (!was || !last.has(p.key)) where.set(p.key, now);
      const gap = gapOf(plan, p, f);
      if (Math.abs(gap) > ROOM.slide) say(2, f, `${p.key} gap`, `${name(p)} is ${Math.round(Math.abs(gap) * 100)} cm ${gap > 0 ? "off" : "into"} the ${p.on}`, gap);
    }
    // A seat is only under someone who sits on it just before or just after.
    const after = plan.stands[(f.index + 1) % plan.stands.length].pins;
    for (const p of new Map([...pins, ...before, ...after].filter((p) => p.part === "hip" && (p.on === "chair" || p.on === "bench")).map((p) => [p.key, p])).values()) {
      const deep = -gapOf(plan, p, f);
      if (deep > ROOM.seat) say(3, f, `${p.key} seat`, `${name(p)} goes ${Math.round(deep * 100)} cm into the ${p.on}`, deep);
    }
    if (settled) last = new Set(pins.map((p) => p.key));
    f.skin.forEach((p, i) => { if (p[1] < -ROOM.floor) say(3, f, "floor", `${part(plan, i)} goes ${Math.round(-p[1] * 1000)} mm into the floor`, p[1]); });
    const wall = plan.surfaces.wall;
    if (wall) f.skin.forEach((p, i) => { const d = dot(p, wall.out) - wall.at; if (d < -ROOM.slide) say(3, f, "wall", `${part(plan, i)} goes ${Math.round(-d * 1000)} mm into the wall`, d); });
  }
}
/** How far a part is from its surface. Below 0 it is inside. */
const gapOf = (plan: Plan, p: Pin, f: Frame) => { const s = plan.surfaces[p.on]!; return Math.min(...underOf(p, plan.rest).map((i) => dot(f.skin[i], s.out) - s.at)); };
const name = (p: Pin) => (p.side ? `The ${p.side} ${p.part}` : `The ${p.part}`);
function part(plan: Plan, mark: number) { const m = plan.rest.marks[mark]; return m.part === "skin" ? `The skin by ${SKIN_BONES[m.on[0]]}` : `The ${m.part.replace(/_l$/, " (left)").replace(/_r$/, " (right)")}`; }

/** 4. Hands, forearms, shins and feet stay out of the trunk, the head and each other. Pressed flesh is forgiven. */
function through(plan: Plan, frames: Frame[], say: Say) {
  const v = volumeOf(plan.rest), rod = (n: string) => v.rods.find((r) => r.name === n)!;
  for (const f of frames) for (const side of SIDES) {
    const s = tag(side), o = s === "l" ? "r" : "l", on = (n: string, t: number) => mix(f.bones[rod(`${n}_${s}`).from].at, f.bones[rod(`${n}_${s}`).to].at, t);
    const probe = (n: string, label: string, against: [string, (p: Vec) => number][]) => {
      const r = rod(`${n}_${s}`).radius;
      for (const [other, depth] of against) { const d = Math.max(...[0.35, 0.6, 0.85, 1].map((t) => depth(on(n, t)))) + r; if (d > ROOM.inside + r * 0.5) say(4, f, `${n} ${other}`, `The ${side} ${label} goes ${Math.round(d * 100)} cm into the ${other}`, d); }
    };
    const trunk = (p: Vec) => inTrunk(v, f.bones, p), head = (p: Vec) => inHead(v, f.bones, p), into = (n: string) => (p: Vec) => inRod(rod(n), f.bones, p);
    probe("lowerarm", "forearm", [["trunk", trunk], ["head", head], ["leg", (p) => Math.max(into("thigh_l")(p), into("thigh_r")(p))], ["other forearm", into(`lowerarm_${o}`)]]);
    probe("hand", "hand", [["trunk", trunk], ["head", head], ["leg", (p) => Math.max(...["thigh_l", "thigh_r", "calf_l", "calf_r"].map((n) => into(n)(p)))]]);
    probe("calf", "shin", [["trunk", trunk], ["other shin", into(`calf_${o}`)], ["other thigh", into(`thigh_${o}`)]]);
    probe("foot", "foot", [["trunk", trunk], ["other shin", into(`calf_${o}`)]]);
  }
}

/** 5. The weight stays over what holds it. A wall can hold it anywhere, and in the air nothing does. */
function balance(plan: Plan, frames: Frame[], say: Say) {
  for (const f of frames) {
    const now = plan.stands[f.index].pins, before = plan.stands[(f.index + plan.stands.length - 1) % plan.stands.length].pins, pins = [...now, ...before].filter((p) => gapOf(plan, p, f) < ROOM.near);
    if (!now.length || pins.some((p) => p.on === "wall")) continue;
    const under = pins.flatMap((p) => underOf(p, plan.rest));
    if (!under.length) continue;
    const c = weightCentre(plan.rest, f.moves), out = outside(under.map((i) => [f.skin[i][0], f.skin[i][2]]), [c[0], c[2]]);
    // While a foot or hand is on its way, someone may already lean toward it.
    const stepping = f.through > 0 && f.through < 1 && (now.some((p) => !before.some((q) => q.key === p.key)) || before.some((p) => !now.some((q) => q.key === p.key)));
    if (out > (stepping ? ROOM.step : ROOM.balance)) say(5, f, "weight", `The weight is ${Math.round(out * 100)} cm outside what holds it, ${way(c, under.map((i) => f.skin[i]))}`, out);
  }
}

/** Which way someone would tip, as they see it. */
function way(c: Vec, points: Vec[]) {
  const mid = scale(points.reduce(add), 1 / points.length), x = c[0] - mid[0], z = c[2] - mid[2];
  return Math.abs(x) > Math.abs(z) ? (x > 0 ? "to the left" : "to the right") : z > 0 ? "forwards" : "backwards";
}

/** 6. Both sides alike when the card says both. Otherwise the right side is the left in a mirror, and the two sides do differ. */
function sides(card: Card, person: Person, frames: Frame[], say: Say) {
  const flip = (p: Vec): Vec => [-p[0], p[1], p[2]], twin = (b: string) => b.replace(/_([lr])$/, (_, s) => (s === "l" ? "_r" : "_l"));
  const uneven = (f: Frame, other: Skeleton) => BONES.slice(1).reduce((worst, b) => { const d = far(f.bones[b].at, flip(other[twin(b)].at)); return d > worst.by ? { bone: b, by: d } : worst; }, { bone: "", by: 0 });
  if (card.sides === "both") { for (const f of frames) { const w = uneven(f, f.bones); if (w.by > ROOM.sides) say(6, f, "both", `The two sides differ by ${Math.round(w.by * 100)} cm at ${w.bone}`, w.by); } return; }
  const right = planOf(card, person, "right");
  for (const f of frames.filter((_, i) => i % 5 === 0)) { const w = uneven(f, onTheWay(right, f.index, f.through)); if (w.by > ROOM.sides) say(6, f, "mirror", `The right side is not the left in a mirror: ${Math.round(w.by * 100)} cm at ${w.bone}`, w.by); }
  if (Math.max(...frames.map((f) => uneven(f, f.bones).by)) < 0.03) say(6, frames[0], "same", `The card says ${card.sides.replaceAll("_", " ")}, but both sides do the same`, 1);
}

/** 7. The last pose of a rep is where the next one starts, and hands and feet are back in the same spots. */
function seam(card: Card, plan: Plan, end: (i: number) => Frame, say: Say) {
  const last = card.moments.length - 1, a = end(last);
  if (repStart(card) === 1) { const b = end(0), worst = Math.max(...BONES.map((n) => far(a.bones[n].at, b.bones[n].at))); if (worst > ROOM.seam) say(7, a, "pose", `The end of the rep is ${Math.round(worst * 100)} cm from where the next one starts`, worst); }
  for (const p of plan.stands[last].pins) { const q = plan.stands[0].pins.find((x) => x.key === p.key); if (q) { const d = Math.max(...p.held!.map((h, i) => Math.abs(h - q.held![i]))); if (d > ROOM.seam) say(7, a, p.key, `${name(p)} ends ${Math.round(d * 100)} cm from where it began`, d); } }
}

/** 8. No joint jumps. */
function speed(frames: Frame[], say: Say) {
  const local = (b: Skeleton, n: string) => (PARENT[n] && PARENT[n] !== "Root" ? times(undo(b[PARENT[n]!].turn), b[n].turn) : b[n].turn);
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1], b = frames[i];
    if (a.index !== b.index) continue;
    for (const n of BONES) { const most = FASTEST.find(([is]) => is.test(n))?.[1]; if (!most) continue; const v = apart(local(a.bones, n), local(b.bones, n)) / b.seconds; if (v > most) say(8, b, n, `${n} turns at ${Math.round(v)} degrees a second. ${most} is the most`, v); }
  }
}

/** A plain dumbbell: a bar across the hand and a ball at each end. */
const BELL = { reach: 0.085, radius: 0.05 };
export function bellAt(plan: Plan, b: Skeleton, s: "l" | "r"): [Vec, Vec] {
  const k = hand(s === "l" ? "left" : "right"), h = b[`hand_${s}`], down = far(plan.rest.joints[`middle_01_${s}`], plan.rest.joints[`hand_${s}`]) * BAR.down;
  return [1, -1].map((way) => add(h.at, turned(h.turn, [-k * BAR.deep, -down, way * BELL.reach]))) as [Vec, Vec];
}
/** 10. Weights stay in the hand, off the body and off the floor. */
function weights(card: Card, plan: Plan, frames: Frame[], say: Say) {
  if (!card.load && !card.kit.some((k) => k.startsWith("dumbbell"))) return;
  const held = card.sides === "one_then_other" && !card.kit.includes("dumbbells") ? (["l"] as const) : (["l", "r"] as const), v = volumeOf(plan.rest);
  plan.stands.forEach((s, index) => { if (s.hand !== "grip") say(10, { index, through: 1 }, "drop", `Nothing holds the weight: the hand is ${s.hand}`, 1); });
  for (const f of frames) for (const s of held) for (const end of bellAt(plan, f.bones, s)) {
    const depths: [string, number][] = [["trunk", inTrunk(v, f.bones, end)], ["head", inHead(v, f.bones, end)], ...v.rods.filter((r) => /^(thigh|calf)/.test(r.name)).map((r): [string, number] => ["leg", inRod(r, f.bones, end)])];
    for (const [what, d] of depths) if (d + BELL.radius > ROOM.weight) say(10, f, `${s} ${what}`, `The weight goes ${Math.round((d + BELL.radius) * 100)} cm into the ${what}`, d + BELL.radius);
    if (end[1] < BELL.radius - ROOM.weight) say(10, f, `${s} floor`, "The weight goes into the floor", BELL.radius - end[1]);
  }
}
