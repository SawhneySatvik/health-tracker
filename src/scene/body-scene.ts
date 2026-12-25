import * as THREE from "three";
import { loadBody, type BodyData } from "./body-data";
import { bodyVertex, foodVertex, GROUPS_MAX, pointFragment } from "./shaders";

/** What the camera leans towards, how tall a slice of the body it shows, and which way the body turns. */
type Shot = { y: number; tall: number; yaw: number };

const REST: Shot = { y: 0.09, tall: 1.72, yaw: 0 };
const UPPER = new Set(["chest", "abs", "biceps", "front_delts", "side_delts", "heart", "lungs", "obliques", "forearms", "brain"]);
const BEHIND = new Set(["glutes", "hamstrings", "lower_back", "lats", "traps", "rear_delts", "triceps", "calves"]);

const EMBER: [number, number, number] = [0.86, 0.25, 0.085];
const LOOK: Record<string, { tint: [number, number, number]; glow: number }> = {
  skin: { tint: [0.95, 0.6, 0.38], glow: 0.62 },
  bone: { tint: [1.0, 0.86, 0.66], glow: 0.26 },
  other: { tint: [0.72, 0.2, 0.08], glow: 0.62 },
  heart: { tint: [1.0, 0.17, 0.08], glow: 0.62 },
  lungs: { tint: [0.9, 0.62, 0.5], glow: 0.14 },
  brain: { tint: [1.0, 0.74, 0.46], glow: 0.34 },
};

const FOOD_POINTS = 4200;
const BPM = 64;
const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));

