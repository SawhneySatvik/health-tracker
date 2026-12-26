import { blend, split } from "./smooth.ts";
import { SKIN_BONES, skinMoves } from "./skin.ts";
import { plainJoint, restOf } from "./rest.ts";
import { add, scale, turned, type Vec } from "./math.ts";
import { armward, type Edge, type Garment, type Spots } from "./cloth.ts";
import type { Person, Skeleton } from "./types.ts";
import type { ShapeName } from "./shape.ts";

/** What `person.json` says about `person.bin`. */
export interface About {
  points: number; shapes: string[]; regions: string[];
  groups: { name: string; points: [number, number]; faces: [number, number] }[];
  parts: Record<string, { at: number; n: number; type: string; scale?: number }>;
}
/** One thing to draw, ready for a graphics buffer. */
export interface Piece {
  name: string;
  /** Three numbers a point, metres, as the data drew the body. */ positions: Float32Array; normals: Float32Array;
  uv: Float32Array; region: Uint8Array;
  /** Four bones a point, counted in `SKIN_BONES`, and how much of each (0 to 255). */ joints: Uint8Array; weights: Uint8Array;
  indices: Uint32Array;
}
/** Which piece to make, from which part of the file, and how it is changed. */
export interface Cut { name: string; group: string; edges?: Garment["edges"]; push?: number; /** Leaves out skin that these garments hide. */ under?: readonly Garment[] }

interface Shaped { index: Uint32Array; region: Uint8Array; joints: Uint8Array; weights: Uint8Array; uv: Float32Array; indices: Uint32Array; copies: Uint32Array; steps: ReturnType<typeof split>[]; quads: Uint32Array; points: Uint32Array; hems: Hem[] }
/** A point on an edge, slid part of the way to its neighbour so the hem is straight. */
interface Hem { point: number; to: number; share: number }

export class Source {
  readonly about: About;
  private readonly bin: ArrayBuffer;
  private readonly kept = new Map<string, Shaped>();
  constructor(bin: ArrayBuffer, about: About) { this.bin = bin; this.about = about; }

  read(name: string): ArrayLike<number> & { scale: number } {
    const p = this.about.parts[name], kinds = { int8: Int8Array, uint8: Uint8Array, int16: Int16Array, uint16: Uint16Array } as const;
    const a = new kinds[p.type as keyof typeof kinds](this.bin, p.at, p.n);
    return Object.assign(a, { scale: p.scale ?? 1 });
  }

  /** Every point of the file for this person, before any pose. */
  points(person: Person): Float32Array {
    const rest = restOf(person), base = this.read("base"), out = new Float32Array(base.length);
    for (let i = 0; i < out.length; i++) out[i] = base[i] * base.scale;
    for (const name of this.about.shapes) {
      const k = rest.shape[name as ShapeName];
      if (!k) continue;
      const d = this.read(`shape:${name}`), by = d.scale * k;
      if (this.about.parts[`shape:${name}:on`]) { const on = this.read(`shape:${name}:on`); for (let i = 0; i < on.length; i++) for (let a = 0; a < 3; a++) out[on[i] * 3 + a] += d[i * 3 + a] * by; }
      else for (let i = 0; i < d.length; i++) out[i] += d[i] * by;
    }
    for (let i = 0; i < out.length; i += 3) { out[i] *= rest.size; out[i + 1] = (out[i + 1] + rest.lift) * rest.size; out[i + 2] *= rest.size; }
    return out;
  }

  piece(cut: Cut, person: Person, points: Float32Array, smooth: number): Piece {
    const key = [cut.name, cut.edges || cut.under ? person.shape : "", cut.group, smooth, (cut.under ?? []).map((u) => u.push), cut.push].join();
    let s = this.kept.get(key);
    if (!s) this.kept.set(key, (s = this.shape(cut, smooth, person.shape)));
    let at: Float32Array = new Float32Array(s.points.length * 3);
    s.points.forEach((p, i) => { for (let a = 0; a < 3; a++) at[i * 3 + a] = points[p * 3 + a]; });
    for (const h of s.hems) for (let a = 0; a < 3; a++) at[h.point * 3 + a] += (points[h.to * 3 + a] - points[s.points[h.point] * 3 + a]) * h.share;
    if (cut.push) { const n = normalsOf(at, s.points.length, s.quads); for (let i = 0; i < at.length; i++) at[i] += n[i] * cut.push; }
    let quads = s.quads;
    for (const step of s.steps) { at = blend(step.mix, at, 3); quads = step.quads; }
    const normals = normalsOf(at, at.length / 3, quads);
    return { name: cut.name, positions: copy(at, s.copies, 3), normals: copy(normals, s.copies, 3), uv: s.uv, region: s.region, joints: s.joints, weights: s.weights, indices: s.indices };
  }

