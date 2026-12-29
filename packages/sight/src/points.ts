/** One of the 33 points, as the body finder gives it: across and down the picture from 0 to 1, how near it is (less is nearer), and how surely it can be seen, 0 to 1. */
export interface Point { x: number; y: number; z: number; visibility: number }
/** What was found in one picture. `at` is in milliseconds and only goes forward. */
export interface Picture {
  at: number;
  /** The picture's own size. The points are worth nothing without it: across and down are measured with different sticks. */
  width: number; height: number;
  points: readonly Point[];
  /** The same points in the room, in metres. Only for whether the person stands side-on. */
  world?: readonly Point[];
  /** How many people were found, if the finder was asked. */
  people?: number;
}
export type Side = "left" | "right";
export type Spot = readonly [x: number, y: number];

export const NOSE = 0;
/** Where each joint is among the 33. */
export const JOINTS = {
  left: { ear: 7, shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, toe: 31 },
  right: { ear: 8, shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28, toe: 32 },
} as const satisfies Record<Side, Record<string, number>>;

const degrees = (r: number) => (r * 180) / Math.PI;
export const far = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const middle = (all: readonly number[]) => { const s = [...all].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
/** As many pictures of somebody keeping still as it takes to know how they stand. */
export const ENOUGH = 5;
/** The pictures of the last so many milliseconds. A slow phone finds four in a second, and would never have enough: there the last few count, for up to twice as long. They have to be just as steady. */
export const lately = <T extends { at: number }>(all: readonly T[], ms: number): T[] => { const now = all.at(-1)!.at; return all.filter((x, i) => now - x.at <= ms || (all.length - i <= ENOUGH && now - x.at <= 2 * ms)); };

/** A point in the picture's own pixels. */
export const spot = (p: Picture, joint: number): Spot => [p.points[joint].x * p.width, p.points[joint].y * p.height];

/** How far the knee is bent: 0 is a straight leg. */
export function bendOf(p: Picture, side: Side): number {
  const j = JOINTS[side], [hip, knee, ankle] = [spot(p, j.hip), spot(p, j.knee), spot(p, j.ankle)];
  const up = [hip[0] - knee[0], hip[1] - knee[1]], down = [ankle[0] - knee[0], ankle[1] - knee[1]], long = Math.hypot(...up) * Math.hypot(...down);
  return long ? 180 - degrees(Math.acos(Math.max(-1, Math.min(1, (up[0] * down[0] + up[1] * down[1]) / long)))) : 0;
}

/** How far the line from hip to shoulder leans towards the toes: 0 is upright. */
export function leanOf(p: Picture, side: Side): number {
  const j = JOINTS[side], hip = spot(p, j.hip), shoulder = spot(p, j.shoulder), ahead = Math.sign(spot(p, j.toe)[0] - spot(p, j.ankle)[0]) || 1;
  return degrees(Math.atan2((shoulder[0] - hip[0]) * ahead, hip[1] - shoulder[1]));
}

/** From shoulder to ankle along the body. It stays the same however low someone goes. */
export function lengthOf(p: Picture, side: Side): number {
  const j = JOINTS[side], [shoulder, hip, knee, ankle] = [j.shoulder, j.hip, j.knee, j.ankle].map((i) => spot(p, i));
  return far(shoulder, hip) + far(hip, knee) + far(knee, ankle);
}

/** The side nearest the camera. */
export function nearSide(p: Picture): Side {
  const near = (s: Side) => { const j = JOINTS[s]; return p.points[j.shoulder].z + p.points[j.hip].z + p.points[j.knee].z; };
  return near("left") <= near("right") ? "left" : "right";
}

/** How far someone is turned from side-on, by their shoulders and hips in the room: 0 is side-on, 90 is facing us or away. */
export function turnedOf(p: Picture): number {
  if (!p.world) return 0;
  const { left, right } = JOINTS, w = p.world, wide = Math.abs(w[left.shoulder].x - w[right.shoulder].x) + Math.abs(w[left.hip].x - w[right.hip].x), deep = Math.abs(w[left.shoulder].z - w[right.shoulder].z) + Math.abs(w[left.hip].z - w[right.hip].z);
  return degrees(Math.atan2(wide, deep));
}
