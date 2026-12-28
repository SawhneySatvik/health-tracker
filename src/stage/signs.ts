// The signs on the body, all made of the same small squares. Each one has a shape of its own, so none of them needs its colour to be understood:
//   working  brighter squares that come and go on the part that works
//   way      a thin line of squares with a head that moves: where a part goes next
//   not      a broken outline round the wrong way, and a whole one round the right way
//   floor    a ring where a foot or hand belongs on the floor: filled when it presses, broken when it should be in the air
import * as THREE from "three";
import { planOf, poseAt, type Person, type Skeleton } from "@taal/body";
import type { Card } from "@taal/cards";
import type { Frame } from "@/voice/player";
import type { Figure, Uniforms } from "./figure";

export type Sign = "working" | "way" | "not" | "floor";
type At = readonly [number, number, number];
type Limb = "l" | "r";
type RGB = readonly [number, number, number];

const PALE: RGB = [0.96, 0.95, 0.9], INK: RGB = [0.1, 0.15, 0.24], WARM: RGB = [1, 0.83, 0.56], LAMP: RGB = [0.98, 0.76, 0.5], WRONG: RGB = [0.93, 0.36, 0.28];
const ROW = 20, MOST = 1400;
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const part = (v: number) => v - Math.floor(v);

// ---- where a part goes next

/** The top of the head and not the joint in it, or the line would begin on the face. */
const TOP = "top", CROWN = 0.2;
const spotOf = (body: Skeleton, name: string): At => {
  if (name !== TOP) return body[name].at;
  const h = body.head.at, n = body.neck_01.at, d = h.map((v, i) => v - n[i]), l = Math.hypot(...d) || 1; return [h[0] + (d[0] / l) * CROWN, h[1] + (d[1] / l) * CROWN, h[2] + (d[2] / l) * CROWN];
};
/** The joint that stands for each part of the way, and which muscles make it the one to look at. */
const MOVERS: readonly { bone: (s: Limb) => string; by: RegExp; pairs: boolean }[] = [
  { bone: (s) => `thigh_${s}`, by: /thigh|buttocks|hips|lower_back/, pairs: true }, { bone: (s) => `calf_${s}`, by: /thigh|knees|calf/, pairs: true }, { bone: (s) => `foot_${s}`, by: /calf|shin|thigh|feet|ankles|side_belly|belly/, pairs: true },
  { bone: (s) => `hand_${s}`, by: /arm|shoulder|chest|upper_back|elbow|wrist/, pairs: true }, { bone: () => "spine_03", by: /belly|back|chest|side/, pairs: false }, { bone: () => TOP, by: /belly|neck|back/, pairs: false },
];
/** Less than this, in metres, is not worth a line. A part that the working muscles don't move has to go further, or the head that sways in a calf raise would be the one to follow. A heel lifts only this little when the calf works. */
const FAR = 0.1, ELSE = 0.18, HEEL = 0.04;
/** The one or two joints whose way tells the most about a moment. Of a left and a right that do the same, the nearer one. */
export function movers(from: Skeleton, to: Skeleton, muscles: readonly string[], near: Limb): string[] {
  const far = (b: string) => Math.hypot(...[0, 1, 2].map((i) => spotOf(to, b)[i] - spotOf(from, b)[i]));
  // While somebody stands, a head, a back or a hand that only goes along with the hips, as in a walk or a squat, shows nothing of its own. In a push-up it is the way.
  const up = [from, to].every((s) => s.spine_03.at[1] - s.pelvis.at[1] > 0.7 * Math.hypot(...[0, 1, 2].map((i) => s.spine_03.at[i] - s.pelvis.at[i])));
  const alone = (b: string) => Math.hypot(...[0, 1, 2].map((i) => spotOf(to, b)[i] - spotOf(from, b)[i] - (to.pelvis.at[i] - from.pelvis.at[i])));
  const all = MOVERS.map(({ bone, by, pairs }) => {
    const other: Limb = near === "l" ? "r" : "l", a = bone(near), b = bone(other), name = pairs && far(b) > far(a) * 1.3 ? b : a, long = up && !/^(thigh|calf|foot)/.test(name) ? Math.min(far(name), alone(name)) : far(name), own = muscles.some((m) => by.test(m)), least = !own ? ELSE : name.startsWith("foot") && muscles.includes("calf") ? HEEL : FAR;
    return { name, long, worth: long < least ? 0 : long * (own ? 1 : 0.22) };
  }).filter((x) => x.worth > 0).sort((a, b) => b.worth - a.worth);
  return all.filter((x, i) => i < 2 && x.worth > all[0].worth * 0.45).map((x) => x.name);
}

