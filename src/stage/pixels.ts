// The live body for a device that has no 3D. The same grains on the same bones under the same lamps, worked out here one by one and put on a plain canvas as small pixels.
import type * as THREE from "three";
import { flatAir, type Lit } from "./air";
import type { Figure, Uniforms } from "./figure";

/** What there is to draw this time. */
export interface Sight {
  figure: Figure; kit: THREE.Group; U: Uniforms; B: Uniforms;
  /** The part of the place that is seen: from the left, from the top, and how much of it. */
  crop: { x: number; y: number; size: number };
  /** The light of the picture that is there, and of the one it turns into. */
  lit?: { before: Lit; now: Lit };
}
const ROW = 20, HAIR = 1, WHITE = 3, IRIS = 4;
/** The seen side of a colour: bright light bends towards white and never runs over. */
const tone = (c: number) => 255 * (1 - Math.exp(-c * 1.28));
const soft = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const part = (v: number) => v - Math.floor(v);
const numbers = (u: { value: unknown }) => (u.value as THREE.Vector3).toArray();

/** What never changes about each grain while a person stays the same. */
class Grains {
  readonly n: number; readonly colour: Float32Array; readonly still: Float32Array; readonly lift: Float32Array; readonly kind: Uint8Array;
  constructor(readonly figure: Figure) {
    const { position, normal, mark, joints, weights } = figure.grains.geometry.attributes, own = (figure.grains.material as THREE.ShaderMaterial).uniforms, n = (this.n = position.count), bones = figure.bones.data;
    this.colour = new Float32Array(n * 3); this.still = new Float32Array(n * 3); this.lift = new Float32Array(n); this.kind = new Uint8Array(n);
    const [a, b, hair, top, bottom, trim] = ["uSkinA", "uSkinB", "uHair", "uTop", "uBottom", "uTrim"].map((k) => numbers(own[k])), P = position.array, M = mark.array;
    for (let i = 0; i < n; i++) {
      const s = M[i * 4] / 255, kind = Math.floor(M[i * 4 + 2] / 8 + 0.01), hollow = (M[i * 4 + 1] / 255) * 2 - 1, big = M[i * 4 + 3] / 255 > 0.62, s2 = part(s * 91.7 + i * 0.6180339), s3 = part(s * 517.3 + i * 0.7548777);
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], mott = Math.max(0, Math.min(1, 0.5 + 0.32 * Math.sin(x * 31 + 2 * Math.sin(y * 17)) * Math.sin(y * 23 + z * 19) + (s2 - 0.5) * 0.42)), deep = soft(-0.9, 0.1, hollow), shade = 0.8 + 0.35 * mott;
      const eye = kind === WHITE || kind === IRIS, grain = (big && !eye ? 1.1 + 0.34 * s3 : 0.78 + 0.26 * s3) * (0.46 + 0.54 * soft(-0.9, 0.26, hollow));
      for (let k = 0; k < 3; k++) {
        const skin = a[k] + (b[k] - a[k]) * mott, bare = skin * ([0.82, 0.66, 0.6][k] * (1 - deep) + deep);
        this.colour[i * 3 + k] = grain * (kind === HAIR ? hair[k] + 0.05 * mott : kind === 2 ? top[k] * shade : kind === 6 ? bottom[k] * shade : kind === 7 ? trim[k] : kind === 5 ? bare * [0.95, 0.6, 0.6][k] : kind === IRIS ? [0.075, 0.04, 0.025][k] : kind === WHITE ? [0.66, 0.62, 0.58][k] : bare);
      }
      let up = 0; for (let k = 0; k < 4; k++) up += (weights.array[i * 4 + k] / 255) * bones[joints.array[i * 4 + k] * ROW + 16];
      this.lift[i] = up * soft(-0.6, 0.6, normal.array[i * 4 + 2] / 127); this.kind[i] = eye ? 2 : kind === 2 || kind === 6 || kind === 7 ? 1 : 0;
      this.still.set([mott, s2, s3], i * 3);
    }
  }
}

