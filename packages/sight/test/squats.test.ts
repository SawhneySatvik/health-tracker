import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bendOf, buildOf, CARD, leanOf, nearSide, sameBuild, see, Squats, turnedOf, type Allowed, type Fact, type Picture } from "../src/index.ts";
import { ANOTHER, CHILD, dice, GROWN, person, squatting, type Pose, type Rep } from "./person.ts";

const PLAN = 115;
interface Film extends Allowed { fps?: number; shake?: number; pose?: Partial<Pose>; change?: (p: Picture, t: number) => Picture | null; stands?: number }
/** Films someone squatting and shows it to the counter. Gives back every fact it told, in order. */
function watch(reps: Rep[], { fps = 15, shake = 0, pose = {}, change = (p) => p, stands, ...allowed }: Film = {}) {
  const who = squatting(reps, { stands }), roll = dice(7), counter = new Squats(allowed), told: Fact[] = [];
  for (let n = 0; n <= who.seconds * fps; n++) {
    const t = n / fps, p = change(person(t * 1000, { ...who.at(t), ...pose }, { shake, roll }), t);
    if (!p) continue;
    const before = counter.fact, fact = counter.look(p); if (fact !== before) told.push(fact);
  }
  return { fact: counter.fact, told, cues: told.filter((f, i) => f.cue && f.cue !== told[i - 1]?.cue || f.cue && f.reps !== told[i - 1]?.reps).map((f) => `${f.reps} ${f.cue}`), saw: [...new Set(told.map((f) => f.sees))] };
}
const times = (n: number, r: Rep = {}) => Array.from({ length: n }, () => r);
const NO_ONE = (p: Picture): Picture => ({ ...p, points: [], world: [] });

describe("the angles", () => {
  const p = person(0, { bend: 90, lean: 40 });
  it("come out of the flat points as they went in, facing either way", () => {
    for (const faces of ["left", "right"] as const) { const q = person(0, { bend: 90, lean: 40, faces }); expect(nearSide(q)).toBe(faces); expect(bendOf(q, faces)).toBeCloseTo(90, 0); expect(leanOf(q, faces)).toBeCloseTo(40, 0); }
  });
  it("need the picture's own width and height", () => expect(Math.abs(bendOf({ ...p, width: 640, height: 640 }, "right") - 90)).toBeGreaterThan(5));
  it("know side-on from facing us", () => { expect(turnedOf(p)).toBeLessThan(5); expect(turnedOf(person(0, { bend: 0, lean: 0, turned: 90 }))).toBeGreaterThan(80); });
  it("are held against the squat card's own ranges", () => {
    const card = readFileSync(new URL("../../../content/moves/squat.yaml", import.meta.url), "utf8"), range = /id: bottom[\s\S]*?range: \{([^}]*)\}/.exec(card)![1];
    for (const [k, v] of Object.entries(CARD)) expect(range).toContain(`${k}: [${v.join(", ")}]`);
  });
});

