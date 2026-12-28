// How the body is drawn: a dark solid shape, and over it a skin of grains, each with its own light.
import { GYM } from "./looks";

export const HEAD = /* glsl */ `precision highp float; precision highp int; precision highp sampler2D;`;

/** Every point follows up to four bones. Five numbers a bone: three rows of its matrix, its glow, and how far it moves with the breath. */
export const SKIN = /* glsl */ `
  uniform sampler2D tBones; uniform float uBreath, uScale;
  in vec4 joints, weights;
  void follow(vec3 p, vec3 n, out vec3 P, out vec3 N, out float glow){
    vec4 r0 = vec4(0.), r1 = r0, r2 = r0; float lift = 0.; glow = 0.;
    for (int k = 0; k < 4; k++) { float w = weights[k]; if (w <= 0.) continue; int b = int(joints[k] + .5);
      r0 += w * texelFetch(tBones, ivec2(0, b), 0); r1 += w * texelFetch(tBones, ivec2(1, b), 0); r2 += w * texelFetch(tBones, ivec2(2, b), 0);
      vec4 g = texelFetch(tBones, ivec2(3, b), 0); glow += w * g.x * (dot(g.yzw, g.yzw) < .01 ? 1. : smoothstep(-.15, .65, dot(n, g.yzw))); lift += w * texelFetch(tBones, ivec2(4, b), 0).x; }
    vec4 q = vec4(p + n * lift * uBreath * smoothstep(-.6, .6, n.z), 1.); P = vec3(dot(r0, q), dot(r1, q), dot(r2, q)); N = normalize(vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)));
  }`;

export const LIGHT = /* glsl */ `
  uniform vec3 uSun, uSunC, uSkyC, uGndC, uKeyC, uHot, uCam, uSkinA, uSkinB, uHair, uTop, uBottom, uTrim; uniform float uSunny, uDay; uniform sampler2D tShade; uniform mat4 uShadeM;
  float h1(float x){ return fract(sin(x * 12.9898) * 43758.5453); }
  vec3 tone(vec3 c){ return 1. - exp(-c * 1.28); }
  float shadow_(vec3 p, float j, float bias){ vec4 q = uShadeM * vec4(p, 1.); vec3 s = q.xyz * .5 + .5; s.xy += (vec2(h1(j), h1(j + 3.7)) - .5) * .0042; if (s.x < 0. || s.y < 0. || s.x > 1. || s.y > 1.) return 1.; return texture(tShade, s.xy).r < s.z - bias ? 0. : 1.; }
  /** kind: 0 skin, 1 hair, 2 top, 3 white of the eye, 4 iris, 5 lips, 6 below, 7 trim, 8 teeth. */
  vec3 person(vec3 p, vec3 n, vec3 v, float cav, float kind, float glow, float mott, float sh, float rimBy){
    int K = int(kind + .5); float nv = max(dot(n, v), 0.), nl = dot(n, uSun); bool cloth = K == 2 || K == 6 || K == 7, eye = K == 3 || K == 4, hair = K == 1; float bare = cloth || eye || hair || K == 8 ? 0. : 1.;
    vec3 al = mix(uSkinA, uSkinB, mott); al = mix(al * vec3(.82, .66, .60), al, smoothstep(-.9, .10, cav));
    if (hair) al = uHair + .05 * mott; else if (K == 2) al = uTop * (.80 + .35 * mott); else if (K == 6) al = uBottom * (.80 + .35 * mott); else if (K == 7) al = uTrim; else if (K == 5) al *= vec3(.95, .60, .60); else if (K == 4) al = vec3(.075, .040, .025); else if (K == 3) al = vec3(.66, .62, .58); else if (K == 8) al = vec3(.7, .66, .6);
    vec3 kd = normalize(v + vec3(0., .60, 0.) + cross(v, vec3(0., 1., 0.)) * -.80); float k = max(dot(n, kd), 0.), occ = mix(.46, 1., smoothstep(-.90, .26, cav));
    vec3 L = uSunC * uSunny * (max(nl, 0.) * sh + vec3(.16, .035, .015) * exp(-nl * nl * 16.) * bare * mix(.4, 1., sh)) + uSkyC * (.55 + .45 * n.y) + uGndC * (.5 - .5 * n.y) * 1.4 + uKeyC * k * k * 1.7;
    float gloss = eye ? 1.5 : cloth ? .05 : hair ? .38 : .42, tight = eye ? 60. : 28., s1 = pow(max(dot(n, normalize(uSun + v)), 0.), tight) * sh, s2 = pow(max(dot(n, normalize(kd + v)), 0.), tight); vec3 spec = (uSunC * uSunny * s1 + uKeyC * s2 * .9) * gloss * smoothstep(-.6, .3, cav);
    vec3 rim = (uSunC * uSunny * smoothstep(-.35, .55, nl) * mix(.35, 1., sh) * .85 + uSkyC * .55) * pow(1. - nv, 3.) * (eye ? 0. : 1.) * rimBy;
    vec3 c = al * L * occ * (1. - .35 * pow(1. - nv, 2.)) + spec + rim * (.35 + al);
    // a working muscle warms from inside, like a hand held over a torch
    float hot = smoothstep(.06, .95, glow) * (eye || hair ? 0. : cloth ? .85 : 1.); if (cloth) return c * (1. + hot * .5) + uHot * vec3(1.25, .62, .30) * hot * hot * (.22 + .95 * smoothstep(.45, .95, mott)) * (.45 + .75 * k); /* embers in the weave, so it never looks like bare skin */
    return c * (1. + hot * vec3(.75, .20, -.12)) + uHot * hot * hot * (.13 + .22 * k);
  }`;

