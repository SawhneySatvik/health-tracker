/**
 * Turns the BodyParts3D meshes into the cloud of points the app draws.
 *
 *   node scripts/sample-body.mjs <folder with atlas.json and body-N.bin> <output folder>
 *
 * The input is the data folder of github.com/ashemag/human-atlas (public/models), unzipped.
 * Writes body.bin and body.json. The result is seeded, so it is the same on every run.
 *
 * BodyParts3D has no rectus abdominis and no latissimus dorsi. Those two groups are NOT
 * from the dataset: their points are placed by hand-written rules just under the skin.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [, , IN, OUT] = process.argv;
if (!IN || !OUT) throw new Error("usage: node scripts/sample-body.mjs <input folder> <output folder>");

/** Group name, how many points it gets, which parts belong to it, and where its fibres run to. */
const GROUPS = [
  ["skin", 9500, /^skin$/i],
  ["bone", 6500, /(vertebra|^atlas$|^axis$|sternum|manubrium|(?<!car)rib$|costal cartilage|parietal bone|frontal bone|occipital bone|temporal bone|zygomatic|maxilla|nasal bone|mandible|clavicle|scapula$|humerus|radius|ulna$|hip bone|sacrum|femur|tibia$|fibula$|patella|metacarpal bone|metatarsal bone|phalanx|calcaneus|talus)/i],
  ["other", 6500, /(sternocleido|serratus anterior|infraspinatus|teres m|adductor (longus|magnus|brevis)|gracilis|sartorius|tibialis anterior|fibularis longus|extensor (digitorum|hallucis) longus|interossei of|thenar|abductor pollicis brevis|opponens|abductor (hallucis|digiti)|splenius capitis|iliotibial)/i],
  ["chest", 7000, /pectoralis major/i, "out"],
  ["front_delts", 2300, /clavicular part of (left|right) deltoid/i, "down"],
  ["side_delts", 2000, /acromial part of (left|right) deltoid/i, "down"],
  ["rear_delts", 2000, /spinal part of (left|right) deltoid/i, "down"],
  ["biceps", 3200, /(biceps brachii|brachialis)/i],
  ["triceps", 3800, /triceps brachii/i],
  ["forearms", 5500, /(brachioradialis|flexor carpi|extensor carpi|flexor digitorum superficialis|(left|right) extensor digitorum$|palmaris longus|pronator teres|anconeus)/i],
  ["traps", 4500, /trapezius/i, "out"],
  ["obliques", 5000, /external oblique/i],
  ["lower_back", 3200, /(iliocostalis (lumborum|thoracis)|longissimus thoracis|spinalis thoracis)/i],
  ["glutes", 5500, /gluteus (maximus|medius)/i, "out"],
  ["quads", 9000, /(vastus|rectus femoris)/i],
  ["hamstrings", 6000, /(biceps femoris|semitendinosus|semimembranosus)/i],
  ["calves", 5500, /(gastrocnemius|soleus)/i],
  ["heart", 4500, /(wall of ventricle|wall of (left|right) atrium)/i],
  ["lungs", 4500, /bronchial tree/i],
  ["brain", 2500, /gyrus/i],
  ["abs", 4500, null],
  ["lats", 5000, null],
];

let seed = 20261225;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mean = (ps) => { const m = [0, 0, 0]; for (const p of ps) for (let i = 0; i < 3; i++) m[i] += p[i] / ps.length; return m; };

