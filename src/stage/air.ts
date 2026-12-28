// The light and the air of the places the live body stands in. The films were drawn from one fixed spot, so for each point of them we know where in the room or on the water it lies.
// The sun comes through the window that is really there, a ring starts where a foot really touches the water, and polished boards show what stands on them.
import * as THREE from "three";
import { OVER, shader, type Uniforms } from "./figure";
import { EYE, GYM } from "./looks";
import { BOARDS, HEAD } from "./shaders";

type V3 = [number, number, number];
const dot = (a: readonly number[], b: readonly number[]) => a.reduce((s, v, i) => s + v * b[i], 0);
const n = (v: number) => (Number.isInteger(v) ? `${v}.` : String(Math.round(v * 1e5) / 1e5)), v3 = (v: readonly number[]) => `vec3(${v.map(n).join(", ")})`;

/** Where the films were taken from: the same spot as the stage's own camera. */
export const FROM = (() => {
  const { yaw, pitch, far, mid } = EYE, back: V3 = [Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)], ahead = back.map((v) => -v) as V3, long = Math.hypot(ahead[0], ahead[2]);
  const right: V3 = [-ahead[2] / long, 0, ahead[0] / long], up: V3 = [right[1] * ahead[2] - right[2] * ahead[1], right[2] * ahead[0] - right[0] * ahead[2], right[0] * ahead[1] - right[1] * ahead[0]];
  return { at: [back[0] * far, back[1] * far + mid, back[2] * far] as V3, ahead, right, up, half: Math.tan((EYE.wide * Math.PI) / 360) };
})();
/** Where something in the room is in the picture: from the left, and from the bottom, from 0 to 1. */
export function inPicture(p: readonly number[]): [number, number] {
  const q = p.map((v, i) => v - FROM.at[i]), z = dot(q, FROM.ahead) * FROM.half; return [(dot(q, FROM.right) / z + 1) / 2, (dot(q, FROM.up) / z + 1) / 2];
}
/** Where on the floor or on the water a point of the picture lies. Null above the horizon. */
export function onGround(u: number, v: number, high = 0): V3 | null {
  const x = (u * 2 - 1) * FROM.half, y = (v * 2 - 1) * FROM.half, d = FROM.ahead.map((a, i) => a + FROM.right[i] * x + FROM.up[i] * y); if (d[1] > -1e-3) return null;
  const t = (high - FROM.at[1]) / d[1]; return FROM.at.map((a, i) => a + d[i] * t) as V3;
}
/** How much sun falls through the windows onto a spot, from 0 to 1. The same sum as in the shader, for the version without 3D and for the tests. */
export function sunAt(p: readonly number[], sun: readonly number[]): number {
  const { along, out, far, window: w } = GYM, t = (far - dot(p, out)) / dot(sun, out); if (!(t > 0)) return 0;
  const q = p.map((v, i) => v + sun[i] * t), s = (((dot(q, along) - w.from) % w.next) + w.next) % w.next, h = q[1]; return s > 0 && s < w.wide && h > w.low && h < w.high ? 1 : 0;
}

