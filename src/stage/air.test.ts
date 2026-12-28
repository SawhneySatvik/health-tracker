import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { AIR_BACK_F, Air, FROM, MOTE_V, flatAir, inPicture, onGround, sunAt } from "./air";
import { GYM, PLACES } from "./looks";

const px = (p: readonly number[]) => { const [u, v] = inPicture(p); return [Math.round(u * 1080), Math.round((1 - v) * 1080)]; };
const wall = (s: number, h: number) => GYM.along.map((a, i) => a * s + GYM.out[i] * GYM.far + (i === 1 ? h : 0)), ground = (s: number, o: number) => GYM.along.map((a, i) => a * s + GYM.out[i] * o);
const near = (have: number[], want: number[], by: number) => have.forEach((v, i) => expect(Math.abs(v - want[i]), `${have} is not at ${want}`).toBeLessThanOrEqual(by));

describe("the places, measured in their own pictures", () => {
  it("knows where a point of the picture lies on the ground", () => {
    for (const p of [[0, 0, 0], [-1.6, 0, -2.2], [1.2, 0, 0.4]]) { const [u, v] = inPicture(p), back = onGround(u, v)!; near(back, p, 1e-6); }
    expect(onGround(0.5, 0.95)).toBeNull(); expect(Math.hypot(...FROM.right)).toBeCloseTo(1); expect(FROM.right[0] * FROM.ahead[0] + FROM.right[2] * FROM.ahead[2]).toBeCloseTo(0);
  });
  it("has the window, the sill and the boards where the drawing has them", () => {
    const w = GYM.window, s = w.from + w.next;
    near(px(wall(s, w.low)), [443, 418], 6); near(px(wall(s + w.wide, w.low)), [775, 418], 6); near(px(wall(s + w.posts.first, w.low + w.bars.first)), [523, 334], 5); near(px(wall(s + w.posts.first + w.posts.next * 2, w.low + w.bars.first + w.bars.next * 2)), [695, 155], 5); near(px(wall(s + w.next, w.low)), [1026, 418], 8); near(px(wall(w.from + w.wide, w.low)), [163, 420], 8);
    near(px(ground(GYM.boards.side[0], GYM.boards.from)), [165, 825], 8); near(px(ground(GYM.boards.side[1], GYM.boards.from)), [712, 800], 8);
  });
  it("lets the sun in through that window only: onto the patch of floor that is bright in the drawing, and not beside it", () => {
    const { sun } = PLACES.gym.day, at = (x: number, y: number) => sunAt(onGround(x / 1080, 1 - y / 1080)!, sun);
    for (const [x, y] of [[300, 775], [430, 745], [560, 760]]) expect(at(x, y), `${x}, ${y}`).toBe(1);
    for (const [x, y] of [[60, 720], [880, 720], [840, 760]]) expect(at(x, y), `${x}, ${y}`).toBe(0);
    // and it reaches the spot where someone stands
    expect([0.05, 0.15, 0.3].some((d) => sunAt(ground(-d, 0), sun) === 1)).toBe(true);
  });
  it("hangs the lamp where the picture can't see it, and on the side the night's light comes from", () => {
    expect(inPicture(GYM.lamp)[1]).toBeGreaterThan(1); const { sun } = PLACES.gym.night; expect(GYM.lamp[0] * sun[0] + GYM.lamp[2] * sun[2]).toBeGreaterThan(0);
  });
});

describe("rings on the water", () => {
  const U = () => Object.fromEntries(["uDay", "uFloor", "uSunny", "uSun", "uView", "uPx", "uCam"].map((k) => [k, { value: 0 }])), feet = (on: number, x = 0) => Array.from({ length: 6 }, (_, i) => new THREE.Vector4(i < 2 ? x + i * 0.2 : 0, 0, 0.13, i < 2 ? on : 0));
  const run = (air: Air, seconds: number, touches: THREE.Vector4[], water = true) => { for (let t = 0; t < seconds; t += 1 / 30) air.step(1 / 30, touches, water); }, rings = (air: Air) => (air.uniforms.uRing.value as THREE.Vector4[]).filter((r) => r.w > 0).map((r) => r.w);
  it("start where a foot comes down, and again, smaller, where it leaves", () => {
    const air = new Air(U(), 4, { matches: false }); run(air, 0.5, feet(0)); expect(rings(air)).toEqual([]); run(air, 0.5, feet(1)); expect(rings(air)).toEqual([0.95, 0.95]); expect((air.uniforms.uRing.value as THREE.Vector4[])[1].x).toBeCloseTo(0.2);
    run(air, 0.5, feet(0)); expect(rings(air)).toEqual([0.95, 0.95, 0.5, 0.5]); air.close();
  });
  it("come softly now and then from someone who stands still, and never in the gym", () => {
    const air = new Air(U(), 4, { matches: false }); run(air, 0.5, feet(1)); const at_first = rings(air).length; run(air, 6, feet(1)); expect(rings(air).length).toBe(at_first + 2); expect(Math.min(...rings(air))).toBeCloseTo(0.3); air.close();
    const dry = new Air(U(), 4, { matches: false }); run(dry, 6, feet(1), false); expect(rings(dry)).toEqual([]); dry.close();
  });
  it("never start, and nothing drifts, for someone who asked for less movement", () => { const air = new Air(U(), 4, { matches: true }), was = air.uniforms.uAirT.value; run(air, 6, feet(1)); expect(rings(air)).toEqual([]); expect(air.uniforms.uAirT.value).toBe(was); air.close(); });
});

