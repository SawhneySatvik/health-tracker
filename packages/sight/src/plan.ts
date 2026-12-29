import { isArm, KEYS, type Key, type Shape, type View } from "./shape.ts";

/** The one thing that is put right, once it is seen twice: its name on the card, and where it begins. Either how a joint is held at the far end, or how quickly the way back is over. */
export type Fault = { id: string } & ({ key: Key; past: number; over: boolean; /** Looked for all the way there and back, not only at the far end. */ all?: true; /** What it is on the card before they begin. Where it is there, the mistake is measured from how they stood themselves: a phone that leans, or feet a little wider apart, is no mistake. */ from?: number; /** Short of this it is meant so, because the card allows it. */ meant?: number } | { quick: number });
/** What the counter knows of one movement. It is worked out from its card by `pnpm sight:plan`, and nobody writes it by hand. */
export interface Plan {
  /** Where the camera has to stand to see it. */
  view: View;
  /** How the body is held before, and at the far end. A movement whose sides take turns has two far ends, because the leg that is nearer goes first or stays. */
  start: Shape; ends: Shape[];
  /** Only where each side begins differently, one for each far end: with the left foot in front, or the right. */
  starts?: Shape[];
  /** How much of the way there makes a whole one. Less where the card itself allows less. */
  whole: number;
  /** Only for a quick one: the shortest that there and back may take, in milliseconds. */
  least?: number;
  /** Where a joint has to stay nearer than `STAYS` says, because another movement looks the same but for it. */
  stays?: Shape;
  fault?: Fault;
}

/** Less than this, and a joint doesn't really take part. The legs open less than an arm does. */
const PART = 25, OPEN = 12;
export const moves = (k: Key, by: number) => Math.abs(by) >= (k === "apart" || k === "shift" ? OPEN : PART);
/** How far these may go in a movement they have no part in. More is another movement: legs that jump apart are no side raise, and hips that sink are no marching. Where the arms do the work the legs are only looked at in passing, and the finder may see the thighs a little further apart. */
export const STAYS: Partial<Record<Key, number>> = { low: 22, apart: 14, shift: 16, split: 12 };
/** The hips are nearly as low as the feet: on hands and feet, or on the knees. */
export const onFloor = (plan: Plan) => (plan.start.low ?? 0) > 40 && (plan.start.knee ?? 0) < 60;
/** Where the legs do the work the hands may be anywhere: on the hips, on a wall, out in front. Held out towards the camera they are only noise. On the floor one leg hides the other, and the finder puts the knees anywhere. */
export function keysOf(plan: Plan): Key[] {
  const all = KEYS[plan.view], far = (k: Key) => Math.max(...plan.ends.map((e, i) => Math.abs((e[k] ?? 0) - ((plan.starts?.[i] ?? plan.start)[k] ?? 0)))), legs = plan.view === "side" ? far("knee") >= 40 || far("hip") >= 40 : !all.some((k) => isArm(k) && far(k) >= PART);
  return all.filter((k) => (!legs || !isArm(k)) && !((k === "split" || k === "knee") && onFloor(plan)));
}
