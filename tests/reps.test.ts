import { readFileSync } from "node:fs";
import { readCard, type Card, type Side } from "../packages/cards/src/index.ts";
import { describe, expect, it } from "vitest";
import plans from "../content/sight/plan.json" with { type: "json" };
import own from "../tools/sight/own.json" with { type: "json" };
import { alike, partly, sagged } from "../tools/sight/plan.ts";
import { bodyAt, pictureOf } from "../tools/sight/rig.ts";
import { Reps, type Fact, type Picture, type Plan } from "../packages/sight/src/index.ts";

// Our own drawn body does the card's movement, and its joints are looked at from where the camera stands. No finder and no picture: what a finder makes of a film is tried by `pnpm sight:try`.
const PLANS = plans as unknown as Record<string, Plan>, ALL = Object.keys(PLANS);
const read = new Map<string, Card>(), cardOf = (id: string): Card => { if (!read.has(id)) read.set(id, readCard(readFileSync(new URL(`../content/moves/${id}.yaml`, import.meta.url), "utf8"), id)); return read.get(id)!; };
/** Working out a pose takes longer than counting it, and the same one is looked at from many sides. */
const held = new WeakMap<Card, Map<string, ReturnType<typeof bodyAt>>>(), poseOf = (card: Card, moment: string, side: Side | "both", through: number) => {
  if (!held.has(card)) held.set(card, new Map()); const all = held.get(card)!, key = `${moment} ${side} ${through}`; if (!all.has(key)) all.set(key, bodyAt(card, moment, side, through)); return all.get(key)!;
};
type Pose = Record<string, number>;
/** The same movement, stopping at a part of the way. */
function less(card: Card, way: number): Card {
  const c = structuredClone(card), base = c.moments[0].pose as Pose;
  for (const m of c.moments.slice(1)) { const pose = m.pose as Pose; for (const k of new Set([...Object.keys(pose), ...Object.keys(base)])) { const of = (p: Pose) => p[k] ?? p[k.replace(/_[lr]$/, "")] ?? 0; pose[k] = of(base) + (of(pose) - of(base)) * way; } }
  return c;
}
/** The mistake the card describes, held wherever the body is held as at that moment. */
function wrongly(card: Card, id: string): Card { const c = structuredClone(card), bad = c.mistakes.find((m) => m.id === id)!, at = JSON.stringify(c.moments.find((m) => m.id === bad.moment)!.pose); for (const m of c.moments) if (JSON.stringify(m.pose) === at) Object.assign(m.pose, partly(m.pose, bad.pose!, (own as Record<string, { part?: number }>)[card.id].part ? 0.7 : 1)); return c; }

interface Film { reps?: number; round?: number; quick?: number; change?: (p: Picture, seconds: number) => Picture | null; plan?: Plan }
function watch(card: Card, { reps = 4, round, quick = 1, change = (p) => p, plan = PLANS[card.id] }: Film = {}) {
  const counter = new Reps(plan), facts: Fact[] = [], from = round ?? (plan.view === "side" ? 90 : 0); let at = 0, last = counter.fact;
  const look = (moment: string, side: Side | "both", through: number) => { const p = change(pictureOf(poseOf(card, moment, side, through), at, { round: from }), at / 1000); at += 1000 / 15; if (!p) return; const f = counter.look(p); if (f !== last) facts.push((last = f)); };
  const sides: (Side | "both")[] = card.sides === "both" ? ["both"] : ["left", "right"], first = card.moments[0].id;
  // Taking turns, or all of one side and then the other foot in front.
  const sideOf = (n: number) => (card.sides === "one_then_other" ? sides[n < reps / 2 ? 0 : 1] : sides[n % sides.length]);
  for (let n = 0; n < reps; n++) {
    const side = sideOf(n); if (!n || (card.sides === "one_then_other" && side !== sideOf(n - 1))) for (let i = 0; i < 24; i++) look(first, side, 1);
    for (const m of card.moments.slice(1)) { const steps = Math.max(2, Math.round((m.seconds * 15) / quick)); for (let i = 1; i <= steps; i++) look(m.id, side, i / steps); }
    for (let i = 0; i < 8; i++) look(card.moments.at(-1)!.id, side, 1);
  }
  return { reps: counter.fact.reps, ready: counter.fact.ready, cues: facts.filter((f, i) => f.cue && f.reps !== facts[i - 1]?.reps).map((f) => `${f.reps} ${f.cue}`), blind: [...new Set(facts.filter((f) => f.sees !== true).map((f) => f.sees))], facts };
}

