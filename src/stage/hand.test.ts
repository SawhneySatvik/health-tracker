import { readFileSync, readdirSync } from "node:fs";
import { poseAt } from "@taal/body";
import { readCard } from "@taal/cards";
import { describe, expect, it } from "vitest";
import { Player, type Tick } from "@/voice/player";
import { ByHand, Closer, NEAREST, Spin, clockAt, mayScrub, placeOn, stretches } from "./hand";
import { FIRST } from "./looks";
import { arrow, movers, ringsOf } from "./signs";

const cards = readdirSync("content/moves").filter((f) => /^[a-z0-9_]+\.yaml$/.test(f)).map((f) => readCard(readFileSync(`content/moves/${f}`, "utf8"), f.slice(0, -5))), card = (id: string) => cards.find((c) => c.id === id)!, squat = card("squat");
/** Lets it run for some seconds, and gives each step. */
const run = <T,>(seconds: number, step: (dt: number) => T, dt = 1 / 60) => Array.from({ length: Math.round(seconds / dt) }, () => step(dt));

describe("a turn that stops softly", () => {
  const thrown = (px: number, wait = 0) => { const s = new Spin(); s.grab(0); for (let t = 16; t <= 160; t += 16) s.moved(px * 0.011, t); s.letGo(160 + wait); return s; };
  it("goes on a little, always slower, and ends", () => {
    const s = thrown(12), all = run(3, (dt) => s.step(dt));
    expect(all.reduce((a, b) => a + b, 0)).toBeGreaterThan(0.3);
    all.forEach((v, i) => { if (i) expect(v).toBeLessThanOrEqual(all[i - 1]); });
    // no jerk: each picture takes only a little off the last one
    all.forEach((v, i) => { if (i) expect(all[i - 1] - v).toBeLessThan(0.007); });
    expect(s.still).toBe(true); expect(all.at(-1)).toBe(0);
  });
  it("never spins on and on, however hard the throw", () => { const s = thrown(4000); expect(run(5, (dt) => s.step(dt)).reduce((a, b) => a + b, 0)).toBeLessThan(Math.PI / 2); expect(s.still).toBe(true); });
  it("stays where a finger rested before it left", () => { const s = thrown(12, 200); expect(run(1, (dt) => s.step(dt)).every((v) => v === 0)).toBe(true); });
  it("is not thrown by a turn that no finger made", () => { const s = new Spin(); s.moved(0.5, 16); expect(s.still).toBe(true); });
  it("stays still while the finger is down, and with less movement asked for", () => { const s = new Spin(); s.grab(0); s.moved(0.3, 16); expect(s.step(0.1)).toBe(0); s.letGo(20, true); expect(s.step(0.1)).toBe(0); });
  it("goes as far on a slow screen as on a fast one", () => { const far = (dt: number) => { const s = thrown(9); return run(3, (d) => s.step(d), dt).reduce((a, b) => a + b, 0); }; expect(far(1 / 15)).toBeCloseTo(far(1 / 120), 1); });
});

describe("coming closer", () => {
  const body = Array.from({ length: 17 }, (_, i) => [0.5 + 0.03 * Math.sin(i), 0.1 + i * 0.05] as const), middle = [0.5, 0.5] as const;
  const settle = (c: Closer, points: readonly (readonly [number, number])[] = body) => run(3, (dt) => ({ ...c.step(dt, points, middle) })).at(-1)!;
  it("comes no closer than it may, and steps back no further than the whole picture", () => {
    const c = new Closer(NEAREST.full); c.by(50, 0.5, 0.5); expect(settle(c).times).toBeCloseTo(2.6); c.by(0.001, 0.5, 0.5); expect(settle(c)).toEqual({ times: 1, x: 0, y: 0 });
  });
  it("keeps what is under the fingers under them", () => { const c = new Closer(); c.by(2, 0.5, 0.3); const n = settle(c); expect(n.x + 0.5 / n.times).toBeCloseTo(0.5); expect(n.y + 0.3 / n.times).toBeCloseTo(0.3); });
  it("never leaves the picture or loses the body, wherever someone points", () => {
    for (const u of [0, 0.25, 0.5, 0.75, 1]) for (const v of [0, 0.5, 1]) for (const times of [1.4, 2, 9]) {
      const c = new Closer(); c.by(times, u, v); const n = settle(c), at = body.map(([x, y]) => [(x - n.x) * n.times, (y - n.y) * n.times]);
      expect(n.x).toBeGreaterThanOrEqual(0); expect(n.y).toBeGreaterThanOrEqual(0); expect(n.x + 1 / n.times).toBeLessThanOrEqual(1.0001); expect(n.y + 1 / n.times).toBeLessThanOrEqual(1.0001);
      expect(at.some(([x, y]) => x > 0.05 && x < 0.95 && y > 0.05 && y < 0.95), `${u} ${v} ${times}`).toBe(true);
    }
  });
  it("goes after a body that moves away", () => { const c = new Closer(); c.by(2.6, 0.5, 0.1); settle(c); const low = body.map(([x, y]) => [x, y * 0.4 + 0.55] as const), n = settle(c, low); expect(low.some(([, y]) => (y - n.y) * n.times < 0.8 && (y - n.y) * n.times > 0)).toBe(true); });
  it("goes back softly", () => { const c = new Closer(); c.by(2.6, 0.5, 0.5); settle(c); c.back(); const all = run(2, (dt) => c.step(dt, body, middle).times); all.forEach((t, i) => { if (i) expect(all[i - 1] - t).toBeLessThan(0.45); }); expect(all.at(-1)).toBe(1); });
});