const atlas = JSON.parse(readFileSync(join(IN, "atlas.json"), "utf8"));
const chunks = new Map();
const chunk = (i) => {
  if (!chunks.has(i)) { const b = readFileSync(join(IN, `body-${i}.bin`)); chunks.set(i, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
  return chunks.get(i);
};

/** Positions are float32, normals signed 16-bit, indices uint32, one block after another. */
function mesh(part) {
  const b = chunk(part.chunk);
  const pos = new Float32Array(b, part.positions, part.vertexCount * 3);
  const nor = new Int16Array(b, part.normals, part.vertexCount * 3);
  const idx = new Uint32Array(b, part.indices, part.indexCount);
  const at = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  const cum = new Float64Array(idx.length / 3);
  let area = 0;
  for (let t = 0; t < cum.length; t++) {
    const a = at(idx[t * 3]);
    area += Math.hypot(...cross(sub(at(idx[t * 3 + 1]), a), sub(at(idx[t * 3 + 2]), a))) / 2;
    cum[t] = area;
  }
  const pick = () => {
    const r = rand() * area;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
    let u = rand(), v = rand();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w = 1 - u - v, [i, j, k] = [idx[lo * 3], idx[lo * 3 + 1], idx[lo * 3 + 2]];
    const mix = (s, f) => [0, 1, 2].map((c) => (s[i * 3 + c] * w + s[j * 3 + c] * u + s[k * 3 + c] * v) * f);
    return { p: mix(pos, 1), n: unit(mix(nor, 1 / 32767)) };
  };
  const verts = [];
  for (let i = 0; i < part.vertexCount; i += Math.max(1, Math.floor(part.vertexCount / 600))) verts.push(at(i));
  return { area, pick, verts };
}

/** The long axis of a set of points, by power iteration on their spread. */
function axisOf(ps) {
  const c = mean(ps), m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of ps) { const d = sub(p, c); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[i][j] += d[i] * d[j]; }
  let v = [0.3, 1, 0.2];
  for (let i = 0; i < 40; i++) v = unit([dot(m[0], v), dot(m[1], v), dot(m[2], v)]);
  return { c, v: v[1] > 0 ? [-v[0], -v[1], -v[2]] : v };
}

/** Where a fan-shaped muscle gathers: its outermost, or lowest, vertices. */
function insertion(ps, how) {
  const key = how === "out" ? (p) => Math.abs(p[0]) : (p) => -p[1];
  const s = [...ps].sort((a, b) => key(b) - key(a));
  return mean(s.slice(0, Math.max(4, Math.floor(s.length * 0.05))));
}

const STRAND = 0.0058; // metres between fibre bundles
/** Points gather on evenly spaced lines, so a muscle reads as fibres and not as fog. */
const onStrand = (x) => rand() < 0.16 + 0.84 * Math.pow(0.5 + 0.5 * Math.cos(x * Math.PI * 2), 3);

/** Fibre direction, position along the fibre, and which strand, for one point of a part. */
function fibre(p, n, shape) {
  let dir, along, strand;
  if (shape.gather) {
    const d = sub(shape.gather, p), len = Math.hypot(...d);
    dir = unit(d); along = 1 - Math.min(1, len / shape.reach);
    const flat = unit(add(d, shape.face, -dot(d, shape.face)));
    strand = (Math.atan2(dot(flat, shape.e2), dot(flat, shape.e1)) * shape.reach * 0.62) / STRAND;
  } else {
    dir = shape.v; const d = sub(p, shape.c);
    along = 0.5 + dot(d, shape.v) / (shape.long * 2);
    const q = add(d, shape.v, -dot(d, shape.v));
    strand = (Math.atan2(dot(q, shape.e2), dot(q, shape.e1)) * shape.wide) / STRAND;
  }
  return { dir: unit(add(dir, n, -dot(dir, n))), along: Math.max(0, Math.min(1, along)), strand };
}

const frame = (v) => { const e1 = unit(cross(v, Math.abs(v[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])); return { e1, e2: cross(v, e1) }; };

function shapeOf(m, how) {
  if (how) {
    const gather = insertion(m.verts, how);
    let face = [0, 0, 0];
    for (let i = 0; i < 200; i++) { const s = m.pick(); if (s.n[2] * Math.sign(mean(m.verts)[2] || 1) > 0) face = add(face, s.n); }
    face = unit(face);
    return { gather, face, reach: Math.max(...m.verts.map((p) => Math.hypot(...sub(p, gather)))), ...frame(face) };
  }
  const { c, v } = axisOf(m.verts);
  const t = m.verts.map((p) => dot(sub(p, c), v));
  const wide = mean(m.verts.map((p) => [Math.hypot(...sub(sub(p, c), [v[0] * dot(sub(p, c), v), v[1] * dot(sub(p, c), v), v[2] * dot(sub(p, c), v)])), 0, 0]))[0];
  return { c, v, long: Math.max(...t.map(Math.abs)), wide, ...frame(v) };
}

const out = [];
const counts = {};
const push = (g, p, n, dir, along) => { out.push({ g, p, n, dir, along }); counts[GROUPS[g][0]] = (counts[GROUPS[g][0]] ?? 0) + 1; };

const skin = mesh(atlas.parts.find((p) => p.name === "Skin"));
const patella = mean(mesh(atlas.parts.find((p) => p.name === "Right patella")).verts);
const femur = mean(mesh(atlas.parts.find((p) => p.name === "Right femur")).verts);
const FRONT = Math.sign(patella[2] - femur[2]); // knees point forward
const FIBROUS = new Set(["chest", "front_delts", "side_delts", "rear_delts", "biceps", "triceps", "forearms", "traps", "obliques", "lower_back", "glutes", "quads", "hamstrings", "calves", "other"]);

GROUPS.forEach(([name, want, match, how], g) => {
  if (!match) return;
  const parts = atlas.parts.filter((p) => match.test(p.name) && !["arterial", "venous", "nervous"].includes(name === "brain" ? "" : p.system));
  const ms = parts.map((p) => { const m = mesh(p); return { ...m, shape: shapeOf(m, how) }; });
  const total = ms.reduce((s, m) => s + m.area, 0);
  for (const m of ms) {
    const n = Math.round((want * m.area) / total);
    for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) {
      const s = m.pick(), f = fibre(s.p, s.n, m.shape);
      if (FIBROUS.has(name) && !onStrand(f.strand)) continue;
      push(g, s.p, s.n, f.dir, f.along); i++;
    }
  }
  console.log(name.padEnd(12), String(parts.length).padStart(3), "parts", counts[name] ?? 0);
});

/* The two groups the dataset does not have. */
const gi = (n) => GROUPS.findIndex((x) => x[0] === n);
const y0 = 0.955, y1 = 1.235; // pubis to the lower ribs, on this 1.72 m body
for (let made = 0, tries = 0; made < GROUPS[gi("abs")][1] && tries < 4e6; tries++) {
  const s = skin.pick(), [x, y] = s.p, h = (y - y0) / (y1 - y0);
  if (h < 0 || h > 1 || s.n[2] * FRONT < 0.45) continue;
  const half = 0.034 + 0.034 * Math.min(1, h * 1.5);
  if (Math.abs(x) > half || Math.abs(x) < 0.005) continue; // the white line down the middle
  if ([0.5, 0.69, 0.87].some((c) => Math.abs(h - c) < 0.014)) continue; // the bands across it
  if (!onStrand(x / STRAND)) continue;
  push(gi("abs"), add(s.p, s.n, -0.011), s.n, [0, 1, 0], h); made++;
}
for (let made = 0, tries = 0; made < GROUPS[gi("lats")][1] && tries < 4e6; tries++) {
  const s = skin.pick(), [x, y] = s.p, ax = Math.abs(x), h = (y - 1.0) / 0.32;
  if (h < 0 || h > 1 || ax > 0.175 || s.n[2] * FRONT > 0.1) continue;
  if (ax < 0.018 + Math.max(0, h - 0.55) * 0.16) continue; // clear of the spine, then under the shoulder blade
  if (ax > 0.09 + 0.09 * Math.min(1, h * 1.5)) continue;
  const gather = [Math.sign(x) * 0.17, 1.37, s.p[2] * 0.4], d = sub(gather, s.p);
  if (!onStrand((Math.atan2(d[1], Math.abs(d[0])) * 0.24) / STRAND)) continue;
  const dir = unit(d);
  push(gi("lats"), add(s.p, s.n, -0.01), s.n, unit(add(dir, s.n, -dot(dir, s.n))), h); made++;
}
console.log("abs", counts.abs, "lats", counts.lats, "(placed by rule)");

/* Shuffled, so a phone can draw the first part of the file and still get a whole body. */
for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }

