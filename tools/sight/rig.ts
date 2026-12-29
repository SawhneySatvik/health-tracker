import { poseAt, turned, type Person, type Skeleton } from "../../packages/body/src/index.ts";
import type { Card, Side } from "../../packages/cards/src/index.ts";
import { JOINTS, type Picture, type Point } from "../../packages/sight/src/index.ts";

/** Our own drawn body, as the body finder would see it if it never erred. So a card's poses can be read in the same numbers as a person's. */
export const MIDDLE: Person = { shape: "man", height_cm: 168, build: 0.5, muscle: 0.5, curves: 0.5, skin: "", hair: "", wear: "" };
export interface Camera { /** Degrees round them: 0 is in front, 90 at their left side, -90 at their right. */ round: number; /** Metres away. */ far?: number; /** How high it stands, in metres. */ high?: number }
export const W = 640, H = 640;

const BONES = { shoulder: "upperarm", elbow: "lowerarm", wrist: "hand", hip: "thigh", knee: "calf", ankle: "foot", toe: "ball" } as const;
export function pictureOf(b: Skeleton, at: number, { round, far = 3.4, high = 1 }: Camera): Picture {
  const a = (round * Math.PI) / 180, points: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.9 })), world = points.map((p) => ({ ...p }));
  const put = (i: number, [x, y, z]: readonly number[]) => {
    // the camera's own right, up, and how much nearer than the middle of the body
    const right = x * Math.cos(a) - z * Math.sin(a), near = x * Math.sin(a) + z * Math.cos(a), k = 3 / (far - near) / 2.6;
    points[i] = { x: 0.5 + right * k, y: 0.5 - (y - high) * k, z: -near * 0.5, visibility: 0.95 }; world[i] = { x: right, y: -y, z: -near, visibility: 0.95 };
  };
  for (const side of ["left", "right"] as const) for (const [name, bone] of Object.entries(BONES)) put(JOINTS[side][name as keyof typeof BONES], b[`${bone}_${side[0]}`].at);
  const { at: head, turn } = b.head, on = (v: [number, number, number]) => turned(turn, v).map((x, i) => x + head[i]);
  put(0, on([0, 0.06, 0.12])); put(JOINTS.left.ear, on([0.075, 0.07, 0.01])); put(JOINTS.right.ear, on([-0.075, 0.07, 0.01]));
  return { at, width: W, height: H, points, world, people: 1 };
}
/** The card's body at the end of a moment, or on its way there. */
export const bodyAt = (card: Card, moment: string, side: Side | "both", through = 1, person = MIDDLE) => poseAt(card, { moment, through, side }, person);
/** How bent a joint really is, in the room, whichever side it is seen from. The mean of both sides where no side is named. */
export function angleBetween(b: Skeleton, key: string): number {
  const of = (s: string) => { const at = (n: string) => b[`${n}_${s}`].at, dir = (p: string, q: string) => at(q).map((x, i) => x - at(p)[i]), [u, v] = key.startsWith("knee") ? [dir("thigh", "calf"), dir("calf", "foot")] : key.startsWith("elbow") ? [dir("upperarm", "lowerarm"), dir("lowerarm", "hand")] : [dir("upperarm", "thigh"), dir("upperarm", "lowerarm")]; return (Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v))))) * 180) / Math.PI; };
  return of(key.endsWith("_r") ? "r" : "l");
}
