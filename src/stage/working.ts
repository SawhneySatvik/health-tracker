// Which side works when only one side does. A card says which muscles work, not whose leg they are on, and it is drawn with one side; the other side is its mirror.
// Read from the poses of the cards, movement by movement: the front leg of a lunge, the lifted leg of a donkey kick, the standing leg of a one-leg deadlift.
type Side = "left" | "right";
/** For a card as it is drawn: a side for every muscle, or for the muscles named. `*` stands for every moment, and a moment of its own goes before it. What isn't here works on both sides, or in the middle. */
type Works = Side | Partial<Record<string, Side>>;
const legs = (s: Side) => ({ thigh_front: s, thigh_back: s, thigh_inner: s, thigh_outer: s, buttocks: s, calf: s, shin: s, hips: s, feet: s });

export const WORKS: Record<string, Partial<Record<string, Works>>> = {
  // the front leg, or the one that is bent
  bulgarian_split_squat: { "*": "left" }, split_squat: { "*": "left" }, curtsy_lunge: { "*": "left" }, forward_lunge: { "*": "left" }, reverse_lunge: { "*": "left" }, dumbbell_reverse_lunge: { "*": "left" }, kickstand_deadlift: { "*": legs("left") },
  cossack_squat: { "*": "left" }, side_lunge: { "*": { thigh_front: "left", buttocks: "left", thigh_inner: "right" } }, warrior_two: { "*": legs("left"), set_up: {} }, triangle: { "*": { thigh_back: "left" } },
  surya_namaskar: { step_back: "right", lunge: "right", lunge_back: "left", feet_together: { thigh_front: "left" } },
  // the leg on the step
  step_up: { "*": legs("left"), tall: {} }, knee_drive_step_up: { "*": legs("left") },
  // the leg that stands
  one_leg_deadlift: { "*": "left" }, one_leg_calf_raise: { "*": "left" }, one_leg_balance: { "*": "left" }, one_leg_bridge: { "*": legs("left"), set_up: {} }, tree: { "*": "right" }, suitcase_carry: { "*": { forearm: "left" }, far_step: { buttocks: "left" } },
  skater_hop: { "*": "left", land: "right", push_back: "right", hop_back: "right" },
  // the leg or arm that is lifted
  donkey_kick: { "*": "left" }, fire_hydrant: { "*": "left" }, high_knees: { knee_up: legs("left") }, mountain_climber: { knee_in: legs("left") }, bird_dog: { reach: legs("right"), long: legs("right") }, superman: { lift: legs("right"), top: legs("right") },
  leg_swings: { swing_front: "left", swing_back: "left" }, half_lotus: { lift_foot: "left", set_down: "left", take_out: "left" }, half_kneeling_hip_rock: { "*": legs("right"), rock_back: { buttocks: "right", thigh_front: "left" } },
  concentration_curl: { "*": "left" }, one_arm_row: { "*": { arm_front: "left", shoulders: "left" } }, open_book: { "*": { shoulders: "left" } }, wall_shoulder_stretch: { "*": { shoulders: "left" } },
};

/** The part to light for a muscle that works now, on the side that does it: `left:buttocks`, or only `buttocks` where both do. */
export function workingPart(card: { id: string }, moment: string, side: Side | "both", muscle: string): string {
  if (/^(left|right)(:|_)/.test(muscle)) return muscle;
  const all = WORKS[card.id], works = all?.[moment] ?? all?.["*"], drawn = typeof works === "string" ? works : works?.[muscle];
  return drawn ? `${drawn === "left" === (side !== "right") ? "left" : "right"}:${muscle}` : muscle;
}