export const RINGS = 10;
/** What every shader here knows about the place. */
const PLACE = /* glsl */ `
  uniform float uAirT, uDay, uFloor, uSunny; uniform vec3 uSun; uniform vec4 uRing[${RINGS}];
  /** The light that is worked with: by day or not, on boards or on water, how strong the sun is and where it stands. */
  float Day, Boards, Sunny; vec3 Sun;
  const vec3 AT = ${v3(FROM.at)}, AHEAD = ${v3(FROM.ahead)}, RIGHT = ${v3(FROM.right)}, UP = ${v3(FROM.up)}, ALONG = ${v3(GYM.along)}, OUT_ = ${v3(GYM.out)}, LAMP = ${v3(GYM.lamp)}; const float HALF = ${n(FROM.half)}, WALL = ${n(GYM.far)};
  float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float mild(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
  float cloud(vec2 p){ return mild(p) * .5 + mild(p * 2.1 + 7.3) * .28 + mild(p * 4.3 + 1.9) * .16; }
  /** Light through the window panes at a place on the wall: how far along it, and how high. The further the light has come, the softer its edges. */
  float panes(float s, float h, float e){ s = mod(s - (${n(GYM.window.from)}), ${n(GYM.window.next)}); if (s > ${n(GYM.window.wide)} + e) s -= ${n(GYM.window.next)};
    float in_ = smoothstep(-e, e, s) * smoothstep(-e, e, ${n(GYM.window.wide)} - s) * smoothstep(-e, e, h - ${n(GYM.window.low)}) * smoothstep(-e, e, ${n(GYM.window.high)} - h), b = .022 / max(e, .022);
    float x = abs(fract((s - ${n(GYM.window.posts.first)}) / ${n(GYM.window.posts.next)} + .5) - .5) * ${n(GYM.window.posts.next)}, y = abs(fract((h - ${n(GYM.window.low + GYM.window.bars.first)}) / ${n(GYM.window.bars.next)} + .5) - .5) * ${n(GYM.window.bars.next)}; return in_ * (1. - b * (1. - smoothstep(.0, .022 + e, x))) * (1. - b * (1. - smoothstep(.0, .022 + e, y))); }
  float sunny(vec3 p){ float t = (WALL - dot(p, OUT_)) / dot(Sun, OUT_); vec3 q = p + Sun * t; return panes(dot(q, ALONG), q.y, .006 + t * .0055); }
  /** How bright the lamp is on something at this spot that faces this way. 1 is where the body stands. */
  float lamp(vec3 p, vec3 face){ vec3 v = LAMP - p; float d = length(v); return max(dot(v / d, face), 0.) * ${n((() => { const d = Math.hypot(...GYM.lamp); return (d * d * d) / GYM.lamp[1]; })())} / (d * d); }
${BOARDS}
  /** The slope of the water: every ring that still runs, and a breath of wind. */
  vec2 slope(vec2 p){ vec2 o = vec2(0.); for (int i = 0; i < ${RINGS}; i++) { vec4 r = uRing[i]; if (r.w <= 0.) continue; vec2 d = p - r.xy; float l = max(length(d), 1e-3), w = .055 + .05 * r.z, x = (l - r.z * .52) / w; o += d / l * sin(x * 2.6) * exp(-x * x * .55) * r.w * exp(-r.z * .85); } return o; }`;

