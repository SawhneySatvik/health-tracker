// One person, ready to draw: the solid shape, the grains on it, and the bones they follow.
import * as THREE from "three";
import { GARMENTS, SKIN_BONES, Source, boneMatrices, restOf, type About, type Cut, type Person, type Piece, type Skeleton } from "@taal/body";
import { hairOf, SKINS, WEAR, type V3 } from "./looks";
import { lightOn } from "./parts";
import { GRAIN_F, GRAIN_V, SHADE_F, SHADE_V, SOLID_F, SOLID_V } from "./shaders";

export const KIND = { skin: 0, hair: 1, top: 2, white: 3, iris: 4, lips: 5, bottom: 6, trim: 7, teeth: 8 } as const;
export type Uniforms = Record<string, THREE.IUniform>;
const HEAD = SKIN_BONES.indexOf("head"), WIDE = 5;
/** How far the breath lifts each part, in metres. */
const BREATH: Record<string, number> = { spine_01: 0.004, spine_02: 0.009, spine_03: 0.008, clavicle_l: 0.003, clavicle_r: 0.003 };

let source: Promise<Source> | null = null;
/** The one file with both bodies in it. Asked for once. */
export function bodies(): Promise<Source> {
  return (source ??= Promise.all([fetch("/body/person.bin"), fetch("/body/person.json")]).then(async ([bin, about]) => {
    if (!bin.ok || !about.ok) throw new Error("The body could not be loaded");
    return new Source(await bin.arrayBuffer(), (await about.json()) as About);
  }).catch((e) => { source = null; throw e; }));
}