describe("counting a movement from what its card says", () => {
  it.each(ALL)("counts every whole %s, says nothing about a good one, and works from both sides", (id) => {
    const card = cardOf(id), turns = PLANS[id].view === "side" ? [90, -90, 72, -72] : [0, 15, -15];
    for (const round of turns) expect(watch(card, { round }), `from ${round}`).toMatchObject({ reps: 4, cues: [], ready: true });
    expect(watch(card, { quick: 1.7, reps: 6 })).toMatchObject({ reps: 6 });
  });
  it.each(ALL)("doesn't count half a %s", (id) => { for (const way of [0.25, 0.4]) expect(watch(less(cardOf(id), way)).reps, `${way} of the way`).toBe(0); });
  it.each(ALL)("counts nothing while it is seen from the wrong side, and says so: %s", (id) => {
    // Somebody who lies with the head towards the camera is as small as somebody far away.
    const side = PLANS[id].view === "side", got = watch(cardOf(id), { round: side ? 0 : 90 }); expect(got.reps).toBe(0); expect(got.blind).toContain(id.endsWith("push_up") && id !== "wall_push_up" ? "too_far" : side ? "not_side" : "not_front");
  });
  it.each(ALL)("doesn't take any other movement for a %s, but for those that look the same", (id) => {
    for (const other of [...ALL, "squat", "calf_raise", "front_raise", "arm_circles", "one_arm_row"]) if (!alike(other, id) && other !== id) for (const round of PLANS[id].view === "side" ? [90, -90] : [0]) expect(watch(cardOf(other), { plan: PLANS[id], round }).reps, `${other} from ${round}`).toBe(0);
  });
  it.each(ALL.filter((id) => PLANS[id].fault && "key" in PLANS[id].fault!))("puts one thing right in a %s once it is seen twice, and still counts", (id) => {
    const card = cardOf(id), fault = PLANS[id].fault!.id, got = watch("all" in PLANS[id].fault! ? sagged(card, fault) : wrongly(card, fault), { reps: 5 }); expect(got.reps).toBe(5); expect(got.cues[0]).toBe(`2 ${fault}`); expect(got.cues.length).toBeLessThanOrEqual(2);
  });
  it("tells someone who drops onto the chair, not someone who sits down slowly", () => {
    const card = cardOf("sit_to_stand"), c = structuredClone(card); for (const m of c.moments) if (m.id === "sit_down") m.seconds = 0.2; expect(watch(c).cues[0]).toBe("2 dropping_down"); expect(watch(card).cues).toEqual([]);
  });
});

describe("what doesn't make a whole one", () => {
  it("a split squat isn't begun by somebody who stands with their feet together", () => { expect(watch(cardOf("squat"), { plan: PLANS.split_squat })).toMatchObject({ reps: 0, ready: false }); });
  it("a jumping jack needs its legs and its arms", () => {
    const card = cardOf("jumping_jack"), only = (part: RegExp) => { const c = structuredClone(card), base = c.moments[0].pose as Pose; for (const m of c.moments.slice(1)) for (const k of Object.keys(m.pose)) if (!part.test(k)) (m.pose as Pose)[k] = base[k] ?? 0; return c; };
    expect(watch(only(/arm|elbow/)).reps).toBe(0); expect(watch(only(/hip|knee|ankle|root/)).reps).toBe(0);
  });
  it("somebody who starts in the middle is waited for, until they stand as the card begins", () => {
    const card = cardOf("biceps_curl"), bent = structuredClone(card); bent.moments = bent.moments.map((m) => ({ ...m, pose: { ...m.pose, elbow_bend: 70 } })); expect(watch(bent)).toMatchObject({ reps: 0, ready: false });
  });
});

