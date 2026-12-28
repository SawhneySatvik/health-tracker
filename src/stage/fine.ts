// The finer way to draw the body: smooth skin under a thin dust of pixels, cloth with folds and hems, eyes with lids, and hair in strands.
// Used when the switch `body` is on. The lamps, the places and the glow are the same as in `shaders.ts`.
import { FACE, HEAD, LIGHT, PROJECT } from "./shaders";

/**
 * Follows up to four bones, like `SKIN` does. But the blend of several turns is first made a clean turn again, about the middle of the limb:
 * so an elbow, a knee, a hip or a shoulder keeps its thickness however deep it bends. `bend` says how much was mended, and that is where cloth creases.
 */
const FOLLOW = /* glsl */ `
  uniform sampler2D tBones; uniform float uBreath, uScale;
  in vec4 joints, weights; in vec3 axis;
  void follow(vec3 p, vec3 n, out vec3 P, out vec3 N, out float glow, out mat3 T, out float bend){
    vec4 r0 = vec4(0.), r1 = r0, r2 = r0; float lift = 0.; glow = 0.;
    for (int k = 0; k < 4; k++) { float w = weights[k]; if (w <= 0.) continue; int b = int(joints[k] + .5);
      r0 += w * texelFetch(tBones, ivec2(0, b), 0); r1 += w * texelFetch(tBones, ivec2(1, b), 0); r2 += w * texelFetch(tBones, ivec2(2, b), 0);
      vec4 g = texelFetch(tBones, ivec2(3, b), 0); glow += w * g.x * (dot(g.yzw, g.yzw) < .01 ? 1. : smoothstep(-.15, .65, dot(n, g.yzw))); lift += w * texelFetch(tBones, ivec2(4, b), 0).x; }
    T = mat3(r0.xyz, r1.xyz, r2.xyz); bend = clamp(1. - (dot(T[0], T[0]) + dot(T[1], T[1]) + dot(T[2], T[2])) / 3., 0., 1.);
    T = 1.5 * T - .5 * T * transpose(T) * T; T = 1.5 * T - .5 * T * transpose(T) * T;
    vec3 q = p + n * lift * uBreath * smoothstep(-.6, .6, n.z), d = q - axis; vec4 a = vec4(axis, 1.);
    P = vec3(dot(r0, a), dot(r1, a), dot(r2, a)) + vec3(dot(T[0], d), dot(T[1], d), dot(T[2], d)); N = normalize(vec3(dot(T[0], n), dot(T[1], n), dot(T[2], n))); }`;

/** The upper lid comes down over the eye, a little always and all the way when it blinks. uEyes: half the way between the eyes, height, iris, eyeball. */
const LID = /* glsl */ `
  uniform vec4 uEyes, uFace; uniform float uTime;
  float blink(){ float a = fract(uTime / 4.7), b = fract(uTime / 7.3 + .37); return max(smoothstep(.040, .018, abs(a - .5)), smoothstep(.026, .011, abs(b - .5))); }
  vec3 lid(vec3 p, float headward){
    if (headward < .5) return p;
    float R = uEyes.w; vec2 d = vec2(abs(p.x) - uEyes.x, p.y - uEyes.y) / R; vec3 c = vec3(uEyes.x, uEyes.y, uFace.z - R);
    float near = smoothstep(1.35, .55, abs(d.x)) * smoothstep(1.25, .42, d.y) * smoothstep(.02, .22, d.y) * step(uFace.z - R * 1.1, p.z); if (near <= 0.) return p;
    float down = mix(.06, .74, blink()) * R * near; p.y -= down; vec2 e = vec2(abs(p.x) - c.x, p.y - c.y); float r2 = R * R * 1.09 - dot(e, e); if (r2 > 0.) p.z = max(p.z, mix(p.z, c.z + sqrt(r2), near)); return p; }`;