/** The parts of a face that have no shape of their own: hairline, brows and lips. `r` is measured from between the eyes. */
export const FACE = /* glsl */ `
  uniform vec4 uFace; uniform float uNape;
  float faceAt(vec3 p, float kind, float headward, float j){
    if (kind > .5 || headward < .5) return kind;
    vec3 r = (p - uFace.xyz) * uFace.w; float ax = abs(r.x), line = r.y - (.004 + .078 * smoothstep(-.048, -.006, r.z) - uNape * smoothstep(-.085, -.125, r.z) + .036 * smoothstep(.05, .068, ax) * smoothstep(-.092, -.07, r.z));
    if (smoothstep(-.012, .006, line) > j) return 1.;
    float b = (ax - .012) / .046; if (r.z > -.02 && b > 0. && b < 1. && abs(r.y - (.0215 + .0065 * sin(b * 2.6))) < .0034 * (1.15 - b * .6)) return 1.;
    if (r.z > -.004 && ax < .0245 && abs(r.y + .0705) < .0098 * (1. - pow(ax / .0245, 2.) * .8)) return 5.;
    return 0.; }`;

/** The polished boards of the gym, from 0 to 1. What stands on them is seen in them. */
export const BOARDS = /* glsl */ `
  float boards(vec2 p){ float a = dot(p, vec2(${GYM.along[0]}, ${GYM.along[2]})), b = dot(p, vec2(${GYM.out[0]}, ${GYM.out[2]})); return smoothstep(${GYM.boards.side[0] + 0.04}, ${GYM.boards.side[0] + 0.07}, a) * smoothstep(${GYM.boards.side[1] - 0.04}, ${GYM.boards.side[1] - 0.07}, a) * smoothstep(${GYM.boards.from + 0.01}, ${GYM.boards.from + 0.05}, b); }`;
/** A grain of the body as the water or the boards show it. `wet` is how much of it. */
export const AGAIN = BOARDS + /* glsl */ `
  uniform float uFloor, uGloss;
  float again(inout vec3 p, float s, float s2, float s3, float most){ float y = p.y;
    if (uFloor > .5) { p.y = -y; p += (vec3(s2, s3, s) - .5) * vec3(.07, .10, .07) * min(y, 1.); vec2 f = mix(uCam, p, uCam.y / max(uCam.y - p.y, 1e-3)).xz; return uGloss * boards(f) * .50 * exp(-y * 1.7); }
    p.y = -y - .05; p.x += sin(p.y * 46. + uTime * 1.7) * .012 * min(1., -p.y); return most * exp(p.y * .75) * (.6 + .4 * sin(p.y * 90. + uTime * 2.1 + s * 2.)); }`;

