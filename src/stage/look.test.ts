import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { GARMENTS, SKIN_BONES, Source, restOf, type Person } from "@taal/body";
import { describe, expect, it } from "vitest";
import { makeFigure } from "./figure";
import { cap, tied } from "./hair";
import { FIRST } from "./looks";
import { middles } from "./middle";
import { JOINTS, pointsOf } from "./plain";

const file = readFileSync("public/body/person.bin"), body = new Source(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, JSON.parse(readFileSync("public/body/person.json", "utf8")));
const { man, woman } = FIRST;
const PEOPLE: [string, Person][] = [["the man", man], ["the woman", woman], ["a large man", { ...man, build: 1, muscle: 0.2 }], ["a large woman", { ...woman, build: 1, curves: 1 }], ["a slim tall woman", { ...woman, build: 0, curves: 0, height_cm: 190 }], ["a small man", { ...man, height_cm: 145, build: 0.2 }]];
const whole = (a: ArrayLike<number>) => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return i; return -1; };
const CLOTH = [["tee", "top"], ["loose_shorts", "bottom"], ["tights", "tight"]] as const;

it("is packed without losing anything", () => expect(gunzipSync(readFileSync("public/body/person.bin.gz")).equals(file)).toBe(true));

describe("cloth that hangs", () => {
  it.each(PEOPLE)("stands off the skin of %s, and never far", (_, person) => {
    const points = body.points(person);
    for (const [name, fit] of CLOTH) {
      const w = GARMENTS[name], cut = { group: w.shell, edges: w.edges }, cloth = body.piece({ ...cut, name: `${name}-hung`, fit }, person, points, 1), skin = body.piece({ ...cut, name: `${name}-skin` }, person, points, 1), n = skin.positions.length / 3;
      expect(whole(cloth.positions), name).toBe(-1); expect(whole(cloth.normals), name).toBe(-1);
      let most = 0, sum = 0, inside = 0;
      for (let i = 0; i < n; i++) { const d = [0, 1, 2].map((a) => cloth.positions[i * 3 + a] - skin.positions[i * 3 + a]), out = d[0] * skin.normals[i * 3] + d[1] * skin.normals[i * 3 + 1] + d[2] * skin.normals[i * 3 + 2]; most = Math.max(most, Math.hypot(...d)); sum += Math.hypot(...d); if (out < -0.004) inside++; }
      expect(most, name).toBeLessThan(fit === "tight" ? 0.02 : 0.075); expect(sum / n, name).toBeLessThan(0.025); expect(inside / n, name).toBeLessThan(0.02);
    }
  });
  it("has a hem with an inside, so nobody sees a paper edge", () => {
    const w = GARMENTS.tee, points = body.points(man), cloth = body.piece({ name: "tee-hem", group: w.shell, edges: w.edges, fit: "top" }, man, points, 1), flat = body.piece({ name: "tee-flat", group: w.shell, edges: w.edges }, man, points, 1);
    expect(cloth.positions.length).toBeGreaterThan(flat.positions.length); expect(cloth.hem).toHaveLength(cloth.positions.length / 3); expect(cloth.loose).toHaveLength(cloth.positions.length / 3);
    expect(Math.max(...cloth.indices)).toBeLessThan(cloth.positions.length / 3);
  });
});

describe("a limb that keeps its thickness", () => {
  it.each(PEOPLE)("knows the middle of every limb of %s", (_, person) => {
    const skin = body.piece({ name: "body", group: "body" }, person, body.points(person), 0), mid = middles(skin.positions, skin.joints, skin.weights, restOf(person)); expect(whole(mid)).toBe(-1);
    const far: number[] = []; for (let i = 0; i < mid.length; i += 3) far.push(Math.hypot(skin.positions[i] - mid[i], skin.positions[i + 1] - mid[i + 1], skin.positions[i + 2] - mid[i + 2]));
    expect(Math.max(...far)).toBeLessThan(0.36); // the widest trunk
    const knee = SKIN_BONES.indexOf("calf_l"); for (let i = 0; i < far.length; i++) if (skin.joints[i * 4] === knee && skin.weights[i * 4] > 250) expect(far[i]).toBeLessThan(0.12);
  });
});

describe("hair", () => {
  const skin = body.piece({ name: "body", group: "body" }, man, body.points(man), 0), face = { x: 0.032, y: 1.62, z: 0.1, scale: 1, eye: 0.011 };
  it.each(["short", "bun", "long"] as const)("%s has a shape without a broken point", (cut) => { const c = cap(skin, face, cut, 0.06); expect(c.piece.indices.length).toBeGreaterThan(0); expect(whole(c.piece.positions)).toBe(-1); expect(whole(c.piece.normals)).toBe(-1); });
  it("is tied only when it is long enough", () => { expect(tied(face, "short")).toBeNull(); for (const cut of ["bun", "long"] as const) expect(whole(tied(face, cut)!.piece.positions)).toBe(-1); });
});

describe("the whole person", () => {
  const U = new Proxy({} as Record<string, { value: unknown }>, { get: (o, k: string) => (o[k] ??= { value: 0 }) });
  it.each([...PEOPLE, ["long hair", { ...woman, hair: "long-black" }] as [string, Person]])("%s can be made, with and without the finer look", (_, person) => {
    const old = makeFigure(body, person, 4000, 0, U, false), fine = makeFigure(body, person, 4000, 0, U, true);
    expect(old.ground).toBeNull(); expect(fine.ground).not.toBeNull();
    for (const f of [old, fine]) { expect(whole(f.grains.geometry.getAttribute("position").array)).toBe(-1); f.close(); }
  }, 20_000);
  it("becomes a plain figure with all its points", () => { const p = pointsOf(restOf(man).joints ? (Object.fromEntries(Object.entries(restOf(man).joints).map(([k, at]) => [k, { at, turn: [0, 0, 0, 1] }])) as never) : (null as never)); for (const j of JOINTS) { expect(whole(p[j]), j).toBe(-1); expect(p[j][3]).toBe(1); } expect(p.head[1]).toBeGreaterThan(p.neck[1]); });
});
