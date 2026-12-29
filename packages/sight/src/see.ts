import { far, JOINTS, lengthOf, nearSide, NOSE, spot, turnedOf, type Picture, type Side } from "./points.ts";
import type { View } from "./shape.ts";

/** Why nothing is said about the movement. Each has its own line on how to stand. */
export type Unseen = "no_one" | "several" | "cut_off" | "too_far" | "too_dark_or_unclear" | "not_side" | "not_front" | /** All of the body is there, but for the hands. */ "hands";
export type Sight = { sees: true; side: Side } | { sees: false; why: Unseen };

/** A joint less sure than this is a guess of the finder's: behind something, in the dark, or outside the picture. */
const SURE = 0.6;
/** So close to the edge, a joint that isn't sure is taken to be outside. */
const EDGE = 0.06;
/** The top of the head is above the ear by this much of the way from ear to shoulder. With it outside, the finder still gives every point, and puts the feet at the knees. */
const HAIR = 0.6;
/** From shoulder to ankle, as a part of the picture's height. Smaller is too few pixels to tell an angle from. Google's own notes stop at 4 metres. */
const SMALL = 0.22;
/** Turned further than this from side-on, a bent knee looks straighter than it is. Someone already being watched may turn a little more, so that the answer doesn't jump to and fro. */
const TURNED = 35, STILL_SIDE = 45;

/** An arm that hangs beside the body is less sure than a leg. */
const SURE_ARM = 0.4;

/**
 * Whether this picture can be trusted: one person, side-on, the whole near side inside the picture and clear.
 * Some movements are watched from the front, and then both sides have to be there. `arms`: they are part of the movement.
 * `was` is the side being watched already. It is kept, so that the angles never jump from one leg to the other.
 */
export function see(p: Picture, was?: Side, { view = "side", arms = false }: { view?: View; arms?: boolean } = {}): Sight {
  if (!p.points.length || p.people === 0) return { sees: false, why: "no_one" };
  if ((p.people ?? 1) > 1) return { sees: false, why: "several" };
  const front = view === "front", side = was ?? (front ? "left" : nearSide(p)), { ear, shoulder, toe } = JOINTS[side], both = front ? [JOINTS.left, JOINTS.right] : [JOINTS[side]], sure = both.flatMap((j) => [j.shoulder, j.hip, j.knee, j.ankle]), hands = arms ? both.flatMap((j) => [j.elbow, j.wrist]) : [];
  const inside = (i: number, room: number) => { const { x, y } = p.points[i]; return x > room && x < 1 - room && y > room && y < 1 - room; };
  const out = (i: number) => !inside(i, 0) || (p.points[i].visibility < SURE && !inside(i, EDGE));
  if ([NOSE, ear, ...sure, toe].some(out)) return { sees: false, why: "cut_off" };
  if (spot(p, ear)[1] < HAIR * far(spot(p, ear), spot(p, shoulder))) return { sees: false, why: "cut_off" };
  if (hands.some(out)) return { sees: false, why: "hands" };
  if (lengthOf(p, side) < SMALL * p.height) return { sees: false, why: "too_far" };
  if (sure.some((i) => p.points[i].visibility < SURE) || hands.some((i) => p.points[i].visibility < SURE_ARM)) return { sees: false, why: "too_dark_or_unclear" };
  const turned = turnedOf(p), may = was ? STILL_SIDE : TURNED;
  if ((front ? 90 - turned : turned) > may) return { sees: false, why: front ? "not_front" : "not_side" };
  return { sees: true, side };
}