  /** The part that doesn't depend on the person: worked out once. */
  private shape(cut: Cut, smooth: number, sex: Person["shape"]): Shaped {
    const g = this.about.groups.find((x) => x.name === cut.group)!, quads = this.read("quads"), corners = this.read("quad_uv"), uvs = this.read("uv");
    const joint = this.read("joint"), weight = this.read("weight"), base = this.read("base"), faces: number[] = [], gone: number[] = [];
    const man = this.read("shape:man"), more = sex === "man" ? man.scale : 0, spots: Spots = (j) => plainJoint(j, sex);
    const place = (p: number) => [0, 1, 2].map((a) => base[p * 3 + a] * base.scale + man[p * 3 + a] * more) as Vec;
    const inside = (edges: readonly Edge[], p: number) => { const at = place(p), arm = armward(at, spots, joint, weight, p, SKIN_BONES); return Math.min(...edges.map((e) => e(at, arm))); };
    const own = cut.edges?.(spots), over = cut.under?.map((u) => u.edges(spots));
    const deep = new Map<number, number>(), depth = (p: number) => { let d = deep.get(p); if (d === undefined) deep.set(p, (d = own ? inside(own, p) : 1)); return d; };
    for (let f = g.faces[0]; f < g.faces[0] + g.faces[1]; f++) {
      const on = [0, 1, 2, 3].map((c) => quads[f * 4 + c]), mean = on.reduce((a, p) => a + depth(p), 0);
      const hidden = over?.some((edges) => on.every((p) => inside(edges, p) > 0.025));
      if (mean > 0 && !hidden) faces.push(f); else gone.push(f);
    }
    const renumber = (from: ArrayLike<number>) => {
      const seen = new Map<number, number>(), list: number[] = [], out = new Uint32Array(faces.length * 4);
      faces.forEach((f, i) => { for (let c = 0; c < 4; c++) { const v = from[f * 4 + c]; let n = seen.get(v); if (n === undefined) { n = list.length; seen.set(v, n); list.push(v); } out[i * 4 + c] = n; } });
      return { quads: out, list };
    };
    const body = renumber(quads), flat = renumber(corners), first = body.quads, points = new Uint32Array(body.list);
    const region = this.read("region"), bones = SKIN_BONES.length, hems: Hem[] = [];
    if (cut.edges) {
      const rim = new Map<number, number[]>(), kept = new Map(body.list.map((p, i) => [p, i]));
      for (const f of gone) for (let c = 0; c < 4; c++) { const p = quads[f * 4 + c]; if (kept.has(p)) for (const n of [quads[f * 4 + ((c + 1) % 4)], quads[f * 4 + ((c + 3) % 4)]]) rim.set(p, [...(rim.get(p) ?? []), n]); }
      for (const f of faces) for (let c = 0; c < 4; c++) { const p = quads[f * 4 + c]; if (rim.has(p)) for (const n of [quads[f * 4 + ((c + 1) % 4)], quads[f * 4 + ((c + 3) % 4)]]) rim.get(p)!.push(n); }
      for (const [p, others] of rim) {
        // Slide along whichever edge crosses the hem most squarely.
        const d = depth(p), to = others.reduce((a, b) => (Math.abs(depth(b) - d) * +(Math.sign(depth(b) - d) !== Math.sign(d) || d === 0) > Math.abs(depth(a) - d) * +(Math.sign(depth(a) - d) !== Math.sign(d)) ? b : a));
        const share = d / (d - depth(to));
        if (share > 0 && share < 1.5) hems.push({ point: kept.get(p)!, to, share });
      }
    }
    let dense = new Float32Array(points.length * bones), look = Uint8Array.from(points, (p) => region[p]);
    points.forEach((p, i) => { for (let c = 0; c < 4; c++) dense[i * bones + joint[p * 4 + c]] += weight[p * 4 + c] / 255; });
    let uv = Float32Array.from(flat.list.flatMap((t) => [uvs[t * 2] / 65535, uvs[t * 2 + 1] / 65535]));
    let q: Uint32Array = body.quads, t: Uint32Array = flat.quads, count = points.length, flatCount = flat.list.length;
    const steps: ReturnType<typeof split>[] = [];
    for (let i = 0; i < smooth; i++) {
      const step = split(q, count), even = split(q, count, false), flatStep = split(t, flatCount, false);
      dense = blend(even.mix, dense, bones) as Float32Array<ArrayBuffer>; uv = blend(flatStep.mix, uv, 2) as Float32Array<ArrayBuffer>;
      const was = look; look = Uint8Array.from({ length: step.count }, (_, p) => was[even.mix.of[even.mix.start[p]]]);
      steps.push(step); q = step.quads; t = flatStep.quads; count = step.count; flatCount = flatStep.count;
    }
    const { joints, weights } = topFour(dense, count, bones);
    // A point on a seam is drawn once for each place it has on the flat picture.
    const pairs = new Map<number, number>(), copies: number[] = [], flats: number[] = [], indices = new Uint32Array((q.length / 4) * 6), corner = new Uint32Array(q.length);
    for (let c = 0; c < q.length; c++) { const k = q[c] * 1e6 + t[c]; let n = pairs.get(k); if (n === undefined) { n = copies.length; pairs.set(k, n); copies.push(q[c]); flats.push(t[c]); } corner[c] = n; }
    for (let f = 0; f < q.length / 4; f++) { const [a, b, c, d] = corner.subarray(f * 4, f * 4 + 4); indices.set([a, b, c, a, c, d], f * 6); }
    const same = new Uint32Array(copies);
    return { index: points, points, quads: first, steps, copies: same, hems, indices, uv: copy(uv, new Uint32Array(flats), 2), region: copy(look, same, 1), joints: copy(joints, same, 4), weights: copy(weights, same, 4) };
  }
}