/** The head of a line, in whole squares: a small arrow in the nearest of eight directions. The tip is at 0, 0. */
export function arrow(dx: number, dy: number): [number, number][] {
  const way = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8, straight = way % 2 === 0; let out: [number, number][] = straight ? [[0, 0], [-1, -1], [-1, 0], [-1, 1], [-2, -2], [-2, -1], [-2, 0], [-2, 1], [-2, 2]] : [[0, 0], [-1, 0], [0, -1], [-2, 0], [-1, -1], [0, -2], [-3, 0], [0, -3]];
  for (let k = 0; k < way >> 1; k++) out = out.map(([x, y]) => [-y || 0, x]);
  return out;
}

// ---- what belongs on the floor

export interface Ring { limb: string; /** The middle, half its length and half its width in metres, and which way its length points. */ x: number; z: number; long: number; wide: number; way: readonly [number, number]; how: "press" | "come" | "off" }
/** What each foot and hand should do at the end of a moment. One that this movement never puts down gets no ring, and neither does one on a chair, a wall or a step. */
export function ringsOf(card: Card, person: Person, clock: Frame["clock"], range: Record<string, number>, now: Skeleton): Ring[] {
  const plan = planOf(card, person, clock.side, range), i = card.moments.findIndex((m) => m.id === clock.moment), stand = plan.stands[i], out: Ring[] = [];
  for (const s of ["l", "r"] as const) for (const foot of [true, false]) {
    const parts = foot ? ["heel", "ball"] : ["hand"], mine = (st: typeof stand) => st.pins.filter((p) => p.side === (s === "l" ? "left" : "right") && parts.includes(p.part));
    if (mine(stand).some((p) => p.on !== "floor")) continue;
    const down = mine(stand).map((p) => p.part as string), ever = plan.stands.find((st) => mine(st).length && mine(st).every((p) => p.on === "floor"));
    if (!down.length && !ever) continue;
    const root = foot ? `foot_${s}` : `hand_${s}`, tip = foot ? `ball_${s}` : `middle_01_${s}`, there = (down.length ? stand : ever!).bones as unknown as Skeleton, a = there[root].at, b = there[tip].at, x = b[0] - a[0], z = b[2] - a[2], l = Math.hypot(x, z) || 1, way = [x / l, z / l] as const;
    const at = (k: number, long: number, wide: number, how: Ring["how"]) => out.push({ limb: root, x: a[0] + way[0] * k, z: a[2] + way[1] * k, long, wide, way, how });
    const lies = (bone: string) => Math.abs(now[bone].at[1] - (stand.bones as unknown as Skeleton)[bone].at[1]) < 0.035 && Math.hypot(now[bone].at[0] - there[bone].at[0], now[bone].at[2] - there[bone].at[2]) < 0.09;
    if (!foot) at(0.08, 0.125, 0.09, down.length ? (lies(root) ? "press" : "come") : "off");
    else if (down.length === 1) { at(0.15, 0.09, 0.085, down[0] === "ball" ? (lies(tip) ? "press" : "come") : "off"); at(-0.02, 0.07, 0.07, down[0] === "heel" ? (lies(root) ? "press" : "come") : "off"); }
    else at(0.075, 0.175, 0.095, down.length ? (lies(root) && lies(tip) ? "press" : "come") : "off");
  }
  return out;
}