export const PROJECT = /* glsl */ `uniform mat4 uView;`;

export const SOLID_V = HEAD + PROJECT + SKIN + /* glsl */ `
  in vec4 mark; out vec3 vP, vN, vO; out vec3 vK;
  void main(){ vec3 P, N; float glow; follow(position - normal * .0032, normal, P, N, glow); vP = P; vN = N; vO = position; float headward = 0.; for (int k = 0; k < 4; k++) headward += weights[k] * (1. - step(.5, abs(joints[k] - mark.w * 255.))); vK = vec3(mark.y * 2. - 1., glow, headward); gl_Position = uView * vec4(P, 1.); }`;
export const SOLID_F = HEAD + LIGHT + FACE + /* glsl */ `
  uniform float uKind; uniform vec4 uEyes; in vec3 vP, vN, vO; in vec3 vK; layout(location = 0) out vec4 o;
  void main(){ float j = h1(dot(floor(gl_FragCoord.xy), vec2(1., 57.31)) * .017), j2 = h1(j * 91.); vec3 n = normalize(vN), v = normalize(uCam - vP); if (!gl_FrontFacing) n = -n;
    float kind = uKind; if (kind > 2.5 && kind < 3.5) { vec2 q = vec2(abs(vO.x) - uEyes.x, vO.y - uEyes.y); if (length(q) < uEyes.z) kind = 4.; } else kind = faceAt(vO, kind, vK.z, .5);
    vec3 cell = vO / .0058, cb = floor(cell); float cr = h1(dot(cb, vec3(1.7, 27.3, 61.9))), bead = smoothstep(.46, .34, length(cell - cb - .5) * (1.05 - .3 * cr));
    vec3 c = person(vP, n, v, vK.x, kind, vK.y, .35, shadow_(vP + n * .012, j * 71., .0045), .35) * (kind > 2.5 && kind < 4.5 ? .92 : mix(.52, .74 + .34 * cr, bead));
    o = vec4(tone(c), 1.); }`;

export const SHADE_V = HEAD + PROJECT + SKIN + /* glsl */ `void main(){ vec3 P, N; float g; follow(position, normal, P, N, g); gl_Position = uView * vec4(P, 1.); }`;
export const SHADE_F = HEAD + /* glsl */ `layout(location = 0) out vec4 o; void main(){ o = vec4(1.); }`;