describe("counting", () => {
  it.each([[1.3, "fast"], [3, "at an ordinary pace"], [7, "slowly"]])("counts ten squats of %s seconds, %s", (seconds) => {
    expect(watch(times(10, { seconds })).fact).toEqual({ reps: 10, depth: "low", sees: true, ready: true });
  });
  it.each([3, 4, 8, 15, 30, 60])("counts the same at %s pictures a second", (fps) => expect(watch(times(10), { fps }).fact.reps).toBe(10));
  it("counts ten with shaky points", () => expect(watch(times(10), { shake: 9 }).fact.reps).toBe(10));
  it("counts someone facing left, someone small in the picture, and someone standing a little crooked", () => {
    for (const pose of [{ faces: "left" }, { tall: 0.4 }, { turned: 25 }] as Partial<Pose>[]) expect(watch(times(10), { pose }).fact.reps).toBe(10);
  });
  it("counts from how this person stands: someone who never quite straightens their knees too", () => {
    const who = squatting(times(5), { straight: 28 }), c = new Squats();
    for (let t = 0; t < who.seconds; t += 1 / 15) c.look(person(t * 1000, who.at(t)));
    expect(c.fact.reps).toBe(5);
  });
  it("doesn't count half movements, and counts the whole ones between them", () => {
    expect(watch(times(6, { to: 42, lean: 20 })).fact.reps).toBe(0);
    expect(watch([{}, { to: 42 }, {}, { to: 42 }, {}]).fact.reps).toBe(3);
  });
  it("doesn't count someone shaking where they stand", () => expect(watch([], { stands: 30, shake: 22 }).fact.reps).toBe(0));
  it("doesn't count a wild picture now and then", () => {
    let n = 0; expect(watch([], { stands: 20, change: (p, t) => (n++ % 9 === 0 ? person(t * 1000, { bend: 100, lean: 40 }) : p) }).fact.reps).toBe(0);
  });
  it("doesn't count something quicker than anyone can squat", () => expect(watch(times(8, { seconds: 0.4 }), { fps: 30 }).fact.reps).toBe(0));
  it("doesn't count sitting down for half a minute, and counts again after they have stood still", () => expect(watch([{ seconds: 30 }, { rest: 2 }, {}, {}]).fact.reps).toBe(3));
  it("doesn't count walking past, or marching on the spot", () => {
    const past = new Squats(), march = new Squats();
    for (let t = 0; t < 12; t += 1 / 15) {
      const step = t < 1.5 ? 0 : Math.max(0, Math.sin(t * 5)) * 70;
      past.look(person(t * 1000, { bend: 5 + step, lean: 5, x: t < 1.5 ? 0.2 : 0.2 + ((t - 1.5) * 0.12) % 0.6 }));
      // The knee comes up and bends, and the hips stay where they were.
      const p = person(t * 1000, { bend: 5, lean: 3 }), q = person(t * 1000, { bend: 5 + step, lean: 3 }), lift = q.points[24].y - p.points[24].y;
      march.look({ ...q, points: q.points.map((o) => ({ ...o, y: o.y - lift })) });
    }
    expect(past.fact.reps).toBe(0); expect(march.fact.reps).toBe(0);
  });
  it("wants them to stand still for a second first", () => {
    const { told } = watch(times(1), { stands: 1.5 });
    expect(told[0]).toEqual({ reps: 0, sees: true, ready: false }); expect(told[1].ready).toBe(true);
    expect(watch(times(3, { rest: 0.2 }), { stands: 0.1 }).fact.reps).toBeLessThan(3);
  });
  it("gives back the same fact while nothing changes", () => expect(watch(times(3)).told).toHaveLength(5));
});