/** The film of a place, with its own light and air. */
export const AIR_BACK_F = (fine: boolean) => HEAD + PLACE + /* glsl */ `
  in vec2 vS; uniform sampler2D tA, tB; uniform float uMix, uAbove; uniform vec3 uOld, uNew, uOldSun, uNewSun; uniform vec3 uFar, uEyeAt; uniform mat3 uEye; layout(location = 0) out vec4 o;
  vec2 fold(vec2 s){ return 1. - abs(1. - abs(s)); } /* past the film's edge the place goes on, mirrored */
  bool Before; /* while one picture turns into another, each is lit by its own light, so that no light falls on the wrong place */
  vec3 film(vec2 s){ vec2 m = fold(s); return Before ? texture(tA, m).rgb : texture(tB, m).rgb; }
  vec3 way(vec2 s){ vec2 q = (s * 2. - 1.) * HALF; return normalize(AHEAD + RIGHT * q.x + UP * q.y); }
  vec2 see(vec3 p){ vec3 q = p - AT; return vec2(dot(q, RIGHT), dot(q, UP)) / (dot(q, AHEAD) * HALF) * .5 + .5; }
  float dither(){ return fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))); }
  /** What is further away than the body is a little out of focus. */
  vec3 soft_(vec2 s, float r){ vec3 c = film(s) * .2; ${fine ? "for (int i = 0; i < 8; i++) { float a = float(i) * 2.399963, l = sqrt((float(i) + .6) / 8.); c += film(s + vec2(cos(a), sin(a)) * l * r) * .1; }" : "for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708 + .6; c += film(s + vec2(cos(a), sin(a)) * .7 * r) * .2; }"} return c; }

  vec3 gym(vec3 raw){
    vec2 s = fold(vS); vec3 d = way(s); float fall = d.y < -1e-4 ? -AT.y / d.y : 1e4, wall = (WALL - dot(AT, OUT_)) / dot(d, OUT_), t = min(fall, wall), j = dither(); vec3 p = AT + d * t, c;
    // the pool of light belongs to the spot where the body stands, also where the picture is mirrored
    vec3 real = way(vS); real = AT + real * min(real.y < -1e-4 ? -AT.y / real.y : 1e4, 30.);
    if (fall < wall) {
      float wood = boards(p.xz), sun = sunny(p), lit = lamp(real, vec3(0., 1., 0.));
      // along each board the grains run together into the grain of wood
      vec3 b = vec3(0.); ${fine ? "for (int i = 0; i < 9; i++) b += film(see(p + OUT_ * (float(i) - 4. + j - .5) * .055)) / 9.;" : "for (int i = 0; i < 5; i++) b += film(see(p + OUT_ * (float(i) - 2. + j - .5) * .09)) / 5.;"}
      b = mix(b, raw, .16); b = mix(vec3(dot(b, vec3(.3, .59, .11))), b, 1.12) * vec3(1.05, .97, .88);
      c = mix(mix(raw, soft_(s, .0016), .7), b, wood);
      // the window again, in the varnish: longer and paler the further it lies from the wall
      float board = floor((dot(p, ALONG) + 2.) / .13), away = dot(p, OUT_) - WALL; vec3 face = normalize(vec3(0., 1., 0.) + ALONG * (hash(vec2(board, 3.)) - .5) * .010), r = reflect(d, face), again = vec3(0.);
      ${fine ? "const int N = 6;" : "const int N = 3;"} for (int i = 0; i < N; i++) { float k = (float(i) + j) / float(N) - .5; vec3 q = normalize(r + vec3(0., k * .10, 0.) + ALONG * (fract(k * 7.3 + j) - .5) * .02); q = p + q * (WALL - dot(p, OUT_)) / dot(q, OUT_); again += film(see(q)) / float(N); }
      float glancing = .09 + .95 * pow(1. - max(-d.y, 0.), 4.5), pale = dot(again, vec3(.33)); c += again * mix(.35, 1., smoothstep(.35, .8, pale)) * glancing * mix(.06, mix(.30, .74, Day), wood);
      // and the lamp
      vec3 up_ = normalize(LAMP - p); c += vec3(1., .70, .40) * (1. - Day) * wood * (.55 * pow(max(dot(r, up_), 0.), 46.) + .10 * pow(max(dot(r, up_), 0.), 7.));
      vec3 day = c * mix(vec3(.84, .87, .93), vec3(1.52, 1.40, 1.18), sun * min(Sunny * 1.2, 1.)), night = c * (vec3(.24, .27, .36) + vec3(.92, .83, .72) * min(pow(lit, 1.35), 1.3));
      c = mix(night, day, Day); c *= mix(.72, 1., smoothstep(0., .9, away)); // the corner at the foot of the wall
    } else {
      c = mix(raw, soft_(s, .0034), .88); float at = dot(p, ALONG), lit = lamp(p, OUT_);
      if (Day < .99) {
        // behind the glass: dusk, and the lamps of a town that is out of focus
        float grey = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)), l = dot(raw, vec3(.33)), glass = smoothstep(.15, .20, l) * smoothstep(.16, .08, grey) * step(${n(GYM.window.low)}, p.y); vec3 sky = mix(vec3(.30, .20, .17), vec3(.075, .095, .165), smoothstep(1.2, 3.3, p.y));
        float block = floor(at / .31), roof = 1.52 + .62 * hash(vec2(block, 3.)) * hash(vec2(block, 8.)), town = smoothstep(roof + .012, roof - .012, p.y); vec2 cell = floor(vec2(at / .062, p.y / .078)), in_ = abs(fract(vec2(at / .062, p.y / .078)) - .5); float lit_ = step(.80, hash(cell + 31.)) * smoothstep(.36, .20, max(in_.x, in_.y)) * (.75 + .25 * sin(uAirT * .4 + hash(cell) * 40.));
        sky = mix(sky, vec3(.070, .068, .092), town * .85) + town * lit_ * mix(vec3(.62, .40, .19), vec3(.42, .40, .36), step(.75, hash(cell + 77.)));
        vec3 dull = mix(vec3(dot(c, vec3(.3, .59, .11))), c, .80); c = mix(dull * (vec3(.27, .29, .38) + vec3(.96, .84, .70) * min(lit * 1.1, .85)), mix(c * .4, sky, .90), glass) * (1. - Day) + c * Day * vec3(.93, .95, .99);
      } else c *= vec3(.93, .95, .99);
    }
    // the air: the far end is paler, and the sun can be seen in it on its way down
    c = mix(c, mix(vec3(.15, .115, .10), vec3(.80, .83, .87), Day), (1. - exp(-max(t - 5., 0.) * mix(.020, .030, Day))));
    ${fine ? "float ray = 0.; for (int i = 0; i < 12; i++) ray += sunny(AT + d * (2.2 + (t - 2.2) * (float(i) + j) / 12.)); c += vec3(1., .93, .80) * ray / 12. * .16 * Day * Sunny;" : ""}
    vec3 to = LAMP - AT; float near = length(to - d * dot(to, d)); c += vec3(1., .72, .42) * (1. - Day) * (.045 / (near * near + .16) + .05 * exp(-near * 1.1));
    return c;
  }

  vec3 lake(vec3 raw){
    vec3 d = way(vS); float fall = d.y < -1e-4 ? (-.025 - AT.y) / d.y : 1e4; vec3 c = raw, p = AT + d * fall; float t = uAirT;
    if (fall < 40.) {
      vec2 w = slope(p.xz), wind = (vec2(mild(p.xz * 5. + t * .5), mild(p.xz * 5. + 9. - t * .4)) - .5) * .10 * smoothstep(9., 3., fall); w += wind;
      if (dot(w, w) > 1e-5) { vec2 s = see(p + vec3(w.x, 0., w.y) * .16 * (1. + fall * .12)); s.y = min(s.y, .545); c = film(s); }
      // the light on the side of a ring that looks at the moon, or the sun, in grains as everything here
      vec3 face = normalize(vec3(-w.x * .34, 1., -w.y * .34)), r = reflect(d, face); vec2 cell = floor(p.xz / vec2(.017) ); float g = hash(cell), tall = dot(w - wind, normalize(Sun.xz)); vec2 q = fract(p.xz / .017) - .5 - (vec2(hash(cell + 17.), hash(cell + 41.)) - .5) * .56;
      float wide = mix(.17, .34, hash(cell + 5.)), dot_ = smoothstep(wide + .05, wide - .05, max(abs(q.x), abs(q.y))) * step(.38, g), on = clamp(tall * 1.7, -1., 1.); c += mix(vec3(.62, .72, .80), vec3(.95, .90, .82) * .55, Day) * max(on, 0.) * dot_ * (.55 + .75 * g); c *= 1. - .34 * max(-on, 0.);
      c += mix(vec3(.75, .82, .88), vec3(.55, .48, .36), Day) * pow(max(dot(r, Sun), 0.), 90.) * .55 * dot_ * step(.55, hash(cell + floor(t * 1.5 + g * 9.))) * smoothstep(.06, .16, length(w));
    }
    // mist lies low over the far water and wanders
    float band = d.y < 0. ? smoothstep(-.17, -.045, d.y) : exp(-d.y * 15.), x = (vS.x - .5) * 3.8, drift = cloud(vec2(x + t * .045, d.y * 26. - t * .012)); float fog = band * smoothstep(.20, .80, drift) * mix(.52, .60, Day);
    c = mix(c, mix(vec3(.225, .285, .325), vec3(.955, .930, .905), Day), fog);
    // the glow around the moon, or the sun, breathes
    vec2 m = vS - vec2(.664, .879); float l = length(m); c += mix(vec3(.10, .12, .13), vec3(.045, .032, .012), Day) * smoothstep(.07, .12, l) * exp(-l * 4.2) * (.85 + .15 * sin(t * .35)); return c;
  }

  /** Looked at from above there is no film. The boards are still known, and they run on the same way to the end. */
  vec3 floor_(vec3 plain){
    vec2 q = (vS * 2. - 1.) * HALF; vec3 d = normalize(uEye * vec3(q, 1.)); if (d.y > -.02) return plain; vec3 p = uEyeAt - d * uEyeAt.y / d.y; float wood = boards(p.xz), out_ = dot(p, OUT_), j = dither(), sun = sunny(p), lit = lamp(p, vec3(0., 1., 0.)); vec3 b = vec3(0.);
    for (int i = 0; i < 5; i++) { float l = clamp(out_ * .35 + (float(i) - 2. + j - .5) * .09, -1.05, .45); b += film(see(ALONG * dot(p, ALONG) + OUT_ * l)) / 5.; }
    // beside the boards there is stone, as in the film: plain slabs, with a fine joint between them
    vec2 slab = vec2(dot(p, ALONG), out_) / .62, joint = abs(fract(slab) - .5); float line_ = smoothstep(.488, .496, max(joint.x, joint.y)); vec3 stone = mix(vec3(.30, .29, .31), vec3(.40, .41, .43), Day) * (.88 + .16 * hash(floor(slab) + 3.) + .10 * (cloud(p.xz * 9.) - .4)) * (1. - .35 * line_);
    b = mix(stone, b * vec3(1.05, .97, .88), wood) * (.94 + .12 * cloud(p.xz * 3.));
    return b * mix(vec3(.24, .27, .36) + vec3(.92, .83, .72) * min(pow(lit, 1.35), 1.3), mix(vec3(.80, .83, .90), vec3(1.42, 1.32, 1.12), sun * min(Sunny * 1.2, 1.)), Day) * smoothstep(5.4, 1.2, length(p.xz)); }

  vec3 place(vec3 light, vec3 sun, bool before){
    Before = before; Day = light.x; Boards = light.y; Sunny = light.z; Sun = sun; vec3 raw = film(vS), c = Boards > .5 ? gym(raw) : lake(raw); if (uAbove < .01) return c;
    vec3 plain = uFar * mix(1.25, .55, smoothstep(.0, .7, length(vS - vec2(.5, .55)))); if (Boards > .5) plain = floor_(plain); return mix(c, plain, uAbove);
  }
  void main(){ vec3 c = uMix > 0. ? place(uNew, uNewSun, false) : vec3(0.); if (uMix < 1.) c = mix(place(uOld, uOldSun, true), c, uMix); o = vec4(c + (dither() - .5) / 255., 1.); }`;