/** mark: chance, hollow or proud, kind, size. */
export const GRAIN_V = HEAD + PROJECT + SKIN + LIGHT + /* glsl */ `
  in vec4 mark; uniform float uPx, uMin, uGrain, uTime, uMirror, uGhost, uRise, uFlow; uniform vec3 uGhostC; out vec4 vC; out float vSoft;` + AGAIN + /* glsl */ `
  vec3 flow(vec3 p){ return vec3(sin(p.z) + .7 * cos(p.y * 1.3), sin(p.x * 1.1) + .7 * cos(p.z * .9), sin(p.y) + .7 * cos(p.x * 1.2)); }
  void hide(){ gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vC = vec4(0.); vSoft = .5; }
  void main(){
    float s = mark.x, s2 = fract(s * 91.7 + float(gl_VertexID) * .6180339), s3 = fract(s * 517.3 + float(gl_VertexID) * .7548777), kind = floor(mark.z * 32. + .01), cav = mark.y * 2. - 1.;
    if (uGhost > .5 && s3 > .42 || uMirror > .5 && s3 > .6) { hide(); return; }
    vec3 p, n; float glow; follow(position, normal, p, n, glow);
    // about one grain in twenty is loose and lives a little off the skin
    float loose = pow(s2, 22.) * (uGhost > .5 ? 0. : 1.); vec3 fl = flow(p * 5. + vec3(0., uTime * .5, s * 6.)); p += loose * (n * (.006 + .020 * s) + fl * .006);
    // when the body comes, it gathers from the ground up
    float up = smoothstep(0., .22, uRise - (p.y * .34 + s3 * .22)); p += (1. - up) * (fl * .16 + vec3(p.x, .1, p.z) * .5); p += fl * uFlow * (.02 + .10 * s3 * s3);
    float wet = 1.; if (uMirror > .5) wet = again(p, s, s2, s3, .72);
    vec3 to = uCam - p; float z = length(to); vec3 v = to / z; if (uMirror > .5) v.y = -v.y;
    float nv = dot(n, v), front = mix(smoothstep(-.04, .10, nv), 1., loose); if (front * up * wet < .01) { hide(); return; }
    float mott = clamp(.5 + .32 * sin(position.x * 31. + 2. * sin(position.y * 17.)) * sin(position.y * 23. + position.z * 19.) + (s2 - .5) * .42, 0., 1.), sh = uMirror > .5 ? 1. : shadow_(p + n * .012, s * 91., .0045);
    bool eye = kind > 2.5 && kind < 4.5; vec3 c = person(p, n, v, cav, kind, glow, mott, sh, 1.) * (mark.w > .62 && !eye ? 1.10 + .34 * s3 : mix(.68, 1.04, s3)); float a = front * up * wet;
    if (uGhost > .5) { float edge = pow(1. - max(nv, 0.), 1.6); c = uGhostC * (.35 + 1.2 * edge); a = front * (.10 + .62 * edge) * uGhost; } else c = tone(c);
    gl_Position = uView * vec4(p, 1.);
    float world = mark.w * .0078 * mix(1., .8, float(eye)) * uGrain, px = world * uPx / z, m = max(px, uMin); a *= min(1., px * px * 1.4 / (m * m)); gl_PointSize = min(m, 40.); vSoft = clamp(1.6 / m, .06, .5); vC = vec4(c * a, a * mix(.7, uGhost > .5 ? .25 : .7, 1.)); if (a < .004) hide();
  }`;
export const GRAIN_F = HEAD + /* glsl */ `in vec4 vC; in float vSoft; layout(location = 0) out vec4 o; void main(){ float a = smoothstep(.5, .5 - vSoft, length(gl_PointCoord - .5)); if (a * vC.a < .003) discard; o = vC * a; }`;

/** The place behind: our own film, cropped to where the camera looks. */
export const BACK_V = HEAD + /* glsl */ `out vec2 vS; uniform vec3 uCrop; void main(){ vec2 q = position.xy * .5 + .5; vS = vec2(uCrop.x + q.x * uCrop.z, 1. - (uCrop.y + (1. - q.y) * uCrop.z)); gl_Position = vec4(position.xy, 1., 1.); }`;
export const BACK_F = HEAD + /* glsl */ `in vec2 vS; uniform sampler2D tA, tB; uniform float uMix, uAbove; uniform vec3 uFar; layout(location = 0) out vec4 o; void main(){ vec2 m = 1. - abs(1. - abs(vS)); /* past the film's edge the water goes on, mirrored */ vec3 c = mix(texture(tA, m).rgb, texture(tB, m).rgb, uMix); float d = length(vS - vec2(.5, .55)); o = vec4(mix(c, uFar * mix(1.25, .55, smoothstep(.0, .7, d)), uAbove), 1.); }`;

/** The body's shadow on a floor, or the rings it makes on water. */
export const FLOOR_V = HEAD + PROJECT + /* glsl */ `out vec3 vP; void main(){ vP = position; gl_Position = uView * vec4(position, 1.); }`;
export const FLOOR_F = HEAD + LIGHT + /* glsl */ `in vec3 vP; uniform vec4 uTouch[6]; uniform float uFloor; layout(location = 0) out vec4 o;
  void main(){ float j = h1(dot(floor(gl_FragCoord.xy), vec2(1., 57.31)) * .017), dark = 0.; for (int i = 0; i < 4; i++) dark += .16 * (1. - shadow_(vP + vec3(0., .004, 0.), j * 71. + float(i) * 13., .003)); float near = 0.; for (int i = 0; i < 6; i++) { vec2 d = vP.xz - uTouch[i].xy; near = max(near, uTouch[i].w * exp(-dot(d, d) / (uTouch[i].z * uTouch[i].z))); }
    float a = clamp(dark * uFloor + near * mix(.30, .62, uFloor), 0., .82) * smoothstep(2.4, 1.4, length(vP.xz)); o = vec4(vec3(.012, .012, .016) * a, a); }`;

