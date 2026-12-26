import { EXTRAS } from "./frame.ts";
import { BONES, PARENT } from "./bones.ts";
import { LIMITS } from "./limits.ts";
import { RAD, about, add, clamp, cross, dot, sub, times, turned, type Vec } from "./math.ts";
import type { Mark, Rest } from "./rest.ts";
import { SKIN_BONES, movePoint, skinMoves } from "./skin.ts";
import { build, type Placed, type Turned } from "./turns.ts";

/**
 * Asks some points of the skin to be at some height, along some direction.
 * `share` says how much each point counts. "lowest" means whichever of them is lowest along `along`, blended so it doesn't jump.
 */
export interface Pull {
  marks: readonly number[]; share: readonly number[] | "lowest"; along: Vec; to: number;
  /** 0 to 1, how much it counts against the others. */ firm?: number;
  /** Pulls only when outside these two, and then only back to the edge. `to` is ignored. */ between?: readonly [number, number];
  /** Points that aren't on the skin, such as the heavy ones. */ points?: readonly Mark[];
}
export interface Task { rest: Rest; local: Turned; root: Vec; pulls: Pull[]; limbs: readonly string[]; tilt: number; /** Feet that have to lie flat, which may tip sideways for it. */ flat: readonly string[]; /** Both sides do the same, so the body has no reason to go to one side. */ even: boolean; /** Parts on their way decide too when it is good enough. Without it only what already stands does, and after a jump nothing stands yet. */ landing?: boolean }

/** One way the body may give a little so that what must touch, touches. `cost` is how unwilling it is. */
interface Way { bone: string | null; axis: Vec; cost: number; hinge?: readonly [number, number]; used: number; /** The same joint on the other side, when both sides move as one. */ twin?: string }

const PULL = 3e6, SLIDE = 1, DEGREE = 1 / (RAD * RAD);
/** Near-straight joints can't start to bend by themselves, so limbs that must reach begin with a few degrees. */
const SOFT = 2 * RAD;

/** How far each skin bone goes along when `bone` turns: 1 if it hangs from it, 0 if not, a share for those in between. */
const carried = new Map<string, Float64Array>();
function carry(bone: string): Float64Array {
  let row = carried.get(bone);
  if (!row) {
    const hangs = (b: string | null): number => (b === null ? 0 : b === bone ? 1 : hangs(PARENT[b]));
    row = new Float64Array(SKIN_BONES.length);
    BONES.forEach((b, i) => (row![i] = hangs(b)));
    EXTRAS.forEach(([, parent, b, bend], i) => { const a = hangs(parent), z = hangs(b); row![BONES.length + i] = a + (z - a) * bend; });
    carried.set(bone, row);
  }
  return row;
}

const back = ([low, high]: readonly [number, number]) => [-high * RAD, -low * RAD] as const, HIP = back(LIMITS.hip_bend), ANKLE = back(LIMITS.ankle_up);
const stops = (w: Way) => (w.axis[0] !== 1 || !w.bone ? null : w.bone.startsWith("thigh") ? HIP : w.bone.startsWith("foot") ? ANKLE : null);

