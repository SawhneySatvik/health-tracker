// Hair with a shape of its own: a volume that stands off the head, a knot or a tail where there is one, and single hairs that break its edge.
import { SKIN_BONES, type Piece } from "@taal/body";
import type { Cut } from "./looks";

const HEAD = SKIN_BONES.indexOf("head");
export interface Combed { piece: Piece; /** 0 to 255: how much of the edge is there. */ edge: Uint8Array; pole: [number, number, number]; mid: [number, number, number]; twist: number }
interface Face { x: number; y: number; z: number; scale: number }

const soft = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const unit = (v: number[]) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l) as [number, number, number]; };
/** How far a spot is above the hairline, in the face's own measure. The same line is in the shader. */
const line = (f: Face, nape: number, p: readonly number[]) => { const x = Math.abs(p[0]) * f.scale, y = (p[1] - f.y) * f.scale, z = (p[2] - f.z) * f.scale; /* no hair on the ears */ return y - 0.3 * soft(0.0715, 0.0750, x) * soft(0.021, 0.013, y) * soft(-0.124, -0.116, z) - (0.004 + 0.078 * soft(-0.048, -0.006, z) - nape * soft(-0.085, -0.125, z) + 0.036 * soft(0.05, 0.068, x) * soft(-0.092, -0.07, z)); };

/** The hair on the head: the scalp again, lifted. */
export function cap(body: Piece, face: Face, cut: Cut, nape: number): Combed {
  const k = 1 / face.scale, P = body.positions, N = body.normals, n = P.length / 3, above = new Float32Array(n).fill(-1);
  for (let i = 0; i < n; i++) if (body.joints[i * 4] === HEAD || body.joints[i * 4 + 1] === HEAD) above[i] = line(face, nape, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
  const keep = (i: number) => above[i] > -0.012, tris: number[] = [], place = new Map<number, number>(), from: number[] = [], take = (i: number) => { let q = place.get(i); if (q === undefined) { q = from.length; place.set(i, q); from.push(i); } return q; };
  for (let t = 0; t < body.indices.length; t += 3) { const id = [body.indices[t], body.indices[t + 1], body.indices[t + 2]]; if (id.some(keep)) tris.push(...id.map(take)); }
  const m = from.length, at = new Float32Array(m * 3), normal = new Float32Array(m * 3), joints = new Uint8Array(m * 4), weights = new Uint8Array(m * 4), edge = new Uint8Array(m), indices = new Uint32Array(tris);
  const crown = [0, face.y + 0.03 * k, face.z - 0.095 * k];
  from.forEach((i, q) => {
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], u = N[i * 3 + 1], up = soft(0.1, 0.9, u), full = soft(-0.004, 0.034, above[i]), ahead = soft(-0.09, -0.02, (p[2] - face.z) * face.scale), lump = Math.sin(p[0] * 190 + 2 * Math.sin(p[2] * 80)) * Math.sin(p[2] * 150 + p[1] * 90);
    const lift = (cut === "short" ? 0.0035 + up * (0.0135 + 0.006 * ahead) + 0.0018 * lump * (0.4 + up) : cut === "bun" ? 0.0055 + 0.003 * up : 0.0085 + 0.004 * up) * full;
    for (let a = 0; a < 3; a++) at[q * 3 + a] = p[a] + N[i * 3 + a] * (lift + 0.0004);
    joints.set(body.joints.subarray(i * 4, i * 4 + 4), q * 4); weights.set(body.weights.subarray(i * 4, i * 4 + 4), q * 4); edge[q] = Math.round(255 * soft(-0.010, 0.013, above[i]));
  });
  for (let round = 0; round < 2; round++) {
    const sum = new Float32Array(m * 3), many = new Float32Array(m);
    for (let t = 0; t < tris.length; t += 3) for (let c = 0; c < 3; c++) { const a = tris[t + c], b = tris[t + ((c + 1) % 3)]; many[a]++; for (let x = 0; x < 3; x++) sum[a * 3 + x] += at[b * 3 + x]; }
    for (let q = 0; q < m; q++) if (many[q] > 4) for (let x = 0; x < 3; x++) at[q * 3 + x] = at[q * 3 + x] * 0.6 + (sum[q * 3 + x] / many[q]) * 0.4;
  }
  shape(at, indices, normal);
  const pole: [number, number, number] = cut === "short" ? unit([0.12, 0.9, -0.42]) : cut === "bun" ? unit([0, 0.8, -0.6]) : unit([0, -0.25, -0.97]);
  return { piece: { name: "hair", positions: at, normals: normal, uv: new Float32Array(0), region: new Uint8Array(0), joints, weights, indices }, edge, pole, mid: crown as [number, number, number], twist: cut === "short" ? 0.55 : 0 };
}