const NOISE = /* glsl */ `
  float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float cloud(vec3 p){ vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float softly(vec3 p, float turn){ vec4 q = uShadeM * vec4(p, 1.); vec3 s = q.xyz * .5 + .5; if (s.x < 0. || s.y < 0. || s.x > 1. || s.y > 1.) return 1.; float lit = 0.; for (int i = 0; i < 7; i++) { float a = turn * 6.2832 + float(i) * 2.4, r = .0036 * sqrt((float(i) + .5) / 7.); lit += texture(tShade, s.xy + vec2(cos(a), sin(a)) * r).r < s.z - .0042 ? 0. : 1.; } return lit / 7.; }`;

/** One spot of the body under the lamps. `al` is its own colour. K: 0 skin, 1 cloth, 2 eye, 3 lips and teeth. */
const LOOK = /* glsl */ `
  vec3 lampFrom(vec3 v){ return normalize(v + vec3(0., .60, 0.) + cross(v, vec3(0., 1., 0.)) * -.80); }
  vec3 look(vec3 al, int K, vec3 p, vec3 n, vec3 v, float cav, float glow, float sh, float mott){
    float nv = max(dot(n, v), 0.), nl = dot(n, uSun), skin = K == 0 || K == 3 ? 1. : 0.; vec3 kd = lampFrom(v), W = mix(vec3(.16), vec3(.42, .20, .13), skin);
    float k = max((dot(n, kd) + .12) / 1.12, 0.), occ = mix(.42, 1., smoothstep(-.80, .20, cav));
    vec3 wrap = clamp((nl + W) / (1. + W), 0., 1.), sun = wrap * mix(sh, 1., .0), bleed = vec3(.085, .022, .010) * exp(-nl * nl * 14.) * skin * mix(.35, 1., sh);
    vec3 L = uSunC * uSunny * (sun * sh + bleed) + uSkyC * (.55 + .45 * n.y) + uGndC * (.5 - .5 * n.y) * 1.5 + uKeyC * pow(k, 1.8) * 1.62;
    vec3 hs = normalize(uSun + v), hk = normalize(kd + v); float gs = max(dot(n, hs), 0.), gk = max(dot(n, hk), 0.);
    vec3 shine = K == 1 ? (uSunC * uSunny * sh * pow(gs, 9.) + uKeyC * pow(gk, 9.)) * .045 : K == 2 ? (uSunC * uSunny * sh * pow(gs, 160.) + uKeyC * pow(gk, 220.)) * 1.7 : (uSunC * uSunny * sh * (pow(gs, 16.) * .11 + pow(gs, 58.) * .20) + uKeyC * (pow(gk, 14.) * .10 + pow(gk, 52.) * .20)) * smoothstep(-.6, .3, cav) * mix(.75, 1.2, mott);
    vec3 rim = (uSunC * uSunny * smoothstep(-.35, .55, nl) * mix(.30, 1., sh) * .72 + uSkyC * .5) * pow(1. - nv, K == 1 ? 2.6 : 3.4) * (K == 2 ? 0. : 1.);
    vec3 c = al * L * occ * (1. - .30 * pow(1. - nv, 2.)) + shine + rim * (.26 + al);
    float hot = smoothstep(.06, .95, glow) * (K == 2 ? 0. : K == 1 ? .85 : 1.);
    if (K == 1) return c * (1. + hot * hot * .4) + uHot * vec3(1.25, .62, .30) * (.20 * hot * hot * hot + mix(.5, .8, hot) * smoothstep(.05, .3, hot) * smoothstep(0., .10, mott - mix(.92, .55, smoothstep(.15, 1., hot)))) * (.45 + .75 * k); /* embers in the weave: few of them while it works a little, all of it when it works hard. A weak wash of the same colour would look like skin through thin cloth */
    return c * (1. + hot * vec3(.75, .20, -.12)) + uHot * hot * hot * (.13 + .22 * k); }`;

