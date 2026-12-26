// A full shelf of stand-in cards: the real squat with another name, muscles and things to hold. The real cards have their own tests.
import { readFileSync } from "node:fs";
import { CONDITIONS, readCard, type Card } from "@taal/cards";
import { LIBRARY, type Pattern, type Shelf } from "../src/index.ts";

const squat = readCard(readFileSync(new URL("../../../content/moves/squat.yaml", import.meta.url), "utf8"));
const MUSCLES: Record<Pattern, string[]> = { legs: ["thigh_front", "buttocks"], hips: ["buttocks", "thigh_back"], push: ["chest"], back: ["upper_back"], middle: ["belly"], shoulders: ["shoulders"], arms: ["arm_front"], pulse: ["calf"], loosen: ["hips"], yoga: ["back"], breath: ["belly"] };
const PART: Partial<Record<Pattern, (typeof CONDITIONS)[number][]>> = { legs: ["knee"], hips: ["lower_back"], push: ["shoulder", "wrist"], back: ["lower_back"], shoulders: ["shoulder"], pulse: ["knee", "ankle", "high_blood_pressure"], arms: ["elbow"] };
const WEIGHTS = ["goblet_squat", "dumbbell_reverse_lunge", "step_up", "romanian_deadlift", "floor_press", "bench_press", "shoulder_press", "side_raise", "reverse_fly", "bent_over_row", "one_arm_row", "overhead_triceps", "biceps_curl", "hammer_curl", "farmers_walk", "front_raise", "push_press", "arnold_press", "thruster", "dumbbell_sumo_squat", "kickstand_deadlift", "shrug", "side_bend", "chest_fly", "concentration_curl", "zottman_curl", "triceps_kickback", "suitcase_carry"];
const EASIER: Record<string, string> = { squat: "sit_to_stand", goblet_squat: "squat", split_squat: "sit_to_stand", push_up: "wall_push_up", knee_push_up: "wall_push_up", sumo_squat: "sit_to_stand" };

export const cards: Card[] = Object.entries(LIBRARY).map(([id, row]) => {
  const weight = WEIGHTS.includes(id), use = EASIER[id], easy = row.level === 1;
  return {
    ...squat, id, group: row.pattern === "breath" ? "breath" : row.pattern === "yoga" ? "yoga" : weight ? "dumbbell" : "gym",
    kit: weight ? ["dumbbells" as const] : [],
    moments: squat.moments.map((m) => ({ ...m, muscles: { main: MUSCLES[row.pattern], help: [] } })),
    caution: easy ? [] : [...(PART[row.pattern] ?? []).map((who) => (use ? { who, do: "easier" as const, use } : { who, do: "avoid" as const })), { who: "pregnant" as const, do: "ask_doctor" as const }],
    not_today: ["recent_operation" as const], easier: use ? [{ to: use, why: "Easier" }] : [], harder: [],
  };
});
export const shelf = (o: Partial<Shelf> = {}): Shelf => ({ cards, small: [
  { id: "curd_at_lunch", holds: ["milk"], food_types: ["veg", "egg", "all", "jain"], helps: "protein" },
  { id: "handful_peanuts", holds: ["peanut"], food_types: ["veg", "egg", "all", "vegan"], helps: "protein" },
  { id: "water_with_meals", holds: [], food_types: ["veg", "egg", "all", "jain", "vegan"], helps: "water" },
], past: () => [], ...o });