/** The knot on the crown, high enough to be seen from the front and out of the way of the floor, or the tail that falls to the shoulder blades. */
export function tied(face: Face, cut: Cut): Combed | null {
  if (cut === "short") return null;
  const k = 1 / face.scale, rows = cut === "bun" ? 18 : 22, ways = 26, at: number[] = [], tris: number[] = [], mid: [number, number, number] = cut === "bun" ? [0, face.y + 0.134 * k, face.z - 0.128 * k] : [0, face.y + 0.05 * k, face.z - 0.182 * k];
  for (let i = 0; i <= rows; i++) for (let w = 0; w < ways; w++) {
    const t = i / rows, a = (w / ways) * Math.PI * 2;
    if (cut === "bun") { const c = Math.cos(t * Math.PI), s = Math.sin(t * Math.PI), swell = 1 + 0.075 * Math.sin(a * 3 + t * 7) + 0.03 * Math.sin(a * 7 - t * 9); at.push(mid[0] + Math.cos(a) * s * 0.043 * k * swell, mid[1] + Math.sin(a) * s * 0.034 * k * swell, mid[2] + (c * -0.026 - 0.002) * k * swell); }
    else { const s = Math.sin(Math.min(1, t * 5) * Math.PI * 0.5) * (1 - 0.5 * t * t) * (t > 0.94 ? (1 - t) / 0.06 : 1), swell = 1 + 0.06 * Math.sin(a * 4 + t * 3); at.push(Math.cos(a) * s * 0.034 * k * swell, mid[1] - t * 0.27 * k, mid[2] + (Math.sin(a) * s * 0.021 * swell - 0.022 * Math.sin(Math.min(1, t * 1.6) * Math.PI) + 0.02 * t) * k); }
  }
  for (let i = 0; i < rows; i++) for (let w = 0; w < ways; w++) { const a = i * ways + w, b = i * ways + ((w + 1) % ways), c = a + ways, d = b + ways; if (cut === "bun") tris.push(a, b, d, a, d, c); else tris.push(a, b, d, a, d, c); }
  const n = at.length / 3, positions = new Float32Array(at), indices = new Uint32Array(tris), normals = new Float32Array(at.length), joints = new Uint8Array(n * 4), weights = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { joints[i * 4] = HEAD; weights[i * 4] = 255; }
  shape(positions, indices, normals);
  // all of it faces outwards, whichever way round it was woven
  const middle = [0, 1, 2].map((a) => { let s = 0; for (let i = 0; i < n; i++) s += positions[i * 3 + a]; return s / n; }); let out = 0; for (let i = 0; i < n; i++) out += normals[i * 3] * (positions[i * 3] - middle[0]) + normals[i * 3 + 2] * (positions[i * 3 + 2] - middle[2]);
  if (out < 0) { for (let i = 0; i < normals.length; i++) normals[i] *= -1; for (let t = 0; t < indices.length; t += 3) { const x = indices[t + 1]; indices[t + 1] = indices[t + 2]; indices[t + 2] = x; } }
  return { piece: { name: "tied", positions, normals, uv: new Float32Array(0), region: new Uint8Array(0), joints, weights, indices }, edge: new Uint8Array(n).fill(255), pole: cut === "bun" ? [0, 0.94, -0.34] : [0, 1, 0], mid: cut === "bun" ? mid : [mid[0], mid[1] + 40, mid[2]], twist: cut === "bun" ? 2.4 : 0 };
}

