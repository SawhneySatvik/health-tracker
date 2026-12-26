// Which part of the body is under a finger. The skin is moved by the bones here as the shader moves it, so what is touched is what is seen.
import { SKIN_BONES } from "@taal/body";
import type { V3 } from "./looks";

/** A piece of the body before any pose. */
export interface Skin { positions: ArrayLike<number>; normals: ArrayLike<number>; joints: ArrayLike<number>; weights: ArrayLike<number>; indices: ArrayLike<number> }
/** The bone under the finger, which way the skin faces there, and where it is on the standing body in metres. z is forward, x is to the person's left. */
export interface Touch { bone: string; way: V3; at: V3 }
/** The same, with this person's joints on the standing body, because every body has its hips and shoulders somewhere else. */
export interface Touched extends Touch { joints: Readonly<Record<string, readonly number[]>> }
/** Numbers for one bone in the table that the shader reads: three rows of four, then its light. */
const ROW = 20;

/** Every point on the screen, from -1 to 1 each way, and how far away it is. `view` is written column by column, as three.js does. */
function seen(s: Skin, bones: ArrayLike<number>, view: ArrayLike<number>): Float32Array {
  const n = s.positions.length / 3, out = new Float32Array(n * 3), p = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    p.fill(0); let all = 0;
    const x = s.positions[i * 3], y = s.positions[i * 3 + 1], z = s.positions[i * 3 + 2];
    for (let k = 0; k < 4; k++) {
      const w = s.weights[i * 4 + k], at = s.joints[i * 4 + k] * ROW;
      if (!w) continue;
      all += w;
      for (let a = 0; a < 3; a++) p[a] += w * (bones[at + a * 4] * x + bones[at + a * 4 + 1] * y + bones[at + a * 4 + 2] * z + bones[at + a * 4 + 3]);
    }
    const [a, b, c] = p.map((v) => v / (all || 1)), row = (r: number) => view[r] * a + view[r + 4] * b + view[r + 8] * c + view[r + 12], w = row(3);
    out[i * 3] = row(0) / w; out[i * 3 + 1] = row(1) / w; out[i * 3 + 2] = row(2) / w;
  }
  return out;
}

/** What is nearest to us at a spot on the screen. A finger is wide, so when nothing is right under it, `around` says how far to look. */
export function touched(skins: readonly Skin[], bones: ArrayLike<number>, view: ArrayLike<number>, x: number, y: number, around = 0): Touch | null {
  const all = skins.map((s) => seen(s, bones, view));
  const ring = around ? [0.5, 1].flatMap((far) => Array.from({ length: 8 }, (_, i) => [x + Math.cos(i * Math.PI / 4) * around * far, y + Math.sin(i * Math.PI / 4) * around * far])) : [];
  for (const [px, py] of [[x, y], ...ring]) { const hit = nearest(skins, all, px, py); if (hit) return hit; }
  return null;
}

function nearest(skins: readonly Skin[], all: readonly Float32Array[], x: number, y: number): Touch | null {
  let best = Infinity, found: { s: Skin; corners: number[]; share: number[] } | null = null;
  skins.forEach((s, n) => {
    const P = all[n], I = s.indices;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ax = P[a] - x, ay = P[a + 1] - y, bx = P[b] - x, by = P[b + 1] - y, cx = P[c] - x, cy = P[c + 1] - y;
      const u = bx * cy - by * cx, v = cx * ay - cy * ax, w = ax * by - ay * bx, sum = u + v + w;
      if (!sum || u * sum < 0 || v * sum < 0 || w * sum < 0) continue;
      const far = (u * P[a + 2] + v * P[b + 2] + w * P[c + 2]) / sum;
      if (far < best) { best = far; found = { s, corners: [I[t], I[t + 1], I[t + 2]], share: [u / sum, v / sum, w / sum] }; }
    }
  });
  if (!found) return null;
  const { s, corners, share } = found as { s: Skin; corners: number[]; share: number[] }, pull = new Map<number, number>(), way: [number, number, number] = [0, 0, 0], at: [number, number, number] = [0, 0, 0];
  corners.forEach((i, k) => {
    for (let j = 0; j < 4; j++) pull.set(s.joints[i * 4 + j], (pull.get(s.joints[i * 4 + j]) ?? 0) + s.weights[i * 4 + j] * share[k]);
    for (let a = 0; a < 3; a++) { way[a] += s.normals[i * 3 + a] * share[k]; at[a] += s.positions[i * 3 + a] * share[k]; }
  });
  return { bone: SKIN_BONES[[...pull].reduce((a, b) => (b[1] > a[1] ? b : a))[0]], way, at };
}
