import { EXTRAS } from "./frame.ts";
import { BONES, PARENT } from "./bones.ts";
import { LIMITS } from "./limits.ts";
import { RAD, about, add, clamp, cross, dot, sub, times, turned, type Vec } from "./math.ts";
import type { Rest } from "./rest.ts";
import { SKIN_BONES, movePoint, skinMoves } from "./skin.ts";
import { build, type Placed, type Turned } from "./turns.ts";

/**
 * Asks some points of the skin to be at some height, along some direction.
 * `share` says how much each point counts. "lowest" means whichever of them is lowest along `along`, blended so it doesn't jump.
 */
export interface Pull { marks: readonly number[]; share: readonly number[] | "lowest"; along: Vec; to: number }
export interface Task { rest: Rest; local: Turned; root: Vec; pulls: Pull[]; limbs: readonly string[]; tilt: number }

/** One way the body may give a little so that what must touch, touches. `cost` is how unwilling it is. */
interface Way { bone: string | null; axis: Vec; cost: number; hinge?: readonly [number, number]; used: number }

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

function ways(limbs: readonly string[], tilt: number): Way[] {
  const out: Way[] = [], all: Vec[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (const axis of all) out.push({ bone: null, axis, cost: SLIDE, used: 0 });
  out.push({ bone: "pelvis", axis: all[0], cost: tilt * DEGREE, used: 0 }, { bone: "pelvis", axis: all[2], cost: tilt * DEGREE, used: 0 });
  const ball = (bone: string, costs: Vec) => all.forEach((axis, i) => out.push({ bone, axis, cost: costs[i] * DEGREE, used: 0 }));
  const hinge = (bone: string, way: 1 | -1, cost: number, most: number, least = 0) => out.push({ bone, axis: [way, 0, 0], cost: cost * DEGREE, hinge: [least * RAD, most * RAD], used: 0 });
  for (const limb of limbs) {
    const s = limb.slice(-1);
    if (limb === "trunk") { out.push(...["spine_01", "spine_02"].map((bone) => ({ bone, axis: all[0], cost: 3 * DEGREE, used: 0 }))); continue; }
    if (limb === "neck") { out.push(...["neck_01", "head"].map((bone) => ({ bone, axis: all[0], cost: DEGREE, used: 0 }))); continue; }
    if (limb.startsWith("leg")) { ball(`thigh_${s}`, [1, 1, 1]); hinge(`calf_${s}`, 1, 1, LIMITS.knee_bend[1]); ball(`foot_${s}`, [0.5, 0.2, 0.2]); hinge(`ball_${s}`, -1, 0.1, LIMITS.toes_up[1], LIMITS.toes_up[0]); }
    else { ball(`upperarm_${s}`, [1, 1, 1]); hinge(`lowerarm_${s}`, -1, 1, LIMITS.elbow_bend[1]); ball(`hand_${s}`, [0.5, 0.5, 0.5]); }
  }
  return out;
}

/** Moves the hips and bends the limbs, as little as possible, until every pull is met. */
export function solve(task: Task, rounds = 9): { bones: Placed; root: Vec; local: Turned; left: number } {
  const { rest, pulls } = task, local = { ...task.local }, all = ways(task.limbs, task.tilt);
  let root = task.root;
  const angle = (w: Way) => { const q = local[w.bone!]; return w.axis[0] * 2 * Math.atan2(q[0], q[3]); };
  for (const w of all) if (w.hinge && w.hinge[0] === 0 && angle(w) < SOFT) { const more = SOFT - angle(w); local[w.bone!] = times(about(w.axis, more), local[w.bone!]); w.used += more; }

  let bones = build(rest, local, root), left = 0;
  for (let round = 0; round < rounds && pulls.length; round++) {
    const moves = skinMoves(rest, bones), n = all.length, A = Array.from({ length: n }, () => new Float64Array(n + 1));
    const pivots = all.map((w) => (w.bone ? bones[w.bone].at : null));
    const axes = all.map((w) => (w.bone && w.bone !== "pelvis" ? turned(bones[PARENT[w.bone]!].turn, w.axis) : w.axis));
    left = 0;
    for (const pull of pulls) {
      const points = pull.marks.map((m) => rest.marks[m]), parts = points.map((p) => p.on.map((b) => movePoint(moves[b], p.at)));
      const heights = parts.map((ps, i) => ps.reduce((h, p, c) => h + points[i].by[c] * dot(p, pull.along), 0));
      const share = pull.share === "lowest" ? lowest(heights) : pull.share, miss = pull.to - heights.reduce((a, h, i) => a + h * share[i], 0), row = new Float64Array(n);
      left = Math.max(left, Math.abs(miss));
      all.forEach((w, k) => {
        if (!w.bone) { row[k] = dot(w.axis, pull.along); return; }
        const with_ = carry(w.bone), lever = cross(pull.along, axes[k]);
        points.forEach((p, i) => p.on.forEach((b, c) => { if (with_[b]) row[k] += share[i] * p.by[c] * with_[b] * dot(lever, sub(parts[i][c], pivots[k]!)); }));
      });
      for (let i = 0; i < n; i++) if (row[i]) { for (let j = 0; j < n; j++) A[i][j] += PULL * row[i] * row[j]; A[i][n] += PULL * row[i] * miss; }
    }
    if (left < 2e-5) break;
    all.forEach((w, i) => { A[i][i] += w.cost; A[i][n] -= w.cost * (w.bone ? w.used : 0); });
    const step = gauss(A);
    const big = Math.max(0.5, ...step.map((x, i) => (all[i].bone ? Math.abs(x) : 0))) / 0.5; // half a radian a round at most
    all.forEach((w, i) => {
      let x = step[i] / big;
      if (!w.bone) { root = add(root, [w.axis[0] * x, w.axis[1] * x, w.axis[2] * x]); return; }
      if (w.hinge) { const now = angle(w); x = clamp(now + x, ...(w.hinge as [number, number])) - now; }
      w.used += x; local[w.bone] = times(about(w.axis, x), local[w.bone]);
    });
    bones = build(rest, local, root);
  }
  return { bones, root, local, left };
}

/** Points within a few millimetres of the lowest share the load. */
function lowest(h: number[]) {
  const min = Math.min(...h), w = h.map((x) => Math.exp((min - x) / 0.002)), sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / sum);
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
