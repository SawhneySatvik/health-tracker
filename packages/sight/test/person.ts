import { JOINTS, type Picture, type Point, type Side } from "../src/index.ts";

/** A stick person seen by a camera, made up from a few angles. Nobody was filmed for these tests. */
export interface Built { shin: number; thigh: number; trunk: number; neck: number }
export const GROWN: Built = { shin: 0.245, thigh: 0.245, trunk: 0.29, neck: 0.12 }, CHILD: Built = { shin: 0.2, thigh: 0.21, trunk: 0.31, neck: 0.17 }, /** A grown-up with short legs: near the first one, but not the same. */ ANOTHER: Built = { shin: 0.235, thigh: 0.235, trunk: 0.31, neck: 0.125 };
export interface Pose {
  bend: number; lean: number;
  /** Degrees away from side-on: 0 is side-on, 90 is facing the camera. */
  turned?: number;
  faces?: Side; tall?: number; /** Where the foot stands, 0 to 1. */ x?: number; floor?: number;
  /** How they are built: from ankle to knee, to hip, to shoulder, and to the ear, in parts of their height. */
  built?: Built;
}
export const W = 480, H = 640;
const rad = (d: number) => (d * Math.PI) / 180;
/** The same numbers each time, so a test that fails, fails again. */
export const dice = (seed: number) => () => { seed = (seed * 1_664_525 + 1_013_904_223) % 4_294_967_296; return seed / 4_294_967_296; };

export function person(at: number, pose: Pose, { shake = 0, roll = () => 0.5 }: { shake?: number; roll?: () => number } = {}): Picture {
  const { bend, lean, turned = 0, faces = "right", tall = 0.72, x = 0.5, floor = 0.9, built = GROWN } = pose, size = tall * H, ahead = faces === "right" ? 1 : -1;
  // It has no arms: the squat doesn't look at them.
  // From the foot up, in parts of a body's height: how far forward and how high each joint is.
  const shin = rad(bend * 0.28), thigh = rad(bend * 0.72), trunk = rad(lean), knee = [built.shin * Math.sin(shin), 0.04 + built.shin * Math.cos(shin)], hip = [knee[0] - built.thigh * Math.sin(thigh), knee[1] + built.thigh * Math.cos(thigh)], shoulder = [hip[0] + built.trunk * Math.sin(trunk), hip[1] + built.trunk * Math.cos(trunk)];
  const joints: Record<string, number[]> = { ankle: [0, 0.04], toe: [0.13, 0.01], knee, hip, shoulder, ear: [shoulder[0] + 0.03, shoulder[1] + built.neck], nose: [shoulder[0] + 0.09, shoulder[1] + 0.1] };
  const points: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.9 })), world: Point[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0.9 }));
  const near: Side = faces; // someone facing right shows us their right side
  const put = (i: number, [forward, up]: number[], out: number, surely: number) => {
    const across = forward * Math.cos(rad(turned)) * ahead + out * Math.sin(rad(turned)), off = () => (roll() + roll() - 1) * shake;
    points[i] = { x: x + (across * size + off()) / W, y: floor - (up * size + off()) / H, z: -out * Math.cos(rad(turned)), visibility: surely };
    world[i] = { x: across * 1.7, y: -up * 1.7, z: -out * Math.cos(rad(turned)) * 1.7, visibility: surely };
  };
  for (const side of ["left", "right"] as const) for (const [name, i] of Object.entries(JOINTS[side])) if (joints[name]) put(i, joints[name], (name === "shoulder" ? 0.11 : 0.06) * (side === near ? 1 : -1), side === near ? 0.95 : name === "knee" ? 0.35 : 0.6);
  put(0, joints.nose, 0, 0.99);
  return { at, width: W, height: H, points, world };
}

export interface Rep { to?: number; lean?: number; seconds?: number; rest?: number }
/** What a person does over time: stands, then squats, one after the other. Gives the bend and the lean at each moment. */
export function squatting(reps: Rep[], { stands = 1.5, straight = 8 } = {}): { seconds: number; at: (t: number) => { bend: number; lean: number } } {
  const plan = reps.map(({ to = 100, lean = 45, seconds = 3, rest = 0.6 }) => ({ to, lean, seconds, rest })), seconds = stands + plan.reduce((s, r) => s + r.seconds + r.rest, 0) + 0.5;
  return { seconds, at: (t) => {
    let from = stands;
    for (const r of plan) {
      if (t < from) break;
      // Down in 40 parts, a short stop, up in 40.
      if (t < from + r.seconds) { const k = (t - from) / r.seconds, deep = Math.sin((Math.min(1, k / 0.4, (1 - k) / 0.4) * Math.PI) / 2) ** 2; return { bend: straight + (r.to - straight) * deep, lean: 2 + (r.lean - 2) * deep }; }
      from += r.seconds + r.rest;
    }
    return { bend: straight, lean: 2 };
  } };
}