describe("what the finder makes of a picture", () => {
  const LEGS = [[23, 24], [25, 26], [27, 28], [31, 32]] as const, swapped = (p: Picture): Picture => { const points = [...p.points]; for (const [l, r] of LEGS) [points[l], points[r]] = [{ ...points[l], x: points[r].x, y: points[r].y }, { ...points[r], x: points[l].x, y: points[l].y }]; return { ...p, points }; };
  it.each(["split_squat", "reverse_lunge", "dumbbell_reverse_lunge"])("takes one leg for the other again and again once they part in a %s, and every one is still counted", (id) => {
    let n = 0; expect(watch(cardOf(id), { change: (p) => ([1, 2, 5, 6, 7].includes(n++ % 9) && Math.abs(p.points[25].x - p.points[26].x) > 0.03 ? swapped(p) : p) })).toMatchObject({ reps: 4, cues: [] });
  });
  it("shows a face that looks at the floor, with the nose a little behind the ear, and it is still somebody on their hands", () => {
    const down = (p: Picture): Picture => { const points = [...p.points], ear = points[7], ahead = Math.sign(points[0].x - points[23].x); points[0] = { ...points[0], x: ear.x - ahead * 0.01, y: ear.y + 0.05 }; return { ...p, points }; };
    for (const round of [90, -90]) expect(watch(cardOf("push_up"), { round, change: down }), `from ${round}`).toMatchObject({ reps: 4, cues: [] });
  });
  it("shows an arm that points at the camera: a little short is counted and never put right, very short is not counted", () => {
    const short = (by: number) => (p: Picture): Picture => { const points = [...p.points]; for (const [shoulder, ...rest] of [[11, 13, 15], [12, 14, 16]]) for (const i of rest) points[i] = { ...points[i], x: points[shoulder].x + (points[i].x - points[shoulder].x) * by, y: points[shoulder].y + (points[i].y - points[shoulder].y) * by }; return { ...p, points }; }, bad = wrongly(cardOf("biceps_curl"), "elbows_forward");
    expect(watch(bad).cues).not.toEqual([]); expect(watch(bad, { change: short(0.7) })).toMatchObject({ reps: 4, cues: [] }); expect(watch(bad, { change: short(0.45) }).reps).toBe(0);
  });
});

describe("lifting one leg and then the other", () => {
  const card = cardOf("high_knees"), plan = PLANS.high_knees, HID = [26, 28] as const, NEAR = [25, 27] as const;
  /** The knee of one leg jumps up for a fifth of a second, as the finder shows it: from their left, the leg on the right is hidden behind the other. */
  const jumps = (leg: readonly [number, number], when: (t: number) => boolean) => (p: Picture, t: number): Picture => { if (!when(t)) return p; const points = [...p.points], hip = points[leg[0] - 2], ahead = Math.sign(points[0].x - points[7].x) || 1, long = points[leg[1]].y - hip.y; points[leg[0]] = { ...points[leg[0]], x: hip.x + (ahead * long) / 2, y: hip.y }; points[leg[1]] = { ...points[leg[1]], x: hip.x + (ahead * long) / 2, y: hip.y + long / 2 }; return { ...p, points }; };
  const still = structuredClone(card); for (const m of still.moments) { m.pose = still.moments[0].pose; m.seconds = 1; }
  const often = (t: number) => t > 2 && t % 1.5 < 0.27;
  it("the hidden leg that seems to jump while they only stand there is none, and the nearer one is", () => {
    expect(watch(still, { plan, reps: 6, change: jumps(HID, often) })).toMatchObject({ reps: 0, ready: true }); expect(watch(still, { plan, reps: 6, change: jumps(NEAR, often) }).reps).toBeGreaterThan(4);
  });
  it("whichever leg goes first, all of them are counted", () => { for (const round of [90, -90]) for (const reps of [5, 6]) expect(watch(card, { round, reps }).reps, `${reps} from ${round}`).toBe(reps); });
});

