// The things a movement needs: a chair, a wall, a step, a bench, a mat and dumbbells. Made here from boxes and cylinders, and placed where the body touches them.
import * as THREE from "three";
import { bellAt, planOf, type Person, type Skeleton } from "@taal/body";
import type { Card, Side } from "@taal/cards";
import { shader, type Uniforms } from "./figure";
import { KIT_F, KIT_SHADE_V, KIT_V, SHADE_F, WALL_F } from "./shaders";

type Plan = ReturnType<typeof planOf>;
type At = readonly [number, number, number];
/** One box of a thing: its size and its middle, in metres, from where the thing stands. */
interface Box { size: At; at: At; tilt?: number }
export interface Placed { what: "chair" | "bench" | "step" | "mat"; x: number; z: number; /** Which way its back is, along z. */ back: 1 | -1; tilt: number }

const WOOD: At = [0.3, 0.165, 0.085], DARK: At = [0.055, 0.06, 0.07], PAD: At = [0.085, 0.09, 0.105], MAT: At = [0.1, 0.17, 0.2], STEEL: At = [0.16, 0.17, 0.19];
const SEAT = 0.45, BENCH = 0.43, STEP = 0.2, TRUNK = ["hip", "back", "shoulders", "chest", "head", "side"];
const legs = (w: number, d: number, h: number, t = 0.034): Box[] => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => ({ size: [t, h, t], at: [a * (w / 2 - t / 2), h / 2, b * (d / 2 - t / 2)] }));

const BOXES: Record<Placed["what"], (p: Placed) => { colour: At; boxes: Box[] }[]> = {
  chair: ({ back }) => [{ colour: WOOD, boxes: [{ size: [0.42, 0.03, 0.42], at: [0, SEAT - 0.015, 0] }, ...legs(0.42, 0.42, SEAT - 0.03), ...[-1, 1].map((s): Box => ({ size: [0.034, 0.44, 0.034], at: [s * 0.193, SEAT + 0.22, back * 0.193] })), { size: [0.36, 0.09, 0.022], at: [0, SEAT + 0.37, back * 0.193] }, { size: [0.36, 0.06, 0.022], at: [0, SEAT + 0.2, back * 0.193] }] }],
  bench: ({ tilt }) => [{ colour: PAD, boxes: [{ size: [0.29, 0.07, 1.2], at: [0, BENCH - 0.035, 0], tilt }] }, { colour: STEEL, boxes: [...[-1, 1].flatMap((s): Box[] => [{ size: [0.05, BENCH - 0.07, 0.05], at: [0, (BENCH - 0.07) / 2, s * 0.42] }, { size: [0.42, 0.04, 0.05], at: [0, 0.02, s * 0.42] }])] }],
  step: () => [{ colour: PAD, boxes: [{ size: [0.68, 0.05, 0.36], at: [0, STEP - 0.025, 0] }] }, { colour: DARK, boxes: [-1, 1].map((s): Box => ({ size: [0.12, STEP - 0.05, 0.32], at: [s * 0.24, (STEP - 0.05) / 2, 0] })) }],
  mat: () => [{ colour: MAT, boxes: [{ size: [0.64, 0.008, 1.86], at: [0, 0.004, 0] }] }],
};

/** Where each thing goes, from where the body touches it in any moment of the movement. */
export function placesOf(card: Card, plan: Plan): Placed[] {
  const out: Placed[] = [], mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const spots = (on: (o: string) => boolean) => plan.stands.flatMap((s) => s.pins.filter((p) => on(p.on) && p.held).map((p) => ({ part: p.part as string, x: mean(p.held!.filter((_, i) => i % 2 === 0)), z: mean(p.held!.filter((_, i) => i % 2 === 1)) })));
  for (const what of ["chair", "bench", "step"] as const) {
    const at = spots((o) => o === what);
    if (!at.length) continue;
    const sat = at.some((p) => TRUNK.includes(p.part)), x = mean(at.map((p) => p.x)), z = mean(at.map((p) => p.z));
    // Someone who sits has the back of the chair behind them. Anyone else has it on the far side.
    if (what === "chair") out.push({ what, x: sat ? 0 : x, z: z + (sat ? 0.07 : 0), back: sat || z < 0 ? -1 : 1, tilt: 0 });
    else out.push({ what, x: what === "step" ? x : at.some((p) => TRUNK.includes(p.part)) ? 0 : x, z, back: 1, tilt: 0 });
  }
  if (card.kit.includes("mat")) {
    const at = spots((o) => o === "floor"), z = at.map((p) => p.z);
    if (at.length) out.push({ what: "mat", x: 0, z: (Math.min(...z) + Math.max(...z)) / 2, back: 1, tilt: 0 });
  }
  return out;
}
/** Which hands hold a weight. One dumbbell is held by the working hand, or by both together. */
export function weightsOf(card: Card, side: Side | "both"): ("l" | "r" | "both")[] {
  if (card.kit.includes("dumbbells")) return ["l", "r"];
  if (!card.kit.includes("dumbbell")) return [];
  return card.sides === "one_then_other" ? [side === "left" ? "l" : "r"] : ["both"];
}

