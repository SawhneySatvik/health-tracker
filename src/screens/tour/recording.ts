"use client";
// Two of the films that tried out the counter, one after the other: two jumping jacks with the arms only half way up, then four good ones. The points beside it are what the body finder saw in them.
import type { Picture, Point } from "@taal/sight";

export const FILM = "/tour/jack.mp4", MOVE = "jumping_jack";
/** The first point below the face, and how many there are from there on. */
const BODY = 11;
export const DOTS = 16;
export interface Seen { joints: number[]; seen: [number, ...number[][]][] }
interface Now { reps: number; cue: boolean; joints: readonly Point[] }

/** As the finder gives them, 33 points to a picture. */
export const picturesOf = ({ joints, seen }: Seen): Picture[] => seen.map(([at, ...all]) => {
  const points: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 })), world = points.map((p) => ({ ...p }));
  all.forEach(([x, y, z, visibility, wx, wy, wz], i) => { points[joints[i]] = { x, y, z, visibility }; world[joints[i]] = { x: wx, y: wy, z: wz, visibility }; });
  return { at, width: 640, height: 640, points: all.length ? points : [], world, people: all.length ? 1 : 0 };
});

/** The real counter, run along the film. Going back in the film counts anew. */
export class Counting {
  private next = 0; private counter: { look(p: Picture): { reps: number; cue?: string } }; private now: Now = { reps: 0, cue: false, joints: [] };
  private constructor(private pictures: Picture[], private joints: number[], private make: () => Counting["counter"]) { this.counter = make(); }
  static async open(): Promise<Counting> {
    const [{ Reps }, { planFor }, seen] = await Promise.all([import("@taal/sight"), import("@/sight/plans"), import("./jack.json")]), all = seen.default as unknown as Seen, plan = planFor(MOVE);
    if (!plan) throw new Error("no plan"); return new Counting(picturesOf(all), all.joints.filter((j) => j >= BODY), () => new Reps(plan));
  }
  /** Everything seen until then. */
  until(ms: number): Now {
    if (this.next && this.pictures[this.next - 1].at > ms) { this.next = 0; this.counter = this.make(); this.now = { reps: 0, cue: false, joints: [] }; }
    while (this.next < this.pictures.length && this.pictures[this.next].at <= ms) { const p = this.pictures[this.next++], f = this.counter.look(p); this.now = { reps: f.reps, cue: Boolean(f.cue), joints: this.joints.map((j) => p.points[j]).filter(Boolean) }; }
    return this.now;
  }
}
