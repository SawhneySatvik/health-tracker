import { PAIRED, TURNS, type Hand, type Paired, type PoseKey, type Turn } from "@taal/cards";
import { BONES, FINGER_BONES, PARENT, SIDES, hand, tag } from "./bones.ts";
import { STILL, add, chain, clamp, rx, ry, rz, sub, times, turned, undo, type Quat, type Vec } from "./math.ts";
import type { Rest } from "./rest.ts";

export type Pose = Partial<Record<PoseKey, number>>;
/** Every turn of the body, one side at a time. Nothing left out: what a card doesn't mention is 0. */
export type Degrees = Record<Exclude<Turn, Paired> | `${Paired}_l` | `${Paired}_r`, number>;
export type DegreeKey = keyof Degrees;
export type Turned = Record<string, Quat>;
export type Placed = Record<string, { at: Vec; turn: Quat }>;

const isPaired = (t: Turn): t is Paired => (PAIRED as readonly string[]).includes(t);
export const DEGREE_KEYS = TURNS.flatMap((t): DegreeKey[] => (isPaired(t) ? [`${t}_l`, `${t}_r`] : [t as DegreeKey]));

export function degreesOf(pose: Pose): Degrees {
  const d = {} as Degrees;
  for (const t of TURNS) {
    if (isPaired(t)) for (const s of ["l", "r"] as const) d[`${t}_${s}`] = pose[`${t}_${s}`] ?? pose[t] ?? 0;
    else d[t as Exclude<Turn, Paired>] = pose[t] ?? 0;
  }
  return d;
}

/** The same pose seen in a mirror: left becomes right, and turns to the side change sign. */
export function mirrored(d: Degrees): Degrees {
  const flips = ["root_roll", "root_yaw", "back_side", "back_twist", "neck_side", "neck_twist"];
  return Object.fromEntries(DEGREE_KEYS.map((k) => {
    const other = k.replace(/_([lr])$/, (_, s) => (s === "l" ? "_r" : "_l")) as DegreeKey;
    return [k, flips.includes(k) ? -d[k] : d[other]];
  })) as Degrees;
}

/** The collar bone and shoulder blade carry about a third of an arm's lift once it passes 30 degrees. */
export const girdle = (armUp: number) => Math.max(0, armUp - 30) / 3;
/** The collar bone itself rises less than the blade turns. The rest is the blade sliding round the ribs, which only the skin shows. */
const COLLAR = 0.6;

/** How each bone is turned from where it hangs when standing, measured from the bone it hangs from. */
export function localTurns(d: Degrees, hands: Record<"l" | "r", Hand>): Turned {
  const q: Turned = {
    pelvis: chain(ry(d.root_yaw), rx(d.root_pitch), rz(-d.root_roll)),
    spine_01: chain(ry(d.back_twist * 0.15), rx(d.low_back_bend), rz(-d.back_side * 0.35)),
    spine_02: chain(ry(d.back_twist * 0.35), rx(d.mid_back_bend), rz(-d.back_side * 0.35)),
    spine_03: chain(ry(d.back_twist * 0.5), rx(d.chest_bend), rz(-d.back_side * 0.3)),
    neck_01: chain(ry(d.neck_twist * 0.5), rx(d.neck_bend * 0.5), rz(-d.neck_side * 0.5)),
    head: chain(ry(d.neck_twist * 0.5), rx(d.neck_bend * 0.5), rz(-d.neck_side * 0.5)),
  };
  for (const side of SIDES) {
    const s = tag(side), k = hand(side), up = d[`arm_up_${s}`], round = d[`arm_round_${s}`];
    const collar = collarOf(up, round, d[`shrug_${s}`], k);
    q[`clavicle_${s}`] = collar;
    // `arm_up` and `arm_round` are measured from the chest, whatever the collar bone is doing.
    q[`upperarm_${s}`] = times(undo(collar), armOf(up, round, d[`arm_turn_${s}`], k));
    q[`lowerarm_${s}`] = rx(-d[`elbow_bend_${s}`]);
    q[`hand_${s}`] = times(ry(k * d[`forearm_turn_${s}`]), rz(-k * d[`wrist_bend_${s}`]));
    for (const f of FINGER_BONES) q[`${f}_${s}`] = finger(f, hands[s], k);
    q[`thigh_${s}`] = chain(rx(-d[`hip_bend_${s}`]), rz(k * d[`hip_out_${s}`]), ry(k * d[`hip_turn_${s}`]));
    q[`calf_${s}`] = rx(d[`knee_bend_${s}`]);
    q[`foot_${s}`] = rx(-d[`ankle_up_${s}`]);
    q[`ball_${s}`] = rx(-d[`toes_up_${s}`]);
  }
  return q;
}

export const armOf = (up: number, round: number, turn: number, k: number) => chain(ry(k * round), rx(-up), ry(k * (turn - round)));

export function collarOf(up: number, round: number, shrug: number, k: number): Quat {
  const lift = girdle(up) * COLLAR + shrug, forward = Math.sin(up * (Math.PI / 180)) * Math.cos(round * (Math.PI / 180));
  return times(ry(-k * 12 * clamp(forward, -1, 1)), rz(k * lift));
}

/** Curl at the three knuckles, and how far each finger opens from its neighbour. Degrees from the easy, slightly curled hand of the data. */
const CURL: Record<Hand, Record<string, readonly [number, number, number]>> = {
  open: { thumb: [0, 0, 0], index: [0, 0, 0], middle: [0, 0, 0], ring: [0, 0, 0], pinky: [0, 0, 0] },
  fist: { thumb: [20, 30, 40], index: [70, 85, 45], middle: [75, 85, 45], ring: [78, 85, 45], pinky: [80, 80, 45] },
  grip: { thumb: [15, 25, 25], index: [48, 62, 30], middle: [54, 62, 30], ring: [58, 62, 30], pinky: [62, 58, 30] },
  mudra: { thumb: [12, 18, 25], index: [42, 45, 25], middle: [0, 0, 0], ring: [0, 0, 0], pinky: [0, 0, 0] },
};
function finger(name: string, shape: Hand, k: number): Quat {
  const [which, joint] = name.split("_0"), bend = CURL[shape][which][+joint - 1];
  return which === "thumb" ? rx(0) : rz(-k * bend);
}

/** Puts the bones end to end, starting from the hips. */
export function build(rest: Rest, local: Turned, root: Vec): Placed {
  const out: Placed = { Root: { at: [0, 0, 0], turn: STILL } };
  for (const b of BONES) {
    if (b === "Root") continue;
    const up = PARENT[b]!, turn = b === "pelvis" ? local.pelvis : times(out[up].turn, local[b]);
    const at = b === "pelvis" ? root : add(out[up].at, turned(times(out[up].turn, undo(rest.bind[up])), sub(rest.joints[b], rest.joints[up])));
    out[b] = { at, turn };
  }
  return out;
}
