// Small cards for testing. They all start from the real squat, so anything not said here is as in a finished card.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readCard, type Card, type Contact, type Moment } from "@taal/cards";

const SQUAT = readCard(readFileSync(fileURLToPath(new URL("../../../content/moves/squat.yaml", import.meta.url)), "utf8"));
export const squat = (): Card => structuredClone(SQUAT);

const spot = (on: Contact["on"], side?: Contact["side"]) => (part: Contact["part"]): Contact => ({ part, on, ...(side ? { side } : {}) });
export const FEET = (["heel", "ball"] as const).map(spot("floor"));
export const LEFT_FOOT = (["heel", "ball"] as const).map(spot("floor", "left")), RIGHT_FOOT = (["heel", "ball"] as const).map(spot("floor", "right"));
export const on = (where: Contact["on"], ...parts: Contact["part"][]) => parts.map(spot(where));

type Step = Partial<Moment> & Pick<Moment, "id" | "pose" | "contacts">;
/** A card with other moments, and no words that belong to the squat. */
export function made(steps: Step[], more: Partial<Card> = {}): Card {
  const card = squat(), moments = steps.map((s): Moment => ({ ...structuredClone(SQUAT.moments[1]), first: [], hands: "open", seconds: 2, range: {}, feel: "Steady.", ...s }));
  return { ...card, id: "made_up", moments, keep: [], say: {}, mistakes: [], asks: card.asks.map((a) => ({ ...a, say: "Yes.", show: { do: "hold" as const } })), ...more };
}

const STAND = { arm_up: 8, arm_round: 60, elbow_bend: 8 };
export const plank = () => made([
  { id: "high", pose: { root_pitch: 78, arm_up: 80, arm_round: 24, wrist_bend: -78, toes_up: 75, neck_bend: -8 }, contacts: on("floor", "hand", "ball") },
  { id: "low", pose: { root_pitch: 84, arm_up: 30, arm_round: 95, elbow_bend: 88, wrist_bend: -80, toes_up: 75, neck_bend: -8 }, contacts: on("floor", "hand", "ball") },
]);
export const lunge = () => made([
  { id: "stand", pose: STAND, contacts: FEET },
  { id: "lift", pose: { ...STAND, hip_bend_r: -8, knee_bend_r: 45, ankle_up_r: -10 }, contacts: LEFT_FOOT },
  { id: "low", pose: { ...STAND, root_pitch: 8, hip_bend_l: 88, knee_bend_l: 88, ankle_up_l: 8, hip_bend_r: 0, knee_bend_r: 70, ankle_up_r: 12, toes_up_r: 68 }, contacts: [...LEFT_FOOT, { part: "ball", on: "floor", side: "right" }] },
  { id: "lift_again", pose: { ...STAND, hip_bend_r: -8, knee_bend_r: 45, ankle_up_r: -10 }, contacts: LEFT_FOOT },
  { id: "stand_again", pose: STAND, contacts: FEET },
], { sides: "one_then_other" });
export const wallSit = () => made([
  { id: "lean", pose: { hip_bend: 65, knee_bend: 59, arm_up: 10, arm_round: 60, elbow_bend: 10 }, contacts: [...FEET, ...on("wall", "back", "shoulders")] },
  { id: "sit", pose: { hip_bend: 90, knee_bend: 90, arm_up: 10, arm_round: 60, elbow_bend: 10 }, contacts: [...FEET, ...on("wall", "back", "shoulders")] },
]);
export const kneel = () => made([
  { id: "tall", pose: { knee_bend: 90, ankle_up: -45, arm_up: 8, arm_round: 60 }, contacts: on("floor", "shin") },
  { id: "all_fours", pose: { root_pitch: 88, hip_bend: 88, knee_bend: 90, ankle_up: -45, arm_up: 88, wrist_bend: -84, neck_bend: -5 }, contacts: on("floor", "shin", "hand") },
]);
export const bridge = () => made([
  { id: "flat", pose: { root_pitch: -90, hip_bend: 45, knee_bend: 110, ankle_up: 0, arm_up: 12, arm_round: 90, forearm_turn: -80 }, contacts: [...FEET, ...on("floor", "shoulders", "back", "head", "hip")] },
  { id: "up", pose: { root_pitch: -118, hip_bend: 4, knee_bend: 100, ankle_up: 5, neck_bend: 28, arm_up: 12, arm_round: 90, forearm_turn: -80 }, contacts: [...FEET, ...on("floor", "shoulders", "head")] },
]);
export const row = () => made([
  { id: "hang", hands: "grip", pose: { root_pitch: 60, hip_bend: 80, knee_bend: 25, ankle_up: 5, neck_bend: -20, arm_up: 62, arm_round: 40, elbow_bend: 10 }, contacts: FEET },
  { id: "pull", hands: "grip", pose: { root_pitch: 60, hip_bend: 80, knee_bend: 25, ankle_up: 5, neck_bend: -20, arm_up: 40, arm_round: 125, elbow_bend: 95 }, contacts: FEET },
], { kit: ["dumbbells"] });
export const stepUp = () => made([
  { id: "ready", pose: { ...STAND, hip_bend_l: 50, knee_bend_l: 58, ankle_up_l: 8 }, contacts: [...(["heel", "ball"] as const).map(spot("step", "left")), ...RIGHT_FOOT] },
  { id: "lean", pose: { ...STAND, root_pitch: 20, hip_bend_l: 75, knee_bend_l: 70, ankle_up_l: 15, hip_bend_r: 10, knee_bend_r: 5, ankle_up_r: 15 }, contacts: [...(["heel", "ball"] as const).map(spot("step", "left")), { part: "ball", on: "floor", side: "right" }] },
], { sides: "one_then_other" });
export const ALL = { plank, lunge, wallSit, kneel, bridge, row, stepUp };