describe("two that look nearly the same", () => {
  it("a squat with the back held upright is no lunge", () => {
    // As the finder shows it: it comes as far down as a lunge does, and leans a little less than a squat on the card.
    const c = structuredClone(cardOf("goblet_squat")); for (const m of c.moments.slice(1)) if ((m.pose as Pose).root_pitch) (m.pose as Pose).root_pitch -= 6;
    for (const id of ["reverse_lunge", "dumbbell_reverse_lunge"]) for (const one of [cardOf("goblet_squat"), c]) expect(watch(one, { plan: PLANS[id] }).reps, id).toBe(0);
  });
  it("a jumping jack that stops half way is no side raise", () => { for (const way of [0.45, 0.5, 0.55, 0.6]) expect(watch(less(cardOf("jumping_jack"), way), { plan: PLANS.side_raise }).reps, `${way} of the way`).toBe(0); });
});

describe("people aren't the card", () => {
  /** The phone leans to one side by this much. */
  const crooked = (by: number) => (p: Picture): Picture => { const a = (by * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a), { width: w, height: h } = p; return { ...p, points: p.points.map((q) => { const x = (q.x - 0.5) * w, y = (q.y - 0.5) * h; return { ...q, x: 0.5 + (x * cos - y * sin) / w, y: 0.5 + (x * sin + y * cos) / h }; }) }; };
  const each = (card: Card, change: (pose: Pose) => void): Card => { const c = structuredClone(card); for (const m of c.moments) change(m.pose as Pose); return c; };
  it("a phone that leans by ten degrees makes no good lunge a wrong one, and the wrong one is still seen", () => {
    for (const id of ["reverse_lunge", "dumbbell_reverse_lunge"]) for (const by of [-10, 10]) { expect(watch(cardOf(id), { change: crooked(by) }), `${id} ${by}`).toMatchObject({ reps: 4, cues: [] }); expect(watch(wrongly(cardOf(id), "chest_falls"), { change: crooked(by) }).cues, `${id} ${by}`).not.toEqual([]); }
  });
  it("a row with the back held still a little higher is a good one", () => { expect(watch(each(cardOf("bent_over_row"), (p) => { p.root_pitch -= 17; p.hip_bend -= 17; if (p.arm_up > 30) p.arm_up -= 17; }))).toMatchObject({ reps: 4, cues: [] }); });
  it("a sumo squat with the feet a little wider is a good one, and knees that fall in there are still seen", () => {
    const wide = each(cardOf("sumo_squat"), (p) => { p.hip_out += 8; }); expect(watch(less(wide, 0.8))).toMatchObject({ reps: 4, cues: [] });
    const bad = each(cardOf("sumo_squat"), (p) => { p.hip_out += 4; }), low = Math.max(...bad.moments.map((m) => (m.pose as Pose).knee_bend ?? 0)); for (const m of bad.moments) if ((m.pose as Pose).knee_bend === low) Object.assign(m.pose, { hip_out: 14 + 4, hip_turn: 0 }); expect(watch(bad)).toMatchObject({ reps: 4 }); expect(watch(bad).cues[0]).toBe("2 knees_cave");
  });
  it("a jumping jack with the arms kept low on purpose is no mistake", () => { const { fault } = PLANS.jumping_jack; expect(fault).toMatchObject({ id: "arms_half", meant: 60 }); });
  it.each(["biceps_curl", "shoulder_press", "side_raise", "hip_hinge", "romanian_deadlift", "bent_over_row", "wall_push_up", "push_up"])("a %s that never comes all the way back is still counted one by one", (id) => {
    // There and back on the way to the far end, and from the first one on they turn round again a third of the way in.
    const card = cardOf(id), counter = new Reps(PLANS[id]), round = PLANS[id].view === "side" ? 90 : 0; let at = 0; const look = (through: number) => { counter.look(pictureOf(poseOf(card, card.moments[1].id, "both", through), at, { round })); at += 1000 / 15; };
    for (let i = 0; i < 24; i++) look(0); for (let n = 0; n < 6; n++) { const from = n ? 0.34 : 0, to = n < 5 ? 0.34 : 0; for (let i = 1; i <= 18; i++) look(from + (1 - from) * (i / 18)); for (let i = 1; i <= 18; i++) look(1 - (1 - to) * (i / 18)); } for (let i = 0; i < 8; i++) look(0);
    expect(counter.fact.reps).toBe(6);
  });
  it("whoever goes only part of the way is told twice that it isn't counted, and not after a whole one", () => {
    const card = cardOf("biceps_curl"), got = watch(less(card, 0.6), { reps: 3 }); expect(got.reps).toBe(0); expect(got.facts.some((f) => f.half)).toBe(true); expect(watch(card).facts.some((f) => f.half)).toBe(false); expect(watch(less(card, 0.6), { reps: 1 }).facts.some((f) => f.half)).toBe(false);
    // and another movement isn't half of this one
    for (const [id, other, way] of [["wall_push_up", "squat", 0.6], ["hip_hinge", "high_knees", 0.6], ["shoulder_press", "hammer_curl", 1]] as const) expect(watch(less(cardOf(other), way), { plan: PLANS[id], reps: 3 }).facts.some((f) => f.half), `${other} for ${id}`).toBe(false);
  });
  it("hands that leave the picture are named, when the rest of them is in it", () => {
    const high = (p: Picture): Picture => ({ ...p, points: p.points.map((q, i) => (i === 15 || i === 16 ? { ...q, y: -0.05 } : q)) }); expect(watch(cardOf("shoulder_press"), { change: (p, t) => (t > 3 ? high(p) : p) }).blind).toEqual(["hands"]);
  });
});