describe("the two corrections", () => {
  const chest = { lean: 72, to: 90 }, high = { to: 62, lean: 25 };
  it("says nothing in good squats, deep or in the middle, also with shaky points", () => {
    for (const to of [85, 95, 110]) for (const lean of [30, 45, 50]) expect(watch(times(10, { to, lean }), { depthAllowed: PLAN, shake: 8 }).cues).toEqual([]);
  });
  it("needs the same fault twice in a row, and then waits two squats", () => {
    expect(watch([chest], { depthAllowed: PLAN }).cues).toEqual([]);
    expect(watch([chest, {}, chest, {}], { depthAllowed: PLAN }).cues).toEqual([]);
    expect(watch(times(7, chest)).cues).toEqual(["2 chest", "4 chest", "6 chest"]);
  });
  it("takes it back with the next squat", () => expect(watch([chest, chest, {}]).fact).toEqual({ reps: 3, depth: "low", sees: true, ready: true }));
  it("doesn't mind the hips leading on the way down", () => {
    const c = new Squats(), who = squatting(times(6));
    for (let t = 0, was = 0; t < who.seconds; t += 1 / 15) { const now = who.at(t); c.look(person(t * 1000, { ...now, lean: now.bend > was && now.bend < 88 && now.bend > 10 ? 66 : now.lean })); was = now.bend; expect(c.fact.cue).toBeUndefined(); }
    expect(c.fact.reps).toBe(6);
  });
  it("sees the chest drop on the way up", () => {
    const c = new Squats(), who = squatting(times(4)), cues = new Set();
    for (let t = 0, was = 0; t < who.seconds; t += 1 / 15) { const now = who.at(t); c.look(person(t * 1000, { ...now, lean: now.bend < was && now.bend > 35 ? 75 : now.lean })); was = now.bend; cues.add(c.fact.cue); }
    expect(cues).toContain("chest");
  });
  it("asks someone to go lower only when their plan allows it, and with room to spare", () => {
    expect(watch(times(6, high)).cues).toEqual([]);
    expect(watch(times(6, high), { depthAllowed: PLAN }).cues).toEqual(["2 lower", "4 lower", "6 lower"]);
    expect(watch(times(6, high), { depthAllowed: 68 }).cues).toEqual([]);
    expect(watch(times(6, { to: 75 }), { depthAllowed: PLAN }).cues).toEqual([]);
  });
  it("says so too when they never come low enough to be counted", () => expect(watch(times(4, { to: 45, lean: 15 }), { depthAllowed: PLAN }).cues).toEqual(["0 lower", "0 lower"]));
  it("puts the chest before the depth, and one at a time", () => {
    const both = { to: 62, lean: 75 }, fixed = { to: 62, lean: 25 };
    expect(watch([both, both, fixed, fixed, fixed], { depthAllowed: PLAN }).cues).toEqual(["2 chest", "4 lower"]);
  });
  it("tells high from low, and never a number of degrees", () => {
    expect([62, 85, 110].map((to) => watch(times(2, { to })).fact.depth)).toEqual(["high", "middle", "low"]);
    for (const f of watch(times(7, chest), { depthAllowed: PLAN }).told) expect(Object.keys(f).filter((k) => !["reps", "depth", "cue", "sees", "ready", "anew"].includes(k))).toEqual([]);
  });
});

