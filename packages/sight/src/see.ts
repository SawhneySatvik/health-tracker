import { far, JOINTS, lengthOf, nearSide, NOSE, spot, turnedOf, type Picture, type Side } from "./points.ts";

/** Why nothing is said about the movement. Each has its own line on how to stand. */
export type Unseen = "no_one" | "several" | "cut_off" | "too_far" | "too_dark_or_unclear" | "not_side";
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

/**
 * Whether this picture can be trusted: one person, side-on, the whole near side inside the picture and clear.
 * `was` is the side being watched already. It is kept, so that the angles never jump from one leg to the other.
 */
export function see(p: Picture, was?: Side): Sight {
  if (!p.points.length || p.people === 0) return { sees: false, why: "no_one" };
  if ((p.people ?? 1) > 1) return { sees: false, why: "several" };
  const side = was ?? nearSide(p), { ear, shoulder, hip, knee, ankle, toe } = JOINTS[side], sure = [shoulder, hip, knee, ankle];
  const inside = (i: number, room: number) => { const { x, y } = p.points[i]; return x > room && x < 1 - room && y > room && y < 1 - room; };
  if ([NOSE, ear, ...sure, toe].some((i) => !inside(i, 0) || (p.points[i].visibility < SURE && !inside(i, EDGE)))) return { sees: false, why: "cut_off" };
  if (spot(p, ear)[1] < HAIR * far(spot(p, ear), spot(p, shoulder))) return { sees: false, why: "cut_off" };
  if (lengthOf(p, side) < SMALL * p.height) return { sees: false, why: "too_far" };
  if (sure.some((i) => p.points[i].visibility < SURE)) return { sees: false, why: "too_dark_or_unclear" };
  if (turnedOf(p) > (was ? STILL_SIDE : TURNED)) return { sees: false, why: "not_side" };
  return { sees: true, side };
}