describe("one repetition by hand", () => {
  it.each(cards.map((c) => [c.id, c] as const))("%s goes from 0 to 1 through every moment, in order", (_, c) => {
    const all = stretches(c), seen = [...new Set(run(1, () => 0).map((_, i, a) => clockAt(c, i / (a.length - 1)).moment))];
    expect(all[0].from).toBe(0); expect(all.at(-1)!.to).toBe(1); all.forEach((s, i) => { if (i) expect(s.from).toBeCloseTo(all[i - 1].to); expect(s.to).toBeGreaterThan(s.from); });
    expect(seen).toEqual(all.map((s) => s.moment)); expect(clockAt(c, 1)).toEqual({ moment: c.moments.at(-1)!.id, through: 1 });
    for (const u of [0, 0.13, 0.5, 0.77, 0.999]) { const at = clockAt(c, u); expect(placeOn(c, at.moment, at.through)).toBeCloseTo(u); }
  });
  it("can be asked for anything", () => { for (const u of [-3, NaN, 8]) { const at = clockAt(squat, u); expect(at.through).toBeGreaterThanOrEqual(0); expect(at.through).toBeLessThanOrEqual(1); } });

  const started = (o: Partial<ConstructorParameters<typeof Player>[0]> = {}) => { const ticks: Tick[] = [], p = new Player({ card: squat, reps: 8, sets: 2, rest: 30, ...o }, (t) => ticks.push(t)); p.start(); run(5, (dt) => p.step(dt * 1000)); return { p, ticks }; };
  /** What the live body does each frame. */
  const frame = (h: ByHand, p: Player, dt: number) => { h.step(dt); p.step(dt * 1000); };
  it("never ticks and never counts, dragged or running on its own", () => {
    const { p, ticks } = started(), before = JSON.stringify(p.frame), told = ticks.length, h = new ByHand(squat, p, 0.2);
    for (let i = 0; i < 40; i++) { h.to((i * 0.37) % 1); run(0.1, (dt) => frame(h, p, dt)); }
    h.run(); run(40, (dt) => frame(h, p, dt));
    expect(ticks.length).toBe(told); expect(h.runs).toBe(false); expect(h.place).toBe(1);
    h.letGo(); expect(JSON.stringify(p.frame)).toBe(before);
  });
  it("goes on from there afterwards, and counts as before", () => { const { p, ticks } = started(), h = new ByHand(squat, p, 0.9); h.letGo(); run(6, (dt) => p.step(dt * 1000)); expect(ticks.filter((t) => t.tick === "rep")).toEqual([{ tick: "rep", rep: 1, left: 7 }]); });
  it("leaves a body that was already waiting where it waits", () => { const { p } = started(); p.hold(); const h = new ByHand(squat, p, 0.5); h.letGo(); expect(p.frame.phase).toBe("held"); });
  it("gives way at once when the coach goes on", () => { const { p } = started(); p.hold(); const h = new ByHand(squat, p, 0.5); expect(h.over).toBe(false); p.carryOn(); expect(h.over).toBe(true); h.letGo(); expect(p.frame.phase).toBe("moving"); });
  it("is refused while a set is counted, while they rest, and when it is over", () => {
    const { p } = started(); expect(mayScrub(p, true)).toBe(false); expect(mayScrub(p, false)).toBe(true); p.hold(); expect(mayScrub(p, true)).toBe(true);
    p.endNow(); expect(p.frame.phase).toBe("rest"); expect(mayScrub(p, false)).toBe(false); p.finish(); expect(mayScrub(p, false)).toBe(false);
  });
});