/** What floats: dust that only shows in the sun, seeds over the water, and at night a few fireflies near the reeds. */
export const MOTE_V = HEAD + PLACE + /* glsl */ `
  uniform mat4 uView; uniform float uPx; in vec4 seed; out vec4 vC;
  void main(){ Day = uDay; Boards = uFloor; Sunny = uSunny; Sun = uSun;
    float t = uAirT, near = step(.5, uFloor); vec3 h = seed.xyz, box = mix(vec3(5.4, 1.7, 5.), vec3(3.8, 2.6, 4.4), near), p = (h - .5) * box; p.y = h.y * box.y;
    p += vec3(sin(t * (.11 + .1 * h.z) + h.x * 40.), sin(t * (.17 + .1 * h.x) + h.y * 40.) * .8, cos(t * (.13 + .1 * h.y) + h.z * 40.)) * vec3(.34, .16, .34);
    p -= vec3(AHEAD.x, 0., AHEAD.z) * (near > .5 ? -.4 : -1.3) * (h.x - .2); gl_Position = uView * vec4(p, 1.); float z = length(AT - p), night = 1. - uDay; vec3 c; float a, big;
    if (near > .5) { float sun = sunny(p); c = mix(vec3(1., .78, .52), vec3(1., .96, .88), uDay); a = mix(min(lamp(p, vec3(0., 1., 0.)) * .5, .5) * step(h.x, .45), sun * uSunny, uDay) * (.35 + .65 * seed.w); big = .006 + .006 * seed.w; }
    else { float on = step(seed.w, .16), blink = smoothstep(.15, .9, sin(t * (.5 + h.x * .7) + h.y * 60.)); c = mix(mix(vec3(.62, .74, .80), vec3(1., .76, .30), on), vec3(1., .985, .95), uDay); a = mix(mix(.16, .95 * blink, on), .55 * step(seed.w, .5), uDay); big = mix(.006, .015, on * night); }
    a *= smoothstep(1.4, 2.4, z) * smoothstep(.02, .10, p.y); float px = big * uPx / z, m = max(px, 1.6); a *= min(1., px * px * 2. / (m * m)); vC = vec4(c, a); gl_PointSize = min(m * 2.6, 34.); if (a < .01) gl_Position = vec4(2., 2., 2., 1.);
  }`;