function ways({ limbs, tilt, flat, even }: Task): Way[] {
  const out: Way[] = [], all: Vec[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (const axis of even ? all.slice(1) : all) out.push({ bone: null, axis, cost: SLIDE, used: 0 });
  for (const axis of even ? [all[0]] : [all[0], all[2]]) out.push({ bone: "pelvis", axis, cost: tilt * DEGREE, used: 0 });
  const ball = (bone: string, costs: Vec) => all.forEach((axis, i) => out.push({ bone, axis, cost: costs[i] * DEGREE, used: 0 }));
  const hinge = (bone: string, way: 1 | -1, cost: number, most: number, least = 0) => out.push({ bone, axis: [way, 0, 0], cost: cost * DEGREE, hinge: [least * RAD, most * RAD], used: 0 });
  for (const limb of limbs) {
    const s = limb.slice(-1);
    if (limb === "trunk") { out.push(...["spine_01", "spine_02"].map((bone) => ({ bone, axis: all[0], cost: 3 * DEGREE, used: 0 }))); continue; }
    if (limb === "neck") { out.push(...["neck_01", "head"].map((bone) => ({ bone, axis: all[0], cost: DEGREE, used: 0 }))); continue; }
    if (limb.startsWith("leg")) { ball(`thigh_${s}`, [1, 1, 1]); hinge(`calf_${s}`, 1, 1, LIMITS.knee_bend[1]); ball(`foot_${s}`, flat.includes(s) ? [0.5, 0.2, 0.2] : [0.5, 3, 3]); hinge(`ball_${s}`, -1, 0.1, LIMITS.toes_up[1], LIMITS.toes_up[0]); }
    else { ball(`upperarm_${s}`, [1, 1, 1]); hinge(`lowerarm_${s}`, -1, 1, LIMITS.elbow_bend[1]); ball(`hand_${s}`, [0.5, 0.5, 0.5]); }
  }
  if (!even) return out;
  return out.filter((w) => !w.bone?.endsWith("_r")).map((w) => (w.bone?.endsWith("_l") ? { ...w, cost: w.cost * 2, twin: w.bone.replace(/_l$/, "_r") } : w));
}
/** Where a turn happens, about what: one place, or two that mirror each other. */
const places = (w: Way): [string, Vec][] => (!w.bone ? [] : w.twin ? [[w.bone, w.axis], [w.twin, [w.axis[0], -w.axis[1], -w.axis[2]]]] : [[w.bone, w.axis]]);

/** Moves the hips and bends the limbs, as little as possible, until every pull is met. */
export function solve(task: Task, rounds = 16): { bones: Placed; root: Vec; local: Turned; left: number } {
  const { rest, pulls } = task, local = { ...task.local }, all = ways(task);
  let root = task.root;
  const angle = (w: Way) => { const q = local[w.bone!]; return w.axis[0] * 2 * Math.atan2(q[0], q[3]); };
  const turn = (w: Way, by: number) => { w.used += by; for (const [bone, axis] of places(w)) local[bone] = times(about(axis, by), local[bone]); };
  /** How far a hip or ankle is turned forward or back. They turn every way, but this is where they stop first. */
  const lean = (w: Way) => { const d = turned(local[w.bone!], w.bone!.startsWith("foot") ? [0, 0, 1] : [0, -1, 0]); return w.bone!.startsWith("foot") ? Math.atan2(-d[1], d[2]) : Math.atan2(-d[2], -d[1]); };
  for (const w of all) if (w.hinge && w.hinge[0] === 0 && angle(w) < SOFT) { const more = SOFT - angle(w); turn(w, more); }

  let bones = build(rest, local, root), left = 0;
  const edge = new Map<Pull, number>(), shares = new Map<Pull, number[]>();
  /** Two points may take turns at being the lowest. Meeting half way lets both come to rest. */
  const settling = (pull: Pull, now: number[]) => { const was = shares.get(pull), next = was ? now.map((x, i) => (x + was[i]) / 2) : now; shares.set(pull, next); return next; };
  for (let round = 0; round < rounds && pulls.length; round++) {
    const moves = skinMoves(rest, bones), n = all.length, A = Array.from({ length: n }, () => new Float64Array(n + 1));
    const turns = all.map((w) => places(w).map(([bone, axis]) => ({ with_: carry(bone), pivot: bones[bone].at, axis: bone === "pelvis" ? axis : turned(bones[PARENT[bone]!].turn, axis) })));
    left = 0;
    for (const pull of pulls) {
      const points = pull.points ?? pull.marks.map((m) => rest.marks[m]), parts = points.map((p) => p.on.map((b) => movePoint(moves[b], p.at)));
      const heights = parts.map((ps, i) => ps.reduce((h, p, c) => h + points[i].by[c] * dot(p, pull.along), 0));
      const share = pull.share === "lowest" ? settling(pull, lowest(heights)) : pull.share, is = heights.reduce((a, h, i) => a + h * share[i], 0), row = new Float64Array(n);
      if (pull.between) {
        // Once an edge has been hit it counts until the end, or the body would hop on and off it.
        if (is < pull.between[0]) edge.set(pull, pull.between[0]); else if (is > pull.between[1]) edge.set(pull, pull.between[1]);
        if (!edge.has(pull)) continue;
      }
      const miss = (edge.get(pull) ?? pull.to) - is;
      if (!pull.firm || task.landing) left = Math.max(left, Math.abs(miss));
      all.forEach((w, k) => {
        if (!w.bone) { row[k] = dot(w.axis, pull.along); return; }
        for (const { with_, pivot, axis } of turns[k]) {
          const lever = cross(pull.along, axis);
          points.forEach((p, i) => p.on.forEach((b, c) => { if (with_[b]) row[k] += share[i] * p.by[c] * with_[b] * dot(lever, sub(parts[i][c], pivot)); }));
        }
      });
      const by = PULL * (pull.firm ?? 1);
      for (let i = 0; i < n; i++) if (row[i]) { for (let j = 0; j < n; j++) A[i][j] += by * row[i] * row[j]; A[i][n] += by * row[i] * miss; }
    }
    if (left < 2e-5) break;
    all.forEach((w, i) => { A[i][i] += w.cost; A[i][n] -= w.cost * (w.bone ? w.used : 0); });
    const step = within(A, all.map((w) => { const r = w.hinge ?? stops(w); if (!r) return null; const now = w.hinge ? angle(w) : lean(w); return [Math.min(0, r[0] - now), Math.max(0, r[1] - now)]; }));
    const big = Math.max(0.5, ...step.map((x, i) => (all[i].bone ? Math.abs(x) : 0))) / 0.5; // half a radian a round at most
    all.forEach((w, i) => {
      const x = step[i] / big;
      if (!w.bone) { root = add(root, [w.axis[0] * x, w.axis[1] * x, w.axis[2] * x]); return; }
      turn(w, x);
    });
    bones = build(rest, local, root);
    if (Math.max(...step.map(Math.abs)) < 1e-4) break; // a tenth of a millimetre, or less than a hundredth of a degree
  }
  return { bones, root, local, left };
}

/** Points within a millimetre or two of the lowest share the load. */
function lowest(h: number[]) {
  const min = Math.min(...h), w = h.map((x) => Math.exp((min - x) / 0.001)), sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / sum);
}

