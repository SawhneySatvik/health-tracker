import { z } from "zod";

export const LANGUAGES = ["en", "hi", "bn", "ta", "te", "mr", "gu", "kn", "ml", "pa", "od"] as const;
export const Language = z.enum(LANGUAGES);
export type Language = z.infer<typeof Language>;

export const Side = z.enum(["left", "right"]);
export type Side = z.infer<typeof Side>;

/** Degrees from standing straight, arms hanging, palms in. Left and right are the mover's own. */
export const TURNS = [
  "root_pitch", "root_roll", "root_yaw",
  "hip_bend", "hip_out", "hip_turn", "knee_bend", "ankle_up", "toes_up",
  "low_back_bend", "mid_back_bend", "chest_bend", "back_side", "back_twist",
  "neck_bend", "neck_side", "neck_twist",
  "shrug", "arm_up", "arm_round", "arm_turn", "elbow_bend", "forearm_turn", "wrist_bend",
] as const;
export type Turn = (typeof TURNS)[number];
/** These come in pairs. `knee_bend` sets both, `knee_bend_l` only the mover's left. */
export const PAIRED = ["hip_bend", "hip_out", "hip_turn", "knee_bend", "ankle_up", "toes_up", "shrug", "arm_up", "arm_round", "arm_turn", "elbow_bend", "forearm_turn", "wrist_bend"] as const satisfies readonly Turn[];
export type Paired = (typeof PAIRED)[number];
export type PoseKey = Turn | `${Paired}_l` | `${Paired}_r`;
export const POSE_KEYS: readonly PoseKey[] = [...TURNS, ...PAIRED.flatMap((t) => [`${t}_l`, `${t}_r`] as const)];

export const Hand = z.enum(["open", "fist", "grip", "mudra"]);
export type Hand = z.infer<typeof Hand>;

/** Cards, health questions and concerns all use these words, so code can compare them. */
export const CONDITIONS = [
  "high_blood_pressure", "heart", "sugar_lowering_medicine", "heart_slowing_medicine", "pregnant", "just_gave_birth",
  "neck", "shoulder", "elbow", "wrist", "upper_back", "lower_back", "hip", "knee", "ankle",
  "balance", "eye_pressure", "recent_operation",
] as const;
export const Condition = z.enum(CONDITIONS);
export type Condition = z.infer<typeof Condition>;

export const Style = z.enum(["action", "outside", "inside", "picture", "feel"]);
export type Style = z.infer<typeof Style>;
export const View = z.enum(["front", "side", "back", "three_quarter", "above"]);
export type View = z.infer<typeof View>;
export const Kit = z.enum(["mat", "chair", "wall", "step", "bench", "incline_bench", "dumbbell", "dumbbells"]);
export type Kit = z.infer<typeof Kit>;
export const Base = z.enum(["standing", "seated", "kneeling", "hands_and_knees", "face_up", "face_down", "side_lying"]);
export type Base = z.infer<typeof Base>;