/** A square, as every point of light on these pages, with a little glow around it. */
export const MOTE_F = HEAD + /* glsl */ `in vec4 vC; layout(location = 0) out vec4 o; void main(){ vec2 q = abs(gl_PointCoord - .5) * 2.; float core = 1. - step(.40, max(q.x, q.y)), glow = exp(-dot(q, q) * 4.5) * .32 * smoothstep(1., .6, max(q.x, q.y)); float a = max(core, glow) * vC.a; if (a < .004) discard; o = vec4(vC.rgb * a, a * .45); }`;

/** One place at one time of day. */
export interface Lit { floor: boolean; day: boolean; sunny: number; sun: readonly [number, number, number] }
const lit = () => ({ light: new THREE.Vector3(), sun: new THREE.Vector3(0, 1, 0) });
/** The air of the place: rings on the water, and what floats. */
export class Air {
  private readonly eye = new THREE.Matrix3(); private readonly before = lit(); private readonly now = lit();
  readonly motes: THREE.Points; readonly uniforms: Uniforms; private readonly rings = Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, 9, 0)); private next = 0; private readonly was = Array.from({ length: 6 }, () => ({ x: 0, z: 0, on: 0, since: 0 })); private quiet = 0;
  /** `still` is for someone who asked their device for less movement: the light and the mist are there, and nothing drifts. */
  constructor(U: Uniforms, count: number, readonly still: { readonly matches: boolean } | null = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null) {
    this.uniforms = { uAirT: { value: 11 }, uDay: U.uDay, uFloor: U.uFloor, uSunny: U.uSunny, uSun: U.uSun, uRing: { value: this.rings }, uEyeAt: U.uCam, uEye: { value: this.eye }, uOld: { value: this.before.light }, uOldSun: { value: this.before.sun }, uNew: { value: this.now.light }, uNewSun: { value: this.now.sun } };
    const seed = new Float32Array(count * 4); for (let i = 0; i < seed.length; i++) { const v = Math.sin((i + 1) * 78.233) * 43758.5453; seed[i] = v - Math.floor(v); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
    this.motes = new THREE.Points(g, shader(MOTE_V, MOTE_F, { ...this.uniforms, uView: U.uView, uPx: U.uPx }, OVER)); this.motes.frustumCulled = false; this.motes.renderOrder = 9;
  }
  /** The light of the picture that is there, and of the one it turns into. */
  light(before: Lit, now: Lit) { for (const [to, l] of [[this.before, before], [this.now, now]] as const) { to.light.set(l.day ? 1 : 0, l.floor ? 1 : 0, l.sunny); to.sun.set(...l.sun).normalize(); } }
  private ring(x: number, z: number, strong: number) { this.rings[this.next].set(x, z, 0, strong); this.next = (this.next + 1) % RINGS; }
  /** `touches`: where feet, hands and the back are, as x, z, how wide, and how firmly they touch. */
  step(dt: number, touches: readonly THREE.Vector4[], water: boolean, camera?: THREE.Camera) {
    if (camera) { const e = camera.matrixWorld.elements; this.eye.set(e[0], e[4], -e[8], e[1], e[5], -e[9], e[2], e[6], -e[10]); }
    if (this.still?.matches) return;
    (this.uniforms.uAirT.value as number) += dt; for (const r of this.rings) r.z += dt; this.quiet += dt;
    if (!water) return;
    touches.forEach((t, i) => {
      const w = this.was[i], on = t.w > 0.55 ? 1 : t.w < 0.35 ? 0 : w.on, far = Math.hypot(t.x - w.x, t.y - w.z); w.since += dt;
      // a foot that comes down makes the big ring, one that leaves or slides a smaller one
      if (on !== w.on) { if (w.since > 0.25) { this.ring(t.x, t.y, on ? 0.95 : 0.5); w.since = 0; } w.on = on; w.x = t.x; w.z = t.y; } else if (on && far > 0.05 && w.since > 0.4) { this.ring(t.x, t.y, 0.4); w.since = 0; w.x = t.x; w.z = t.y; }
    });
    // someone who stands still isn't quite still
    if (this.quiet > 2.7) { const standing = touches.filter((t) => t.w > 0.55); if (standing.length) { const t = standing[Math.floor(this.quiet * 1000) % standing.length]; this.ring(t.x, t.y, 0.3); } this.quiet = 0; }
  }
  close() { this.motes.geometry.dispose(); (this.motes.material as THREE.Material).dispose(); }
}

