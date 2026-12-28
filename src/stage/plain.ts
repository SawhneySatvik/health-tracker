// The plain figure: a person made of loose squares, with no face and no clothes. It stands beside the coach and shows what a camera saw, or what a common mistake looks like.
// It needs only seventeen points of a body and how sure we are of each. A part that isn't sure fades, and is never guessed.
import * as THREE from "three";
import { turned, type Skeleton } from "@taal/body";
import { OVER, shader, type Uniforms } from "./figure";

export const JOINTS = ["head", "neck", "shoulder_l", "shoulder_r", "elbow_l", "elbow_r", "wrist_l", "wrist_r", "hip_l", "hip_r", "knee_l", "knee_r", "ankle_l", "ankle_r", "toe_l", "toe_r", "heel_l", "heel_r"] as const;
export type Joint = (typeof JOINTS)[number];
/** Where a joint is, in metres, and how sure that is, 0 to 1. */
export type Spot = readonly [x: number, y: number, z: number, sure: number];
export type Points = Readonly<Record<Joint, Spot>>;
const PARTS = ["head", "neck", "back", "shoulders", "elbows", "wrists", "hips", "knees", "feet", "thighs", "calves"] as const;

/** The same points of a body whose every bone is known. */
export function pointsOf(b: Skeleton): Points {
  const at = (n: string): Spot => [...b[n].at, 1] as unknown as Spot, past = (a: string, c: string, k: number): Spot => { const p = b[a].at, q = b[c].at; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k, 1]; };
  const side = (s: "l" | "r") => ({ [`shoulder_${s}`]: at(`upperarm_${s}`), [`elbow_${s}`]: at(`lowerarm_${s}`), [`wrist_${s}`]: at(`hand_${s}`), [`hip_${s}`]: at(`thigh_${s}`), [`knee_${s}`]: at(`calf_${s}`), [`ankle_${s}`]: at(`foot_${s}`), [`toe_${s}`]: past(`foot_${s}`, `ball_${s}`, 1.35), [`heel_${s}`]: past(`foot_${s}`, `ball_${s}`, -0.35) });
  // the middle of the head lies above the top of the neck and a little ahead of it, wherever the head is turned
  const h = b.head, m = turned(h.turn, [0, 0.085, 0.022]), head: Spot = [h.at[0] + m[0], h.at[1] + m[1], h.at[2] + m[2], 1];
  return { head, neck: at("neck_01"), ...side("l"), ...side("r") } as Points;
}

interface Limb { a: Joint; b: Joint; from: number; to: number; part: (typeof PARTS)[number]; ends?: readonly [(typeof PARTS)[number] | null, (typeof PARTS)[number] | null] }
const both = (make: (s: "l" | "r") => Limb[]) => (["l", "r"] as const).flatMap(make);
const LIMBS: Limb[] = both((s) => [
  { a: `shoulder_${s}`, b: `elbow_${s}`, from: 0.052, to: 0.038, part: "shoulders", ends: ["shoulders", "elbows"] }, { a: `elbow_${s}`, b: `wrist_${s}`, from: 0.038, to: 0.026, part: "elbows", ends: ["elbows", "wrists"] },
  { a: `hip_${s}`, b: `knee_${s}`, from: 0.085, to: 0.056, part: "thighs", ends: ["hips", "knees"] }, { a: `knee_${s}`, b: `ankle_${s}`, from: 0.055, to: 0.034, part: "calves", ends: ["knees", "feet"] }, { a: `heel_${s}`, b: `toe_${s}`, from: 0.036, to: 0.03, part: "feet" },
]);

