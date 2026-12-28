import { clamp, dot, sub, type Vec } from "./math.ts";

/**
 * Loose cloth. It rests on the shoulders or the hips, hangs from the widest place above it, stands off the body towards its hem and falls in folds.
 * All of it is worked out on the body as the data drew it, so the cloth then follows the bones like skin does.
 */
export type Fit = "top" | "bottom" | "tight";
type Joints = Record<string, Vec>;

export const soft = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TURN = Math.PI * 2, WAYS = 40, STEP = 0.02;

/** The way out from the middle of a limb or the trunk, how far out this point is, how far along, and at which angle. */
interface Around { out: Vec; far: number; along: number; angle: number }
function aroundBone(p: Vec, from: Vec, to: Vec): Around {
  const way = sub(to, from), size = Math.hypot(...way), axis: Vec = [way[0] / size, way[1] / size, way[2] / size], d = sub(p, from), t = dot(d, axis), out: Vec = [d[0] - axis[0] * t, d[1] - axis[1] * t, d[2] - axis[2] * t], far = Math.hypot(...out) || 1e-6;
  // any two lines square to the bone will do, as long as they are always the same two
  const u: Vec = Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], a = [axis[1] * u[2] - axis[2] * u[1], axis[2] * u[0] - axis[0] * u[2], axis[0] * u[1] - axis[1] * u[0]] as Vec, b = [a[1] * axis[2] - a[2] * axis[1], a[2] * axis[0] - a[0] * axis[2], a[0] * axis[1] - a[1] * axis[0]] as Vec;
  return { out: [out[0] / far, out[1] / far, out[2] / far], far, along: t / size, angle: Math.atan2(dot(out, a), dot(out, b)) };
}
const trunkMiddle = (j: Joints, y: number) => { const at = [j.pelvis, j.spine_01, j.spine_02, j.spine_03, j.neck_01]; for (let i = 1; i < at.length; i++) if (y < at[i][1] || i === at.length - 1) { const t = clamp((y - at[i - 1][1]) / (at[i][1] - at[i - 1][1]), 0, 1); return at[i - 1][2] * (1 - t) + at[i][2] * t + 0.03; } return 0; };
function aroundTrunk(p: Vec, j: Joints): Around {
  const x = p[0], z = p[2] - trunkMiddle(j, p[1]), far = Math.hypot(x, z) || 1e-6;
  return { out: [x / far, 0, z / far], far, along: p[1], angle: Math.atan2(x, z) };
}
const legOf = (p: Vec, j: Joints) => { const s = p[0] > 0 ? "l" : "r"; return aroundBone(p, j[`thigh_${s}`], j[`calf_${s}`]); };
const armOf = (p: Vec, j: Joints) => { const s = p[0] > 0 ? "l" : "r"; return aroundBone(p, j[`upperarm_${s}`], j[`lowerarm_${s}`]); };

/** How wide something is at each height and angle, felt out from scattered points, and then how wide the cloth is that hangs over it. */
function hang(points: { along: number; angle: number; far: number }[], low: number, high: number, step: number, slack: number) {
  const rows = Math.max(2, Math.ceil((high - low) / step) + 1), wide = new Float32Array(rows * WAYS), sure = new Float32Array(rows * WAYS);
  for (const p of points) {
    const r = (p.along - low) / step, w = ((p.angle / TURN + 1) % 1) * WAYS;
    for (let i = Math.max(0, Math.floor(r) - 2); i <= Math.min(rows - 1, Math.floor(r) + 3); i++) for (let k = -3; k <= 4; k++) { const at = i * WAYS + ((Math.floor(w) + k + WAYS) % WAYS), g = Math.exp(-((i - r) ** 2) * 0.8 - (Math.floor(w) + k - w) ** 2 * 0.35); wide[at] += g * p.far; sure[at] += g; }
  }
  for (let i = 0; i < wide.length; i++) wide[i] = sure[i] > 1e-4 ? wide[i] / sure[i] : 0;
  // from the top down: it never comes back in as fast as the body does
  for (let i = rows - 2; i >= 0; i--) for (let k = 0; k < WAYS; k++) wide[i * WAYS + k] = Math.max(wide[i * WAYS + k], wide[(i + 1) * WAYS + k] - step * slack);
  // and it bridges small valleys, like the one along the spine
  for (let round = 0; round < 3; round++) { const was = wide.slice(); for (let i = 0; i < rows; i++) for (let k = 0; k < WAYS; k++) { const at = i * WAYS + k, mean = (was[i * WAYS + ((k + 1) % WAYS)] + was[i * WAYS + ((k + WAYS - 1) % WAYS)] + was[at] + was[Math.max(0, i - 1) * WAYS + k]) / 4; wide[at] = Math.max(mean, was[at] * 0.985); } }
  return (along: number, angle: number) => {
    const r = clamp((along - low) / step, 0, rows - 1.001), w = ((angle / TURN + 1) % 1) * WAYS, i = Math.floor(r), k = Math.floor(w) % WAYS, a = r - i, b = w - Math.floor(w), n = (k + 1) % WAYS;
    return (wide[i * WAYS + k] * (1 - b) + wide[i * WAYS + n] * b) * (1 - a) + (wide[(i + 1) * WAYS + k] * (1 - b) + wide[(i + 1) * WAYS + n] * b) * a;
  };
}

/**
 * Moves the points of a garment from the skin to where the cloth hangs. `arm` says how far along an arm each one is, or -1.
 * Gives back how loose the cloth is at each point, 0 to 1.
 */