export class Pixels {
  private side = 0; private frame!: ImageData; private near!: Float32Array; private plate!: Uint8ClampedArray; private plateKey = ""; private grains: Grains | null = null;
  private readonly to: CanvasRenderingContext2D;
  /** `air`: with the light and the mist of the place. */
  constructor(private readonly canvas: HTMLCanvasElement, side: number, private readonly air = false) {
    const to = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
    if (!to) throw new Error("This device can't draw at all");
    this.to = to; this.size(side);
  }
  size(side: number) {
    this.side = this.canvas.width = this.canvas.height = side; this.plateKey = "";
    this.frame = this.to.createImageData(side, side); this.near = new Float32Array(side * side);
  }

  draw(s: Sight) {
    const { figure, U } = s, { data } = this.frame, V = (U.uView.value as THREE.Matrix4).elements, floor = (U.uFloor.value as number) > 0.5;
    if (this.grains?.figure !== figure) this.grains = new Grains(figure);
    this.behind(s); data.set(this.plate); this.near.fill(1e9);
    this.ground(s, V, floor);
    if ((U.uRise.value as number) > 0.95) this.things(s, V);
    this.body(s, V, floor, figure.bones.data, 0);
    if ((U.uEcho.value as number) > 0.02) this.body(s, V, floor, figure.ghost.data, U.uEcho.value as number);
    this.to.putImageData(this.frame, 0, 0);
  }

