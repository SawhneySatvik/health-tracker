import type { Side } from "@taal/cards";

export const SIDES = ["left", "right"] as const satisfies readonly Side[];
export const tag = (side: Side) => (side === "left" ? "l" : "r");
/** +1 on the mover's left, -1 on the right. Turns that open to the side flip with it. */
export const hand = (side: Side) => (side === "left" ? 1 : -1);

const FINGERS = ["thumb", "index", "middle", "ring", "pinky"] as const;
const limb = (s: "l" | "r"): [string, string][] => [
  [`clavicle_${s}`, "spine_03"], [`upperarm_${s}`, `clavicle_${s}`], [`lowerarm_${s}`, `upperarm_${s}`], [`hand_${s}`, `lowerarm_${s}`],
  ...FINGERS.flatMap((f): [string, string][] => [[`${f}_01_${s}`, `hand_${s}`], [`${f}_02_${s}`, `${f}_01_${s}`], [`${f}_03_${s}`, `${f}_02_${s}`]]),
  [`thigh_${s}`, "pelvis"], [`calf_${s}`, `thigh_${s}`], [`foot_${s}`, `calf_${s}`], [`ball_${s}`, `foot_${s}`],
];
/** The 53 bones and what each hangs from, parents first. */
export const TREE: readonly (readonly [bone: string, parent: string | null])[] = [
  ["Root", null], ["pelvis", "Root"], ["spine_01", "pelvis"], ["spine_02", "spine_01"], ["spine_03", "spine_02"], ["neck_01", "spine_03"], ["head", "neck_01"],
  ...limb("l"), ...limb("r"),
];
export const BONES = TREE.map(([b]) => b);
export const PARENT: Readonly<Record<string, string | null>> = Object.fromEntries(TREE);
export const FINGER_BONES = FINGERS.flatMap((f) => [1, 2, 3].map((i) => `${f}_0${i}`));
export const mirrorBone = (b: string) => b.replace(/_([lr])$/, (_, s) => (s === "l" ? "_r" : "_l"));