describe("the same light without 3D", () => {
  const draw = (floor: boolean, day: boolean) => {
    const told: string[] = [], shape: number[] = [], stops: string[] = [], step = { addColorStop: (_: number, c: string) => void stops.push(c) };
    const to = new Proxy({} as Record<string, unknown>, { get: (o, k: string) => (k in o ? o[k] : k.startsWith("create") ? () => step : (...a: number[]) => { told.push(k); if (k === "lineTo" || k === "moveTo") shape.push(...a); }), set: (o, k: string, v) => { o[k] = v; if (k === "globalCompositeOperation") told.push(v as string); return true; } });
    flatAir(to as unknown as CanvasRenderingContext2D, 360, (u, v) => [u * 360, v * 360], { floor, day, sun: PLACES.gym.day.sun }); return { told, shape, stops };
  };
  it("lays every pane on the floor by day, a pool of light by night, and mist on the lake, and leaves the canvas as it found it", () => {
    const sun = draw(true, true); expect(sun.told.filter((t) => t === "fill").length).toBe(1 + 3 * 4 * 8); expect(sun.told).toContain("soft-light");
    const night = draw(true, false); expect(night.told).toContain("multiply"); expect(night.stops.length).toBe(3); expect(draw(false, true).stops[1]).toContain("246 240 232"); expect(draw(false, false).stops[1]).toContain("58 73 83");
    for (const d of [sun, night, draw(false, true)]) { expect(d.told[0]).toBe("save"); expect(d.told.at(-1)).toBe("restore"); expect(d.shape.every(Number.isFinite)).toBe(true); }
  });
});

it("writes numbers the graphics card can read, in the finer and in the lighter version", () => { for (const s of [AIR_BACK_F(true), AIR_BACK_F(false), MOTE_V]) { expect(s).not.toMatch(/undefined|NaN|\$\{|\[object/); expect(s.split("{").length).toBe(s.split("}").length); expect(s.split("(").length).toBe(s.split(")").length); } });

describe("the change from one light or place to another", () => {
  it("lights each picture with its own light, so nothing falls on the wrong place", () => {
    const value = () => ({ value: 0 }), air = new Air({ uDay: value(), uFloor: value(), uSunny: value(), uSun: value(), uView: value(), uPx: value(), uCam: value() }, 2, null), { lake, gym } = PLACES;
    air.light({ floor: false, day: false, sunny: lake.night.sunny, sun: lake.night.sun }, { floor: true, day: true, sunny: gym.day.sunny, sun: gym.day.sun });
    const { uOld, uNew, uOldSun, uNewSun } = air.uniforms; expect([(uOld.value as THREE.Vector3).x, (uOld.value as THREE.Vector3).y]).toEqual([0, 0]); expect([(uNew.value as THREE.Vector3).x, (uNew.value as THREE.Vector3).y]).toEqual([1, 1]);
    expect((uNewSun.value as THREE.Vector3).angleTo(new THREE.Vector3(...gym.day.sun))).toBeLessThan(0.01); expect((uOldSun.value as THREE.Vector3).angleTo(new THREE.Vector3(...lake.night.sun))).toBeLessThan(0.01); air.close();
  });
  it("asks for the two in one picture only while it changes", () => { for (const s of [AIR_BACK_F(true), AIR_BACK_F(false)]) { expect(s).toMatch(/if \(uMix < 1\.\) c = mix\(place\(uOld, uOldSun, true\), c, uMix\)/); expect(s.slice(s.indexOf("vec3 film("))).not.toMatch(/\buDay\b|\buFloor\b|\buSunny\b|\buSun\b/); } });
});
