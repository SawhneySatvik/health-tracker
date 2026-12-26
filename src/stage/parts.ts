// Where the light falls when the coach says "feel it here". A name from a card becomes bones, and the side of them that is meant.
import { SKIN_BONES } from "@taal/body";
import type { V3 } from "./looks";

/** The joints that move. The rest only help the skin follow. */
const BONES = SKIN_BONES.slice(0, SKIN_BONES.findIndex((n) => /^shoulder_a/.test(n)));

/** A pattern for the bones, how strongly each lights, and which way that part faces on the standing body. No way means all round. */
interface Spot { bones: RegExp; by: number; way?: V3 }
const FRONT: V3 = [0, 0, 1], BEHIND: V3 = [0, 0, -1];
const thigh = /^(thigh|leg_top|leg_mid|hip_c)_/, upper = /^(upperarm|arm_top|arm_mid)_/, fore = /^(lowerarm|forearm_[abc]|elbow_c)_/;
const shoulder = /^(shoulder_[abc]|arm_top)_/, seat = /^(pelvis|hip_[abc]_|leg_top_)/, trunk = /^spine_0[123]$/;

const PARTS: Record<string, readonly Spot[]> = {
  feet: [{ bones: /^(foot|ball)_/, by: 1 }], knees: [{ bones: /^knee_/, by: 1, way: FRONT }], hips: [{ bones: seat, by: 0.9 }],
  back: [{ bones: trunk, by: 1, way: BEHIND }], belly: [{ bones: /^spine_0[12]$/, by: 1, way: FRONT }], chest: [{ bones: /^(spine_03|clavicle_.)$/, by: 1, way: FRONT }],
  shoulders: [{ bones: shoulder, by: 1 }], neck: [{ bones: /^neck_01$/, by: 1 }], head: [{ bones: /^head$/, by: 0.8 }], hands: [{ bones: /^(hand|thumb|index|middle|ring|pinky)_/, by: 1 }],
  elbows: [{ bones: /^elbow_/, by: 1 }], wrists: [{ bones: /^wrist_/, by: 1 }],
  thigh_front: [{ bones: thigh, by: 1, way: FRONT }, { bones: /^knee_a_/, by: 0.5, way: FRONT }], thigh_back: [{ bones: thigh, by: 1, way: BEHIND }], buttocks: [{ bones: seat, by: 1, way: [0, -0.25, -0.97] }],
  thigh_inner: [{ bones: thigh, by: 0.8 }], thigh_outer: [{ bones: /^(hip_[abc]|leg_top)_/, by: 0.9 }], calf: [{ bones: /^(calf|ankle)_/, by: 1, way: BEHIND }], shin: [{ bones: /^calf_/, by: 1, way: FRONT }],
  lower_back: [{ bones: /^spine_01$/, by: 1, way: BEHIND }], upper_back: [{ bones: /^spine_03$/, by: 1, way: BEHIND }], side_belly: [{ bones: /^spine_0[12]$/, by: 0.9 }],
  arm_front: [{ bones: upper, by: 1, way: FRONT }], arm_back: [{ bones: upper, by: 1, way: BEHIND }], forearm: [{ bones: fore, by: 1 }],
  left_leg: [{ bones: /^(hip_[bc]|leg_top|leg_mid|thigh|knee_[abc]|calf|ankle|foot|ball)_l$/, by: 0.9 }], right_leg: [{ bones: /^(hip_[bc]|leg_top|leg_mid|thigh|knee_[abc]|calf|ankle|foot|ball)_r$/, by: 0.9 }],
  left_arm: [{ bones: /^(arm_top|arm_mid|upperarm|elbow_[abc]|lowerarm|forearm_[abc]|wrist|hand)_l$/, by: 0.9 }], right_arm: [{ bones: /^(arm_top|arm_mid|upperarm|elbow_[abc]|lowerarm|forearm_[abc]|wrist|hand)_r$/, by: 0.9 }],
  ankles: [{ bones: /^ankle_/, by: 1 }], arms: [{ bones: upper, by: 1 }],
  left_foot: [{ bones: /^(ankle|foot|ball)_l$/, by: 1 }], right_foot: [{ bones: /^(ankle|foot|ball)_r$/, by: 1 }],
};
/** `left:knees` is the left one only. A part in the middle of the body has no side, and lights as it is. */
const side = (part: string): [name: string, mine: (bone: string) => boolean] => { const [, s, name] = /^(left|right):(.+)$/.exec(part) ?? [null, null, part]; return [name, (bone) => !s || !/_[lr]$/.test(bone) || bone.endsWith(s === "left" ? "_l" : "_r")]; };
export const known = (part: string) => side(part)[0] in PARTS;

/** For each bone: how brightly it lights, and which way. Four numbers a bone. */
export function lightOn(lit: Record<string, number>, out: Float32Array): Float32Array {
  out.fill(0);
  for (const [asked, amount] of Object.entries(lit)) { const [part, mine] = side(asked); for (const spot of PARTS[part] ?? []) SKIN_BONES.forEach((name, i) => {
    const by = spot.by * amount;
    if (by <= out[i * 4] || !spot.bones.test(name) || !mine(name)) return;
    out[i * 4] = by;
    for (let a = 0; a < 3; a++) out[i * 4 + 1 + a] = spot.way?.[a] ?? 0;
  }); }
  return out;
}

/** A bone stands where its joint is, so a part between two joints needs both. */
const pair = (...names: string[]) => names.flatMap((n) => [`${n}_l`, `${n}_r`]);
const JOINTS: Record<string, string[]> = {
  ankles: pair("foot"), arms: pair("upperarm", "lowerarm"),
  knees: pair("calf"), elbows: pair("lowerarm"), wrists: pair("hand"), calf: pair("calf", "foot"), shin: pair("calf", "foot"), shoulders: pair("upperarm"), hips: ["pelvis"], buttocks: ["pelvis"], thigh_outer: pair("thigh", "calf"),
  thigh_front: pair("thigh", "calf"), thigh_back: pair("thigh", "calf"), thigh_inner: pair("thigh", "calf"), arm_front: pair("upperarm", "lowerarm"), arm_back: pair("upperarm", "lowerarm"), forearm: pair("lowerarm", "hand"),
};
/** The joints of a part, so the camera knows where to look. */
export function bonesOf(part: string): string[] {
  const [name, mine] = side(part);
  return (JOINTS[name] ?? BONES.filter((bone) => (PARTS[name] ?? []).some((s) => s.bones.test(bone)))).filter(mine);
}
