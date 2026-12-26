/** The little bit of 3D maths the body needs, on plain arrays. Turns are quaternions: x, y, z, w. */
export type Vec = [number, number, number];
export type Quat = [number, number, number, number];

export const RAD = Math.PI / 180;
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const long = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
export const far = (a: Vec, b: Vec) => long(sub(a, b));
export const unit = (a: Vec): Vec => scale(a, 1 / (long(a) || 1));
export const mix = (a: Vec, b: Vec, t: number): Vec => add(scale(a, 1 - t), scale(b, t));
/** The part of `a` that is square to the unit vector `n`. */
export const flatTo = (a: Vec, n: Vec): Vec => sub(a, scale(n, dot(a, n)));
export const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));

export const STILL: Quat = [0, 0, 0, 1];
export function about(axis: Vec, radians: number): Quat {
  const s = Math.sin(radians / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(radians / 2)];
}
/** Turns about the x, y and z axes, in degrees. */
export const rx = (deg: number) => about([1, 0, 0], deg * RAD);
export const ry = (deg: number) => about([0, 1, 0], deg * RAD);
export const rz = (deg: number) => about([0, 0, 1], deg * RAD);
/** Does `b` first, then `a`. */
export function times(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}
export const chain = (...turns: Quat[]) => turns.reduce(times);
export const undo = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];
export function turned(q: Quat, v: Vec): Vec {
  const u: Vec = [q[0], q[1], q[2]], t = scale(cross(u, v), 2);
  return add(add(v, scale(t, q[3])), cross(u, t));
}
/** A share of a turn, the short way round. */
export function part(q: Quat, t: number): Quat {
  const s = q[3] < 0 ? -1 : 1, v: Vec = [q[0] * s, q[1] * s, q[2] * s], half = Math.atan2(long(v), q[3] * s);
  return about(unit(v), 2 * half * t);
}
export const between = (a: Quat, b: Quat, t: number) => times(a, part(times(undo(a), b), t));
/** How far apart two turns are, in degrees. */
export function apart(a: Quat, b: Quat) {
  const d = times(undo(a), b);
  return (2 * Math.atan2(long([d[0], d[1], d[2]]), Math.abs(d[3]))) / RAD;
}
/** The shortest turn that takes one direction to another. */
export function toward(from: Vec, to: Vec): Quat {
  const c = cross(from, to), w = 1 + dot(from, to), n = Math.hypot(...c, w);
  if (n < 1e-9) return about(unit(Math.abs(from[0]) < 0.9 ? cross(from, [1, 0, 0]) : cross(from, [0, 1, 0])), Math.PI);
  return [c[0] / n, c[1] / n, c[2] / n, w / n];
}
/** Splits a turn into a twist about `axis`, done first, and the swing that follows it. */
export function swingTwist(q: Quat, axis: Vec): { swing: Quat; twist: Quat } {
  const d = q[0] * axis[0] + q[1] * axis[1] + q[2] * axis[2], n = Math.hypot(d, q[3]);
  const twist: Quat = n < 1e-9 ? STILL : [(axis[0] * d) / n, (axis[1] * d) / n, (axis[2] * d) / n, q[3] / n];
  return { swing: times(q, undo(twist)), twist };
}
/** The turn whose x, y and z axes are these three. */
export function fromAxes(x: Vec, y: Vec, z: Vec): Quat {
  const t = x[0] + y[1] + z[2];
  if (t > 0) { const s = 2 * Math.sqrt(t + 1); return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  if (x[0] > y[1] && x[0] > z[2]) { const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]); return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]); return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]); return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
}
/** Smooth start and stop, with no jerk at either end. */
export const ease = (t: number) => { const x = clamp(t, 0, 1); return x * x * x * (10 - 15 * x + 6 * x * x); };