function shape(at: Float32Array, tris: Uint32Array, out: Float32Array) {
  out.fill(0);
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [tris[t] * 3, tris[t + 1] * 3, tris[t + 2] * 3], ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[c] - at[a], vy = at[c + 1] - at[a + 1], vz = at[c + 2] - at[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const p of [a, b, c]) { out[p] += x; out[p + 1] += y; out[p + 2] += z; }
  }
  for (let i = 0; i < out.length; i += 3) { const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1; out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; }
}

/** Which way the hair lies at a spot. The same rule is in the shader. */
function along(p: readonly number[], h: Combed): [number, number, number] {
  const d = p.map((v, a) => v - h.mid[a]), a = d[0] * h.pole[0] + d[1] * h.pole[1] + d[2] * h.pole[2], flat = d.map((v, i) => v - h.pole[i] * a), r = Math.hypot(...flat) || 1e-5, o = flat.map((v) => v / r), w = [h.pole[1] * o[2] - h.pole[2] * o[1], h.pole[2] * o[0] - h.pole[0] * o[2], h.pole[0] * o[1] - h.pole[1] * o[0]];
  return unit(o.map((v, i) => v * a - h.pole[i] * r + w[i] * h.twist * r));
}

/** Single hairs, each a line of a few short pieces. mark: how far along it, its own shade. */
export function wisps(h: Combed, cut: Cut, count: number, R: () => number) {
  const { positions: P, normals: N, indices: I, joints: J, weights: W } = h.piece, parts = 4, at: number[] = [], normal: number[] = [], joints: number[] = [], weights: number[] = [], mark: number[] = [], sum = new Float64Array(I.length / 3); let whole = 0;
  for (let t = 0; t < sum.length; t++) { const [a, b, c] = [I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3], u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]; whole += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) * (h.edge[I[t * 3]] > 90 ? 1 : 0); sum[t] = whole; }
  for (let i = 0, t = 0; i < count; i++) {
    const x = ((i + R()) / count) * whole; while (t < sum.length - 1 && sum[t] < x) t++;
    let a = R(), b = R(); if (a + b > 1) { a = 1 - a; b = 1 - b; }
    const id = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]], w = [1 - a - b, a, b], mix = (A: Float32Array) => [0, 1, 2].map((k) => w[0] * A[id[0] * 3 + k] + w[1] * A[id[1] * 3 + k] + w[2] * A[id[2] * 3 + k]);
    const p = mix(P), n = unit(mix(N)), wild = R() < 0.12 ? 2 : 1, long = (cut === "short" ? 0.008 + 0.009 * R() : 0.016 + 0.02 * R()), lift = (cut === "short" ? 0.35 + 0.5 * R() : 0.03 + 0.10 * R()) * wild, lean = (R() - 0.5) * (cut === "short" ? 0.9 : 0.25), shade = Math.round(R() * 255);
    let q = p.map((v, k) => v - n[k] * 0.001), T = along(p, h); const side = [T[1] * n[2] - T[2] * n[1], T[2] * n[0] - T[0] * n[2], T[0] * n[1] - T[1] * n[0]];
    for (let s = 0; s < parts; s++) {
      const step = q.map((v, k) => v + (T[k] + side[k] * lean + n[k] * lift * (1 - (s / parts) * 1.1)) * (long / parts));
      for (const [e, f] of [[q, s], [step, s + 1]] as const) { at.push(...e); normal.push(...n); joints.push(...J.subarray(id[0] * 4, id[0] * 4 + 4)); weights.push(...W.subarray(id[0] * 4, id[0] * 4 + 4)); mark.push(Math.round((f / parts) * 255), shade, 255, HEAD); }
      q = step; T = along(q, h);
    }
  }
  return { at: new Float32Array(at), normal: new Float32Array(normal), joints: new Uint8Array(joints), weights: new Uint8Array(weights), mark: new Uint8Array(mark) };
}
