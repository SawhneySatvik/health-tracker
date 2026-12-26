import type { Hand } from "@taal/cards";
import { sub } from "./math.ts";
import { restOf } from "./rest.ts";
import { onSkin, skinMoves } from "./skin.ts";
import { build, degreesOf, localTurns, type Pose } from "./turns.ts";
import type { Person, Skeleton } from "./types.ts";

/** A pose with no card: set down so its lowest point touches the floor. For pictures and tests. */
export function posed(pose: Pose, person: Person, hands: Hand = "open"): Skeleton {
  const rest = restOf(person), local = localTurns(degreesOf(pose), { l: hands, r: hands });
  const bones = build(rest, local, [0, 1, 0]), moves = skinMoves(rest, bones);
  const low = Math.min(...rest.marks.map((m) => onSkin(moves, m)[1]));
  for (const b of Object.keys(bones)) if (b !== "Root") bones[b].at = sub(bones[b].at, [0, low, 0]);
  return bones;
}