/** The same light for a device without 3D, laid over the picture once. `at` says where a point of the place lies on the canvas. */
export function flatAir(to: CanvasRenderingContext2D, side: number, at: (u: number, v: number) => readonly [number, number], place: { floor: boolean; day: boolean; sun: readonly number[] }) {
  const { along, out, far, window: w, boards } = GYM, on = (p: readonly number[]) => { const [u, v] = inPicture(p); return at(u, 1 - v); }, shape = (ps: (readonly number[])[]) => { to.beginPath(); ps.forEach((p, i) => { const [x, y] = on(p); if (i) to.lineTo(x, y); else to.moveTo(x, y); }); to.closePath(); };
  const wall = (s: number, h: number) => along.map((a, i) => a * s + out[i] * far + (i === 1 ? h : 0)), ground = (s: number, o: number) => along.map((a, i) => a * s + out[i] * o), [mx, my] = on([0, 0, 0]), unit = Math.hypot(...[0, 1].map((i) => on([0, 1, 0])[i] - [mx, my][i]));
  to.save(); to.setTransform(1, 0, 0, 1, 0, 0); to.globalAlpha = 1;
  if (!place.floor) {
    const [, y] = at(0, 0.45), band = unit * 0.62, mist = to.createLinearGradient(0, y - band, 0, y + band), c = place.day ? "246 240 232" : "58 73 83"; mist.addColorStop(0, `rgb(${c} / 0)`); mist.addColorStop(0.5, `rgb(${c} / .42)`); mist.addColorStop(1, `rgb(${c} / 0)`); to.fillStyle = mist; to.fillRect(0, y - band, side, band * 2);
  } else if (place.day) {
    // the boards a little darker, and on them every pane of the window as a patch of sun
    const [b0, b1] = boards.side; to.fillStyle = "rgb(24 26 44 / .16)"; shape([ground(b0, boards.from), ground(b1, boards.from), ground(b1, boards.to), ground(b0, boards.to)]); to.fill();
    to.globalCompositeOperation = "soft-light"; to.fillStyle = "rgb(255 236 196 / .92)"; const falls = (s: number, h: number) => { const p = wall(s, h), t = h / place.sun[1]; return p.map((v, i) => v - place.sun[i] * t); }, gap = 0.02;
    const edges = (first: number, next: number, all: number) => [0, ...Array.from({ length: Math.ceil((all - first) / next) }, (_, i) => first + i * next), all], xs = edges(w.posts.first, w.posts.next, w.wide), ys = edges(w.bars.first, w.bars.next, w.high - w.low);
    for (let k = 0; k < 3; k++) for (let x = 1; x < xs.length; x++) for (let y = 1; y < ys.length; y++) { const from = w.from + k * w.next, s = from + xs[x - 1] + gap, h = w.low + ys[y - 1] + gap, s1 = from + xs[x] - gap, h1 = w.low + ys[y] - gap; shape([falls(s, h), falls(s1, h), falls(s1, h1), falls(s, h1)]); to.fill(); }
  } else {
    // dusk behind the glass, and light only where the body stands
    to.globalCompositeOperation = "multiply"; to.fillStyle = "rgb(96 104 158)"; for (let k = 0; k < 3; k++) { const s = w.from + k * w.next; shape([wall(s, w.low), wall(s + w.wide, w.low), wall(s + w.wide, w.high), wall(s, w.high)]); to.fill(); }
    const pool = to.createRadialGradient(mx, my, 0, mx, my, unit * 1.9); pool.addColorStop(0, "rgb(255 255 255)"); pool.addColorStop(0.45, "rgb(222 214 210)"); pool.addColorStop(1, "rgb(98 98 122)"); to.fillStyle = pool; to.fillRect(0, 0, side, side);
  }
  to.restore();
}