/** Hairline, brows and lips as amounts from 0 to 1, soft at their edges. */
const FEATURES = /* glsl */ `
  vec2 features(vec3 p, float headward, float j){
    if (headward < .5) return vec2(0.);
    vec3 r = (p - vec3(uFace.xyz)) * uFace.w; float ax = abs(r.x), line = r.y - (.004 + .078 * smoothstep(-.048, -.006, r.z) - uNape * smoothstep(-.085, -.125, r.z) + .036 * smoothstep(.05, .068, ax) * smoothstep(-.092, -.07, r.z));
    line -= .3 * smoothstep(.0715, .0750, ax) * smoothstep(.021, .013, r.y) * smoothstep(-.124, -.116, r.z); /* no hair on the ears */ float hair = smoothstep(-.010, .010, line + (j - .5) * .008), b = (ax - .0115) / .047;
    // a brow: full near the nose, thin and lower at its end, made of short hairs that lean outwards
    float mid = .0212 + .0062 * sin(clamp(b, 0., 1.) * 2.5) - .002 * b, thick = .0050 * (1.12 - b * .72) * smoothstep(-.06, .14, b) * smoothstep(1.03, .82, b), hairs = .80 + .20 * sin((ax * 1.0 - r.y * .75) * 3100. + 5. * j);
    float brow = r.z > -.024 ? smoothstep(1.15, .45, abs(r.y - mid) / max(thick, 1e-5)) * step(-.05, b) * step(b, 1.03) * hairs : 0.;
    float lips = r.z > -.006 ? smoothstep(1.1, .72, length(vec2(ax / .0248, (r.y + .0705) / (.0098 - .0022 * smoothstep(.0045, 0., ax) * step(-.0705, r.y))))) : 0.;
    return vec2(max(hair, brow * .94), lips); }`;

export const FINE_SOLID_V = HEAD + PROJECT + FOLLOW + LID + /* glsl */ `
  in vec4 mark; out vec3 vP, vN, vO, vR; out vec4 vK; out float vB;
  void main(){ vec3 P, N; float glow, bend; mat3 T; float headward = 0.; for (int k = 0; k < 4; k++) headward += weights[k] * (1. - step(.5, abs(joints[k] - mark.w * 255.)));
    follow(lid(position, headward), normal, P, N, glow, T, bend); vP = P; vN = N; vO = position; vR = normal; vB = bend; vK = vec4(mark.y * 2. - 1., glow, headward, mark.x); vK.w = mark.x; gl_Position = uView * vec4(P, 1.); }`;
