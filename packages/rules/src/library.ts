// What each movement trains and how much of it is a normal amount. The card says how to do it; this says when to pick it.
import type { Card } from "@taal/cards";
import { GENTLE } from "./gate.ts";
import type { Setup } from "@taal/store";
import type { Facts } from "./types.ts";

export const PATTERNS = ["legs", "hips", "push", "back", "middle", "shoulders", "arms", "pulse", "loosen", "yoga", "breath"] as const;
export type Pattern = (typeof PATTERNS)[number];
/** `level`: 1 for a first day, 2 for someone used to it, 3 hard. A range is where to start and when to move on. */
export interface Row { pattern: Pattern; level: 1 | 2 | 3; reps?: [number, number]; seconds?: [number, number] }

const row = (pattern: Pattern, level: Row["level"], reps: [number, number]): Row => ({ pattern, level, reps });
const hold = (pattern: Pattern, level: Row["level"], seconds: [number, number]): Row => ({ pattern, level, seconds });

/** Our own judgement, in one place, until a professional has gone through it. Seconds are for one side, when a card does one side and then the other. */
export const LIBRARY: Record<string, Row> = {
  sit_to_stand: row("legs", 1, [8, 15]), squat: row("legs", 2, [8, 15]), sumo_squat: row("legs", 2, [8, 15]), wall_sit: hold("legs", 1, [15, 45]),
  reverse_lunge: row("legs", 2, [6, 12]), side_lunge: row("legs", 2, [6, 10]), split_squat: row("legs", 3, [6, 12]), calf_raise: row("legs", 1, [10, 20]),
  hip_hinge: row("hips", 1, [8, 12]), glute_bridge: row("hips", 1, [8, 15]), one_leg_bridge: row("hips", 3, [6, 12]),
  wall_push_up: row("push", 1, [8, 15]), knee_push_up: row("push", 2, [6, 12]), push_up: row("push", 3, [5, 15]), dand: row("push", 3, [5, 12]),
  superman: row("back", 1, [6, 12]), face_down_y_raise: row("back", 1, [6, 12]),
  plank: hold("middle", 2, [15, 45]), dead_bug: row("middle", 1, [6, 12]), bird_dog: row("middle", 1, [6, 10]), leg_raise: row("middle", 3, [6, 12]), mountain_climber: hold("pulse", 3, [15, 30]),
  jumping_jack: hold("pulse", 2, [20, 40]), high_knees: hold("pulse", 2, [20, 40]),
  goblet_squat: row("legs", 2, [8, 12]), dumbbell_reverse_lunge: row("legs", 3, [6, 10]), step_up: row("legs", 2, [6, 12]), romanian_deadlift: row("hips", 2, [8, 12]),
  floor_press: row("push", 2, [8, 12]), bench_press: row("push", 2, [8, 12]),
  shoulder_press: row("shoulders", 2, [8, 12]), side_raise: row("shoulders", 1, [8, 15]), reverse_fly: row("shoulders", 2, [8, 15]),
  bent_over_row: row("back", 3, [8, 12]), one_arm_row: row("back", 2, [8, 12]),
  overhead_triceps: row("arms", 2, [8, 12]), biceps_curl: row("arms", 1, [8, 12]), hammer_curl: row("arms", 1, [8, 12]), farmers_walk: hold("middle", 2, [20, 40]),
  surya_namaskar: row("yoga", 2, [2, 6]), easy_seat: hold("yoga", 1, [30, 90]), bound_angle: hold("yoga", 1, [30, 60]), half_lotus: hold("yoga", 3, [30, 60]), vajrasana: hold("yoga", 1, [30, 90]),
  tree: hold("yoga", 2, [15, 30]), warrior_two: hold("yoga", 2, [15, 30]), triangle: hold("yoga", 2, [15, 30]), cat_cow: row("yoga", 1, [6, 10]), child_pose: hold("yoga", 1, [30, 60]), bridge: hold("yoga", 2, [15, 30]), shavasana: hold("yoga", 1, [120, 300]),
  cobra: hold("yoga", 2, [10, 20]), downward_dog: hold("yoga", 2, [15, 30]), mountain: hold("yoga", 1, [30, 60]),
  forward_lunge: row("legs", 2, [6, 12]), curtsy_lunge: row("legs", 3, [6, 10]), bulgarian_split_squat: row("legs", 3, [6, 10]), knee_drive_step_up: row("legs", 3, [6, 10]), squat_calf_raise: row("legs", 2, [8, 12]), jump_squat: row("legs", 3, [5, 8]), one_leg_calf_raise: row("legs", 3, [5, 10]), cossack_squat: row("legs", 3, [5, 8]),
  good_morning: row("hips", 2, [8, 12]), one_leg_deadlift: row("hips", 3, [6, 10]), skater_hop: hold("pulse", 3, [10, 20]),
  one_leg_balance: hold("loosen", 1, [10, 20]), squat_to_stand: row("loosen", 2, [5, 8]), arm_circles: hold("loosen", 1, [20, 30]), leg_swings: row("loosen", 1, [8, 12]), wall_shoulder_stretch: hold("loosen", 1, [15, 30]), neck_side_stretch: hold("loosen", 1, [15, 30]), half_kneeling_hip_rock: row("loosen", 1, [6, 10]), open_book: row("loosen", 1, [5, 8]),
  incline_push_up: row("push", 2, [6, 12]), diamond_push_up: row("push", 3, [4, 10]), fire_hydrant: row("hips", 1, [8, 12]), donkey_kick: row("hips", 1, [8, 12]), frog_pump: row("hips", 1, [10, 20]),
  hollow_hold: hold("middle", 3, [10, 30]), crunch: row("middle", 1, [8, 15]), bicycle_crunch: row("middle", 3, [8, 16]), russian_twist: row("middle", 2, [8, 16]), side_plank: hold("middle", 2, [10, 30]),
  front_raise: row("shoulders", 1, [8, 12]), push_press: row("shoulders", 3, [6, 10]), arnold_press: row("shoulders", 3, [8, 12]), shrug: row("shoulders", 1, [10, 15]), thruster: row("legs", 3, [6, 10]), dumbbell_sumo_squat: row("legs", 2, [8, 12]), kickstand_deadlift: row("hips", 3, [6, 10]),
  side_bend: row("middle", 1, [8, 12]), suitcase_carry: hold("middle", 2, [20, 40]), chest_fly: row("push", 2, [8, 12]), concentration_curl: row("arms", 2, [8, 12]), zottman_curl: row("arms", 3, [6, 10]), triceps_kickback: row("arms", 2, [8, 12]),
  belly_breath: hold("breath", 1, [180, 300]), box_breath: hold("breath", 2, [180, 300]), anulom_vilom: hold("breath", 1, [90, 150]), bhramari: hold("breath", 1, [120, 300]),
};
/** Never picked by a plan. Someone asks for it, or works towards it. */
export const ON_REQUEST = ["half_lotus"];
/** Jumps, and fast work with weights. Only for someone who has been active for three months, and never with a heart, knee or pregnancy note. The code holds this, whatever a card says. */
export const JUMPS = ["jump_squat", "skater_hop", "thruster"];
export const NO_JUMPS_WITH = ["heart", "high_blood_pressure", "heart_slowing_medicine", "knee", "pregnant", "just_gave_birth"] as const;
/** Too much for someone who is new to it, or still waiting for a doctor's yes. */
export const tooSoon = (id: string, who: { setup: Pick<Setup, "screen">; facts: Pick<Facts, "gate"> }) => JUMPS.includes(id) && (who.setup.screen[7] !== true || who.facts.gate !== "go");