export function drape(at: Float32Array, normals: Float32Array, arm: ArrayLike<number>, quads: ArrayLike<number>, j: Joints, fit: Fit): Float32Array {
  const n = at.length / 3, loose = new Float32Array(n), move = new Float32Array(at.length), size = j.head[1] / 1.5, p = (i: number): Vec => [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]];
  const push = (i: number, by: number) => { for (let a = 0; a < 3; a++) move[i * 3 + a] = normals[i * 3 + a] * by; };
  if (fit === "tight") { for (let i = 0; i < n; i++) { push(i, 0.0022); loose[i] = 0.12; } }
  else if (fit === "top") {
    const chest = j.upperarm_l[1] - 0.085 * size, trunk = Array.from({ length: n }, (_, i) => i).filter((i) => arm[i] < 0.02), spots = trunk.map((i) => aroundTrunk(p(i), j)), low = Math.min(...spots.map((s) => s.along)), over = hang(spots, low, chest + 0.06, STEP, 0.16);
    trunk.forEach((i, k) => {
      const s = spots[k], hung = 1 - soft(chest - 0.05 * size, chest + 0.05 * size, s.along), down = clamp((chest - s.along) / (chest - low), 0, 1), want = Math.max(0.006, over(s.along, s.angle) - s.far + 0.007 + 0.011 * down);
      for (let a = 0; a < 3; a++) move[i * 3 + a] = normals[i * 3 + a] * 0.0065 * (1 - hung) + s.out[a] * Math.min(0.085, want) * hung;
      loose[i] = 0.12 + 0.88 * hung * soft(0, 0.7, down);
    });
    for (let i = 0; i < n; i++) if (arm[i] >= 0.02) { const s = armOf(p(i), j), t = clamp(s.along / 0.7, 0, 1); for (let a = 0; a < 3; a++) move[i * 3 + a] = normals[i * 3 + a] * 0.0065 * (1 - t) + s.out[a] * (0.007 + 0.015 * t) * t; loose[i] = 0.15 + 0.6 * t; }
  } else {
    const legs = [1, -1].map((side) => { const on = Array.from({ length: n }, (_, i) => i).filter((i) => at[i * 3] * side > 0), spots = on.map((i) => legOf(p(i), j)), low = Math.max(0.12, Math.min(...spots.map((s) => s.along))); return { on, spots, low, over: hang(spots.filter((s) => s.along > 0.1).map((s) => ({ ...s, along: -s.along })), -1, -0.12, 0.05, 0.02) }; });
    for (const { on, spots, over } of legs) on.forEach((i, k) => {
      const s = spots[k], t = soft(0.16, 0.8, s.along), hung = soft(0.1, 0.3, s.along), inner = soft(0.3, 0.9, -s.out[0] * Math.sign(at[i * 3]));
      // wide enough to move in, and never so wide that one looks far into the leg when the knee is up
      const want = Math.min(0.02, Math.max(0, over(-s.along, s.angle) - s.far)) * 0.85 + 0.006 + 0.008 * t;
      for (let a = 0; a < 3; a++) move[i * 3 + a] = normals[i * 3 + a] * 0.0055 * (1 - hung) + s.out[a] * want * hung * (1 - 0.55 * inner);
      loose[i] = 0.12 + 0.78 * t;
    });
  }
  // the pull spreads through the cloth, so there is no line where the sleeve begins
  for (let round = 0; round < 3; round++) for (const [A, w] of [[move, 3], [loose, 1]] as const) {
    const sum = new Float32Array(A.length), many = new Float32Array(n);
    for (let f = 0; f < quads.length; f += 4) for (let c = 0; c < 4; c++) { const a = quads[f + c], b = quads[f + ((c + 1) % 4)]; many[a]++; many[b]++; for (let k = 0; k < w; k++) { sum[a * w + k] += A[b * w + k]; sum[b * w + k] += A[a * w + k]; } }
    for (let i = 0; i < n; i++) if (many[i]) for (let k = 0; k < w; k++) A[i * w + k] = A[i * w + k] * 0.45 + (sum[i * w + k] / many[i]) * 0.55;
  }
  for (let i = 0; i < at.length; i++) at[i] += move[i];
  return loose;
}

/** Folds: round ridges that run down from where the cloth hangs, deeper towards the hem. */
export function fold(at: Float32Array, normals: Float32Array, loose: ArrayLike<number>, arm: ArrayLike<number>, j: Joints, fit: Fit) {
  if (fit === "tight") return;
  for (let i = 0; i < at.length / 3; i++) {
    const p: Vec = [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]], sleeve = fit === "top" && arm[i] > 0.05, s = sleeve ? armOf(p, j) : fit === "top" ? aroundTrunk(p, j) : legOf(p, j), side = Math.sign(p[0]) || 1, y = fit === "top" && !sleeve ? s.along * 7 : s.along * 3;
    const ridge = (v: number) => (0.5 + 0.5 * Math.sin(v)) ** 1.6, deep = sleeve ? 0.0045 : fit === "top" ? 0.0145 : 0.0095;
    const v = sleeve ? ridge(s.angle * 3 + side + y) : fit === "top" ? 0.62 * ridge(s.angle * 7 + 1.1 * Math.sin(y * 1.3) + 0.6) + 0.38 * ridge(s.angle * 12 - y * 1.6 + 2.1) : 0.65 * ridge(s.angle * 4 + side * 0.8 + y) + 0.35 * ridge(s.angle * 7 - y * 1.7 + side);
    const by = (v - 0.42) * deep * loose[i] ** 1.3; for (let a = 0; a < 3; a++) at[i * 3 + a] += normals[i * 3 + a] * by;
  }
}