  /** The place itself. It is worked out again only when the camera has moved. */
  private behind({ B, crop, lit }: Sight) {
    const { to, side } = this, [a, b] = [B.tA, B.tB].map((t) => (t.value as THREE.Texture | null)?.image as HTMLImageElement | undefined), mix = B.uMix.value as number, above = B.uAbove.value as number, fog = numbers(B.uFar);
    const key = [a?.src, b?.src, mix.toFixed(2), above.toFixed(2), crop.x.toFixed(4), crop.y.toFixed(4), crop.size.toFixed(4), above > 0 ? fog.map((v) => v.toFixed(2)) : ""].join();
    if (key === this.plateKey) return;
    this.plateKey = key;
    const colour = `rgb(${fog.map((v) => Math.round(v * 200)).join(" ")})`, k = side / crop.size;
    to.globalAlpha = 1; to.fillStyle = colour; to.fillRect(0, 0, side, side);
    // past its edge the place goes on, mirrored
    const lay = (on: CanvasRenderingContext2D, img: HTMLImageElement, share: number) => { for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
      const x = (i - crop.x) * k, y = (j - crop.y) * k;
      if (x > side || y > side || x + k < 0 || y + k < 0) continue;
      on.globalAlpha = share; on.setTransform(i ? -k : k, 0, 0, j ? -k : k, i ? x + k : x, j ? y + k : y); on.drawImage(img, 0, 0, 1, 1); on.setTransform(1, 0, 0, 1, 0, 0);
    } };
    for (const [img, share, l] of [[a, mix < 1 ? 1 : 0, lit?.before], [b, mix, lit?.now]] as const) {
      if (!img?.naturalWidth || !share) continue;
      if (!this.air || !l) { lay(to, img, share); continue; }
      // each picture with its own light, before the two are laid over one another
      const own = share < 1 ? this.second() : to; lay(own, img, 1); flatAir(own, side, (u, v) => [(u - crop.x) * k, (v - crop.y) * k], l);
      if (own !== to) { to.globalAlpha = share; to.drawImage(own.canvas, 0, 0); }
    }
    if (above > 0) { to.globalAlpha = above; to.fillStyle = colour; to.fillRect(0, 0, side, side); }
    to.globalAlpha = 1; this.plate = to.getImageData(0, 0, side, side).data;
  }
  private other: CanvasRenderingContext2D | null = null;
  /** Another sheet as large as this one, for the picture that is on its way. */
  private second() { this.other ??= document.createElement("canvas").getContext("2d")!; const { canvas } = this.other; if (canvas.width !== this.side) canvas.width = canvas.height = this.side; return this.other; }

  /** Dark where the body touches the ground, and on a floor also where it stands in its own light. */
  private ground({ U, figure }: Sight, V: ArrayLike<number>, floor: boolean) {
    const { side } = this, { data } = this.frame, half = side / 2, see = (x: number, z: number) => { const w = V[3] * x + V[11] * z + V[15]; return [((V[0] * x + V[8] * z + V[12]) / w + 1) * half, (1 - (V[1] * x + V[9] * z + V[13]) / w) * half]; };
    for (const t of U.uTouch.value as THREE.Vector4[]) {
      if (t.w < 0.02) continue;
      const [cx, cy] = see(t.x, t.y), [ax, ay] = see(t.x + 0.1, t.y).map((v, i) => (v - [cx, cy][i]) * 10), [bx, by] = see(t.x, t.y + 0.1).map((v, i) => (v - [cx, cy][i]) * 10), d = ax * by - ay * bx, far = t.z * 2, rx = (Math.abs(ax) + Math.abs(bx)) * far, ry = (Math.abs(ay) + Math.abs(by)) * far;
      if (Math.abs(d) < 1e-3) continue;
      for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(side, cy + ry); y++) for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(side, cx + rx); x++) {
        const u = ((x - cx) * by - (y - cy) * bx) / d, v = ((y - cy) * ax - (x - cx) * ay) / d, keep = 1 - t.w * Math.exp(-(u * u + v * v) / (t.z * t.z)) * (floor ? 0.62 : 0.3), at = (y * side + x) * 4;
        data[at] *= keep; data[at + 1] *= keep; data[at + 2] *= keep;
      }
    }
    const sun = numbers(U.uSun); if (!floor || sun[1] < 0.2) return;
    // every third grain, moved along the light until it meets the floor
    const { array: P } = figure.grains.geometry.attributes.position, { array: J } = figure.grains.geometry.attributes.joints, { array: W } = figure.grains.geometry.attributes.weights, M = figure.bones.data, dark = this.near;
    for (let i = 0; i < P.length / 3; i += 3) {
      let x = 0, y = 0, z = 0;
      for (let k = 0; k < 4; k++) { const w = W[i * 4 + k] / 255, b = J[i * 4 + k] * ROW, px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2]; if (!w) continue; x += w * (M[b] * px + M[b + 1] * py + M[b + 2] * pz + M[b + 3]); y += w * (M[b + 4] * px + M[b + 5] * py + M[b + 6] * pz + M[b + 7]); z += w * (M[b + 8] * px + M[b + 9] * py + M[b + 10] * pz + M[b + 11]); }
      const [u, v] = see(x - (sun[0] / sun[1]) * y, z - (sun[2] / sun[1]) * y), X = u | 0, Y = v | 0;
      if (X < 0 || Y < 0 || X > side - 3 || Y > side - 3) continue;
      for (const at of [Y * side + X, Y * side + X + 1, (Y + 1) * side + X, (Y + 1) * side + X + 1, Y * side + X + 2]) if (dark[at] > 1e8) { dark[at] = 1e8; const p = at * 4; data[p] *= 0.5; data[p + 1] *= 0.5; data[p + 2] *= 0.52; }
    }
    dark.fill(1e9);
  }

  /** The chair, the wall, the mat, the weights: flat sides, nearest one wins. */
  private things({ kit, U }: Sight, V: ArrayLike<number>) {
    const { side, near } = this, { data } = this.frame, half = side / 2, lamps = lampsOf(U), out = [0, 0, 0];
    kit.updateMatrixWorld(true);
    kit.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      const g = m.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, T = g.attributes.uv?.array, I = g.index, E = m.matrixWorld.elements, plain = (m.material as THREE.ShaderMaterial).uniforms.uColour as { value: unknown } | undefined, colour = plain ? numbers(plain) : [0.36, 0.35, 0.33], wall = !plain;
      const corner = [0, 1, 2].map(() => ({ x: 0, y: 0, i: 0, u: 0, v: 0, a: 0, b: 0 }));
      for (let t = 0; t < (I ? I.count : P.length / 3); t += 3) {
        const id = [0, 1, 2].map((k) => (I ? I.getX(t + k) : t + k)), n0 = id[0] * 3, nx = E[0] * N[n0] + E[4] * N[n0 + 1] + E[8] * N[n0 + 2], ny = E[1] * N[n0] + E[5] * N[n0 + 1] + E[9] * N[n0 + 2], nz = E[2] * N[n0] + E[6] * N[n0 + 1] + E[10] * N[n0 + 2];
        let mx = 0, my = 0, mz = 0;
        id.forEach((v, k) => {
          const a = P[v * 3], b = P[v * 3 + 1], c = P[v * 3 + 2], x = E[0] * a + E[4] * b + E[8] * c + E[12], y = E[1] * a + E[5] * b + E[9] * c + E[13], z = E[2] * a + E[6] * b + E[10] * c + E[14], w = V[3] * x + V[7] * y + V[11] * z + V[15], q = corner[k];
          mx += x / 3; my += y / 3; mz += z / 3;
          q.x = ((V[0] * x + V[4] * y + V[8] * z + V[12]) / w + 1) * half; q.y = (1 - (V[1] * x + V[5] * y + V[9] * z + V[13]) / w) * half; q.i = 1 / w; q.u = (T ? T[v * 2] : 0) / w; q.v = (T ? T[v * 2 + 1] : 0) / w; q.a = a / w; q.b = b / w;
        });
        const [p, q, r] = corner, area = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); if (Math.abs(area) < 0.01) continue;
        const away = nx * (lamps.cam[0] - mx) + ny * (lamps.cam[1] - my) + nz * (lamps.cam[2] - mz) < 0, turn = wall && away ? -1 : 1;
        shine(out, colour, nx * turn, ny * turn, nz * turn, mx, my, mz, lamps, 0);
        const x0 = Math.max(0, Math.floor(Math.min(p.x, q.x, r.x))), x1 = Math.min(side - 1, Math.ceil(Math.max(p.x, q.x, r.x))), y0 = Math.max(0, Math.floor(Math.min(p.y, q.y, r.y))), y1 = Math.min(side - 1, Math.ceil(Math.max(p.y, q.y, r.y)));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const X = x + 0.5, Y = y + 0.5, a = ((q.x - X) * (r.y - Y) - (q.y - Y) * (r.x - X)) / area, b = ((r.x - X) * (p.y - Y) - (r.y - Y) * (p.x - X)) / area, c = 1 - a - b;
          if (a < 0 || b < 0 || c < 0) continue;
          const w = 1 / (a * p.i + b * q.i + c * r.i), at = y * side + x; if (w >= near[at]) continue;
          let bit = 0.86 + 0.28 * part(Math.sin(at * 12.9898) * 43758.5453);
          if (wall) {
            // squares that thin out towards the edges, and nearly all of them away when we look from behind it
            const u = (a * p.u + b * q.u + c * r.u) * w, v = (a * p.v + b * q.v + c * r.v) * w, gx = ((a * p.a + b * q.a + c * r.a) * w) / 0.036, gy = ((a * p.b + b * q.b + c * r.b) * w) / 0.036, bx = Math.floor(gx), by = Math.floor(gy), chance = part(Math.sin((bx * 7.13 + by * 41.7) * 12.9898) * 43758.5453), whole = soft(0, 0.3, Math.min(u, 1 - u, Math.min(v, 1 - v) * 1.25 + 0.06)), off = Math.max(Math.abs(gx - bx - 0.5), Math.abs(gy - by - 0.5));
            if (away ? chance > 0.16 * whole || off > 0.3 : chance > whole * 1.25 || off > 0.32 + 0.2 * soft(0.35, 0.95, whole)) continue;
            bit = 0.82 + 0.34 * part(chance * 77);
          }
          near[at] = w; const d = at * 4; data[d] = tone(out[0] * bit); data[d + 1] = tone(out[1] * bit); data[d + 2] = tone(out[2] * bit);
        }
      }
    });
  }

  /** The person. With `ghost`, only the outline of the right way, laid over the wrong one. */
  private body({ figure, U, crop }: Sight, V: ArrayLike<number>, floor: boolean, M: Float32Array, ghost: number) {
    const g = this.grains!, { side, near } = this, { data } = this.frame, half = side / 2, geo = figure.grains.geometry.attributes, P = geo.position.array, N = geo.normal.array, J = geo.joints.array, W = geo.weights.array;
    const lamps = lampsOf(U), rise = U.uRise.value as number, breath = U.uBreath.value as number, warm = numbers(U.uHot), pale = numbers(U.uGhostC), out = [0, 0, 0], al = [0, 0, 0], wet = !floor && !ghost && (U.uDay.value as number) < 2, time = U.uTime.value as number;
    // Closer up, the grains stand further apart. Each one reaches a little further, but gives way there to any grain of its own.
    const wide = crop.size < 0.72 ? 4 : 3, GIVE = 0.05;
    const spot = (at: number, r: number, gr: number, b: number, share: number) => { const d = at * 4; data[d] += (r - data[d]) * share; data[d + 1] += (gr - data[d + 1]) * share; data[d + 2] += (b - data[d + 2]) * share; };
    for (let i = 0; i < g.n; i++) {
      const s2 = g.still[i * 3 + 1], s3 = g.still[i * 3 + 2]; if (ghost && s3 > 0.42) continue;
      const nx = N[i * 4] / 127, ny = N[i * 4 + 1] / 127, nz = N[i * 4 + 2] / 127, l = g.lift[i] * breath, px = P[i * 3] + nx * l, py = P[i * 3 + 1] + ny * l, pz = P[i * 3 + 2] + nz * l;
      let x = 0, y = 0, z = 0, a = 0, b = 0, c = 0, glow = 0;
      for (let k = 0; k < 4; k++) {
        const w = W[i * 4 + k] / 255; if (!w) continue;
        const m = J[i * 4 + k] * ROW;
        x += w * (M[m] * px + M[m + 1] * py + M[m + 2] * pz + M[m + 3]); y += w * (M[m + 4] * px + M[m + 5] * py + M[m + 6] * pz + M[m + 7]); z += w * (M[m + 8] * px + M[m + 9] * py + M[m + 10] * pz + M[m + 11]);
        a += w * (M[m] * nx + M[m + 1] * ny + M[m + 2] * nz); b += w * (M[m + 4] * nx + M[m + 5] * ny + M[m + 6] * nz); c += w * (M[m + 8] * nx + M[m + 9] * ny + M[m + 10] * nz);
        const lit = M[m + 12]; if (lit) { const u = M[m + 13], v = M[m + 14], o = M[m + 15]; glow += w * lit * (u * u + v * v + o * o < 0.01 ? 1 : soft(-0.15, 0.65, nx * u + ny * v + nz * o)); }
      }
      // it gathers from the ground up
      if (rise < 1.2 && part(s2 * 7.3) > soft(0, 0.22, rise - (y * 0.34 + s3 * 0.22))) continue;
      const long = Math.hypot(a, b, c) || 1; a /= long; b /= long; c /= long;
      const vx = lamps.cam[0] - x, vy = lamps.cam[1] - y, vz = lamps.cam[2] - z, far = Math.hypot(vx, vy, vz), facing = (a * vx + b * vy + c * vz) / far;
      if (facing < -0.02) continue;
      const w = V[3] * x + V[7] * y + V[11] * z + V[15], X = (((V[0] * x + V[4] * y + V[8] * z + V[12]) / w + 1) * half) | 0, Y = ((1 - (V[1] * x + V[5] * y + V[9] * z + V[13]) / w) * half) | 0;
      if (ghost) {
        const edge = (1 - facing) ** 1.6, share = (0.1 + 0.62 * edge) * ghost, k = 255 * (0.35 + 1.2 * edge); if (share < 0.2 || X < 0 || Y < 0 || X >= side || Y >= side) continue;
        spot(Y * side + X, Math.min(255, pale[0] * k), Math.min(255, pale[1] * k), Math.min(255, pale[2] * k), share); continue;
      }
      if (X < 0 || Y < 0 || X > side - wide || Y > side - wide) continue;
      const at = Y * side + X; let seen = false;
      for (let v = 0; v < wide && !seen; v++) for (let u = 0; u < wide; u++) if (w + (u > 1 || v > 1 ? GIVE : 0) < near[at + u + v * side]) { seen = true; break; }
      if (!seen && !wet) continue;
      al[0] = g.colour[i * 3]; al[1] = g.colour[i * 3 + 1]; al[2] = g.colour[i * 3 + 2];
      shine(out, al, a, b, c, x, y, z, lamps, facing);
      if (glow > 0.06 && g.kind[i] < 2) {
        // a working muscle warms from inside; through cloth it shows as embers in the weave
        const hot = soft(0.06, 0.95, glow) * (g.kind[i] ? 0.85 : 1), more = g.kind[i] ? hot * hot * (0.1 + 0.42 * soft(0.45, 0.95, g.still[i * 3])) : hot * hot * 0.26;
        out[0] = out[0] * (1 + hot * 0.7) + warm[0] * more; out[1] = out[1] * (1 + hot * 0.3) + warm[1] * more * 0.8; out[2] = out[2] * (1 - hot * 0.05) + warm[2] * more * 0.6;
      }
      const r = tone(out[0]), gr = tone(out[1]), bl = tone(out[2]);
      if (seen) for (let v = 0; v < wide; v++) for (let u = 0; u < wide; u++) { const q = at + u + v * side, deep = w + (u > 1 || v > 1 ? GIVE : 0); if (deep < near[q]) { near[q] = deep; const d = q * 4; data[d] = r; data[d + 1] = gr; data[d + 2] = bl; } }
      // and again in the water, broken by it
      if (wet && s3 < 0.6 && y < 1.9) {
        const y2 = -y - 0.05, x2 = x + Math.sin(y2 * 46 + time * 1.7) * 0.012 * Math.min(1, -y2), w2 = V[3] * x2 + V[7] * y2 + V[11] * z + V[15], X2 = (((V[0] * x2 + V[4] * y2 + V[8] * z + V[12]) / w2 + 1) * half) | 0, Y2 = ((1 - (V[1] * x2 + V[5] * y2 + V[9] * z + V[13]) / w2) * half) | 0;
        if (X2 >= 0 && Y2 >= 0 && X2 < side && Y2 < side && near[Y2 * side + X2] > 1e8) spot(Y2 * side + X2, r, gr, bl, 0.4 * Math.exp(y2 * 0.75) * (0.6 + 0.4 * Math.sin(y2 * 90 + time * 2.1)));
      }
    }
  }
}