/** Every muscle this movement works hard at some moment. */
export const mainOf = (card: Card): string[] => [...new Set(card.moments.flatMap((m) => m.muscles.main))];
/** What each kind of movement is there to train. The belly braces in almost everything, and bracing needs no day of rest. */
const TRAINS: Record<Pattern, readonly string[]> = {
  legs: ["thigh_front", "thigh_inner", "thigh_outer", "buttocks", "calf"], hips: ["thigh_back", "buttocks"], push: ["chest", "arm_back", "shoulders"], back: ["back", "upper_back"],
  middle: ["belly", "side_belly"], shoulders: ["shoulders"], arms: ["arm_front", "arm_back", "forearm"], pulse: [], loosen: [], yoga: [], breath: [],
};
/** The muscles that need a day of rest after this one. */
export const tires = (card: Card): string[] => { const row = LIBRARY[card.id]; return row ? mainOf(card).filter((m) => TRAINS[row.pattern].includes(m)) : mainOf(card); };
/** What it is good for, in the words a person would use. */
export const worksOn = (card: Card): string[] => { const own = tires(card); return own.length ? own : mainOf(card); };
/** Something every home and gym has. A mat is nice, never needed. */
const ALWAYS_THERE: Record<string, string[]> = { home: ["wall", "chair", "mat"], gym: ["wall", "chair", "mat", "step", "bench", "incline_bench", "dumbbell", "dumbbells"], outside: ["mat"] };
export const canDo = (card: Card, place: string, kit: readonly string[]) =>
  card.kit.every((k) => ALWAYS_THERE[place].includes(k) || kit.includes(k) || (k === "dumbbell" && kit.includes("dumbbells")));
export const isGentle = (id: string) => GENTLE.includes(id);
