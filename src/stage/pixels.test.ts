import { readFileSync, readdirSync } from "node:fs";
import { Source, poseAt, planOf, type About } from "@taal/body";
import { readCard } from "@taal/cards";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { makeFigure, type Uniforms } from "./figure";
import { Kit } from "./kit";
import { FIRST, PLACES } from "./looks";
import { Pixels } from "./pixels";

const SIDE = 180, bin = readFileSync("public/body/person.bin"), source = new Source(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength), JSON.parse(readFileSync("public/body/person.json", "utf8")) as About);
const cards = readdirSync("content/moves").filter((f) => /^[a-z0-9_]+\.yaml$/.test(f)).map((f) => readCard(readFileSync(`content/moves/${f}`, "utf8"), f.slice(0, -5)));
/** A canvas that only remembers what was put on it. The place behind is one flat grey. */
function paper() {
  let put = new Uint8ClampedArray();
  const image = (n: number) => ({ data: new Uint8ClampedArray(n * n * 4) }), to = { createImageData: image, getImageData: (_x: number, _y: number, n: number) => { const i = image(n); i.data.fill(90); return i; }, putImageData: (i: { data: Uint8ClampedArray }) => { put = i.data.slice(); }, fillRect() {}, drawImage() {}, setTransform() {} };
  return { canvas: { width: 0, height: 0, getContext: () => to } as unknown as HTMLCanvasElement, changed: () => { let n = 0; for (let i = 0; i < put.length; i += 4) if (put[i] !== 90 || put[i + 1] !== 90 || put[i + 2] !== 90) n++; return n / (SIDE * SIDE); }, all: () => put };
}
const f = <T,>(value: T) => ({ value }), v = (a: readonly number[]) => f(new THREE.Vector3(a[0], a[1], a[2]));
function lamps(): Uniforms {
  const l = PLACES.gym.day, cam = new THREE.PerspectiveCamera(30, 1, 0.05, 60); cam.position.set(0, 1, 5.3); cam.lookAt(0, 0.95, 0); cam.updateMatrixWorld();
  return { uView: f(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), uCam: f(cam.position), uSun: v(l.sun), uSunC: v(l.sunC), uSkyC: v(l.skyC), uGndC: v(l.gndC), uKeyC: v(l.keyC), uSunny: f(1), uDay: f(1), uHot: v([1, 0.6, 0.3]), uGhostC: v([1, 0.8, 0.6]), uTouch: f([]), uFloor: f(1), uTime: f(0), uBreath: f(0), uRise: f(9), uEcho: f(0), uShadeM: f(new THREE.Matrix4()) };
}
const B: Uniforms = { tA: f(null), tB: f(null), uMix: f(1), uAbove: f(0), uFar: v([0, 0, 0]) }, crop = { x: 0, y: 0, size: 1 };

describe("the body without 3D", () => {
  const U = lamps(), figure = makeFigure(source, FIRST.woman, 26_000, 0, U), kit = new Kit(U), sheet = paper(), pixels = new Pixels(sheet.canvas, SIDE);
  const draw = (id: string, moment = 0) => {
    const card = cards.find((c) => c.id === id)!, side = card.sides === "both" ? "both" as const : "right" as const, now = poseAt(card, { moment: card.moments[moment].id, through: 1, side }, FIRST.woman);
    planOf(card, FIRST.woman, side, {}); figure.bones.set(FIRST.woman, now, 0.7); kit.set(card, FIRST.woman, side, {}, now, 0.7); pixels.draw({ figure, kit: kit.solid, U, B, crop }); return sheet.changed();
  };
  it.each(cards.map((c) => c.id))("draws %s in every moment", (id) => { const card = cards.find((c) => c.id === id)!; card.moments.forEach((_, k) => { const share = draw(id, k); expect(share).toBeGreaterThan(0.04); expect(share).toBeLessThan(0.6); }); });
  it("draws the chair too", () => { const seated = draw("sit_to_stand"); pixels.draw({ figure, kit: new THREE.Group(), U, B, crop }); expect(seated).toBeGreaterThan(sheet.changed() + 0.01); });
  it("lets a working muscle glow", () => {
    draw("squat"); const cold = sheet.all(); figure.bones.light({ thigh_front: 1 }); draw("squat"); const warm = sheet.all(); figure.bones.light({});
    let red = 0; for (let i = 0; i < warm.length; i += 4) if (warm[i] > cold[i] + 12) red++;
    expect(red).toBeGreaterThan(60);
  });
  it("lays the right way over the wrong one as an outline", () => { const plain = draw("squat"); figure.ghost.set(FIRST.woman, poseAt(cards.find((c) => c.id === "squat")!, { moment: "bottom", through: 1, side: "both" }, FIRST.woman), 0.7); U.uEcho.value = 1; expect(draw("squat")).toBeGreaterThan(plain + 0.002); U.uEcho.value = 0; });
});