const N = out.length, SCALE = 32767 / 1.8, BYTES = 14;
const buf = new ArrayBuffer(N * BYTES);
const P = new Int16Array(buf, 0, N * 3), D = new Int8Array(buf, N * 6, N * 3), M = new Int8Array(buf, N * 9, N * 3);
const A = new Uint8Array(buf, N * 12, N), G = new Uint8Array(buf, N * 13, N);
out.forEach((o, i) => {
  for (let c = 0; c < 3; c++) {
    P[i * 3 + c] = Math.round((o.p[c] - (c === 1 ? 0.86 : 0)) * SCALE);
    D[i * 3 + c] = Math.round(o.dir[c] * 127); M[i * 3 + c] = Math.round(o.n[c] * 127);
  }
  A[i] = Math.round(o.along * 255); G[i] = o.g;
});
writeFileSync(join(OUT, "body.bin"), new Uint8Array(buf));
const centre = (n) => mean(out.filter((o) => GROUPS[o.g][0] === n).map((o) => [o.p[0], o.p[1] - 0.86, o.p[2]])).map((v) => +v.toFixed(4));
writeFileSync(join(OUT, "body.json"), JSON.stringify({
  points: N, scale: 1 / SCALE, front: FRONT, groups: GROUPS.map(([name]) => name), counts,
  centres: Object.fromEntries(GROUPS.map(([n]) => [n, centre(n)])),
  layout: "int16 position x3, int8 fibre x3, int8 normal x3, uint8 along, uint8 group; each block for all points",
  placedByRule: ["abs", "lats"],
  credit: "BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International",
}, null, 1));
console.log("points", N, "bytes", buf.byteLength, "front", FRONT);