export const FINE_SOLID_F = HEAD + LIGHT + NOISE + LOOK + FACE.replace(/float faceAt[\s\S]*$/, "") + FEATURES + /* glsl */ `
  uniform float uKind, uRise, uTime; uniform vec4 uEyes; in vec3 vP, vN, vO, vR; in vec4 vK; in float vB; layout(location = 0) out vec4 o;
  void main(){
    float j = h1(dot(floor(gl_FragCoord.xy), vec2(1., 57.31)) * .017), pix = length(fwidth(vO)); vec3 n = normalize(vN), v = normalize(uCam - vP); bool inside = !gl_FrontFacing; if (inside) n = -n;
    // it comes in small squares, from the ground up
    if (uRise < 1.2) { vec3 cell = floor(vP / .012); if (h3(cell) > smoothstep(0., .22, uRise - (vP.y * .34 + h3(cell + 7.) * .22))) discard; }
    int kind = int(uKind + .5), K = 0; float cav = vK.x, glow = vK.y, sh = softly(vP + n * .010, j), low = cloud(vO * 17.), mid = cloud(vO * 61.), mott = clamp(.5 + (low - .5) * .75 + (mid - .5) * .45, 0., 1.); vec3 al;
    if (kind == 3) {
      // the eye: a white that is never quite white, in the shade of its own lid, and an iris with a rim, a pupil and a light in it
      K = 2; vec2 q = vec2(abs(vO.x) - uEyes.x, vO.y - uEyes.y + uEyes.z * .06) / uEyes.z; float r = length(q), a = atan(q.y, q.x), rays = .75 + .5 * cloud(vec3(a * 9., r * 2.5, 3.)), under = smoothstep(1.15, -.25, q.y);
      vec3 white = vec3(.74, .69, .65) * mix(vec3(1.), vec3(1.06, .80, .74), smoothstep(1.3, 2.2, r)), iris = mix(vec3(.030, .016, .010), vec3(.20, .098, .045) * rays, smoothstep(.40, .74, r) * smoothstep(1.02, .82, r));
      al = mix(iris, white, smoothstep(.94, 1.06, r)) * mix(.30, 1., under); cav = .1;
    } else if (kind == 8) { K = 3; al = vec3(.62, .58, .52); }
    else if (kind == 2 || kind == 6 || kind == 7) {
      K = 1; float hem = vK.w * .04, crease = clamp(vB * 5., 0., 1.), size = mix(24., 38., crease);
      // small wrinkles, stronger where the body bends. The big folds are in the cloth itself
      vec3 at = vO * vec3(size, size * .42, size), e = vec3(.12, 0., 0.); float w0 = cloud(at), amount = .34 + .95 * crease; vec3 g = vec3(cloud(at + e.xyy) - w0, cloud(at + e.yxy) - w0, cloud(at + e.yyx) - w0) / .12; n = normalize(n - (g - vR * dot(g, vR)) * amount * (inside ? 0. : .42));
      al = kind == 2 ? uTop : kind == 6 ? uBottom : uTrim; al *= .86 + .26 * mott;
      float weave = smoothstep(.0042, .0010, pix); vec3 c = floor(vO / .0026); al *= 1. + (h3(c) - .5) * mix(.16, .24, weave); mott = mix(mott, h3(floor(vO / (.0052 * exp2(ceil(log2(max(1., pix * 2.4 / .0052))))))), .9); /* the glow comes through as single squares, on a small screen larger ones, or they would blur into a wash */
      // the hem: a doubled edge, a row of stitches, and piping on the top
      al *= 1. - .34 * smoothstep(.0013, .0005, abs(hem - .0165)) * step(.42, fract(dot(vO, vec3(231., 187., 203.)))) * smoothstep(.0016, .0007, pix); al *= mix(1.10, 1., smoothstep(.0145, .017, hem)); if (kind == 2) al = mix(al, uTrim * .80, .9 * smoothstep(.0052, .0040, hem));
      cav = cav * .8 + (w0 - .5) * .5 * amount; if (inside || dot(vR, vec3(1.)) > 9.) al *= .34; glow *= inside ? 0. : 1.;
    } else {
      vec2 on = features(vO, vK.z, j); al = mix(uSkinA, uSkinB, .18 + .70 * mott); al = mix(al * vec3(.86, .66, .60), al, smoothstep(-.8, .05, cav));
      // blood nearer to the skin: cheeks, nose, ears, knuckles
      if (vK.z > .5) { vec3 r = (vO - uFace.xyz) * uFace.w; float warm = exp(-dot(vec2(abs(r.x) - .036, r.y + .036), vec2(abs(r.x) - .036, r.y + .036)) * 2600.) * .8 + exp(-dot(r.xy + vec2(0., .040), r.xy + vec2(0., .040)) * 7000.) * .6; al *= mix(vec3(1.), vec3(1.07, .86, .82), warm); al *= mix(1., .80, exp(-dot(vec2(abs(r.x) - .0305, (r.y + .010) * 1.4), vec2(abs(r.x) - .0305, (r.y + .010) * 1.4)) * 5200.)); }
      al = mix(al, al * vec3(.92, .66, .62), on.y); if (on.y > .5) K = 3; al = mix(al, uHair + .03, on.x); if (on.x > .5) glow = 0.;
      float pore = smoothstep(.0011, .0004, pix); vec3 at = vO * 720.; float w0 = cloud(at); vec3 g = vec3(cloud(at + vec3(.3, 0., 0.)) - w0, cloud(at + vec3(0., .3, 0.)) - w0, cloud(at + vec3(0., 0., .3)) - w0); n = normalize(n - g * .30 * pore * (1. - on.x)); al *= 1. + (w0 - .5) * .14 * pore;
    }
    vec3 c = look(al, K, vP, n, v, cav, glow, sh, mott); o = vec4(tone(c) + (j - .5) * .018, 1.); }`;