const V = /* glsl */ `precision highp float; precision highp int;
  uniform mat4 uView; uniform vec4 uJ[18]; uniform float uLit[11], uSide, uTime, uDay, uFloor, uFade; uniform vec3 uCam, uHot;
  /* position: two joints, and how far along. */ in vec4 where; /* angle, wide at one end, wide at the other, chance */ in vec4 part; /* three parts it belongs to, and 0 a limb, 1 the trunk, 2 the head */ out vec4 vC; out float vHollow;
  void hide(){ gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vC = vec4(0.); vHollow = 0.; }
  void main(){
    int A = int(position.x + .5), B = int(position.y + .5); float t = position.z, sure; vec3 p, n; vec2 r = vec2(cos(where.x), sin(where.x));
    if (part.w > 1.5) { vec4 h = uJ[0], k = uJ[1]; vec3 up = normalize(h.xyz - k.xyz + vec3(0., 1e-4, 0.)), x = normalize(uJ[2].xyz - uJ[3].xyz + vec3(1e-4, 0., 0.)), z = normalize(cross(x, up)); float s = sqrt(max(0., 1. - t * t)); n = normalize(x * r.x * s + z * r.y * s + up * t); p = h.xyz + x * r.x * s * .076 + z * r.y * s * .092 + up * t * .112; sure = h.w; }
    else if (part.w > .5) {
      // the trunk: an oval that goes from the shoulders to the hips
      vec4 sl = uJ[2], sr = uJ[3], hl = uJ[8], hr = uJ[9]; vec3 top = (sl.xyz + sr.xyz) * .5, low = (hl.xyz + hr.xyz) * .5, down = normalize(low - top), across = mix(sl.xyz - sr.xyz, hl.xyz - hr.xyz, t); float w = length(across); across /= max(w, 1e-4); vec3 ahead = normalize(cross(across, down));
      float waist = 1. - .16 * sin(clamp(t * 1.15, 0., 1.) * 3.14159), wide = mix(w * .56, w * .5 + .085, smoothstep(.35, 1., t)) * waist * mix(.34, 1., smoothstep(-.17, .09, t)), deep = mix(.105, .115, t) * mix(.5, 1., smoothstep(-.17, .04, t));
      n = normalize(across * r.x / wide + ahead * r.y / deep); p = mix(top, low, t) + across * r.x * wide + ahead * r.y * deep; sure = min(min(sl.w, sr.w), min(hl.w, hr.w)); }
    else { vec4 a = uJ[A], b = uJ[B]; vec3 way = normalize(b.xyz - a.xyz + vec3(0., 1e-5, 0.)), u = normalize(cross(way, abs(way.z) < .9 ? vec3(0., 0., 1.) : vec3(1., 0., 0.))), v = cross(way, u); float swell = 1. + .16 * sin(clamp(t, 0., 1.) * 3.14159) , w = mix(where.y, where.z, t) * swell; n = u * r.x + v * r.y; p = mix(a.xyz, b.xyz, t) + n * w; sure = mix(a.w, b.w, clamp(t, 0., 1.)); }
    vec3 to = uCam - p; float z = length(to), face = dot(n, to / z); sure = smoothstep(.35, .75, sure); if (face < -.05 || sure * uFade < .02 || where.w > .25 + sure) { hide(); return; }
    float lit = max(uLit[int(part.x + .5)], max(part.y < -.5 ? 0. : uLit[int(part.y + .5)] * smoothstep(.45, .05, t), part.z < -.5 ? 0. : uLit[int(part.z + .5)] * smoothstep(.55, .95, t)));
    float dark = uDay * (1. - uFloor); /* only the bright sky over the lake asks for a dark one */ vec3 base = mix(vec3(.80, .83, .82) * (1. + .16 * uDay), vec3(.20, .23, .25), dark) * (.62 + .38 * face) * (.90 + .20 * where.w), warm = mix(uHot * vec3(1., .82, .72), vec3(.80, .26, .12), dark);
    // a part that is spoken about beats: larger, brighter squares, so it can be seen without its colour
    float beat = lit * (.72 + .28 * sin(uTime * 4. + p.y * 9.)); vec3 c = mix(base, warm, clamp(lit * 1.1, 0., 1.)); float a = mix(.92, 1., lit) * sure * uFade * smoothstep(-.05, .18, face);
    gl_Position = uView * vec4(p, 1.); gl_PointSize = max(2., uSide * (.0056 + .0026 * beat) * (5.3 / z)); vC = vec4(c * a, a); vHollow = 0.; }`;
const F = /* glsl */ `precision highp float; in vec4 vC; layout(location = 0) out vec4 o; void main(){ if (vC.a < .01) discard; o = vC; }`;