export class Kit {
  readonly solid = new THREE.Group(); readonly shade = new THREE.Group();
  private key = ""; private things = new THREE.Group(); private bells: { hand: "l" | "r" | "both"; body: THREE.Group; shade: THREE.Group }[] = []; private trash: { dispose(): void }[] = [];
  /** The outside of what stands here, so the picture can hold it. */
  corners: At[] = [];
  constructor(private U: Uniforms) { this.solid.add(this.things); }

  private mesh(g: THREE.BufferGeometry, colour: At, into: THREE.Group, casts: THREE.Group) {
    const f = <T,>(value: T) => ({ value }), m = new THREE.Mesh(g, shader(KIT_V, KIT_F, { ...this.U, uColour: f(new THREE.Vector3(...colour)) })), s = new THREE.Mesh(g, shader(KIT_SHADE_V, SHADE_F, { ...this.U, uView: this.U.uShadeM }, { side: THREE.DoubleSide }));
    m.frustumCulled = s.frustumCulled = false; m.renderOrder = 3; into.add(m); casts.add(s); this.trash.push(g, m.material as THREE.Material, s.material as THREE.Material);
    return [m, s] as const;
  }
  private clear() { for (const t of this.trash) t.dispose(); this.trash = []; this.things.clear(); this.shade.clear(); for (const b of this.bells) this.solid.remove(b.body); this.bells = []; this.corners = []; }

  /** Called for every picture. Builds only when the movement, the person or the side has changed. */
  set(card: Card, person: Person, side: Side | "both", range: Record<string, number>, bones: Skeleton, yaw: number) {
    const key = [card.id, card.version, side, JSON.stringify(person)].join(), plan = planOf(card, person, side, range);
    if (key !== this.key) { this.key = key; this.build(card, side, plan); }
    this.solid.rotation.y = this.shade.rotation.y = yaw;
    for (const b of this.bells) {
      const ends = (b.hand === "both" ? (["l", "r"] as const) : [b.hand]).map((h) => bellAt(plan, bones, h)), mid = new THREE.Vector3(), way = new THREE.Vector3(0, 1, 0);
      for (const [p, q] of ends) mid.add(new THREE.Vector3((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2).divideScalar(ends.length));
      // One weight in both hands hangs upright between them.
      if (b.hand !== "both") { const [p, q] = ends[0]; way.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]).normalize(); }
      for (const g of [b.body, b.shade]) { g.position.copy(mid); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way); }
    }
  }
  private build(card: Card, side: Side | "both", plan: Plan) {
    this.clear();
    for (const p of placesOf(card, plan)) {
      const here = new THREE.Group(), casts = new THREE.Group();
      for (const g of [here, casts]) g.position.set(p.x, 0, p.z);
      for (const { colour, boxes } of BOXES[p.what](p)) for (const b of boxes) for (const m of this.mesh(new THREE.BoxGeometry(...b.size), colour, here, casts)) { m.position.set(...b.at); m.rotation.x = b.tilt ?? 0; }
      this.things.add(here); this.shade.add(casts);
      if (p.what !== "mat") for (const x of [-0.21, 0.21]) for (const z of [-0.21, 0.21]) this.corners.push([p.x + x, 0, p.z + z], [p.x + x, p.what === "chair" ? 0.85 : p.what === "bench" ? BENCH : STEP, p.z + z]);
    }
    const { wall } = plan.surfaces;
    if (wall && card.kit.includes("wall")) {
      const g = new THREE.PlaneGeometry(2.3, 2.3), m = new THREE.Mesh(g, shader(KIT_V, WALL_F, { ...this.U }, { side: THREE.DoubleSide }));
      m.position.set(0, 1.13, wall.at * wall.out[2] - wall.out[2] * 0.004); m.rotation.y = wall.out[2] > 0 ? 0 : Math.PI; m.frustumCulled = false; m.renderOrder = 3; this.things.add(m); this.trash.push(g, m.material as THREE.Material);
    }
    for (const hand of weightsOf(card, side)) {
      const body = new THREE.Group(), shade = new THREE.Group();
      this.mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.17, 12), STEEL, body, shade);
      for (const s of [-1, 1]) for (const m of this.mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.062, 6), DARK, body, shade)) m.position.y = s * 0.088;
      this.solid.add(body); this.shade.add(shade); this.bells.push({ hand, body, shade });
    }
  }
  close() { this.clear(); }
}