export const FINE_SHADE_V = HEAD + PROJECT + FOLLOW + /* glsl */ `void main(){ vec3 P, N; float g, b; mat3 T; follow(position, normal, P, N, g, T, b); gl_Position = uView * vec4(P, 1.); }`;

/** Hair lies in strands that run away from one point: the crown, or the knot it is tied in. uPole: that point as a direction, uMid: the middle of the head, uTwist: how much it winds. */
const STRANDS = /* glsl */ `
  uniform vec3 uPole, uMid; uniform float uTwist;
  vec2 combed(vec3 p, out vec3 along){ vec3 d = p - uMid, side = normalize(cross(uPole, vec3(1., .001, .002))), up = cross(side, uPole); float a = dot(d, uPole), x = dot(d, side), y = dot(d, up), r = length(vec2(x, y)); float way = atan(y, x), polar = atan(r, a); vec3 out_ = (side * x + up * y) / max(r, 1e-5); along = normalize(out_ * a - uPole * r + cross(uPole, out_) * uTwist * r); return vec2(way + uTwist * polar, polar); }
  vec3 strandLight(vec3 al, vec3 p, vec3 n, vec3 T, vec3 v, float sh, float vary, float deep){
    vec3 kd = lampFrom(v); float ks = dot(T, kd), ss = dot(T, uSun), dk = sqrt(max(0., 1. - ks * ks)), ds = sqrt(max(0., 1. - ss * ss)), nk = max((dot(n, kd) + .3) / 1.3, 0.), ns = clamp((dot(n, uSun) + .3) / 1.3, 0., 1.);
    vec3 t1 = normalize(T + n * (.10 + vary * .16)), t2 = normalize(T - n * (.12 + vary * .1)); float h1_ = dot(t1, normalize(kd + v)), h2_ = dot(t2, normalize(uSun + v)), a = pow(max(1. - h1_ * h1_, 0.), 46.), b = pow(max(1. - h2_ * h2_, 0.), 30.);
    float nv = max(dot(n, v), 0.); return al * (uKeyC * dk * nk * 1.5 + uSunC * uSunny * ds * ns * sh + uSkyC * (.6 + .4 * n.y) + uGndC * .4) * deep + (uKeyC * a * nk * .20 + uSunC * uSunny * sh * b * ns * .13) * deep + (uSunC * uSunny * smoothstep(-.35, .55, dot(n, uSun)) * .30 + uSkyC * .22) * pow(1. - nv, 3.); }`;
export const HAIR_V = HEAD + PROJECT + FOLLOW + /* glsl */ `
  in vec4 mark; out vec3 vP, vN, vO; out float vA; out mat3 vT;
  void main(){ vec3 P, N; float g, b; mat3 T; follow(position, normal, P, N, g, T, b); vP = P; vN = N; vO = position; vA = mark.z; vT = T; gl_Position = uView * vec4(P, 1.); }`;
export const HAIR_F = HEAD + LIGHT + NOISE + LOOK + STRANDS + /* glsl */ `
  uniform float uRise; in vec3 vP, vN, vO; in float vA; in mat3 vT; layout(location = 0) out vec4 o;
  void main(){ float j = h1(dot(floor(gl_FragCoord.xy), vec2(1., 57.31)) * .017); if (uRise < 1.2) { vec3 cell = floor(vP / .012); if (h3(cell) > smoothstep(0., .22, uRise - (vP.y * .34 + h3(cell + 7.) * .22))) discard; }
    vec3 along, n = normalize(vN), v = normalize(uCam - vP); if (!gl_FrontFacing) n = -n; vec2 at = combed(vO, along); vec3 T = normalize(along * vT);
    float s1 = cloud(vec3(at.x * 26., at.y * 3.2, 1.)), s2 = cloud(vec3(at.x * 92., at.y * 7., 5.)), s3 = cloud(vec3(at.x * 9., at.y * 2., 9.)), strand = s1 * .5 + s2 * .5;
    if (vA < .16 + strand * .62) discard; // the edge ends in single hairs
    n = normalize(n + cross(T, n) * (s1 - .5) * .9); vec3 al = uHair * (.65 + .9 * strand) + .012;
    vec3 c = strandLight(al, vP, n, T, v, softly(vP + n * .012, j), strand - .5 + (s3 - .5), mix(.45, 1.1, smoothstep(.18, .62, strand))); o = vec4(tone(c) + (j - .5) * .014, 1.); }`;
