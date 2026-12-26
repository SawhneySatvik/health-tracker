import type { Turn } from "@taal/cards";
import { DEGREE_KEYS, type DegreeKey, type Degrees } from "./turns.ts";

/**
 * How far each joint goes, in degrees: least, most.
 * "usual" is the normal range printed by the American Academy of Orthopaedic Surgeons (Joint Motion, 1965), which clinics still use.
 * "deep" goes past it to what practised, healthy people reach in full squats, kneeling and yoga. Those numbers are our judgement.
 * They say what a body can do, not what a beginner should: a card's own `range` is always narrower.
 */
export const LIMITS: Record<Turn, readonly [number, number]> = {
  // Where the whole body faces, not a joint.
  root_pitch: [-180, 180], root_roll: [-180, 180], root_yaw: [-360, 360],
  hip_bend: [-30, 145],        // usual -30 to 120. deep: a full squat or child's pose folds to about 140
  hip_out: [-30, 60],          // usual -30 to 45. deep: easy seat and warrior two
  hip_turn: [-45, 75],         // usual -45 to 45. deep: with the hip bent, sitting cross-legged or in lotus
  knee_bend: [0, 160],         // usual 0 to 135. deep: sitting on the heels
  ankle_up: [-55, 42],         // usual -50 to 20 with no weight on it. deep: 35 to 40 standing on it, knee bent
  toes_up: [-40, 90],          // usual -45 to 70. deep: tucked toes in a plank
  low_back_bend: [-25, 45],    // usual for the whole lower back is about -25 to 60, shared here with the middle
  mid_back_bend: [-20, 30],    // the ribs hold this part stiffer. ours
  chest_bend: [-20, 30],       // as above. ours
  back_side: [-45, 45],        // usual 35 each way for chest and lower back together. deep: triangle
  back_twist: [-60, 60],       // usual 45 each way. deep: a seated twist
  neck_bend: [-60, 55],        // usual -45 to 45, more in the young
  neck_side: [-45, 45],        // usual 45 each way
  neck_twist: [-80, 80],       // usual 60 to 80 each way
  shrug: [-10, 30],            // the collar bone rises about 30 at its inner end
  arm_up: [0, 180],            // usual 180, blade and collar bone included. Behind the body: see `behind`
  arm_round: [-60, 180],       // 135 and past is reaching behind. Across the chest about 45 to 60. ours
  arm_turn: [-95, 100],        // usual -70 to 90. deep: hand behind the back
  elbow_bend: [0, 155],        // usual 0 to 150
  forearm_turn: [-90, 90],     // usual 80 each way
  wrist_bend: [-90, 85],       // usual -70 to 80. deep: a hand flat on the floor with a straight arm, 85 to 90
};
/** An arm lifted behind the body stops at about 60. */
const BEHIND = 60;
/** The foot also tips and swings a little from side to side. No card sets this. The contact solver uses it to lay a foot flat. Usual 35 in, 15 out. */
export const FOOT_SIDE = 32;
/** The hand tips toward the little finger 30 to 40 degrees. The same: only the solver uses it. */
export const HAND_SIDE = 40;

export interface Past { key: string; is: number; limit: number }
export function pastLimits(d: Degrees): Past[] {
  const out: Past[] = [];
  for (const k of DEGREE_KEYS) {
    const [low, high] = LIMITS[k.replace(/_[lr]$/, "") as Turn];
    if (d[k] < low) out.push({ key: k, is: d[k], limit: low });
    else if (d[k] > high) out.push({ key: k, is: d[k], limit: high });
  }
  for (const s of ["l", "r"] as const) {
    const up: DegreeKey = `arm_up_${s}`;
    if (d[`arm_round_${s}`] > 135 && d[up] > BEHIND) out.push({ key: up, is: d[up], limit: BEHIND });
  }
  return out;
}

/** Refuses a pose no healthy joint makes, and names the joint. */
export function mustBePossible(d: Degrees, where: string) {
  const [p] = pastLimits(d);
  if (p) throw new Error(`${where}: ${p.key} is ${Math.round(p.is)} degrees, and it stops at ${p.limit}`);
}
