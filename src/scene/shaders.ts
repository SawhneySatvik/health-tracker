export const GROUPS_MAX = 24;

/** Every point of the body. Muscles drift along their fibres; heat turns ember into gold. */
export const bodyVertex = /* glsl */ `
  uniform float uTime, uAssemble, uPixel, uBeat, uBreath, uScale, uStill, uFocus;
  uniform float uHeat[${GROUPS_MAX}];
  uniform float uGlow[${GROUPS_MAX}];
  uniform vec3 uTint[${GROUPS_MAX}];
  uniform vec3 uHeart;
  uniform int uHeartId, uSkinId, uLungId;
  attribute vec3 fibre, face;
  attribute float along, group;
  varying vec3 vColor;
  varying float vAlpha;

  float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }

  void main() {
    int g = int(group + 0.5);
    float id = float(gl_VertexID);
    float r1 = hash(id), r2 = hash(id + 0.37), r3 = hash(id + 0.71);
    float heat = uHeat[g];
    vec3 p = position * uScale;
    vec3 n = normalize(face);

    // Drift along the fibre: each point runs a few millimetres, fades, and starts again.
    float run = fract(uTime * (0.10 + 0.16 * r1 + 0.22 * heat) + r2);
    float reach = (g == uSkinId) ? 0.004 : 0.013 + 0.012 * heat;
    p += normalize(fibre + 1e-4) * (run - 0.5) * reach * (1.0 - uStill);
    float life = mix(sin(3.14159 * run), 0.8, uStill);

    // Breath lifts the ribs, the heart beats.
    float ribs = exp(-pow((p.y - 0.40) / 0.15, 2.0)) * smoothstep(0.24, 0.12, abs(p.x));
    p += n * ribs * uBreath * 0.011;
    if (g == uLungId) p.xz *= 1.0 + 0.05 * uBreath;
    if (g == uHeartId) p = uHeart + (p - uHeart) * (1.02 + 0.13 * uBeat);

    // Worked muscle swells a little.
    p += n * heat * 0.006;

    // Out of the dust, from the feet up.
    float t = clamp(uAssemble * 1.75 - r3 * 0.45 - (p.y + 0.86) * 0.17, 0.0, 1.0);
    float e = 1.0 - pow(1.0 - t, 3.0);
    float a = r1 * 6.28318 + (1.0 - e) * 2.4;
    vec3 dust = vec3(cos(a) * (0.5 + 1.5 * r2), (r3 - 0.5) * 2.4, sin(a) * (0.5 + 1.2 * r2));
    p = mix(dust, p, e);

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float facing = dot(normalize(normalMatrix * n), normalize(-mv.xyz));
    float front = smoothstep(-0.25, 0.75, facing);
    float rim = pow(1.0 - abs(facing), 2.5);

    // A band of light travels down a working muscle.
    float wave = pow(0.5 + 0.5 * cos(6.28318 * (along - uTime * 0.55)), 5.0) * (1.0 - uStill);
    float glow = uGlow[g];
    vec3 ember = uTint[g];
    vec3 gold = vec3(1.0, 0.56, 0.10);
    vec3 white = vec3(1.0, 0.84, 0.50);
    vec3 color = mix(ember, gold, smoothstep(0.0, 0.55, heat));
    color = mix(color, white, smoothstep(0.55, 1.0, heat) * (0.1 + 0.75 * wave));

    float light;
    if (g == uSkinId) light = glow * (0.10 + 1.7 * rim) * step(-0.1, facing);
    else if (g == uHeartId) light = glow * (0.55 + 0.75 * uBeat) * mix(0.55, 1.0, front);
    else if (g == uLungId) light = glow * (0.8 + 0.5 * uBreath);
    else light = glow * (0.03 + 1.25 * front * front) * (0.55 + 0.75 * r2 * r2) + rim * 0.16;
    // More points overlap in a lit muscle, so each one stays modest or the fibres burn out to white.
    light *= 1.0 + heat * (0.05 + 0.75 * wave);

    // The rest of the body steps back while something is lit.
    if (g != uHeartId) light *= 1.0 - 0.52 * uFocus * (1.0 - heat);
    // Dust has no front or back, so all of it shows until it settles.
    light = mix(0.55, light, e);

    vColor = color;
    vAlpha = light * life;
    float size = 0.0062 + 0.0036 * r3 * r3 + 0.0012 * heat * wave;
    if (g == uSkinId) size *= 0.8;
    gl_PointSize = clamp(uPixel * size / -mv.z, 1.0, 34.0);
  }
`;

export const pointFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = exp(-d * d * 3.2) * smoothstep(1.0, 0.7, d);
    gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
  }
`;

/** A plate of food that comes together, then flies into the muscles. Targets sit on the body, so they turn with it. */
export const foodVertex = /* glsl */ `
  uniform float uTime, uPixel, uPlate, uFly;
  uniform mat4 uBody;
  uniform vec3 uPlateAt;
  attribute vec3 target, tint;
  attribute vec2 when;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float build = clamp(uPlate * 1.6 - when.y * 0.6, 0.0, 1.0);
    build = 1.0 - pow(1.0 - build, 3.0);
    vec3 plate = uPlateAt + position * mix(1.9, 1.0, build);
    plate.y += (1.0 - build) * (0.25 + 0.3 * when.y) + sin(uTime * 1.3 + when.x * 9.0) * 0.002;
    vec3 goal = (uBody * vec4(target, 1.0)).xyz;
    float t = clamp(uFly * 1.9 - when.x * 0.9, 0.0, 1.0);
    float e = t * t * (3.0 - 2.0 * t);
    vec3 lift = vec3(-0.10 + 0.24 * when.y, 0.16 + 0.30 * when.y, 0.34);
    vec3 p = mix(plate, goal, e) + lift * sin(3.14159 * e);
    p.x += sin(e * 9.0 + when.y * 6.28) * 0.025 * sin(3.14159 * e);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vColor = mix(tint, vec3(1.0, 0.72, 0.22), e * 0.75);
    vAlpha = build * (0.62 + 0.75 * sin(3.14159 * e)) * (1.0 - smoothstep(0.93, 1.0, t)) * step(0.001, uPlate);
    gl_PointSize = clamp(uPixel * (0.0050 + 0.0022 * when.y) / -mv.z, 1.0, 16.0);
  }
`;