/** Single hairs, as thin lines: they break the edge of the head so it doesn't look like a cap. mark.x: how far along the hair. */
export const WISP_V = HEAD + PROJECT + FOLLOW + LIGHT + LOOK.replace(/vec3 look[\s\S]*$/, "") + STRANDS + /* glsl */ `
  in vec4 mark; uniform float uRise; out vec4 vC;
  void main(){ vec3 P, N, along; float g, b; mat3 T; follow(position, normal, P, N, g, T, b); combed(position, along); vec3 v = normalize(uCam - P); vec3 c = strandLight(uHair * (.8 + .7 * mark.y) + .012, P, N, normalize(along * T), v, 1., mark.y - .5, .8); float a = (1. - .75 * mark.x) * .85 * step(1.2, uRise + .2); vC = vec4(tone(c) * a, a); gl_Position = uView * vec4(P, 1.); }`;
export const WISP_F = HEAD + /* glsl */ `in vec4 vC; layout(location = 0) out vec4 o; void main(){ o = vC; }`;

/** The dust of pixels over the smooth shape. Seen from far it is most of the picture's grain; from close it thins out and the skin shows. mark: chance, hollow or proud, kind, size. */
export const FINE_GRAIN_V = HEAD + PROJECT + FOLLOW + LIGHT + NOISE + LOOK + /* glsl */ `
  in vec4 mark; uniform float uPx, uMin, uGrain, uTime, uMirror, uGhost, uRise, uFlow; uniform vec3 uGhostC; out vec4 vC;
  vec3 flow(vec3 p){ return vec3(sin(p.z) + .7 * cos(p.y * 1.3), sin(p.x * 1.1) + .7 * cos(p.z * .9), sin(p.y) + .7 * cos(p.x * 1.2)); }
  void hide(){ gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vC = vec4(0.); }
  void main(){
    float s = mark.x, s2 = fract(s * 91.7 + float(gl_VertexID) * .6180339), s3 = fract(s * 517.3 + float(gl_VertexID) * .7548777), kind = floor(mark.z * 32. + .01), cav = mark.y * 2. - 1.;
    bool still = uGhost < .5 && uMirror < .5, eye = kind > 2.5 && kind < 4.5, hair = kind > .5 && kind < 1.5; if (uGhost > .5 && s3 > .5 || still && (eye || hair && s3 > .25)) { hide(); return; }
    vec3 p, n; float glow, bend; mat3 T; follow(position, normal, p, n, glow, T, bend); float loose = uGhost > .5 ? 0. : pow(s2, 90.); vec3 fl = flow(p * 5. + vec3(0., uTime * .5, s * 6.)); p += loose * (n * (.004 + .014 * s) + fl * .005); p += n * .0006;
    float up = smoothstep(0., .22, uRise - (p.y * .34 + s3 * .22)); p += (1. - up) * (fl * .16 + vec3(p.x, .1, p.z) * .5); p += fl * uFlow * (.02 + .10 * s3 * s3);
    float wet = 1.; if (uMirror > .5) { float y = p.y; p.y = -p.y - .05; p.x += sin(p.y * 46. + uTime * 1.7) * .012 * min(1., -p.y); wet = .80 * exp(p.y * .75) * (.6 + .4 * sin(p.y * 90. + uTime * 2.1 + s * 2.)); }
    vec3 to = uCam - p; float z = length(to); vec3 v = to / z; if (uMirror > .5) v.y = -v.y;
    float nv = dot(n, v), front = mix(smoothstep(-.02, .22, nv), 1., loose); if (front * up * wet < .01) { hide(); return; }
    float mott = clamp(.5 + .32 * sin(position.x * 31. + 2. * sin(position.y * 17.)) * sin(position.y * 23. + position.z * 19.) + (s2 - .5) * .42, 0., 1.), sh = uMirror > .5 ? 1. : shadow_(p + n * .012, s * 91., .0045);
    bool cloth = kind == 2. || kind == 6. || kind == 7.; vec3 al = hair ? uHair + .02 : kind == 2. ? uTop * (.86 + .26 * mott) : kind == 6. ? uBottom * (.86 + .26 * mott) : kind == 7. ? uTrim : eye ? vec3(.3) : mix(uSkinA, uSkinB, .18 + .70 * mott) * (kind == 5. ? vec3(.92, .52, .50) : vec3(1.));
    vec3 c = look(al, cloth ? 1 : 0, p, n, v, cav, glow, sh, cloth ? s2 : mott);
    float px = mark.w * .0078 * uGrain * uPx / z, big = uMirror > .5 ? 3. : step(.62, mark.w), m = clamp(px * .8, max(uMin, 1.7), 2.4 + big), a = front * up * wet * (uMirror > .5 ? .8 : mix(.50, .70, loose) * mix(1., .45, smoothstep(2.4, 6., px)));
    if (uGhost > .5) { float edge = pow(1. - max(nv, 0.), 1.6); c = uGhostC * (.35 + 1.2 * edge); a = front * (.10 + .62 * edge) * uGhost; } else c = tone(c * (still ? mix(.62, 1.46, s3) : 1.));
    gl_Position = uView * vec4(p, 1.); gl_PointSize = m; vC = vec4(c * a, a * mix(1., uGhost > .5 ? .25 : 1., 1.)); if (a < .004) hide();
  }`;