/** Solves for the step. A hinge that would pass its stop is put on its stop, and the rest is worked out again without it. */
function within(A: Float64Array[], room: (readonly [number, number] | null)[]): number[] {
  const fixed = new Map<number, number>();
  for (;;) {
    const B = A.map((row) => row.slice());
    for (const [i, v] of fixed) { B.forEach((row) => { row[A.length] -= row[i] * v; row[i] = 0; }); B[i].fill(0); B[i][i] = 1; B[i][A.length] = v; }
    const step = gauss(B), past = room.flatMap((r, i) => (r && !fixed.has(i) && (step[i] < r[0] - 1e-9 || step[i] > r[1] + 1e-9) ? [i] : []));
    if (!past.length) return step;
    for (const i of past) fixed.set(i, clamp(step[i], ...(room[i] as [number, number])));
  }
}
/** Solves the small set of equations in place. */
function gauss(A: Float64Array[]): number[] {
  const n = A.length;
  for (let i = 0; i < n; i++) {
    let best = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[best][i])) best = r;
    [A[i], A[best]] = [A[best], A[i]];
    for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; if (f) for (let c = i; c <= n; c++) A[r][c] -= f * A[i][c]; }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let v = A[i][n]; for (let c = i + 1; c < n; c++) v -= A[i][c] * x[c]; x[i] = v / A[i][i]; }
  return x;
}