describe("when the camera loses sight of them", () => {
  const card = cardOf("biceps_curl"), nobody = (p: Picture): Picture => ({ ...p, points: [], people: 0 });
  it.each(ALL)("counts a %s on a slow phone too, which finds fewer pictures, and still nothing that isn't one", (id) => {
    // The quick ones need a fourth of a second for each picture at most, the others a third.
    const card = cardOf(id), least = PLANS[id].least ? 3 : 4, few = (n: number) => { let i = 0; return (p: Picture) => (i++ % n ? null : p); };
    expect(watch(card, { change: few(least) })).toMatchObject({ reps: 4, ready: true }); expect(watch(less(card, 0.4), { change: few(least) }).reps).toBe(0);
  });
  it("a blink changes nothing, and a second one costs that one", () => {
    expect(watch(card, { change: (p, t) => (t > 3 && t < 3.2 ? null : p) }).reps).toBe(4); expect(watch(card, { change: (p, t) => (t > 3 && t < 4.6 ? nobody(p) : p) }).reps).toBeLessThan(4);
  });
  it("after three seconds it measures how they stand again, and keeps the count", () => {
    const got = watch(card, { reps: 9, change: (p, t) => (t > 9 && t < 13 ? nobody(p) : p) }); expect(got.facts.some((f) => f.reps > 0 && !f.ready)).toBe(true); expect(got.blind).toContain("no_one"); expect(got.reps).toBeGreaterThan(3); expect(got.reps).toBeLessThan(9);
  });
  it("somebody else's body for a moment costs nothing, once they are found again where they stood", () => {
    // The points sit on somebody larger who walks by behind them.
    const other = (p: Picture): Picture => ({ ...p, points: p.points.map((q) => ({ ...q, x: 0.72 + (q.x - 0.5) * 0.7, y: 0.45 + (q.y - 0.5) * 0.7 })) }), got = watch(card, { reps: 9, quick: 1.6, change: (p, t) => (t > 9.5 && t < 10.5 ? other(p) : p) }); expect(got.reps).toBe(9); expect(got.facts.some((f) => f.anew)).toBe(false);
  });
  it("a second person in the picture stops it", () => { const got = watch(card, { change: (p, t) => (t > 1 ? { ...p, people: 2 } : p) }); expect(got.reps).toBe(0); expect(got.blind).toEqual(["several"]); });
});