export class BodyScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
  private pivot = new THREE.Group();
  private body?: THREE.ShaderMaterial;
  private food?: THREE.ShaderMaterial;
  private foodTarget?: THREE.BufferAttribute;
  private data?: BodyData;
  private heat = new Float32Array(GROUPS_MAX);
  private goal = new Float32Array(GROUPS_MAX);
  private hold = 0;
  private shot: Shot = { ...REST };
  private want: Shot = { ...REST };
  private pointer = new THREE.Vector2();
  private lean = new THREE.Vector2();
  private last: string[] = ["chest", "front_delts", "triceps"];
  private feeding = -1;
  private early?: () => void;
  private frame = 0;
  private then = 0;
  private time = 0;
  private born = 0;
  private wide = true;
  private visible = true;
  private still: boolean;
  private abort = new AbortController();
  private watch: ResizeObserver;
  private seen: IntersectionObserver;

  constructor(private canvas: HTMLCanvasElement) {
    this.still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Throws where there is no WebGL. The caller shows words instead.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
    // Plain numbers, straight to the screen: the page behind has the same colour.
    this.renderer.setClearColor(new THREE.Color().setRGB(12 / 255, 8 / 255, 6 / 255, THREE.LinearSRGBColorSpace), 1);
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.scene.add(this.pivot);
    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(canvas);
    this.seen = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.wake(); });
    this.seen.observe(canvas);
    document.addEventListener("visibilitychange", this.wake);
    addEventListener("pointermove", this.point, { passive: true });
  }

  async load() {
    const data = await loadBody(this.abort.signal);
    this.data = data;
    const { meta } = data;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(data.position, 3));
    g.setAttribute("fibre", new THREE.BufferAttribute(data.fibre, 3, true));
    g.setAttribute("face", new THREE.BufferAttribute(data.normal, 3, true));
    g.setAttribute("along", new THREE.BufferAttribute(data.along, 1, true));
    g.setAttribute("group", new THREE.BufferAttribute(data.group, 1));
    // The file is shuffled, so its first part is a whole body too. Small screens draw less.
    g.setDrawRange(0, innerWidth < 700 ? Math.floor(meta.points * 0.62) : meta.points);
    const id = (n: string) => meta.groups.indexOf(n);
    const tint = Array.from({ length: GROUPS_MAX }, (_, i) => new THREE.Vector3(...(LOOK[meta.groups[i]]?.tint ?? EMBER)));
    const glow = Array.from({ length: GROUPS_MAX }, (_, i) => LOOK[meta.groups[i]]?.glow ?? 0.92);
    this.body = new THREE.ShaderMaterial({
      vertexShader: bodyVertex, fragmentShader: pointFragment,
      blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
      uniforms: {
        uTime: { value: 0 }, uAssemble: { value: this.still ? 2 : 0 }, uPixel: { value: 1 }, uBeat: { value: 0 }, uBreath: { value: 0 },
        uScale: { value: meta.scale }, uStill: { value: this.still ? 1 : 0 }, uFocus: { value: 0 }, uHeat: { value: this.heat }, uGlow: { value: glow }, uTint: { value: tint },
        uHeart: { value: new THREE.Vector3(...meta.centres.heart) }, uHeartId: { value: id("heart") }, uSkinId: { value: id("skin") }, uLungId: { value: id("lungs") },
      },
    });
    const points = new THREE.Points(g, this.body);
    points.frustumCulled = false;
    this.pivot.add(points);
    this.addFood();
    this.resize();
    this.born = performance.now();
    this.early?.(); // something was pressed before the body arrived
    this.wake();
  }

  /** Lights groups by name. Names the body does not have are ignored. Returns those it has. */
  light(names: string[]) {
    if (!this.data) { this.early = () => this.light(names); return names; }
    const have = names.filter((n) => this.data!.meta.groups.includes(n));
    if (!have.length) return have;
    this.last = have;
    this.goal.fill(0);
    for (const n of have) this.goal[this.data.meta.groups.indexOf(n)] = 1;
    this.hold = 5.5;
    this.want = this.aim(have);
    if (this.still) { this.heat.set(this.goal); this.shot = { ...this.want }; this.draw(0); }
    this.wake();
    return have;
  }

  /** The plate comes together, then flies into whatever was trained last. */
  feed() {
    if (!this.data || !this.foodTarget) { this.early = () => this.feed(); return this.last; }
    const { group, position, normal, meta } = this.data;
    const ids = new Set(this.last.map((n) => meta.groups.indexOf(n)));
    const pool: number[] = [];
    for (let i = 0; i < group.length && pool.length < FOOD_POINTS * 3; i++) if (ids.has(group[i])) pool.push(i);
    for (let i = 0; i < FOOD_POINTS; i++) {
      const j = pool[Math.floor(Math.random() * pool.length)] * 3;
      for (let c = 0; c < 3; c++) this.foodTarget.array[i * 3 + c] = position[j + c] * meta.scale + (normal[j + c] / 127) * 0.004;
    }
    this.foodTarget.needsUpdate = true;
    if (this.still) return this.light(this.last);
    this.feeding = 0;
    this.goal.fill(0);
    this.want = { ...REST, yaw: this.aim(this.last).yaw * 0.8 };
    this.wake();
    return this.last;
  }

  /** Lets everything cool down. */
  rest() {
    this.goal.fill(0);
    this.hold = 0;
    this.want = { ...REST };
    if (this.still) { this.heat.fill(0); this.shot = { ...REST }; this.draw(0); }
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.abort.abort();
    this.watch.disconnect();
    this.seen.disconnect();
    document.removeEventListener("visibilitychange", this.wake);
    removeEventListener("pointermove", this.point);
    this.scene.traverse((o) => { if (o instanceof THREE.Points) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
    this.renderer.dispose();
  }

  private aim(names: string[]): Shot {
    const c = this.data!.meta.centres;
    const y = names.reduce((s, n) => s + c[n][1], 0) / names.length;
    const back = names.filter((n) => BEHIND.has(n)).length > names.filter((n) => !BEHIND.has(n)).length;
    const upper = names.some((n) => UPPER.has(n)) && y > 0.1;
    return { y: upper ? 0.34 : 0.03, tall: upper ? 1.18 : 1.72, yaw: back ? 2.55 : -0.32 };
  }

  private addFood() {
    const p = new Float32Array(FOOD_POINTS * 3), tint = new Float32Array(FOOD_POINTS * 3), when = new Float32Array(FOOD_POINTS * 2);
    const disc = (r: number) => { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r; return [Math.cos(a) * d, Math.sin(a) * d]; };
    for (let i = 0; i < FOOD_POINTS; i++) {
      const k = i / FOOD_POINTS;
      let v: number[], c: number[];
      if (k < 0.2) { const a = Math.random() * 6.283, r = 0.185 + Math.random() * 0.012; v = [Math.cos(a) * r, 0.014 * Math.random(), Math.sin(a) * r]; c = [0.62, 0.56, 0.48]; } // rim of the plate
      else if (k < 0.58) { const [x, z] = disc(0.082), two = k < 0.39 ? 0 : 1; v = [x - 0.075 + two * 0.035, 0.012 + two * 0.013 + Math.random() * 0.005, z + 0.045 - two * 0.05]; c = Math.random() < 0.13 ? [0.42, 0.18, 0.06] : [0.92, 0.66, 0.36]; } // two rotis
      else if (k < 0.78) { const [x, z] = disc(0.056); const edge = Math.hypot(x, z) > 0.048; v = [x + 0.085, edge ? 0.045 * Math.random() : 0.034, z - 0.055]; c = edge ? [0.6, 0.55, 0.47] : [1.0, 0.68, 0.1]; } // a bowl of dal
      else { const e = Math.floor(((k - 0.78) / 0.22) * 3), a = Math.random() * 6.283, h = Math.random() * 2 - 1, s = Math.sqrt(1 - h * h) * Math.cbrt(Math.random()); v = [0.035 + e * 0.047 + Math.cos(a) * s * 0.022, 0.022 + h * 0.02, 0.085 - e * 0.022 + Math.sin(a) * s * 0.029]; c = [1.0, 0.94, 0.84]; } // three eggs
      const lean = 0.62, [x, y, z] = v; // tipped towards you, so you can see what is on it
      p.set([x, y * Math.cos(lean) - z * Math.sin(lean), y * Math.sin(lean) + z * Math.cos(lean)], i * 3); tint.set(c, i * 3); when.set([Math.random(), Math.random()], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("tint", new THREE.BufferAttribute(tint, 3));
    g.setAttribute("when", new THREE.BufferAttribute(when, 2));
    this.foodTarget = new THREE.BufferAttribute(new Float32Array(FOOD_POINTS * 3), 3);
    g.setAttribute("target", this.foodTarget);
    this.food = new THREE.ShaderMaterial({
      vertexShader: foodVertex, fragmentShader: pointFragment,
      blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
      uniforms: { uTime: { value: 0 }, uPixel: { value: 1 }, uPlate: { value: 0 }, uFly: { value: 0 }, uBody: { value: this.pivot.matrixWorld }, uPlateAt: { value: new THREE.Vector3() } },
    });
    const points = new THREE.Points(g, this.food);
    points.frustumCulled = false;
    points.rotation.set(0, 0, 0);
    this.scene.add(points);
  }

  private point = (e: PointerEvent) => {
    this.pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  };

  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.wide = w > 900;
    this.camera.aspect = w / h;
    // Beside the words on a laptop, in the middle on a phone.
    if (this.wide) this.camera.setViewOffset(w, h, -w * 0.19, 0, w, h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    const px = (h * ratio) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    for (const m of [this.body, this.food]) if (m) m.uniforms.uPixel.value = px;
    if (this.still) this.draw(0); else this.wake();
  }

  private wake = () => {
    if (this.frame || document.hidden || !this.visible || !this.body) return;
    if (this.still) { this.draw(0); return; }
    this.then = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  };

  private tick = (now: number) => {
    this.frame = 0;
    if (document.hidden || !this.visible) return;
    const dt = Math.min(0.05, (now - this.then) / 1000);
    this.then = now;
    this.time += dt;
    this.draw(dt);
    this.frame = requestAnimationFrame(this.tick);
  };

  private draw(dt: number) {
    if (!this.body || !this.food) return;
    const u = this.body.uniforms, t = this.time;
    if (!this.still) {
      u.uTime.value = t;
      // Real time, not counted frames: a slow phone must not wait a minute for the body to appear.
      u.uAssemble.value = Math.min(2, (performance.now() - this.born) / 2500);
      const b = (t * BPM / 60) % 1;
      u.uBeat.value = Math.exp(-Math.pow((b - 0.08) / 0.055, 2)) + 0.6 * Math.exp(-Math.pow((b - 0.32) / 0.07, 2)); // two knocks
      u.uBreath.value = 0.5 - 0.5 * Math.cos((t * 6.28318) / 4.6);

      if (this.feeding >= 0) {
        this.feeding += dt;
        const f = this.food.uniforms, s = this.feeding;
        f.uTime.value = t;
        f.uPlate.value = Math.min(1, s / 1.1);
        f.uFly.value = Math.max(0, Math.min(1, (s - 1.7) / 3.4));
        if (s > 2.9 && this.hold <= 0) { const meta = this.data!.meta; for (const n of this.last) this.goal[meta.groups.indexOf(n)] = 1; this.hold = 5; }
        if (s > 5.4) { this.feeding = -1; f.uPlate.value = 0; }
      }
      if (this.hold > 0) { this.hold -= dt; if (this.hold <= 0) { this.goal.fill(0); this.want = { ...REST }; } }
      for (let i = 0; i < GROUPS_MAX; i++) this.heat[i] = ease(this.heat[i], this.goal[i], this.goal[i] > this.heat[i] ? 3.2 : 0.7, dt);
      this.lean.lerp(this.pointer, 1 - Math.exp(-2.5 * dt));
      this.shot.y = ease(this.shot.y, this.want.y, 1.5, dt);
      this.shot.tall = ease(this.shot.tall, this.want.tall, 1.5, dt);
      this.shot.yaw = ease(this.shot.yaw, this.want.yaw, 1.6, dt);
    }
    u.uFocus.value = Math.max(...this.heat);
    const sway = this.still ? -0.3 : Math.sin(t * 0.21) * 0.52 + this.lean.x * 0.22;
    this.pivot.rotation.y = this.shot.yaw + sway * (this.want.yaw === 0 ? 1 : 0.5);
    this.pivot.updateMatrixWorld();
    const tall = this.shot.tall * (this.wide ? 1 : 1.06);
    const far = tall / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.position.set(0, this.shot.y - this.lean.y * 0.05 + 0.02, far);
    this.camera.lookAt(0, this.shot.y, 0);
    this.camera.updateMatrixWorld();
    this.food.uniforms.uPlateAt.value.set(this.wide ? -0.47 : -0.2, this.shot.y - tall * (this.wide ? 0.27 : 0.17), 0.25);
    this.renderer.render(this.scene, this.camera);
  }
}