function copy<T extends Float32Array | Uint8Array>(from: T, which: Uint32Array, width: number): T {
  const out = new (from.constructor as new (n: number) => T)(which.length * width);
  for (let i = 0; i < which.length; i++) for (let a = 0; a < width; a++) out[i * width + a] = from[which[i] * width + a];
  return out;
}

function topFour(dense: Float32Array, count: number, bones: number) {
  const joints = new Uint8Array(count * 4), weights = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    const row = [...dense.subarray(i * bones, (i + 1) * bones)].flatMap((w, b) => (w > 1e-4 ? [[w, b]] : [])).sort((a, b) => b[0] - a[0]).slice(0, 4), sum = row.reduce((a, r) => a + r[0], 0);
    let left = 255;
    row.forEach(([w, b], c) => { const n = Math.round((w / sum) * 255); joints[i * 4 + c] = b; weights[i * 4 + c] = n; left -= n; });
    weights[i * 4] += left;
  }
  return { joints, weights };
}

function normalsOf(at: Float32Array, count: number, quads: Uint32Array): Float32Array {
  const n = new Float32Array(count * 3);
  for (let f = 0; f < quads.length; f += 4) {
    const [a, b, c, d] = [quads[f] * 3, quads[f + 1] * 3, quads[f + 2] * 3, quads[f + 3] * 3];
    const ux = at[c] - at[a], uy = at[c + 1] - at[a + 1], uz = at[c + 2] - at[a + 2], vx = at[d] - at[b], vy = at[d + 1] - at[b + 1], vz = at[d + 2] - at[b + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const p of [a, b, c, d]) { n[p] += x; n[p + 1] += y; n[p + 2] += z; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}

/** One 4 by 4 matrix a skin bone, column by column, for a skeleton from `poseAt`. */
export function boneMatrices(person: Person, bones: Skeleton, out = new Float32Array(SKIN_BONES.length * 16)): Float32Array {
  skinMoves(restOf(person), bones).forEach((m, i) => {
    const x = turned(m.turn, [1, 0, 0]), y = turned(m.turn, [0, 1, 0]), z = turned(m.turn, [0, 0, 1]), t = add(m.to, scale(turned(m.turn, m.from), -1));
    out.set([...x, 0, ...y, 0, ...z, 0, ...t, 1], i * 16);
  });
  return out;
}
