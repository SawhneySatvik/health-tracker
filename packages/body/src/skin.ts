import { EXTRAS } from "./frame.ts";
import { BONES, PARENT } from "./bones.ts";
import { STILL, add, part, sub, swingTwist, times, turned, undo, unit, type Quat, type Vec } from "./math.ts";
import type { Rest } from "./rest.ts";
import type { Skeleton } from "./types.ts";

/** The bones the skin follows: the 53, then those in between. The numbers in `person.bin` point into this list. */
export const SKIN_BONES: readonly string[] = [...BONES, ...EXTRAS.map((e) => e[0])];
/** Moves a point of the drawn body: turn it about `from`, then set it down at `to`. */
export interface Move { turn: Quat; from: Vec; to: Vec }

const TIP: Record<string, string> = { upperarm: "lowerarm", lowerarm: "hand", thigh: "calf", calf: "foot", foot: "ball" };

export function skinMoves(rest: Rest, bones: Skeleton): Move[] {
  const moved = (b: string): Quat => times(bones[b].turn, undo(rest.bind[b]));
  const all: Move[] = BONES.map((b) => ({ turn: b === "Root" ? STILL : moved(b), from: rest.joints[b], to: bones[b].at }));
  for (const [, parent, bone, bend, twist] of EXTRAS) {
    // A hand's twist runs along the forearm. Everything else twists about its own length.
    const [name, s] = bone.split("_"), shaft = name === "hand" ? "lowerarm" : name, tip = TIP[shaft];
    const axis = unit(sub(rest.joints[`${tip}_${s}`], rest.joints[`${shaft}_${s}`]));
    const a = moved(parent), split = swingTwist(times(undo(a), moved(bone)), axis);
    all.push({ turn: times(a, times(part(split.swing, bend), part(split.twist, twist))), from: rest.joints[bone], to: bones[bone].at });
  }
  return all;
}
export const movePoint = (m: Move, p: Vec): Vec => add(turned(m.turn, sub(p, m.from)), m.to);
export function onSkin(moves: Move[], mark: { on: readonly number[]; by: readonly number[]; at: Vec }): Vec {
  let out: Vec = [0, 0, 0];
  mark.on.forEach((b, i) => { const p = movePoint(moves[b], mark.at), w = mark.by[i]; out = add(out, [p[0] * w, p[1] * w, p[2] * w]); });
  return out;
}
export { PARENT };
