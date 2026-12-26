/** Splits every four-sided face into four and rounds the result (Catmull and Clark's rule), so a small file still looks smooth up close. */
export interface Split { quads: Uint32Array; count: number; from: { edges: Uint32Array; faces: Uint32Array; old: number }; mix: Mix }
/** Each new point is a weighted sum of old ones: entries `start[i]` to `start[i + 1]`. */
export interface Mix { start: Uint32Array; of: Uint32Array; by: Float32Array }

export function split(quads: Uint32Array, old: number, round = true): Split {
  const faces = quads.length / 4, seen = new Map<number, number>(), ends: number[] = [], sides: number[] = [], corner = new Uint32Array(quads.length);
  for (let f = 0; f < faces; f++) for (let c = 0; c < 4; c++) {
    const a = quads[f * 4 + c], b = quads[f * 4 + ((c + 1) % 4)], key = Math.min(a, b) * 65536 * 16 + Math.max(a, b);
    let e = seen.get(key);
    if (e === undefined) { e = ends.length / 2; seen.set(key, e); ends.push(a, b); sides.push(f, -1); } else sides[e * 2 + 1] = f;
    corner[f * 4 + c] = e;
  }
  const edges = ends.length / 2, count = old + edges + faces, out = new Uint32Array(faces * 16);
  for (let f = 0; f < faces; f++) for (let c = 0; c < 4; c++)
    out.set([quads[f * 4 + c], old + corner[f * 4 + c], old + edges + f, old + corner[f * 4 + ((c + 3) % 4)]], f * 16 + c * 4);

  const rows: Map<number, number>[] = Array.from({ length: count }, () => new Map());
  const put = (i: number, j: number, w: number) => rows[i].set(j, (rows[i].get(j) ?? 0) + w);
  const putFace = (i: number, f: number, w: number) => { for (let c = 0; c < 4; c++) put(i, quads[f * 4 + c], w / 4); };
  for (let f = 0; f < faces; f++) putFace(old + edges + f, f, 1);
  const around = new Uint32Array(old), rim: number[][] = [];
  for (let e = 0; e < edges; e++) for (const v of [ends[e * 2], ends[e * 2 + 1]]) { around[v]++; if (sides[e * 2 + 1] < 0) (rim[v] ??= []).push(ends[e * 2] === v ? ends[e * 2 + 1] : ends[e * 2]); }
  for (let e = 0; e < edges; e++) {
    const [a, b, f, g] = [ends[e * 2], ends[e * 2 + 1], sides[e * 2], sides[e * 2 + 1]], i = old + e;
    if (g < 0 || !round) { put(i, a, 0.5); put(i, b, 0.5); } else { put(i, a, 0.25); put(i, b, 0.25); putFace(i, f, 0.25); putFace(i, g, 0.25); }
    if (!round) continue;
    for (const v of [a, b]) if (!rim[v]) { const n = around[v]; put(v, a, 1 / (n * n)); put(v, b, 1 / (n * n)); }
  }
  for (let v = 0; v < old; v++) {
    if (!round || !around[v]) put(v, v, 1);
    else if (rim[v]) { put(v, v, 0.75); for (const o of rim[v]) put(v, o, 0.25 / rim[v].length); }
    else put(v, v, (around[v] - 3) / around[v]);
  }
  if (round) for (let f = 0; f < faces; f++) for (let c = 0; c < 4; c++) { const v = quads[f * 4 + c]; if (!rim[v]) putFace(v, f, 1 / (around[v] * around[v])); }

  const start = new Uint32Array(count + 1), of: number[] = [], by: number[] = [];
  rows.forEach((r, i) => { for (const [j, w] of r) if (w) { of.push(j); by.push(w); } start[i + 1] = of.length; });
  return { quads: out, count, from: { edges: new Uint32Array(ends), faces: quads, old }, mix: { start, of: new Uint32Array(of), by: new Float32Array(by) } };
}

export function blend(m: Mix, values: ArrayLike<number>, width: number): Float32Array {
  const n = m.start.length - 1, out = new Float32Array(n * width);
  for (let i = 0; i < n; i++) for (let e = m.start[i]; e < m.start[i + 1]; e++) for (let a = 0; a < width; a++) out[i * width + a] += values[m.of[e] * width + a] * m.by[e];
  return out;
}