interface Lamps { sun: number[]; sunC: number[]; sky: number[]; ground: number[]; key: number[]; cam: number[]; sunny: number }
const lampsOf = (U: Uniforms): Lamps => ({ sun: numbers(U.uSun), sunC: numbers(U.uSunC), sky: numbers(U.uSkyC), ground: numbers(U.uGndC), key: numbers(U.uKeyC), cam: numbers(U.uCam), sunny: U.uSunny.value as number });
/** The shaders' light on one spot, without the shadow map: sun, sky, ground, a lamp near the camera, and a rim where the skin turns away. */
function shine(out: number[], al: readonly number[], a: number, b: number, c: number, x: number, y: number, z: number, l: Lamps, facing: number) {
  let vx = l.cam[0] - x, vy = l.cam[1] - y, vz = l.cam[2] - z; const far = Math.hypot(vx, vy, vz); vx /= far; vy /= far; vz /= far;
  // the lamp stands up and to the left of whoever looks
  const kx = vx + vz * 0.8, ky = vy + 0.6, kz = vz - vx * 0.8, k = Math.max(0, (a * kx + b * ky + c * kz) / Math.hypot(kx, ky, kz)), sun = a * l.sun[0] + b * l.sun[1] + c * l.sun[2], up = 0.55 + 0.45 * b, down = (0.5 - 0.5 * b) * 1.4;
  const rim = facing > 0 ? (1 - Math.min(1, facing)) ** 3 : 0, edge = soft(-0.35, 0.55, sun) * 0.85;
  for (let i = 0; i < 3; i++) {
    const direct = l.sunC[i] * l.sunny;
    out[i] = al[i] * (direct * Math.max(sun, 0) * 0.8 + l.sky[i] * up + l.ground[i] * down + l.key[i] * k * k * 1.7) + (direct * edge + l.sky[i] * 0.55) * rim * (0.35 + al[i]);
  }
}