// ---- drawing

const HEAD = /* glsl */ `precision highp float; precision highp int; precision highp sampler2D;`;
const DOT_V = HEAD + /* glsl */ `in vec4 ink; in float size; out vec4 vI; out float vS; void main(){ gl_Position = vec4(position, 1.); gl_PointSize = size; vI = ink; vS = size; }`;
/** A square with a thin edge, dark round a light one and light round a dark one. */
const DOT_F = HEAD + /* glsl */ `in vec4 vI; in float vS; layout(location = 0) out vec4 o;
  void main(){ vec2 d = abs(gl_PointCoord - .5) * vS; float rim = max(1., vS * .16), in_ = step(max(d.x, d.y), vS * .5 - rim); vec4 c = mix(vI.r < .4 ? vec4(.96, .95, .9, .8) : vec4(.03, .035, .045, .62), vec4(vI.rgb, 1.), in_); float a = c.a * vI.a; if (a < .01) discard; o = vec4(c.rgb * a, a); }`;
const MASK_V = HEAD + /* glsl */ `uniform mat4 uView; uniform sampler2D tBones; in vec4 joints, weights;
  void main(){ vec4 a = vec4(0.), b = a, c = a, p = vec4(position, 1.); for (int k = 0; k < 4; k++) { float w = weights[k]; if (w <= 0.) continue; int j = int(joints[k] + .5); a += w * texelFetch(tBones, ivec2(0, j), 0); b += w * texelFetch(tBones, ivec2(1, j), 0); c += w * texelFetch(tBones, ivec2(2, j), 0); } gl_Position = uView * vec4(dot(a, p), dot(b, p), dot(c, p), 1.); }`;