/** Small repeatable numbers, so the same body always has the same grains. */
function chances(seed: number) { let s = seed; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** How hollow (-1) or proud (1) the surface is at each point, from its neighbours. */
function hollows(p: Piece): Float32Array {
  const n = p.positions.length / 3, sum = new Float32Array(n), count = new Float32Array(n), P = p.positions, N = p.normals;
  const pair = (a: number, b: number) => {
    const x = P[b * 3] - P[a * 3], y = P[b * 3 + 1] - P[a * 3 + 1], z = P[b * 3 + 2] - P[a * 3 + 2], l = Math.hypot(x, y, z) || 1;
    sum[a] -= (x * N[a * 3] + y * N[a * 3 + 1] + z * N[a * 3 + 2]) / l; count[a]++;
  };
  for (let i = 0; i < p.indices.length; i += 3) for (let k = 0; k < 3; k++) { const a = p.indices[i + k], b = p.indices[i + ((k + 1) % 3)]; pair(a, b); pair(b, a); }
  let out = Float32Array.from(sum, (s, i) => Math.max(-1, Math.min(1, (s / (count[i] || 1)) * 3)));
  // two rounds of spreading, so a crease is soft and not a line
  for (let round = 0; round < 2; round++) {
    const next = new Float32Array(n), w = new Float32Array(n);
    for (let i = 0; i < p.indices.length; i += 3) for (let k = 0; k < 3; k++) { const a = p.indices[i + k], b = p.indices[i + ((k + 1) % 3)]; next[a] += out[b]; w[a]++; next[b] += out[a]; w[b]++; }
    out = out.map((v, i) => (w[i] ? 0.4 * v + (0.6 * next[i]) / w[i] : v));
  }
  return out;
}

export interface Face { x: number; y: number; z: number; scale: number; eye: number }
interface Part { piece: Piece; kind: number; cav: Float32Array; share: number }

function partsOf(from: Source, person: Person, smooth: number) {
  const wear = [GARMENTS.tshirt, person.shape === "woman" ? GARMENTS.leggings : GARMENTS.shorts], points = from.points(person);
  const cuts: [Cut, number, number][] = [
    [{ name: "body", group: "body", under: wear }, KIND.skin, 1], [{ name: "eyes", group: "eyes" }, KIND.white, 6], [{ name: "teeth", group: "teeth" }, KIND.teeth, 0],
    ...wear.map((w): [Cut, number, number] => [{ name: w.name, group: w.shell, edges: w.edges, push: w.push }, w.name === "top" ? KIND.top : KIND.bottom, 1]),
  ];
  const parts: Part[] = cuts.map(([cut, kind, share]) => { const piece = from.piece(cut, person, points, smooth); return { piece, kind, share, cav: hollows(piece) }; });
  const eyes = parts[1].piece.positions; let x = 0, y = 0, n = 0, low = 9, high = -9, front = -9;
  for (let i = 0; i < eyes.length; i += 3) if (eyes[i] > 0) { x += eyes[i]; y += eyes[i + 1]; n++; low = Math.min(low, eyes[i + 1]); high = Math.max(high, eyes[i + 1]); front = Math.max(front, eyes[i + 2]); }
  const face: Face = { x: x / n, y: y / n, z: front, scale: 0.0305 / (x / n), eye: (high - low) / 2 };
  return { parts, face };
}

/** Where a spot on the head belongs: hair, brow, lip or skin. The same rule is in the shader for the solid shape. */
const step3 = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function faceAt(f: Face, nape: number, px: number, py: number, pz: number, chance: number): number {
  const x = Math.abs(px) * f.scale, y = (py - f.y) * f.scale, z = (pz - f.z) * f.scale;
  const line = y - (0.004 + 0.078 * step3(-0.048, -0.006, z) - nape * step3(-0.085, -0.125, z) + 0.036 * step3(0.05, 0.068, x) * step3(-0.092, -0.07, z));
  if (step3(-0.012, 0.006, line) > chance) return KIND.hair;
  const b = (x - 0.012) / 0.046;
  if (z > -0.02 && b > 0 && b < 1 && Math.abs(y - (0.0215 + 0.0065 * Math.sin(b * 2.6))) < 0.0034 * (1.15 - b * 0.6)) return KIND.hair;
  if (z > -0.004 && x < 0.0245 && Math.abs(y + 0.0705) < 0.0098 * (1 - (x / 0.0245) ** 2 * 0.8)) return KIND.lips;
  return KIND.skin;
}

interface Grains { at: Float32Array; normal: Int8Array; joints: Uint8Array; weights: Uint8Array; mark: Uint8Array }

/** Scatters grains evenly over every part. Hair is grains too: they stand off the head by a chance of their own. */
function scatter(parts: Part[], face: Face, person: Person, count: number): Grains {
  const R = chances(7), out: Grains = { at: new Float32Array(count * 3), normal: new Int8Array(count * 4), joints: new Uint8Array(count * 4), weights: new Uint8Array(count * 4), mark: new Uint8Array(count * 4) };
  const { cut } = hairOf(person.hair), nape = cut === "short" ? 0.05 : 0.075, spare = cut === "short" ? 0 : Math.round(count * (cut === "bun" ? 0.024 : 0.05));
  const sizes = parts.map(({ piece: { positions: P, indices: I }, share }) => {
    const sum = new Float64Array(I.length / 3); let s = 0;
    for (let t = 0; t < sum.length; t++) { const [a, b, c] = [I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; s += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) * share; sum[t] = s; }
    return sum;
  });
  const whole = sizes.reduce((s, x) => s + (x.at(-1) ?? 0), 0);
  let put = 0;
  const add = (p: readonly number[], n: readonly number[], j: ArrayLike<number>, w: ArrayLike<number>, at: number, cav: number, kind: number, size: number) => {
    if (put >= count) return;
    out.at.set(p, put * 3);
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    for (let a = 0; a < 3; a++) out.normal[put * 4 + a] = Math.round((n[a] / l) * 127);
    for (let a = 0; a < 4; a++) { out.joints[put * 4 + a] = j[at + a]; out.weights[put * 4 + a] = w[at + a]; }
    out.mark.set([Math.floor(R() * 256), Math.round((cav * 0.5 + 0.5) * 255), kind * 8, Math.round(Math.min(1, size / 0.0078) * 255)], put * 4);
    put++;
  };
  const gauss = () => (R() + R() + R() - 1.5) * 0.9;
  parts.forEach(({ piece: q, kind, cav }, k) => {
    const sum = sizes[k], total = sum.at(-1) ?? 0, many = Math.round(((count - spare) * total) / whole), P = q.positions, N = q.normals, I = q.indices;
    for (let i = 0, t = 0; i < many; i++) {
      const x = ((i + R()) / many) * total; while (t < sum.length - 1 && sum[t] < x) t++;
      const r = Math.sqrt((0.5 + i * 0.7548777) % 1), s = (0.5 + i * 0.5698403) % 1, w = [1 - r, r * (1 - s), r * s], id = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]];
      const mix = (A: Float32Array, a: number) => w[0] * A[id[0] * 3 + a] + w[1] * A[id[1] * 3 + a] + w[2] * A[id[2] * 3 + a];
      const p = [mix(P, 0), mix(P, 1), mix(P, 2)], n = [mix(N, 0), mix(N, 1), mix(N, 2)], top = id[w.indexOf(Math.max(...w))], hollow = w[0] * cav[id[0]] + w[1] * cav[id[1]] + w[2] * cav[id[2]];
      let what: number = kind, size = 0.0018 + 0.0016 * R() ** 2;
      if (kind === KIND.white) { what = Math.hypot(Math.abs(p[0]) - face.x, p[1] - face.y) < face.eye * 0.42 && p[2] > face.z - 0.01 ? KIND.iris : KIND.white; size = 0.0013 + 0.0006 * R(); }
      else if (kind === KIND.skin && q.joints[top * 4] === HEAD) {
        what = faceAt(face, nape, p[0], p[1], p[2], R());
        if (what === KIND.hair && p[1] > face.y) { const l = R() ** 2 * (cut === "short" ? 0.012 : 0.007); for (let a = 0; a < 3; a++) { n[a] += gauss() * 0.22; p[a] += n[a] * l; } }
      }
      const big = kind !== KIND.white && i % 8 === 0;
      if (big) { size = 0.0046 + 0.0018 * R(); for (let a = 0; a < 3; a++) p[a] += n[a] * 0.0016; }
      add(p, n, q.joints, q.weights, top * 4, hollow, what, size);
    }
  });
  if (cut !== "short") {
    // tied up behind, or falling to the shoulder blades
    const only = new Uint8Array([HEAD, 0, 0, 0]), all = new Uint8Array([255, 0, 0, 0]), k = 1 / face.scale;
    while (put < count) {
      const a = R() * 6.2832, c = R() * 2 - 1, s = Math.sqrt(1 - c * c), d = [Math.cos(a) * s, c, Math.sin(a) * s];
      if (cut === "bun") { const twist = 1 + 0.05 * Math.sin(a * 5 + c * 6); add([d[0] * 0.036 * k * twist, face.y + (0.05 + d[1] * 0.034 * twist) * k, face.z + (-0.191 + d[2] * 0.031 * twist) * k], d, only, all, 0, 0.3 * Math.sin(a * 5 + c * 6), KIND.hair, 0.002 + 0.0022 * R()); }
      else { const t = R(), wide = 0.058 * (1 - 0.35 * t); add([d[0] * wide * k, face.y + (0.03 - 0.26 * t) * k, face.z + (-0.185 - 0.01 * Math.sin(t * 5) + d[2] * 0.018) * k], [d[0], 0.1, d[2] - 0.4], only, all, 0, 0.3 * Math.sin(d[0] * 40), KIND.hair, 0.002 + 0.0022 * R()); }
    }
  }
  return out;
}

