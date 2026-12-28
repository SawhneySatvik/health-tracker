import { blend, split } from "./smooth.ts";
import { SKIN_BONES, skinMoves } from "./skin.ts";
import { plainJoint, restOf } from "./rest.ts";
import { add, scale, turned, type Vec } from "./math.ts";
import { armward, type Edge, type Garment, type Spots } from "./cloth.ts";
import { drape, fold, type Fit } from "./drape.ts";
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
  /** Cloth only: how far each point is from its nearest hem (0 to 255 for 0 to 40 mm), and how loosely it hangs (0 to 255). */ hem?: Uint8Array; loose?: Uint8Array;
}
/** Which piece to make, from which part of the file, and how it is changed. */
export interface Cut { name: string; group: string; edges?: Garment["edges"]; push?: number; /** Leaves out skin that these garments hide. */ under?: readonly Garment[]; /** How far inside a garment the skin still goes on, metres. */ room?: number; /** Real cloth: it hangs, folds, and has an inside. */ fit?: Fit }

interface Shaped { index: Uint32Array; region: Uint8Array; joints: Uint8Array; weights: Uint8Array; uv: Float32Array; indices: Uint32Array; copies: Uint32Array; steps: ReturnType<typeof split>[]; quads: Uint32Array; points: Uint32Array; hems: Hem[]; rim: Rim | null }
/** The open edges of a garment: which points they join, and for each such point the one next to it further in. */
interface Rim { edges: [number, number][]; inner: Map<number, number>; /** One of the drawn copies of a point. */ drawn: Map<number, number> }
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
    const key = [cut.name, cut.edges || cut.under ? person.shape : "", cut.group, smooth, (cut.under ?? []).map((u) => u.push), cut.push, cut.room, cut.fit].join();
    let s = this.kept.get(key);
    if (!s) this.kept.set(key, (s = this.shape(cut, smooth, person.shape)));
    let at: Float32Array = new Float32Array(s.points.length * 3);
    s.points.forEach((p, i) => { for (let a = 0; a < 3; a++) at[i * 3 + a] = points[p * 3 + a]; });
    for (const h of s.hems) for (let a = 0; a < 3; a++) at[h.point * 3 + a] += (points[h.to * 3 + a] - points[s.points[h.point] * 3 + a]) * h.share;
    if (cut.push) { const n = normalsOf(at, s.points.length, s.quads); for (let i = 0; i < at.length; i++) at[i] += n[i] * cut.push; }
    let quads = s.quads;
    if (cut.fit) return this.cloth(cut.name, cut.fit, person, s, at);
    for (const step of s.steps) { at = blend(step.mix, at, 3); quads = step.quads; }
    const normals = normalsOf(at, at.length / 3, quads);
    return { name: cut.name, positions: copy(at, s.copies, 3), normals: copy(normals, s.copies, 3), uv: s.uv, region: s.region, joints: s.joints, weights: s.weights, indices: s.indices };
  }

  /** A garment that hangs: first where the cloth is, then its folds, then the edge that is turned in. */
  private cloth(name: string, fit: Fit, person: Person, s: Shaped, at: Float32Array): Piece {
    const joints = restOf(person).joints, joint = this.read("joint"), weight = this.read("weight"), count = s.points.length;
    let arm: Float32Array = new Float32Array(count); s.points.forEach((p, i) => { arm[i] = armward([at[i * 3], at[i * 3 + 1], at[i * 3 + 2]], (j) => joints[j], joint, weight, p, SKIN_BONES); });
    let loose: Float32Array = drape(at, normalsOf(at, count, s.quads), arm, s.quads, joints, fit), quads = s.quads;
    for (const step of s.steps) { at = blend(step.mix, at, 3); loose = blend(step.mix, loose, 1); arm = blend(step.mix, arm, 1); quads = step.quads; }
    fold(at, normalsOf(at, at.length / 3, quads), loose, arm, joints, fit);
    // a hem is one even line, whatever faces it was cut from
    for (let round = 0; round < 8; round++) { const sum = new Map<number, number[]>(); for (const [a, b] of s.rim!.edges) for (const [x, y] of [[a, b], [b, a]]) { const v = sum.get(x) ?? [0, 0, 0, 0]; for (let k = 0; k < 3; k++) v[k] += at[y * 3 + k]; v[3]++; sum.set(x, v); } for (const [p, v] of sum) for (let k = 0; k < 3; k++) at[p * 3 + k] = at[p * 3 + k] * 0.5 + (v[k] / v[3]) * 0.5; }
    const normals = normalsOf(at, at.length / 3, quads), { edges, inner, drawn } = s.rim!, rim = [...inner.keys()], ends = rim.map((r) => [at[r * 3], at[r * 3 + 1], at[r * 3 + 2]]), n = at.length / 3, off = new Uint8Array(n);
    for (let i = 0; i < n; i++) { let near = 0.04; for (const e of ends) { const x = at[i * 3] - e[0], y = at[i * 3 + 1] - e[1], z = at[i * 3 + 2] - e[2]; if (Math.abs(x) < near && Math.abs(y) < near && Math.abs(z) < near) near = Math.min(near, Math.hypot(x, y, z)); } off[i] = Math.round((near / 0.04) * 255); }
    // three more rows of points: round the edge, and up the inside
    const first = s.copies.length, rows = 3, more = rim.length * rows, P = new Float32Array((first + more) * 3), N = new Float32Array((first + more) * 3), J = new Uint8Array((first + more) * 4), W = new Uint8Array((first + more) * 4), uv = new Float32Array((first + more) * 2), region = new Uint8Array(first + more), hem = new Uint8Array(first + more), slack = new Uint8Array(first + more);
    P.set(copy(at, s.copies, 3)); N.set(copy(normals, s.copies, 3)); J.set(s.joints); W.set(s.weights); uv.set(s.uv); region.set(s.region); hem.set(copy(off, s.copies, 1)); slack.set(Uint8Array.from(s.copies, (c) => Math.round(Math.max(0, Math.min(1, loose[c])) * 255)));
    const thick = fit === "tight" ? 0.0022 : 0.0038, place = new Map(rim.map((r, i) => [r, i]));
    rim.forEach((r, i) => {
      const from = drawn.get(r)!, to = inner.get(r)!, way = [0, 1, 2].map((a) => at[to * 3 + a] - at[r * 3 + a]), long = Math.hypot(...way) || 1, nrm = [0, 1, 2].map((a) => normals[r * 3 + a]);
      for (let row = 0; row < rows; row++) {
        const k = first + i * rows + row, down = row === 0 ? 0.0012 : row === 1 ? 0.0004 : -0.011, back = row === 0 ? thick * 0.5 : row === 1 ? thick : thick + 0.0024, face = row === 0 ? 0.1 : -1;
        for (let a = 0; a < 3; a++) { P[k * 3 + a] = at[r * 3 + a] - (way[a] / long) * down - nrm[a] * back; N[k * 3 + a] = row === 0 ? nrm[a] * face - way[a] / long : nrm[a] * face - (row === 1 ? 0.4 * (way[a] / long) : 0); }
        const l = Math.hypot(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]) || 1; for (let a = 0; a < 3; a++) N[k * 3 + a] /= l;
        for (let a = 0; a < 4; a++) { J[k * 4 + a] = s.joints[from * 4 + a]; W[k * 4 + a] = s.weights[from * 4 + a]; }
        region[k] = s.region[from]; slack[k] = slack[from]; hem[k] = row ? 150 : 0;
      }
    });
    const turnIn: number[] = [];
    for (const [a, b] of edges) {
      const row = (r: number, k: number) => (k < 0 ? drawn.get(r)! : first + place.get(r)! * rows + k);
      for (let k = -1; k < rows - 1; k++) turnIn.push(row(b, k), row(a, k), row(a, k + 1), row(b, k), row(a, k + 1), row(b, k + 1));
    }
    const indices = new Uint32Array(s.indices.length + turnIn.length); indices.set(s.indices); indices.set(turnIn, s.indices.length);
    return { name, positions: P, normals: N, uv, region, joints: J, weights: W, indices, hem, loose: slack };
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
      const hidden = over?.some((edges) => on.every((p) => inside(edges, p) > (cut.room ?? 0.025)));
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
    let rim: Rim | null = null;
    if (cut.fit) {
      // an edge that only one face has is a hem
      const used = new Map<number, [number, number] | null>(), key = (a: number, b: number) => Math.min(a, b) * 1e6 + Math.max(a, b);
      for (let f = 0; f < q.length; f += 4) for (let c = 0; c < 4; c++) { const a = q[f + c], b = q[f + ((c + 1) % 4)], k = key(a, b); used.set(k, used.has(k) ? null : [a, b]); }
      const edges = [...used.values()].filter((e) => e !== null), on = new Set(edges.flat()), inner = new Map<number, number>(), drawn = new Map<number, number>();
      for (let f = 0; f < q.length; f += 4) for (let c = 0; c < 4; c++) { const a = q[f + c]; if (on.has(a)) for (const b of [q[f + ((c + 1) % 4)], q[f + ((c + 3) % 4)]]) if (!inner.has(a) || !on.has(b)) inner.set(a, b); }
      copies.forEach((c, i) => { if (on.has(c) && !drawn.has(c)) drawn.set(c, i); });
      rim = { edges, inner, drawn };
    }
    return { index: points, points, quads: first, steps, copies: same, hems, rim, indices, uv: copy(uv, new Uint32Array(flats), 2), region: copy(look, same, 1), joints: copy(joints, same, 4), weights: copy(weights, same, 4) };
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