export const FINE_GRAIN_F = HEAD + /* glsl */ `in vec4 vC; layout(location = 0) out vec4 o; void main(){ if (vC.a < .003) discard; o = vC; }`;

/** The ground under this person. Weight shows: darkest right under a heel, a sole or a palm, softer around it. On water it makes rings instead. */
export const GROUND_V = HEAD + PROJECT + /* glsl */ `out vec3 vP; void main(){ vP = position; gl_Position = uView * vec4(position, 1.); }`;
export const GROUND_F = HEAD + LIGHT + NOISE + /* glsl */ `
  in vec3 vP; uniform vec4 uTouch[6], uPress[8], uWay[8]; uniform float uFloor, uTime; layout(location = 0) out vec4 o;
  /** How near a spot is to a foot or a hand that lies between two points. x, z of one end, then of the other. */
  float from(vec2 p, vec4 s){ vec2 a = p - s.xy, b = s.zw - s.xy; return length(a - b * clamp(dot(a, b) / max(dot(b, b), 1e-6), 0., 1.)); }
  void main(){ float j = h1(dot(floor(gl_FragCoord.xy), vec2(1., 57.31)) * .017), dark = .60 * (1. - softly(vP + vec3(0., .004, 0.), j)), near = 0., wide = 0., ring = 0.;
    for (int i = 0; i < 6; i++) { vec2 d = vP.xz - uTouch[i].xy; wide = max(wide, uTouch[i].w * exp(-dot(d, d) / (uTouch[i].z * uTouch[i].z * 1.7))); }
    for (int i = 0; i < 8; i++) { float w = uPress[i].x; if (w < .01) continue; float d = from(vP.xz, uWay[i]), r = uPress[i].y; near = max(near, w * (1. - smoothstep(r * .55, r * 1.75, d))); ring += w * sin(d * 105. - uTime * 2.6) * exp(-d * 7.) * smoothstep(r * .6, r * 1.6, d); }
    float a = clamp(1. - (1. - dark * uFloor) * (1. - wide * mix(.22, .34, uFloor)) * (1. - near * mix(.42, .72, uFloor)), 0., .88) * smoothstep(2.4, 1.4, length(vP.xz)); vec3 c = vec3(.012, .012, .016) * a;
    float light = (1. - uFloor) * ring * .13; o = vec4(c + (uSkyC + uSunC * .35) * max(light, 0.), a + max(-light, 0.) * 1.4); }`;