const shader = (vertexShader: string, fragmentShader: string, uniforms: Uniforms, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, ...more });
export const OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
export { shader };

/** The bones as a small picture the graphics card can read. */
export class Bones {
  readonly data = new Float32Array(SKIN_BONES.length * WIDE * 4);
  readonly map = new THREE.DataTexture(this.data, WIDE, SKIN_BONES.length, THREE.RGBAFormat, THREE.FloatType);
  private readonly four = new Float32Array(SKIN_BONES.length * 16); private readonly glow = new Float32Array(SKIN_BONES.length * 4);
  constructor() { SKIN_BONES.forEach((b, i) => { this.data[(i * WIDE + 4) * 4] = BREATH[b] ?? 0; }); }
  /** Stands the body in the place, turned by `yaw`. */
  set(person: Person, skeleton: Skeleton, yaw: number) {
    const m = boneMatrices(person, skeleton, this.four), c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = 0; i < SKIN_BONES.length; i++) for (let col = 0; col < 4; col++) {
      const x = m[i * 16 + col * 4], y = m[i * 16 + col * 4 + 1], z = m[i * 16 + col * 4 + 2], at = i * WIDE * 4;
      this.data[at + col] = c * x + s * z; this.data[at + 4 + col] = y; this.data[at + 8 + col] = c * z - s * x;
    }
    this.map.needsUpdate = true;
  }
  light(lit: Record<string, number>) { lightOn(lit, this.glow); for (let i = 0; i < SKIN_BONES.length; i++) for (let a = 0; a < 4; a++) this.data[(i * WIDE + 3) * 4 + a] = this.glow[i * 4 + a]; }
  close() { this.map.dispose(); }
}

