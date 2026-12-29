// What the body finder saw in a film, as the pictures it gave. tests/films.mjs writes them.
import type { Picture, Point } from "../../packages/sight/src/index.ts";

export interface Seen { move: string; name: string; reps: number; joints: number[]; seen: [number, ...number[][]][] }
export const picturesOf = ({ joints, seen }: Seen): Picture[] => seen.map(([at, ...all]) => {
  const points: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 })), world = points.map((p) => ({ ...p }));
  all.forEach(([x, y, z, visibility, wx, wy, wz], i) => { points[joints[i]] = { x, y, z, visibility }; world[joints[i]] = { x: wx, y: wy, z: wz, visibility }; });
  return { at, width: 640, height: 640, points: all.length ? points : [], world, people: all.length ? 1 : 0 };
});