describe("when it can't see", () => {
  const stands = { bend: 5, lean: 2 }, why = (p: Picture) => { const s = see(p); return s.sees || s.why; }, all = (p: Picture, change: (o: Picture["points"][number], i: number) => Partial<Picture["points"][number]>): Picture => ({ ...p, points: p.points.map((o, i) => ({ ...o, ...change(o, i) })) });
  it("says why", () => {
    expect(why(person(0, stands))).toBe(true);
    expect(why(NO_ONE(person(0, stands)))).toBe("no_one");
    expect(why({ ...person(0, stands), people: 2 })).toBe("several");
    expect(why(person(0, { ...stands, floor: 1.15 }))).toBe("cut_off");
    expect(why(person(0, { ...stands, tall: 1.05, floor: 0.92 }))).toBe("cut_off");
    // Every joint is inside, and only the top of the head isn't.
    expect(why(person(0, { ...stands, tall: 0.95, floor: 0.95 }))).toBe("cut_off"); expect(why(person(0, { ...stands, tall: 0.9, floor: 0.95 }))).toBe(true);
    expect(why(all(person(0, { ...stands, floor: 0.98 }), (_, i) => (i >= 25 ? { visibility: 0.2 } : {})))).toBe("cut_off");
    expect(why(person(0, { ...stands, tall: 0.2 }))).toBe("too_far");
    expect(why(all(person(0, stands), () => ({ visibility: 0.4 })))).toBe("too_dark_or_unclear");
    expect(why(person(0, { ...stands, turned: 90 }))).toBe("not_side");
    expect(why(person(0, { ...stands, turned: 50 }))).toBe("not_side");
  });
  it.each([["no one is there", NO_ONE, "no_one"], ["they face the camera", (p: Picture) => p, "not_side"], ["the picture is dark", (p: Picture) => all(p, () => ({ visibility: 0.3 })), "too_dark_or_unclear"], ["the feet are cut off", (p: Picture) => all(p, (o) => ({ y: o.y + 0.2 })), "cut_off"]])("counts and corrects nothing when %s", (_, change, reason) => {
    const r = watch(times(6, { lean: 75, to: 60 }), { depthAllowed: PLAN, change, pose: reason === "not_side" ? { turned: 88 } : {} });
    expect(r.fact).toEqual({ reps: 0, sees: reason, ready: false }); expect(r.told.every((f) => f.sees === reason)).toBe(true);
  });
  // A squat of 3 seconds begins every 3.6, the first at 1.5. So the third is at its lowest at 10.2.
  const hide = (from: number, to: number) => (p: Picture, t: number) => (t >= from && t < to ? NO_ONE(p) : p), chest = { lean: 75, to: 90 };
  it("lets a blink go by", () => expect(watch(times(4, chest), { change: hide(10.1, 10.3) })).toMatchObject({ cues: ["2 chest", "4 chest"], saw: [true], fact: { reps: 4 } }));
  it("still counts after a short unclear stretch, but judges nothing in it", () => {
    const r = watch([{}, chest, chest, chest, chest], { change: hide(9.9, 10.5) });
    expect(r.fact.reps).toBe(5); expect(r.cues).toEqual(["5 chest"]); expect(r.told.find((f) => f.reps === 3)?.depth).toBeUndefined();
  });
  it("doesn't count a squat it lost sight of, and says so", () => {
    const r = watch(times(4), { change: hide(9.2, 10.6) });
    expect(r.fact.reps).toBe(3); expect(r.saw).toEqual([true, "no_one"]);
  });
  it("takes a correction off the screen when it can't see any more", () => {
    const r = watch(times(3, chest), { change: hide(8.5, 99) });
    expect(r.told.some((f) => f.cue === "chest")).toBe(true); expect(r.fact).toMatchObject({ reps: 2, sees: "no_one", ready: false }); expect(r.fact.cue).toBeUndefined();
  });
  it("measures again how someone stands after they were away", () => {
    const c = new Squats(); let t = 0; const film = (reps: Rep[], pose: Partial<Pose>) => { const who = squatting(reps), from = t; for (; t < from + who.seconds; t += 1 / 15) c.look(person(t * 1000, { ...who.at(t - from), ...pose })); };
    film(times(2), {}); for (const from = t; t < from + 4; t += 1 / 15) c.look(NO_ONE(person(t * 1000, stands)));
    expect(c.fact.ready).toBe(false); film(times(3), { x: 0.35, tall: 0.5, faces: "left" }); expect(c.fact).toMatchObject({ reps: 5, ready: true });
  });
  it("isn't upset by points that drop out for a picture or two", () => {
    const roll = dice(3); expect(watch(times(10), { shake: 6, change: (p) => (roll() < 0.12 ? NO_ONE(p) : p) }).fact.reps).toBe(10);
  });
  it("doesn't go backwards in time", () => { const c = new Squats(); c.look(person(1000, stands)); const f = c.fact; expect(c.look(NO_ONE(person(500, stands)))).toBe(f); });
});