const MASK_F = HEAD + /* glsl */ `uniform vec4 uInk; layout(location = 0) out vec4 o; void main(){ o = uInk; }`;
const LINE_V = HEAD + /* glsl */ `out vec2 vS; void main(){ vS = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
/** One square of the outline for each cell that lies just outside the shape. The wrong way has gaps in it and heavier squares; the right way is a whole, thin line. */
const LINE_F = HEAD + /* glsl */ `in vec2 vS; uniform sampler2D tMask; uniform float uCells, uWrong, uRight; uniform vec3 uBad, uGood; layout(location = 0) out vec4 o;
  vec2 at(ivec2 c){ return texelFetch(tMask, clamp(c, ivec2(0), ivec2(int(uCells) - 1)), 0).rg; }
  void main(){ vec2 g = vS * uCells, f = abs(fract(g) - .5); ivec2 c = ivec2(floor(g)); vec2 here = at(c), near = max(max(at(c + ivec2(1, 0)), at(c - ivec2(1, 0))), max(at(c + ivec2(0, 1)), at(c - ivec2(0, 1)))), wide = max(near, max(max(at(c + ivec2(2, 0)), at(c - ivec2(2, 0))), max(at(c + ivec2(0, 2)), at(c - ivec2(0, 2)))));
    float m = max(f.x, f.y), gap = step(4., mod(float(c.x + c.y * 2) + 700., 7.)), bad = step(here.r, .5) * step(.5, wide.r) * (1. - gap) * uWrong, good = step(here.g, .5) * step(.5, near.g) * uRight;
    if (bad > .01) { o = vec4(mix(vec3(.06, .02, .02), uBad, step(m, .45)), 1.) * bad; return; }
    if (good > .01) { o = vec4(uGood * mix(.72, 1., step(m, .36)), 1.) * good * .95; return; }
    discard; }`;
const over = { glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const f = <T,>(value: T) => ({ value });

/** What is there to be shown now. */
export interface Look {
  figure: Figure; card: Card; person: Person; frame: Frame; now: Skeleton; right: boolean; yaw: number; U: Uniforms; dt: number; side: number;
  /** The picture is small on the page, as on a phone, so a square is a larger share of it. */ small: boolean;
  /** A moment is being explained, by the coach or by a hand on the slider. */ explained: boolean;
  /** Something is being shown, or goes slowly. */ slow: boolean;
  /** Some part is lit. */ glows: boolean;
  /** Danger, or a list of warning signs: then the body carries no signs. */ quiet: boolean;
}
interface Way { bones: string[]; at: number; spots: Record<string, At[]> }
/** In how many steps the way is worked out, one step a picture, because each costs a whole pose. */
const STEPS = 8;

export class Signs {
  private readonly on: Record<Sign, number> = { working: 0, way: 0, not: 0, floor: 0 }; private told = new Set<(s: ReadonlySet<Sign>) => void>(); private last = "";
  private n = 0; private readonly at = new Float32Array(MOST * 3); private readonly ink = new Float32Array(MOST * 4); private readonly size = new Float32Array(MOST);
  private dots: THREE.Points | null = null; private scene = new THREE.Scene(); private lines = new THREE.Scene(); private shapes = new THREE.Scene(); private mask: THREE.WebGLRenderTarget | null = null; private LU: Uniforms = {}; private readonly plain = new THREE.Camera();
  private worn: Figure | null = null; private made: { dispose(): void }[] = []; private few: Uint32Array = new Uint32Array(); private ways = new Map<string, Way>(); private wayOf = ""; private near: Limb = "l"; private time = 0; private rings: Ring[] = [];
  private look: Look | null = null; private unit = 4; /** The ink of a line. Over the lake by day, which is as good as white, it is dark. */ private line = PALE;

  /** Which signs can be seen now. */
  get seen(): ReadonlySet<Sign> { return new Set((Object.keys(this.on) as Sign[]).filter((k) => this.on[k] > 0.5)); }
  onChange(tell: (s: ReadonlySet<Sign>) => void) { this.told.add(tell); tell(this.seen); return () => void this.told.delete(tell); }

  /** Works out every square for this picture. */
  set(o: Look) {
    this.look = o; this.time += o.dt; this.n = 0; this.unit = Math.max(2, Math.round(o.side / (o.small ? 132 : 210)));
    if (this.worn !== o.figure) this.wear(o.figure);
    this.line = o.U.uDay.value > 0.5 && o.U.uFloor.value < 0.5 ? INK : PALE;
    const { frame, quiet } = o, hot = o.glows && (frame.phase === "moving" || frame.phase === "held"), wrong = Boolean(frame.mistake), to: Record<Sign, boolean> = { working: !quiet && hot && !wrong, way: !quiet && !wrong && (o.explained || o.slow), not: !quiet && wrong, floor: !quiet && !wrong && o.explained };
    for (const k of Object.keys(to) as Sign[]) { this.on[k] += ((to[k] ? 1 : 0) - this.on[k]) * ease(quiet ? 14 : 5, o.dt); if (this.on[k] < 0.01) this.on[k] = 0; }
    if (this.on.floor > 0.02) this.floor(o);
    if (this.on.working > 0.02) this.working(o);
    if (this.on.way > 0.02) this.way(o);
    const now = [...this.seen].join(); if (now !== this.last) { this.last = now; const seen = this.seen; for (const tell of this.told) tell(seen); }
  }
  private wear(figure: Figure) {
    for (const m of this.made) m.dispose();
    this.made = []; this.shapes.clear(); this.worn = figure; this.ways.clear();
    const all = figure.grains.geometry.attributes.position.count, step = Math.max(1, Math.floor(all / 2600)); this.few = Uint32Array.from({ length: Math.floor(all / step) }, (_, i) => i * step);
  }

  /** Puts a square where a spot in the place is seen. Null when it is behind us. `lift` brings it a little towards us, so that skin doesn't swallow it. */
  private see(x: number, y: number, z: number, lift = 0): [number, number, number] | null {
    const { U, side } = this.look!, V = (U.uView.value as THREE.Matrix4).elements, c = U.uCam.value as THREE.Vector3;
    if (lift) { const a = c.x - x, b = c.y - y, d = c.z - z, l = Math.hypot(a, b, d) || 1; x += (a / l) * lift; y += (b / l) * lift; z += (d / l) * lift; }
    const w = V[3] * x + V[7] * y + V[11] * z + V[15]; if (w <= 0) return null;
    return [((V[0] * x + V[4] * y + V[8] * z + V[12]) / w * 0.5 + 0.5) * side, (0.5 - (V[1] * x + V[5] * y + V[9] * z + V[13]) / w * 0.5) * side, (V[2] * x + V[6] * y + V[10] * z + V[14]) / w];
  }
  private put(px: number, py: number, deep: number, units: number, ink: RGB, a: number) {
    if (this.n >= MOST || a < 0.02) return;
    // squares sit on one grid, as everything here does, in half steps so that they still move softly
    const { unit } = this, { side } = this.look!, g = unit / 2, x = (Math.floor(px / g) + 0.5) * g, y = (Math.floor(py / g) + 0.5) * g, i = this.n++;
    if (x < 0 || y < 0 || x > side || y > side) { this.n--; return; }
    this.at.set([(x / side) * 2 - 1, 1 - (y / side) * 2, deep], i * 3); this.ink.set([ink[0], ink[1], ink[2], a], i * 4); this.size[i] = Math.max(2, Math.round(units * unit));
  }

  /** Brighter squares on the part that works. A few at a time, each comes slowly and goes again. */
  private working({ figure, U, small: phone }: Look) {
    const { position, normal, joints, weights } = figure.grains.geometry.attributes, P = position.array, N = normal.array, J = joints.array, W = weights.array, B = figure.bones.data, c = U.uCam.value as THREE.Vector3, small = N instanceof Int8Array ? 1 / 127 : 1;
    this.few.forEach((i, k) => {
      if (phone && k % 2) return; let glow = 0; for (let b = 0; b < 4; b++) glow += W[i * 4 + b] * B[J[i * 4 + b] * ROW + 12]; if (glow < 60) return;
      const turn = part(this.time * 0.22 + part(k * 0.7548777)), light = turn < 0.4 ? Math.sin((turn / 0.4) * Math.PI) : 0; if (light < 0.08) return;
      const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2], nx = N[i * 4] * small, ny = N[i * 4 + 1] * small, nz = N[i * 4 + 2] * small; let x = 0, y = 0, z = 0, a = 0, b = 0, d = 0, hot = 0;
      for (let s = 0; s < 4; s++) {
        const w = W[i * 4 + s] / 255, m = J[i * 4 + s] * ROW; if (!w) continue;
        x += w * (B[m] * px + B[m + 1] * py + B[m + 2] * pz + B[m + 3]); y += w * (B[m + 4] * px + B[m + 5] * py + B[m + 6] * pz + B[m + 7]); z += w * (B[m + 8] * px + B[m + 9] * py + B[m + 10] * pz + B[m + 11]);
        a += w * (B[m] * nx + B[m + 1] * ny + B[m + 2] * nz); b += w * (B[m + 4] * nx + B[m + 5] * ny + B[m + 6] * nz); d += w * (B[m + 8] * nx + B[m + 9] * ny + B[m + 10] * nz);
        const u = B[m + 13], v = B[m + 14], o = B[m + 15]; hot += w * B[m + 12] * (u * u + v * v + o * o < 0.01 ? 1 : Math.max(0, Math.min(1, (nx * u + ny * v + nz * o + 0.15) / 0.8)));
      }
      if (hot < 0.34) return;
      const l = Math.hypot(a, b, d) || 1, vx = c.x - x, vy = c.y - y, vz = c.z - z, facing = (a * vx + b * vy + d * vz) / l / Math.hypot(vx, vy, vz); if (facing < 0.12) return;
      const at = this.see(x, y, z, 0.035); if (at) this.put(at[0], at[1], at[2], 0.62 + 0.34 * light, WARM, light * this.on.working * Math.min(1, hot * 1.5));
    });
  }

  private floor({ card, person, frame, now, yaw }: Look) {
    // while it fades out the last rings stay
    if (this.look!.explained) this.rings = ringsOf(card, person, frame.clock, frame.range, now);
    const c = Math.cos(yaw), s = Math.sin(yaw), put = (r: Ring, along: number, across: number, units: number, ink: RGB, a: number) => { const x = r.x + r.way[0] * along - r.way[1] * across, z = r.z + r.way[1] * along + r.way[0] * across, at = this.see(c * x + s * z, 0.004, c * z - s * x, 0.01); if (at) this.put(at[0], at[1], at[2], units, ink, a * this.on.floor); };
    for (const r of this.rings) {
      const press = r.how === "press", many = Math.round((r.long + r.wide) * 175);
      for (let i = 0; i < many; i++) { if (r.how === "off" && i % 6 > 2) continue; const a = (i / many) * Math.PI * 2; put(r, Math.cos(a) * r.long, Math.sin(a) * r.wide, press ? 0.95 : 0.8, press ? LAMP : this.line, press ? 1 : 0.9); }
      if (press) for (const k of [0.8, 0.58, 0.34]) for (let i = 0, m = Math.round(many * k * 0.8); i < m; i++) { const a = (i / m) * Math.PI * 2 + k * 9; put(r, Math.cos(a) * r.long * k, Math.sin(a) * r.wide * k, 0.7, LAMP, 0.62); }
    }
  }

  private way({ card, person, frame, now, yaw }: Look) {
    const { moment, through, side } = frame.clock, list = card.moments, here = list.findIndex((m) => m.id === moment), plan = planOf(card, person, side, frame.range), stands = plan.stands.map((st) => st.bones as unknown as Skeleton), first = list.length > 1 && /^(set_up|sit_tall|start|ready)/.test(list[0].id) ? 1 : 0;
    // where it goes next: the rest of this moment, or the one after it when this one is nearly done or hardly moves
    let index = here, from = through, who: string[] = [];
    const facing = Math.sin(yaw - Math.PI / 2 + 0.98), near: Limb = Math.abs(facing) < 0.12 ? this.near : facing > 0 ? "r" : "l"; this.near = near;
    for (let k = 0; k < 3; k++, index = index + 1 >= list.length ? first : index + 1, from = 0) { if (k === 0 && through > 0.9) continue; who = movers(stands[(index + list.length - 1) % list.length], stands[index], list[index].muscles.main, near); if (who.length) break; }
    if (!who.length) return;
    const key = [card.id, index, side, JSON.stringify(frame.range), who.join()].join("|"); let w = this.ways.get(key); if (!w) { if (this.ways.size > 40) this.ways.clear(); this.ways.set(key, (w = { bones: who, at: 0, spots: Object.fromEntries(who.map((b) => [b, []])) })); }
    if (key !== this.wayOf) this.wayOf = key;
    if (w.at <= STEPS) { const pose = poseAt(card, { moment: list[index].id, through: w.at / STEPS, side }, person, frame.range); for (const b of w.bones) w.spots[b].push(spotOf(pose, b)); w.at++; }
    const c = Math.cos(yaw), s = Math.sin(yaw), { unit } = this;
    w.bones.forEach((bone, n) => {
      const rest = w.spots[bone].filter((_, i) => i / STEPS > from + 0.02), seen = [...(index === here ? [spotOf(now, bone)] : []), ...rest].map((p) => this.see(c * p[0] + s * p[2], p[1], c * p[2] - s * p[0])).filter((p) => p !== null); if (seen.length < 2) return;
      const long = [0]; for (let i = 1; i < seen.length; i++) long.push(long[i - 1] + Math.hypot(seen[i][0] - seen[i - 1][0], seen[i][1] - seen[i - 1][1])); const all = long.at(-1)!; if (all < unit * 5) return;
      const on = (d: number): [number, number] => { let i = 1; while (i < long.length - 1 && long[i] < d) i++; const t = (d - long[i - 1]) / Math.max(0.001, long[i] - long[i - 1]); return [seen[i - 1][0] + (seen[i][0] - seen[i - 1][0]) * t, seen[i - 1][1] + (seen[i][1] - seen[i - 1][1]) * t]; };
      // the head runs along the line, waits a little at the end, and begins again
      const run = Math.min(1, part(this.time * 0.55 + n * 0.12) * 1.35), head = all * (run * run * (3 - 2 * run)), a = this.on.way, step = unit * 1.9;
      for (let d = step * 0.5; d < all; d += step) { const [x, y] = on(d), after = (head - d) / (unit * 14); this.put(x, y, -1, 1, this.line, a * (after > 0 && after < 1 ? 1 : 0.78)); }
      const [x, y] = on(head), [bx, by] = on(Math.max(0, head - unit * 5)), [fx, fy] = head < unit * 5 ? on(Math.min(all, head + unit * 5)) : [x, y];
      for (const [i, j] of arrow(fx - bx, fy - by)) this.put(x + i * unit, y + j * unit, -1, 1, this.line, a);
    });
  }

  // ---- onto the picture

  /** Over the picture that the graphics card has just drawn. */
  draw(r: THREE.WebGLRenderer) {
    const o = this.look; if (!o) return;
    if (this.on.not > 0.02) this.outline(r, o);
    if (!this.n) return;
    if (!this.dots) {
      const g = new THREE.BufferGeometry(); for (const [k, a, n] of [["position", this.at, 3], ["ink", this.ink, 4], ["size", this.size, 1]] as const) g.setAttribute(k, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
      this.dots = new THREE.Points(g, new THREE.ShaderMaterial({ ...over, vertexShader: DOT_V, fragmentShader: DOT_F })); this.dots.frustumCulled = false; this.scene.add(this.dots);
    }
    const g = this.dots.geometry; for (const k of ["position", "ink", "size"]) g.attributes[k].needsUpdate = true; g.setDrawRange(0, this.n); r.render(this.scene, this.plain);
  }
  private outline(r: THREE.WebGLRenderer, { figure, side, U }: Look) {
    const cells = Math.round(side / this.unit);
    if (!this.mask) {
      this.mask = new THREE.WebGLRenderTarget(cells, cells, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      this.LU = { tMask: f(this.mask.texture), uCells: f(cells), uWrong: f(0), uRight: f(0), uBad: f(new THREE.Vector3(...WRONG)), uGood: f(new THREE.Vector3(...PALE)) };
      const g = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...over, depthTest: false, vertexShader: LINE_V, fragmentShader: LINE_F, uniforms: this.LU })); m.frustumCulled = false; this.lines.add(m);
    }
    if (this.mask.width !== cells) this.mask.setSize(cells, cells);
    if (!this.shapes.children.length) for (const [bones, ink] of [[figure.bones.map, [1, 0, 0, 0]], [figure.ghost.map, [0, 1, 0, 0]]] as const) {
      const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: MASK_V, fragmentShader: MASK_F, uniforms: { uView: U.uView, tBones: f(bones), uInk: f(new THREE.Vector4(...ink)) }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }); this.made.push(m);
      for (const c of figure.shade.children) { const s = new THREE.Mesh((c as THREE.Mesh).geometry, m); s.frustumCulled = false; this.shapes.add(s); }
    }
    this.LU.uCells.value = cells; (this.LU.uGood.value as THREE.Vector3).set(...this.line); this.LU.uWrong.value = this.on.not; this.LU.uRight.value = this.on.not;
    r.setRenderTarget(this.mask); r.clear(); r.render(this.shapes, this.plain); r.setRenderTarget(null); r.render(this.lines, this.plain);
  }

  /** The same squares on a plain canvas, for a device with no 3D. The outlines are found from the grains. */
  flat(to: CanvasRenderingContext2D) {
    const o = this.look; if (!o) return; const { side } = o, { unit } = this;
    if (this.on.not > 0.02) {
      const cells = Math.ceil(side / unit), paint = (bones: ArrayLike<number>, wrong: boolean) => { const m = this.shape(o, bones, cells); to.fillStyle = css(wrong ? WRONG : this.line); to.globalAlpha = this.on.not * (wrong ? 1 : 0.85); for (let y = 1; y < cells - 1; y++) for (let x = 1; x < cells - 1; x++) { const i = y * cells + x; if (m[i] || !(m[i - 1] || m[i + 1] || m[i - cells] || m[i + cells] || (wrong && (m[i - 2] || m[i + 2]))) || (wrong && (x + y * 2) % 7 > 3)) continue; const s = wrong ? unit : Math.max(1, unit - 1); to.fillRect(x * unit, y * unit, s, s); } };
      paint(o.figure.ghost.data, false); paint(o.figure.bones.data, true);
    }
    for (let i = 0; i < this.n; i++) { const s = this.size[i], x = Math.round((this.at[i * 3] * 0.5 + 0.5) * side - s / 2), y = Math.round((0.5 - this.at[i * 3 + 1] * 0.5) * side - s / 2); to.globalAlpha = this.ink[i * 4 + 3]; to.fillStyle = css([this.ink[i * 4], this.ink[i * 4 + 1], this.ink[i * 4 + 2]]); to.fillRect(x, y, s, s); }
    to.globalAlpha = 1;
  }
  /** Which cells of the picture the body covers. Every grain covers its own cell and the ones beside it. */
  private shape({ figure, U }: Look, B: ArrayLike<number>, cells: number): Uint8Array {
    const { position, joints, weights } = figure.grains.geometry.attributes, P = position.array, J = joints.array, W = weights.array, V = (U.uView.value as THREE.Matrix4).elements, out = new Uint8Array(cells * cells);
    for (let i = 0; i < position.count; i += 2) {
      let x = 0, y = 0, z = 0; for (let k = 0; k < 4; k++) { const w = W[i * 4 + k] / 255, m = J[i * 4 + k] * ROW, a = P[i * 3], b = P[i * 3 + 1], c = P[i * 3 + 2]; if (!w) continue; x += w * (B[m] * a + B[m + 1] * b + B[m + 2] * c + B[m + 3]); y += w * (B[m + 4] * a + B[m + 5] * b + B[m + 6] * c + B[m + 7]); z += w * (B[m + 8] * a + B[m + 9] * b + B[m + 10] * c + B[m + 11]); }
      const w = V[3] * x + V[7] * y + V[11] * z + V[15], X = Math.floor(((V[0] * x + V[4] * y + V[8] * z + V[12]) / w * 0.5 + 0.5) * cells), Y = Math.floor((0.5 - (V[1] * x + V[5] * y + V[9] * z + V[13]) / w * 0.5) * cells);
      if (X < 1 || Y < 1 || X > cells - 2 || Y > cells - 2) continue; const at = Y * cells + X; out[at] = out[at + 1] = out[at + cells] = 1;
    }
    return out;
  }
  close() { for (const m of this.made) m.dispose(); for (const s of [this.scene, this.lines]) s.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); this.mask?.dispose(); this.told.clear(); }
}
const css = (c: RGB) => `rgb(${c.map((v) => Math.round(v * 255)).join(" ")})`;
