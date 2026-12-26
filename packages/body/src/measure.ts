import { SIDES, hand, tag } from "./bones.ts";
import { RAD, chain, clamp, dot, long, rx, ry, scale, sub, swingTwist, times, turned, undo, unit, type Quat, type Vec } from "./math.ts";
import type { Degrees } from "./turns.ts";
import type { Skeleton } from "./types.ts";

/** Degrees, plus the small sideways tips of foot and hand that only the contact solver uses. */
export type Measured = Degrees & Record<"foot_side_l" | "foot_side_r" | "hand_side_l" | "hand_side_r", number>;

const DEG = 1 / RAD, UP: Vec = [0, 1, 0];
const spin = (q: Quat, axis: 1 | 2) => wrap(2 * Math.atan2(q[axis], q[3]) * DEG);
const wrap = (d: number) => (d > 180 ? d - 360 : d <= -180 ? d + 360 : d);

/**
 * Reads the degrees back from bones. The solver turns limbs so that hands and feet reach what they touch,
 * so this is what the body really does. Shrug and turns of the back are never changed by it: they come from `asked`.
 */
export function measure(b: Skeleton, asked: Degrees): Measured {
  const out: Measured = { ...asked, foot_side_l: 0, foot_side_r: 0, hand_side_l: 0, hand_side_r: 0 };
  const local = (bone: string, from: string) => times(undo(b[from].turn), b[bone].turn);
  const root = facing(b.pelvis.turn);
  out.root_pitch = root.pitch; out.root_yaw = root.yaw; out.root_roll = root.roll;
  const lean = (bone: string, from: string) => facing(local(bone, from)).pitch;
  out.low_back_bend = lean("spine_01", "pelvis"); out.mid_back_bend = lean("spine_02", "spine_01"); out.chest_bend = lean("spine_03", "spine_02");
  out.neck_bend = lean("neck_01", "spine_03") + lean("head", "neck_01");
  for (const side of SIDES) {
    const s = tag(side), k = hand(side);
    const thigh = local(`thigh_${s}`, "pelvis"), [x, y, z] = [turned(thigh, [1, 0, 0]), turned(thigh, UP), turned(thigh, [0, 0, 1])];
    out[`hip_bend_${s}`] = Math.atan2(-y[2], y[1]) * DEG;
    out[`hip_out_${s}`] = k * Math.asin(clamp(-y[0], -1, 1)) * DEG;
    out[`hip_turn_${s}`] = k * Math.atan2(z[0], x[0]) * DEG;
    out[`knee_bend_${s}`] = wrap(2 * Math.atan2(local(`calf_${s}`, `thigh_${s}`)[0], local(`calf_${s}`, `thigh_${s}`)[3]) * DEG);
    const foot = facing(local(`foot_${s}`, `calf_${s}`));
    out[`ankle_up_${s}`] = -foot.pitch; out[`foot_side_${s}`] = Math.hypot(foot.roll, foot.yaw);
    out[`toes_up_${s}`] = -facing(local(`ball_${s}`, `foot_${s}`)).pitch;

    const arm = local(`upperarm_${s}`, "spine_03"), way = turned(arm, [0, -1, 0]), up = Math.acos(clamp(-way[1], -1, 1)) * DEG;
    const round = Math.hypot(way[0], way[2]) < 0.02 ? 0 : Math.atan2(k * way[0], way[2]) * DEG;
    out[`arm_up_${s}`] = up; out[`arm_round_${s}`] = round < -90 ? round + 360 : round;
    out[`arm_turn_${s}`] = k * spin(times(undo(chain(ry(k * round), rx(-up), ry(-k * round))), arm), 1);
    const fore = turned(local(`lowerarm_${s}`, `upperarm_${s}`), [0, -1, 0]);
    out[`elbow_bend_${s}`] = Math.atan2(fore[2], -fore[1]) * DEG;
    const { swing, twist } = swingTwist(local(`hand_${s}`, `lowerarm_${s}`), UP), tip = turned(undo(twist), turns(swing));
    out[`forearm_turn_${s}`] = k * spin(twist, 1); out[`wrist_bend_${s}`] = -k * tip[2]; out[`hand_side_${s}`] = tip[0];
  }
  return out;
}

/** Undoes "face this way, then lean, then tip": the order of `localTurns`. Leaning past 90 keeps counting. */
function facing(q: Quat) {
  const z = turned(q, [0, 0, 1]), level = Math.hypot(z[0], z[2]), over = z[2] < 0 ? -1 : 1;
  const yaw = level < 0.02 ? 0 : Math.atan2(over * z[0], over * z[2]) * DEG, pitch = Math.atan2(-z[1], over * level) * DEG;
  return { yaw, pitch, roll: -spin(times(undo(times(ry(yaw), rx(pitch))), q), 2) };
}
/** A turn as one axis, as long as the turn in degrees. */
function turns(q: Quat): Vec {
  const s = q[3] < 0 ? -1 : 1, v: Vec = [q[0] * s, q[1] * s, q[2] * s];
  return scale(unit(v), 2 * Math.atan2(long(v), q[3] * s) * DEG);
}

/** The angle at a joint between two others, in degrees. */
export const angleAt = (a: Vec, joint: Vec, b: Vec) => Math.acos(clamp(dot(unit(sub(a, joint)), unit(sub(b, joint))), -1, 1)) * DEG;