export class Plain {
  readonly dots: THREE.Points; private readonly at = Array.from({ length: JOINTS.length }, () => new THREE.Vector4(0, 0, 0, 0)); private readonly lit = new Float32Array(PARTS.length); private readonly fade = { value: 0 }; private readonly side = { value: 1200 };
  constructor(U: Uniforms) {
    const place: number[] = [], where: number[] = [], part: number[] = []; let s = 5; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const id = (p: string | null) => (p === null ? -1 : PARTS.indexOf(p as (typeof PARTS)[number])), put = (a: number, b: number, t: number, kind: number, w: number[], p: number[]) => { place.push(a, b, t); where.push(...w, R()); part.push(...p, kind); };
    // even rows and columns: one can see that it is made of squares
    for (const l of LIMBS) { const long = l.part === "feet" ? 12 : 21, round = Math.round(((l.from + l.to) / 2) * 6.28 / 0.0185); for (let i = 0; i <= long; i++) for (let k = 0; k < round; k++) put(JOINTS.indexOf(l.a), JOINTS.indexOf(l.b), i / long, 0, [((k + (i % 2) * 0.5) / round) * Math.PI * 2, l.from, l.to], [id(l.part === "thighs" || l.part === "calves" || l.part === "feet" ? l.part : null), id(l.ends?.[0] ?? null), id(l.ends?.[1] ?? null)].map((v, i) => (i === 0 && v < 0 ? id("thighs") : v))); }
    for (let i = 0; i <= 30; i++) for (let k = 0; k < 42; k++) put(0, 0, -0.17 + (i / 30) * 1.23, 1, [((k + (i % 2) * 0.5) / 42) * Math.PI * 2, 0, 0], [id("back"), id("shoulders"), id("hips")]);
    for (let i = 0; i < 13; i++) { const c = -0.96 + (i / 12) * 1.92, many = Math.max(4, Math.round(30 * Math.sqrt(1 - c * c))); for (let k = 0; k < many; k++) put(0, 0, c, 2, [((k + (i % 2) * 0.5) / many) * Math.PI * 2, 0, 0], [id("head"), -1, -1]); }
    for (let i = 0; i < 12; i++) for (let k = 0; k < 20; k++) put(1, 0, -0.32 + i / 12, 0, [((k + (i % 2) * 0.5) / 20) * Math.PI * 2, 0.062, 0.05], [id("neck"), -1, -1]);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(place), 3)); g.setAttribute("where", new THREE.BufferAttribute(new Float32Array(where), 4)); g.setAttribute("part", new THREE.BufferAttribute(new Float32Array(part), 4));
    this.dots = new THREE.Points(g, shader(V, F, { uView: U.uView, uCam: U.uCam, uHot: U.uHot, uTime: U.uTime, uDay: U.uDay, uFloor: U.uFloor, uJ: { value: this.at }, uLit: { value: this.lit }, uFade: this.fade, uSide: this.side }, { ...OVER, depthWrite: true })); this.dots.frustumCulled = false; this.dots.renderOrder = 3;
  }
  /** How much of it is there, 0 to 1. */
  get shown() { return this.fade.value; } set shown(v: number) { this.fade.value = v; this.dots.visible = v > 0.01; }
  /** Puts every joint in its place: turned by `yaw`, then moved to where the figure stands. */
  set(points: Points, yaw: number, by: readonly [number, number, number], side: number, seen = 1) {
    const c = Math.cos(yaw), s = Math.sin(yaw); this.side.value = side / Math.max(0.35, seen);
    JOINTS.forEach((j, i) => { const [x, y, z, sure] = points[j]; this.at[i].set(c * x + s * z + by[0], y + by[1], c * z - s * x + by[2], sure); });
  }
  /** Which parts are spoken about, 0 to 1 each. */
  light(parts: Readonly<Record<string, number>>) { PARTS.forEach((p, i) => { this.lit[i] = parts[p] ?? 0; }); }
  /** For a device without 3D: the same figure as lines of squares on the finished picture. */
  flat(to: CanvasRenderingContext2D, view: THREE.Matrix4, dark: boolean) {
    if (this.fade.value < 0.05) return;
    const { width } = to.canvas, m = view.elements, see = (v: THREE.Vector4) => { const w = m[3] * v.x + m[7] * v.y + m[11] * v.z + m[15]; return [((m[0] * v.x + m[4] * v.y + m[8] * v.z + m[12]) / w * 0.5 + 0.5) * width, (0.5 - ((m[1] * v.x + m[5] * v.y + m[9] * v.z + m[13]) / w) * 0.5) * width, v.w] as const; }, at = this.at.map(see), J = (j: Joint) => at[JOINTS.indexOf(j)];
    const mid = (a: Joint, b: Joint) => { const p = J(a), q = J(b); return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, Math.min(p[2], q[2])] as const; }, pale = dark ? [46, 54, 58] : [208, 212, 208], hot = dark ? [200, 70, 34] : [240, 150, 90];
    const line = (a: readonly [number, number, number], b: readonly [number, number, number], size: number, lit: number) => { const sure = Math.min(a[2], b[2]); if (sure < 0.4) return; const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (size * 1.25))); to.fillStyle = `rgb(${(lit > 0.4 ? hot : pale).join(" ")})`; to.globalAlpha = this.fade.value * sure; for (let i = 0; i <= n; i++) to.fillRect(Math.round(a[0] + ((b[0] - a[0]) * i) / n - size / 2), Math.round(a[1] + ((b[1] - a[1]) * i) / n - size / 2), size, size); };
    const lit = (p: string) => this.lit[PARTS.indexOf(p as (typeof PARTS)[number])];
    line(mid("shoulder_l", "shoulder_r"), mid("hip_l", "hip_r"), 7, lit("back")); line(J("shoulder_l"), J("shoulder_r"), 5, lit("shoulders")); line(J("hip_l"), J("hip_r"), 5, lit("hips")); line(J("neck"), J("head"), 8, lit("head"));
    for (const l of LIMBS) line(J(l.a), J(l.b), l.part === "thighs" ? 5 : 4, Math.max(lit(l.part), l.ends?.[1] ? lit(l.ends[1]) : 0)); to.globalAlpha = 1;
  }
  close() { this.dots.geometry.dispose(); (this.dots.material as THREE.Material).dispose(); }
}