export interface Figure { person: Person; bones: Bones; ghost: Bones; solid: THREE.Group; shade: THREE.Group; grains: THREE.Points; mirror: THREE.Points; echo: THREE.Points; close(): void }

/** Makes one person. `U` holds what the light and the camera set for everything. */
export function makeFigure(from: Source, person: Person, count: number, smooth: number, U: Uniforms): Figure {
  restOf(person);
  const { parts, face } = partsOf(from, person, smooth), bones = new Bones(), ghost = new Bones(), skin = SKINS[person.skin] ?? SKINS.brown, wear = WEAR[person.wear] ?? WEAR.indigo, hair = hairOf(person.hair);
  const f = <T,>(value: T) => ({ value }), v3 = (v: V3) => f(new THREE.Vector3(...v));
  const own: Uniforms = {
    ...U, tBones: f(bones.map), uSkinA: v3(skin[0]), uSkinB: v3(skin[1]), uHair: v3(hair.colour), uTop: v3(wear.top), uBottom: v3(wear.bottom), uTrim: v3(wear.trim),
    uFace: f(new THREE.Vector4(0, face.y, face.z, face.scale)), uEyes: f(new THREE.Vector4(face.x, face.y, face.eye * 0.42, 0)), uNape: f(hair.cut === "short" ? 0.05 : 0.075),
  };
  const solid = new THREE.Group(), shade = new THREE.Group(), trash: { dispose(): void }[] = [bones.map, ghost.map];
  for (const { piece, kind, cav } of parts) {
    const g = new THREE.BufferGeometry(), n = piece.positions.length / 3, mark = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) mark.set([0, Math.round((cav[i] * 0.5 + 0.5) * 255), 0, HEAD], i * 4);
    g.setAttribute("position", new THREE.BufferAttribute(piece.positions, 3)); g.setAttribute("normal", new THREE.BufferAttribute(piece.normals, 3));
    g.setAttribute("joints", new THREE.BufferAttribute(piece.joints, 4)); g.setAttribute("weights", new THREE.BufferAttribute(piece.weights, 4, true)); g.setAttribute("mark", new THREE.BufferAttribute(mark, 4, true));
    g.setIndex(new THREE.BufferAttribute(piece.indices, 1));
    const m = new THREE.Mesh(g, shader(SOLID_V, SOLID_F, { ...own, uKind: f(kind) }, { side: kind === KIND.skin ? THREE.FrontSide : THREE.DoubleSide }));
    m.frustumCulled = false; m.renderOrder = 4; solid.add(m); trash.push(g, m.material);
    if (kind === KIND.white || kind === KIND.teeth) continue;
    const s = new THREE.Mesh(g, shader(SHADE_V, SHADE_F, { ...own, uView: U.uShadeM }, { side: THREE.DoubleSide }));
    s.frustumCulled = false; shade.add(s); trash.push(s.material);
  }
  const d = scatter(parts, face, person, count), g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(d.at, 3)); g.setAttribute("normal", new THREE.BufferAttribute(d.normal, 4, true)); g.setAttribute("joints", new THREE.BufferAttribute(d.joints, 4)); g.setAttribute("weights", new THREE.BufferAttribute(d.weights, 4, true)); g.setAttribute("mark", new THREE.BufferAttribute(d.mark, 4, true));
  const dots = (more: Uniforms, order: number, depthTest = true) => { const p = new THREE.Points(g, shader(GRAIN_V, GRAIN_F, { ...own, uMirror: f(0), uGhost: f(0), ...more }, { ...OVER, depthTest })); p.frustumCulled = false; p.renderOrder = order; trash.push(p.material as THREE.Material); return p; };
  const grains = dots({}, 6), mirror = dots({ uMirror: f(1) }, 2, false), echo = dots({ uGhost: U.uEcho, tBones: f(ghost.map) }, 7, false);
  trash.push(g);
  return { person, bones, ghost, solid, shade, grains, mirror, echo, close() { for (const t of trash) t.dispose(); } };
}