describe("when somebody else steps in", () => {
  /** One scene after the other, as one film. A number is so many seconds with nobody there. */
  function scenes(all: (number | [reps: Rep[], pose?: Partial<Pose>])[], shake = 0) {
    const c = new Squats(), told: Fact[] = [], roll = dice(11); let t = 0; const show = (p: Picture) => { const was = c.fact, f = c.look(p); if (f !== was) told.push(f); };
    for (const s of all) {
      const from = t; if (typeof s === "number") { for (; t < from + s; t += 1 / 15) show(NO_ONE(person(t * 1000, { bend: 5, lean: 2 }))); continue; }
      const who = squatting(s[0]); for (; t < from + who.seconds; t += 1 / 15) show(person(t * 1000, { ...who.at(t - from), ...s[1] }, { shake, roll }));
    }
    return { fact: c.fact, told, anew: told.filter((f, i) => f.anew && !told[i - 1]?.anew).map((f) => f.reps) };
  }
  const two = times(2), three = times(3);

  it("tells a body by how it is built, near or far and from either side, and says when it can't", () => {
    const of = (p: Partial<Pose>) => { const q = person(0, { bend: 5, lean: 2, ...p }); return buildOf(q, nearSide(q)); }, me = of({});
    for (const p of [{ tall: 0.45 }, { faces: "left", x: 0.3 }, { turned: 5 }] as Partial<Pose>[]) expect(sameBuild(me, of(p))).toBe("same");
    expect(sameBuild(me, of({ built: ANOTHER }))).toBe("unsure"); expect(sameBuild(me, of({ built: CHILD }))).toBe("other"); expect(GROWN).not.toEqual(ANOTHER);
  });
  it("one leaves and another comes: the count begins again and says so, until their first squat", () => {
    for (const built of [CHILD, ANOTHER]) {
      const { fact, told, anew } = scenes([[two], 5, [three, { built, x: 0.6 }]]); expect(anew).toEqual([0]); expect(fact).toEqual({ reps: 3, depth: "low", sees: true, ready: true });
      const at = told.findIndex((f) => f.anew); expect(told[at]).toEqual({ reps: 0, sees: true, ready: true, anew: true }); expect(told[at - 1]).toMatchObject({ reps: 2, ready: false }); expect(told.slice(at + 1).some((f) => f.anew)).toBe(false);
    }
  });
  it("the same person goes on: away for a while, nearer or farther, from the other side, and with shaky points", () => {
    for (const pose of [{}, { x: 0.35, tall: 0.5 }, { faces: "left" }] as Partial<Pose>[]) { const { fact, anew } = scenes([[two], 5, [three, pose]]); expect(fact.reps).toBe(5); expect(anew).toEqual([]); }
    const shaky = scenes([[two], 5, [three]], 3); expect(shaky.fact.reps).toBe(5); expect(shaky.anew).toEqual([]);
  });
  it("a body that is somewhere else from one picture to the next isn't the same one, however alike they are built", () => {
    const { fact, anew } = scenes([[two, { x: 0.25 }], [three, { x: 0.75 }]]); expect(anew).toEqual([0]); expect(fact.reps).toBe(3);
    expect(scenes([[two, { tall: 0.8 }], [three, { tall: 0.45 }]]).anew).toEqual([0]);
  });
  it("but a step to the side is one, and so is walking over and standing still again", () => {
    expect(scenes([[two, { x: 0.45 }], [three, { x: 0.6 }]]).fact.reps).toBe(5);
    const c = new Squats(), who = squatting(two); let t = 0; const film = (seconds: number, pose: (s: number) => Pose) => { const from = t; for (; t < from + seconds; t += 1 / 15) c.look(person(t * 1000, pose(t - from))); };
    film(who.seconds, (s) => ({ ...who.at(s), x: 0.2 })); film(2, (s) => ({ bend: 10 + 25 * Math.abs(Math.sin(s * 6)), lean: 4, x: 0.2 + s * 0.28 })); film(who.seconds, (s) => ({ ...who.at(s), x: 0.76 })); expect(c.fact).toMatchObject({ reps: 4 }); expect(c.fact.anew).toBeUndefined();
  });
  it("the finder that looks at something else for a moment and comes back changes nothing", () => {
    const { fact, anew } = { ...watch(times(4, { rest: 1.6 }), { change: (p, t) => (t > 5.2 && t < 5.6 ? person(t * 1000, { bend: 8, lean: 2, x: 0.85, tall: 0.6 }) : p) }), anew: 0 }; expect(fact.reps).toBeGreaterThanOrEqual(3); expect(fact.anew).toBeUndefined(); expect(anew).toBe(0);
  });
  it("says nothing of it when nothing was counted yet", () => { const { told, fact } = scenes([[[]], 5, [two, { built: CHILD }]]); expect(told.some((f) => f.anew)).toBe(false); expect(fact.reps).toBe(2); });
});