describe("the signs", () => {
  const at = (id: string, moment: string, through = 1, side: "both" | "right" = "both") => poseAt(card(id), { moment, through, side }, FIRST.man);
  it("shows the way of the hip and the knee in a squat, and of the hand in a press", () => {
    expect(movers(at("squat", "set_up"), at("squat", "go_down"), ["thigh_front", "buttocks"], "r")).toEqual(["thigh_r", "calf_r"]);
    const press = card("shoulder_press"), up = press.moments.findIndex((m) => /up|press/.test(m.id) && m.id !== "set_up"); expect(movers(at("shoulder_press", press.moments[up - 1].id), at("shoulder_press", press.moments[up].id), press.moments[up].muscles.main, "l")[0]).toBe("hand_l");
  });
  it("follows the heel in a calf raise, not the head that sways with it", () => { for (const [a, b] of [["set_up", "rise"], ["top", "lower"]]) expect(movers(at("calf_raise", a), at("calf_raise", b), ["calf"], "r")).toEqual(["foot_r"]); });
  it("shows the step of a walk and not the head that goes along, which would lie on the face", () => {
    for (const [id, a, b] of [["farmers_walk", "set_up", "step"], ["suitcase_carry", "set_up", "near_step"], ["suitcase_carry", "near_down", "far_step"]] as const) { const c = card(id), from = c.moments.some((m) => m.id === a) ? a : c.moments[0].id, to = movers(at(id, from), at(id, b), c.moments.find((m) => m.id === b)!.muscles.main, "l"); expect(to.length, id).toBeGreaterThan(0); for (const w of to) expect(w, id).toMatch(/^(thigh|calf|foot)_/); }
  });
  it("follows the chest down in a push-up, and the top of the head in a crunch", () => {
    const next = (id: string, k: number) => { const c = card(id); return movers(at(id, c.moments[k - 1].id), at(id, c.moments[k].id), c.moments[k].muscles.main, "l"); };
    expect(next("push_up", 1)).toContain("spine_03"); expect(next("crunch", 1)).toContain("top");
  });
  it("says nothing about a part that stays", () => expect(movers(at("squat", "go_down"), at("squat", "bottom"), ["thigh_front"], "l")).toEqual([]));
  it.each(cards.map((c) => [c.id, c] as const))("%s: a ring for each foot and hand, never more, and none that isn't a number", (_, c) => {
    for (const m of c.moments) { const clock = { moment: m.id, through: 1, side: c.sides === "both" ? "both" as const : "right" as const }, rings = ringsOf(c, FIRST.man, clock, {}, poseAt(c, clock, FIRST.man)); expect(rings.length).toBeLessThanOrEqual(6); for (const r of rings) expect([r.x, r.z, ...r.way].every(Number.isFinite)).toBe(true); }
  });
  it("fills the rings under both feet of a squat, and breaks the one of a heel that lifts", () => {
    const rings = (id: string, moment: string) => ringsOf(card(id), FIRST.man, { moment, through: 1, side: "both" }, {}, at(id, moment)).map((r) => r.how);
    expect(rings("squat", "bottom")).toEqual(["press", "press"]);
    const calf = card("calf_raise"), top = calf.moments.find((m) => m.contacts.length && m.contacts.every((c) => c.part === "ball"))!; expect(rings("calf_raise", top.id).toSorted()).toEqual(["off", "off", "press", "press"]);
  });
  it("points the way it goes", () => { for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const all = arrow(x, y), mid = all.reduce((a, [i, j]) => [a[0] + i, a[1] + j], [0, 0]); expect(all[0]).toEqual([0, 0]); expect(mid[0] * x + mid[1] * y).toBeLessThan(0); expect(Math.abs(mid[0] * y - mid[1] * x)).toBe(0); } });
});