/** Furniture and weights: the same lamps and the same grain as the body, on something hard. */
export const KIT_V = HEAD + PROJECT + /* glsl */ `out vec3 vP, vN, vO; out vec2 vU; void main(){ vec4 q = modelMatrix * vec4(position, 1.); vP = q.xyz; vN = mat3(modelMatrix) * normal; vO = position; vU = uv; gl_Position = uView * q; }`;
export const KIT_SHADE_V = HEAD + PROJECT + /* glsl */ `void main(){ gl_Position = uView * modelMatrix * vec4(position, 1.); }`;
const HARD = /* glsl */ `
  vec3 hard(vec3 al, vec3 p, vec3 n, vec3 v, float sh, float shine){
    vec3 kd = normalize(v + vec3(0., .60, 0.) + cross(v, vec3(0., 1., 0.)) * -.80); float k = max(dot(n, kd), 0.);
    vec3 L = uSunC * uSunny * max(dot(n, uSun), 0.) * sh + uSkyC * (.55 + .45 * n.y) + uGndC * (.5 - .5 * n.y) * 1.4 + uKeyC * k * k * 1.5;
    return al * L + (uSunC * uSunny * sh * pow(max(dot(n, normalize(uSun + v)), 0.), 24.) + uKeyC * pow(max(dot(n, normalize(kd + v)), 0.), 24.)) * shine; }`;
export const KIT_F = HEAD + LIGHT + HARD + /* glsl */ `
  uniform vec3 uColour; in vec3 vP, vN, vO; layout(location = 0) out vec4 o;
  void main(){ float j = h1(dot(floor(gl_FragCoord.xy), vec2(1., 57.31)) * .017); vec3 n = normalize(vN), v = normalize(uCam - vP);
    vec3 cell = vP / .0072, cb = floor(cell); float cr = h1(dot(cb, vec3(1.7, 27.3, 61.9))), bead = smoothstep(.5, .3, length(cell - cb - .5) * (1.05 - .3 * cr));
    vec3 c = hard(uColour * (.75 + .5 * cr), vP, n, v, shadow_(vP + n * .012, j * 71., .0045), .10) * mix(.62, 1.05, bead); o = vec4(tone(c), 1.); }`;
/** A wall that breaks up into squares at its edges. Seen from behind, only some of them stay, so it never hides the body. */
export const WALL_F = HEAD + LIGHT + HARD + /* glsl */ `
  in vec3 vP, vN, vO; in vec2 vU; layout(location = 0) out vec4 o;
  void main(){ vec2 g = vO.xy / .036, b = floor(g), f = abs(fract(g) - .5); float r = h1(dot(b, vec2(7.13, 41.7))); vec2 e = min(vU, 1. - vU); float whole = smoothstep(.0, .30, min(e.x, e.y * 1.25 + .06));
    if (!gl_FrontFacing) { if (r > .16 * whole || max(f.x, f.y) > .22) discard; }
    else if (r > whole * 1.25 || max(f.x, f.y) > .30 + .2 * smoothstep(.35, .95, whole)) discard;
    float j = h1(dot(floor(gl_FragCoord.xy), vec2(1., 57.31)) * .017); vec3 n = normalize(vN), v = normalize(uCam - vP); if (!gl_FrontFacing) n = -n;
    vec3 c = hard(vec3(.36, .35, .33) * (.82 + .34 * h1(r * 77.)), vP, n, v, shadow_(vP + n * .012, j * 71., .0045), 0.); o = vec4(tone(c), 1.); }`;
