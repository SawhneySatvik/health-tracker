// The live body: one person in one place, moving by its own clock, drawn on a canvas of its own. The field shows that canvas as a picture.
import * as THREE from "three";
import { planOf, poseAt, restOf, type BodyMoment, type Person, type Skeleton, type Stage } from "@taal/body";
import type { Card, Order, Side, View } from "@taal/cards";
import type { Focus, Light, Live } from "@/field";
import { SWITCHES } from "@/switches";
import { Player, type Frame, type Tick } from "@/voice/player";
import { AIR_BACK_F, Air, type Lit } from "./air";
import { OVER, bodies, makeFigure, shader, type Figure, type Uniforms } from "./figure";
import { ByHand, Closer, NEAREST, Spin, mayScrub, placeOn } from "./hand";
import { Kit } from "./kit";
import { EYE, PLACES, film, still, type PlaceName, type V3 } from "./looks";
import { bonesOf, known } from "./parts";
import { Pixels } from "./pixels";
import { touched, type Skin, type Touched } from "./pick";
import { BACK_F, BACK_V, FLOOR_F, FLOOR_V } from "./shaders";
import { Plain, pointsOf, type Points } from "./plain";
import { Signs } from "./signs";
import { EVENED, Steady } from "./steady";
import { workingPart } from "./working";
import { mistaken, partsOf } from "./wrong";

/** `flat` is for a device with no 3D: the same person and the same movement, in small pixels on a plain canvas. */
export type Quality = "full" | "light" | "flat";
const SIZE = { full: { side: 1200, grains: 270000, smooth: 1, shade: 1280 }, light: { side: 860, grains: 95000, smooth: 0, shade: 768 }, flat: { side: 360, grains: 26000, smooth: 0, shade: 1 } } as const;
const TOWARDS = Math.PI / 2 - EYE.yaw;
/** How far the body is turned from facing us. It faces right, towards the moon, unless its left side is the one that works. */
const ROUND: Record<View, number> = { front: 0, three_quarter: 0.72, side: Math.PI / 2, back: Math.PI, above: 0.35 };
const GLIDE = 0.42, STEP = 1 / 30, FLAT_STEP = 1 / 20;
/** Milliseconds between pictures, all along, that no smaller picture will mend. */
const HOPELESS = 65;
/** This device has shown that 3D is not for it. The next page doesn't try again. */
let pixelsOnly = false;

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const soft = (t: number) => t * t * (3 - 2 * t);
const turnTo = (from: number, to: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
const f = <T,>(value: T) => ({ value });
/** Joint by joint, for knowing where the body is when someone has come close. */
const LIMBS = [["pelvis", "spine_03", "head"], ...["l", "r"].flatMap((s) => [["pelvis", `calf_${s}`, `foot_${s}`, `ball_${s}`], ["spine_03", `upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`]])];

/** How far the furthest joint of one pose is from the same joint in another, in metres. */
const apart = (a: Skeleton, b: Skeleton) => Math.max(...["head", "spine_03", "pelvis", "calf_l", "calf_r", "hand_l", "hand_r", "foot_l", "foot_r"].map((j) => Math.hypot(...a[j].at.map((v, i) => v - b[j].at[i]))));
/** Part of the way from one skeleton to another, for the short moments when the body has to be somewhere else at once. */
function between(a: Skeleton, b: Skeleton, t: number): Skeleton {
  const out: Skeleton = {};
  for (const [name, to] of Object.entries(b)) {
    const from = a[name] ?? to, d = from.turn.reduce((s, v, i) => s + v * to.turn[i], 0) < 0 ? -1 : 1;
    const q = to.turn.map((v, i) => from.turn[i] * d * (1 - t) + v * t), l = Math.hypot(...q) || 1;
    out[name] = { at: to.at.map((v, i) => from.at[i] + (v - from.at[i]) * t) as [number, number, number], turn: q.map((v) => v / l) as [number, number, number, number] };
  }
  return out;
}

const DARK: Lit = { floor: false, day: false, sunny: 1, sun: [0, 1, 0] };
export class LiveStage implements Stage {
  canvas: HTMLCanvasElement;
  player: Player | null = null;
  /** Whether the place behind moves. A page that has its own picture of the place switches it off right after making the stage, and saves the download. */
  films = true;
  private readonly gone = new AbortController(); private lost = false; private losers = new Set<(lost: boolean) => void>();
  private renderer: THREE.WebGLRenderer | null = null; private pixels: Pixels | null = null; private world = new THREE.Scene(); private back = new THREE.Scene(); private floor = new THREE.Scene(); private casts = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(EYE.wide, 1, 0.05, 60); private plain = new THREE.Camera(); private sunCam = new THREE.OrthographicCamera(-1.35, 1.35, 1.35, -1.35, 0.5, 9);
  private shadeMap: THREE.WebGLRenderTarget; private quality: Quality;
  private U: Uniforms; private B: Uniforms;
  private kit: Kit; private figure: Figure | null = null; private person: Person | null = null; private card: Card | null = null; private place: PlaceName = "lake"; private lightNow: Light = "night";
  private yaw = turnTo(0, TOWARDS + ROUND.three_quarter); private drag = 0; private above = 0; private crop = { x: 0, y: 0, size: 1 };
  private shown: Skeleton | null = null; private readonly steady = new Steady(); private from: Skeleton | null = null; private glide = 1; private last = ""; private lastThrough = 0; private breath = 0; private glow: Record<string, number> = {}; private echo = 0;
  private listeners: Record<"moment" | "rep" | "set_done", Set<(m: BodyMoment) => void>> = { moment: new Set(), rep: new Set(), set_done: new Set() }; private ticks = new Set<(t: Tick) => void>();
  private pictures = new Map<string, Picture>(); private raf = 0; private was = 0; private stale = true; private closed = false; private spot: [number, number, number, number] = [0.5, 0.5, 0.4, 0.8];
  private readonly spin = new Spin(); private readonly closer = new Closer(); private hand: ByHand | null = null; private asked: View | null = null; private explains = false; private hushed: boolean | null = null; private spotNear: Focus | null = null; private readonly signs: Signs | null; private readonly air: Air | null = null;
  private touches: THREE.Vector4[] = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0.1, 0)); private lamps: Record<string, THREE.Vector3>; private lampsTo: Record<string, V3> = {}; private slow = { ms: 0, frames: 0 }; private cut = 0; private leaving = false; private readonly water = f(0); private readonly lit: { before: Lit; now: Lit } = { before: DARK, now: DARK };

  constructor(quality: Quality = "full") {
    this.quality = quality; this.closer.most = NEAREST[quality]; this.signs = SWITCHES.body ? new Signs() : null;
    const size = SIZE[quality];
    this.canvas = document.createElement("canvas");
    if (quality === "flat") this.pixels = new Pixels(this.canvas, size.side, SWITCHES.places);
    else {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: SWITCHES.body && quality === "full", alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
      const { signal } = this.gone, { canvas } = this;
      // Only while this is the canvas on show: one that is too slow is let go on purpose, and the pixels have already taken its place.
      canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (this.canvas === canvas) this.lose(true); }, { signal }); canvas.addEventListener("webglcontextrestored", () => { if (this.canvas !== canvas) return; this.stale = true; this.lose(false); }, { signal });
      this.renderer.setPixelRatio(1); this.renderer.setSize(size.side, size.side, false); this.renderer.autoClear = false;
    }
    this.shadeMap = new THREE.WebGLRenderTarget(size.shade, size.shade, { depthTexture: new THREE.DepthTexture(size.shade, size.shade, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const eye = new THREE.Vector3(Math.cos(EYE.yaw) * Math.cos(EYE.pitch), Math.sin(EYE.pitch), Math.sin(EYE.yaw) * Math.cos(EYE.pitch)).multiplyScalar(EYE.far); eye.y += EYE.mid;
    this.camera.position.copy(eye); this.camera.lookAt(0, EYE.mid, 0); this.camera.updateMatrixWorld();
    const v = () => new THREE.Vector3();
    this.lamps = { sun: v(), sunC: v(), skyC: v(), gndC: v(), keyC: v(), fog: v() };
    this.U = {
      uView: f(new THREE.Matrix4()), uCam: f(this.camera.position), uSun: f(this.lamps.sun), uSunC: f(this.lamps.sunC), uSkyC: f(this.lamps.skyC), uGndC: f(this.lamps.gndC), uKeyC: f(this.lamps.keyC), uSunny: f(1), uDay: f(0),
      uHot: f(new THREE.Vector3(1, 0.62, 0.34)), tShade: f(this.shadeMap.depthTexture), uShadeM: f(new THREE.Matrix4()), uTime: f(0), uBreath: f(0), uScale: f(1), uPx: f(1), uMin: f(1), uGrain: f(quality === "full" ? 1.06 : 1.4), uRise: f(9), uFlow: f(0),
      uEcho: f(0), uGhostC: f(new THREE.Vector3(0.95, 0.76, 0.58)), uTouch: f(this.touches), uFloor: f(0), uGloss: f(0),
    };
    this.B = { tA: f(null), tB: f(null), uMix: f(0), uAbove: f(0), uFar: f(this.lamps.fog), uCrop: f(new THREE.Vector3(0, 0, 1)) };
    const quad = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    if (SWITCHES.places && quality !== "flat") { this.air = new Air(this.U, quality === "full" ? 150 : 70); this.U.uGloss.value = 1; this.world.add(this.air.motes); }
    const behind = new THREE.Mesh(quad, shader(BACK_V, this.air ? AIR_BACK_F(quality === "full") : BACK_F, { ...this.B, ...this.air?.uniforms }, { depthTest: false, depthWrite: false })); behind.frustumCulled = false; this.back.add(behind);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.5, 48).rotateX(-Math.PI / 2), shader(FLOOR_V, FLOOR_F, this.U, { ...OVER, depthTest: false })); disc.frustumCulled = false; disc.name = "plain"; this.floor.add(disc);
    this.kit = new Kit(this.U); this.world.add(this.kit.solid); this.casts.add(this.kit.shade);
    this.raf = requestAnimationFrame(this.tick);
  }

  private lose(lost: boolean) { if (this.lost === lost || this.closed) return; this.lost = lost; for (const tell of this.losers) tell(lost); }
  /** The graphics card can drop the picture, on a phone most of all when another app wants it, and give it back later. Said at both, so that a page never shows a body that has stopped. */
  onLost(tell: (lost: boolean) => void) { this.losers.add(tell); if (this.lost) tell(true); return () => void this.losers.delete(tell); }

  // ---- what the page asks for

  async open(o: { person: Person; place: string; light: Light; quality?: Quality }) {
    this.lighting(o.place in PLACES ? (o.place as PlaceName) : "lake", o.light, true);
    const size = SIZE[this.quality], [source] = await Promise.all([bodies(), this.picture(this.place, this.lightNow).ready]);
    if (this.closed) return;
    this.dress(makeFigure(source, o.person, size.grains, size.smooth, this.U));
  }
  /** Another person, or the same one changed. The movement goes on. */
  async wear(person: Person) { const source = await bodies(), size = SIZE[this.quality]; if (!this.closed) this.dress(makeFigure(source, person, size.grains, size.smooth, this.U)); }
  private dress(next: Figure) {
    if (this.figure) { this.world.remove(this.figure.solid, this.figure.grains, this.figure.mirror, this.figure.echo); this.casts.remove(this.figure.shade); if (this.figure.ground) this.floor.remove(this.figure.ground.disc); this.figure.close(); }
    this.figure = next; this.person = next.person; this.shown = this.from = null; this.glide = 1; this.steady.forget();
    if (this.air) { const m = next.mirror.material as THREE.ShaderMaterial; m.depthTest = true; m.uniforms.uTime = this.water; } // a mat hides what lies below it, and for someone who asked for less movement the water is still
    this.world.add(next.solid, next.grains, next.mirror, next.echo); this.casts.add(next.shade); if (next.ground) this.floor.add(next.ground.disc); this.floor.getObjectByName("plain")!.visible = !next.ground; this.stale = true;
  }
  /** Moves to another place or another time of day. */
  lighting(place: PlaceName, light: Light, atOnce = false) {
    if (!atOnce && place === this.place && light === this.lightNow) return;
    this.place = place; this.lightNow = light;
    const l = PLACES[place][light], p = this.picture(place, light);
    this.lampsTo = { sun: l.sun, sunC: l.sunC, skyC: l.skyC, gndC: l.gndC, keyC: l.keyC, fog: l.fog };
    // a change that is hardly under way keeps what it came from
    if (this.B.uMix.value > 0.5 || !this.B.tA.value) this.lit.before = this.lit.now; this.lit.now = { floor: PLACES[place].ground === "floor", day: light === "day", sunny: l.sunny, sun: l.sun }; if (atOnce) this.lit.before = this.lit.now; this.air?.light(this.lit.before, this.lit.now);
    this.B.tA.value = this.B.uMix.value > 0.5 || !this.B.tA.value ? (this.B.tB.value ?? p.map) : this.B.tA.value;
    this.B.tB.value = p.map; this.B.uMix.value = atOnce ? 1 : 0;
    if (atOnce) for (const k in this.lamps) this.lamps[k].set(...this.lampsTo[k]);
    for (const [key, x] of this.pictures) x.play(key === `${place}-${light}`);
    this.stale = true;
  }
  play(card: Card, o: { reps: number; sets?: number; rest?: number; side?: Side; speed?: number; range?: Record<string, number>; hold?: { moment: string; seconds: number } }) {
    this.card = card;
    this.player = new Player({ card, reps: o.reps, sets: o.sets ?? 1, rest: o.rest ?? 30, side: o.side, speed: o.speed, hold: o.hold }, (t) => {
      for (const tell of this.ticks) tell(t);
      const name = t.tick === "moment" || t.tick === "rep" || t.tick === "set_done" ? t.tick : null;
      if (name && this.player) for (const tell of this.listeners[name]) tell(this.player.now());
    });
    Object.assign(this.player.range, o.range ?? {});
    this.drag = 0; this.spin.stop(); this.closer.gone(); this.hand = this.asked = null; this.explains = false; this.stale = true;
  }
  /** Another movement in another place, at once. The field keeps the old picture and breaks it up into this one. */
  become(card: Card, place: PlaceName) { this.lighting(place, this.lightNow, true); this.shown = this.from = null; this.play(card, { reps: 999 }); this.player!.start(); }
  /** Gets the picture of a place ready before it is needed. */
  async soon(place: PlaceName) { await this.picture(place, this.lightNow).ready; }
  /** Where the body stands now. */
  get where() { return this.place; }
  obey(order: Order) {
    if ("view" in order && order.view) { this.drag = 0; this.spin.stop(); this.asked = null; }
    this.hand = null; this.explains = (order.do === "show" && order.loop !== "whole") || order.do === "explain"; this.player?.obey(order);
  }
  now(): BodyMoment { const at = this.hand && this.player ? { ...this.player.now(), ...this.hand.clock, holding: !this.hand.runs } : this.player?.now(); return at ?? { move: "", moment: "", through: 0, rep: 0, side: "both", view: "three_quarter", speed: 1, holding: true, at: Date.now() }; }
  on(what: "moment" | "rep" | "set_done", tell: (m: BodyMoment) => void) { this.listeners[what].add(tell); return () => void this.listeners[what].delete(tell); }
  onTick(tell: (t: Tick) => void) { this.ticks.add(tell); return () => void this.ticks.delete(tell); }
  /** Turns the body under a finger or a mouse. It stays turned until the coach asks for a side. */
  turn(by: number) { this.drag += by; if (!SWITCHES.body) { this.stale = true; return; } this.yaw += by; this.spin.moved(by, performance.now()); }

  // ---- a hand on the body. Pages use these through src/screens/body

  /** A finger is on the body: it follows the finger, and turns on a little once `letGo` is called. `calm` stops it at once. */
  grab() { this.spin.grab(performance.now()); }
  letGo(calm = false) { this.spin.letGo(performance.now(), calm); }
  /** Turns by this much and gets there softly, for a key. */
  step(by: number) { this.spin.stop(); this.drag += by; }
  /** Comes closer, or steps back below 1, towards a spot of the picture from 0 to 1. `from` is where that spot was when fingers moved it. */
  come(times: number, u: number = this.middle[0], v: number = this.middle[1], from?: readonly [number, number]) { if (!this.hushed) this.closer.by(times, u, v, from); }
  /** As far away as the page opened. */
  stepBack() { this.closer.back(); }
  /** Back to how the page or the coach had it: the side, and the distance. */
  home() { this.spin.stop(); this.drag = 0; this.closer.back(); if (this.asked) { this.player?.look(this.asked); this.asked = null; } }
  /** Looks from the front, the side or the back. It stays so until the coach asks for a side, or `home`. */
  face(view: View) { if (!this.player) return; this.asked ??= this.player.frame.view; this.player.look(view); this.spin.stop(); this.drag = 0; }
  /** The side we look at now, however it came to be so. Null: something in between, or from above. */
  get facing(): "front" | "side" | "back" | null {
    const f = this.player?.frame; if (!f || f.view === "above") return null;
    const round = Math.abs(turnTo(0, ROUND[f.view] * (f.clock.side === "left" ? -1 : 1) + this.drag)); return round < 0.3 ? "front" : round > Math.PI - 0.3 ? "back" : Math.abs(round - Math.PI / 2) < 0.3 ? "side" : null;
  }
  /** How close we are: 1 is the whole picture. */
  get near() { return this.closer.now.times; }
  /** Whether the slider may move the body now. Never while someone counts a set, and never beside warning signs. */
  get free() { return Boolean(this.player && this.card && !this.hushed && (this.hand || mayScrub(this.player, this.ticks.size > 0))); }
  /**
   * Goes to a place in one repetition of the card, from 0 to 1. The body's own clock is held meanwhile: it neither ticks nor counts.
   * `null` gives the body back to that clock, where it was. False: not now.
   */
  scrub(u: number | null): boolean {
    if (u === null) { const { hand } = this; this.hand = null; hand?.letGo(); return true; }
    if (!this.free) return false;
    (this.hand ??= new ByHand(this.card!, this.player!, u)).to(u); return true;
  }
  /** Lets the repetition run on to its end from where the hand left it. Nothing is counted. */
  roll(): boolean { if (!this.free) return false; const f = this.player!.frame; (this.hand ??= new ByHand(this.card!, this.player!, placeOn(this.card!, f.clock.moment, f.clock.through))).run(); return true; }
  /** Where in the repetition the body is, from 0 to 1, whoever moves it. */
  get along(): number { const f = this.player?.frame; return this.hand?.place ?? (f && this.card ? placeOn(this.card, f.clock.moment, f.clock.through) : 0); }
  /** Whether the body moves by itself, so that a button can say Play or Pause. */
  get rolls() { return this.hand ? this.hand.runs : this.player?.frame.phase === "moving"; }
  /** The movement it shows now. */
  get plays(): string | null { return this.card?.id ?? null; }
  /** Danger, or a list of warning signs, is open: no signs on the body, no coming closer, no slider. A page that never says it is calm gets no signs at all: on a page about pain, or beside a warning, they would say something false. */
  hush(on: boolean) { this.hushed = on; if (on) { this.scrub(null); this.closer.back(); } }
  /** The signs that can be seen on the body, told each time they change. */
  onSigns(tell: Parameters<Signs["onChange"]>[0]) { return this.signs?.onChange(tell) ?? (() => {}); }
  /** The middle of the part of the picture that a page can show. On a laptop the left of it melts into the page. */
  private get middle(): readonly [number, number] { return this.seen < 1 ? [0.5, this.seen * 0.5] : [0.58, 0.5]; }

  /** What is drawn at a spot of the picture, from 0 to 1 from its top left corner. `around` is how far to look when nothing is right there. */
  touch(u: number, v: number, around = 0): Touched | null {
    if (!this.figure || this.U.uRise.value < 1) return null;
    const skins = this.figure.solid.children.map((m): Skin => { const { attributes: a, index } = (m as THREE.Mesh).geometry; return { positions: a.position.array, normals: a.normal.array, joints: a.joints.array, weights: a.weights.array, indices: index!.array }; });
    const hit = touched(skins, this.figure.bones.data, (this.U.uView.value as THREE.Matrix4).elements, u * 2 - 1, 1 - v * 2, around * 2);
    return hit && { ...hit, joints: restOf(this.person!).joints };
  }
  /** How much of the picture, from its top, the page can show. The rest breaks up into the page. */
  room(seen: number) { this.seen = Math.max(0.45, Math.min(1, seen)); }
  private seen = 1;
  private plain_: Plain | null = null; private with_: { card: Card; mistake?: string; delay: number; points?: () => Points | null } | null = null; private wrongly = 0; private trail: { t: number; now: Skeleton }[] = []; private aside = 0; private kept: Points | null = null;
  /**
   * A plain figure beside the coach that does the same movement, a little later, and with a common mistake if one is named. Or, with `points`, whatever a camera sees.
   * Calling it again changes it without a jump. `null` takes it away.
   */
  beside(o: { card: Card; mistake?: string; delay?: number; points?: () => Points | null } | null) {
    if (o && !this.plain_) { this.plain_ = new Plain(this.U); this.world.add(this.plain_.dots); this.plain_.shown = 0; }
    if (!o || o.card !== this.with_?.card) this.trail = [];
    this.with_ = o && { ...o, delay: o.delay ?? 0 };
  }
  /** Where the plain figure stands, seen from the camera: to the left of the coach and a step behind, so that arms held out in front pass each other. */
  private get left(): readonly [number, number, number] { const e = this.camera.matrixWorld.elements, on = soft(Math.min(1, this.aside)), far = -0.76 * on, back = -0.42 * on; return [e[0] * far + e[8] * back, 0, e[2] * far + e[10] * back]; }
  private company(frame: Frame, dt: number) {
    const { plain_: plain, with_: who, U } = this; if (!plain) return;
    this.aside += ((who ? 1 : 0) - this.aside) * (this.stale ? 1 : ease(3, dt)); if (!who && this.aside < 0.01) this.aside = 0;
    plain.shown = Math.min(1, this.aside * 1.2) * (U.uRise.value > 0.9 ? 1 : 0); if (plain.shown < 0.01) return;
    if (who?.points) { this.kept = who.points() ?? (this.kept && (Object.fromEntries(Object.entries(this.kept).map(([j, p]) => [j, [p[0], p[1], p[2], p[3] * 0.9]])) as unknown as Points)); plain.light({}); }
    else if (who) {
      const person = this.person!, right = poseAt(who.card, frame.clock, person, frame.range), bad = who.card.mistakes.find((m) => m.id === who.mistake); this.wrongly += ((bad ? 1 : 0) - this.wrongly) * ease(4, dt); if (bad) this.lastBad = bad.id;
      const now = this.wrongly > 0.01 && this.lastBad ? between(right, poseAt(mistaken(who.card, this.lastBad), frame.clock, person), this.wrongly) : right, t = U.uTime.value as number;
      this.trail.push({ t, now }); while (this.trail.length > 2 && this.trail[1].t <= t - who.delay) this.trail.shift();
      this.kept = pointsOf(this.trail[0].now); const off = bad ? Math.min(1, Math.max(0, apart(right, now) / 0.10)) : 0, lit: Record<string, number> = {}; if (bad) for (const p of partsOf(who.card, bad.id)) lit[p] = off; plain.light(lit);
    }
    if (this.kept) plain.set(this.kept, this.yaw, this.left, this.canvas.width, this.crop.size);
  }
  private lastBad = "";
  /** The body gathers out of grains, from the ground up. */
  rise() { this.U.uRise.value = 0; }
  /** What the field shows. */
  readonly live: Live = undefined as unknown as Live;

  // ---- each frame

  private tick = (t: number) => {
    if (this.closed) return;
    this.raf = requestAnimationFrame(this.tick);
    const ms = Math.min(250, t - this.was); this.was = t;
    if (!document.hidden) { this.byHand(ms); this.player?.step(ms); this.judge(ms); }
  };
  /** The turn that goes on after a finger, and the repetition that someone moves. Once the coach or the page starts the body again, the hand has nothing to say. */
  private byHand(ms: number) {
    const by = this.spin.step(ms / 1000), { hand } = this; this.drag += by; this.yaw += by;
    if (!hand) return;
    if (hand.over) { this.hand = null; return; }
    // a page that only shows a movement goes on showing it, from the very pose where the repetition ends
    if (hand.step(ms / 1000, this.player!.now().speed) && !this.ticks.size) { this.hand = null; this.player!.carryOn(); }
  }
  /** Two slow seconds in all, and a screen that can't keep up gets a smaller picture, once or twice, and never goes back and forth. One that is hopeless gets the pixels. */
  private judge(ms: number) {
    const { slow } = this;
    if (ms > 24) { slow.ms += ms; slow.frames++; } else if (slow.ms > 8) { slow.ms -= 8; slow.frames *= slow.ms / (slow.ms + 8); }
    if (slow.ms < 2_000 || slow.frames < 12 || this.leaving) return;
    const each = slow.ms / slow.frames; this.slow = { ms: 0, frames: 0 };
    if (this.renderer && this.shown && each > HOPELESS) { this.leaving = true; void this.plainer(); return; }
    if (this.cut > 1) return;
    this.cut++;
    const side = Math.round(SIZE[this.quality].side * (1 - 0.2 * this.cut));
    this.renderer?.setSize(side, side, false); this.pixels?.size(side);
    if (this.figure) this.figure.grains.geometry.setDrawRange(0, Infinity);
    this.stale = true;
  }

  /** Leaves 3D behind. The movement goes on where it was, on another canvas. */
  private async plainer() {
    const place = new Picture(still(this.place, this.lightNow), null, () => {}); await place.ready;
    if (this.closed || !this.renderer) return place.close();
    const old = this.renderer; pixelsOnly = true; this.renderer = null; this.quality = "flat"; this.closer.most = NEAREST.flat; this.cut = 0;
    this.canvas = document.createElement("canvas"); this.pixels = new Pixels(this.canvas, SIZE.flat.side, SWITCHES.places); this.live.canvas = this.canvas;
    for (const p of this.pictures.values()) p.close();
    this.pictures.clear(); this.pictures.set(`${this.place}-${this.lightNow}`, place); this.B.tA.value = null; this.lighting(this.place, this.lightNow, true);
    old.dispose(); old.forceContextLoss(); this.leaving = false;
    if (this.person) { const at = this.shown; await this.wear(this.person); this.shown = at; }
  }

  private skeleton(frame: Frame, card: Card, dt: number): { now: Skeleton; right: Skeleton | null } {
    const person = this.person!, range = frame.range, wrong = frame.mistake, clock = frame.clock;
    const target = poseAt(wrong ? mistaken(card, wrong) : card, clock, person, wrong ? undefined : range);
    const key = [card.id, wrong ?? "", clock.side, JSON.stringify(range)].join(), index = card.moments.findIndex((m) => m.id === clock.moment) + clock.through, jumped = key !== this.last || (!this.hand && Math.abs(index - this.lastThrough) > 0.34);
    if (jumped && this.shown) { this.from = this.shown; this.glide = 0; }
    if (jumped) this.steady.forget();
    const even = EVENED.has(card.id) ? this.steady.next(target, dt) : target;
    this.last = key; this.lastThrough = index;
    this.glide = Math.min(1, this.glide + dt / GLIDE);
    const now = this.from && this.glide < 1 ? between(this.from, even, soft(this.glide)) : even;
    this.shown = now;
    return { now, right: wrong ? poseAt(card, clock, person, range) : null };
  }

  /** The part of the picture to show, so the whole movement fits and small ones come closer. */
  /** The side that does the work, where only one does. */
  private works(card: Card, { clock }: Frame, part: string) { return SWITCHES.body ? workingPart(card, clock.moment, clock.side, part) : part; }
  /** On a phone: how far to step back, so that all of the movement stands in the part of the picture that can be seen, from the highest hand to the feet. In shares of the whole picture. */
  private whole(seen: number, b: { top: number; foot: number; x: number; wide: number }): { x: number; y: number; size: number } {
    // under the row with the name, as long as there is room for it
    const long = b.foot - b.top, under = this.aside > 0.01 ? Math.min(0.18, 64 / Math.max(innerWidth, innerHeight / 2)) : Math.min(0.12, 40 / Math.max(innerWidth, innerHeight / 2)), water = PLACES[this.place].ground === "water", least = Math.max(b.wide / 0.88, 0.62 / (seen + 0.08));
    const moon = water && long > b.wide * 0.75 && long > 0.3, size = Math.min(water ? 1.55 : 1.65, Math.max(least, moon ? b.foot / (seen - 0.01) : long / (seen - under - 0.01)));
    const spare = seen - long / size, y = moon ? 0 : b.top - size * (spare > under ? under + (spare - under) / 2 : Math.max(0.02, spare));
    // on the lake nothing may come in from the right, or there would be a second moon
    const x = b.x - size * (0.43 + 0.07 * soft(Math.min(1, Math.max(0, (b.wide / size - 0.55) / 0.25))));
    return { x: water ? Math.min(x, 1.25 - size) : x, y: water ? Math.max(0, y) : y, size };
  }
  private aim(frame: Frame, card: Card, yaw: number, dt: number) {
    const plan = planOf(card, this.person!, frame.clock.side, frame.range), part = frame.light && known(frame.light) ? bonesOf(frame.light) : [], tall = restOf(this.person!).size, heavy = SWITCHES.body && card.kit.includes("dumbbells");
    let low = [9, 9], high = [-9, -9];
    const c = Math.cos(yaw), s = Math.sin(yaw), p = new THREE.Vector3(), see = (at: readonly number[], room: number) => {
      p.set(c * at[0] + s * at[2], at[1], c * at[2] - s * at[0]).project(this.camera);
      low = [Math.min(low[0], p.x - room), Math.min(low[1], p.y - room)]; high = [Math.max(high[0], p.x + room), Math.max(high[1], p.y + room)];
    };
    for (const stand of plan.stands) for (const [name, b] of Object.entries(stand.bones)) if (name !== "Root") see((b as { at: readonly number[] }).at, (name === "head" ? 0.17 : heavy && name.startsWith("hand_") ? 0.13 : 0.06) * tall);
    for (const at of this.kit.corners) see(at, 0);
    if (this.aside > 0.01) { const [x, , z] = this.left; for (const stand of plan.stands) for (const name of ["head", "hand_l", "hand_r", "foot_l", "foot_r", "pelvis"]) { const a = (stand.bones as unknown as Skeleton)[name].at; p.set(c * a[0] + s * a[2] + x, a[1], c * a[2] - s * a[0] + z).project(this.camera); low = [Math.min(low[0], p.x - 0.05), Math.min(low[1], p.y - 0.05)]; high = [Math.max(high[0], p.x + 0.05), Math.max(high[1], p.y + 0.05)]; } }
    const low0 = low[1], high0 = high[1], body = { x: (low[0] + high[0]) / 2, y: (low[1] + high[1]) / 2 - (PLACES[this.place].ground === "water" ? 0.09 : 0.02), w: high[0] - low[0], h: high[1] - low[1] };
    let size = Math.max(0.6, Math.min(1, Math.max(body.w, body.h) * 0.5 * 1.3)), x = body.x, y = body.y;
    if (part.length && this.shown) { low = [9, 9]; high = [-9, -9]; for (const b of part) if (this.shown[b]) see(this.shown[b].at, 0.1); const mid = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2]; size = Math.max(0.5, size * 0.72); x = x + (mid[0] - x) * 0.7; y = y + (mid[1] - y) * 0.7; }
    const { seen } = this, moon = PLACES[this.place].ground === "water" && !part.length && size > 0.68 && body.h > body.w * 0.75;
    // Standing or sitting up on the lake, the moon stays in the picture. Someone lying down is looked at from closer. Where only the top of it can be seen, we step back until the feet are in that part.
    if (moon) size = Math.max(size, 0.88, seen < 1 ? (0.5 - low0 * 0.5) / (seen - 0.02) : 0); else if (seen < 1) size = size / (seen + 0.08);
    size = Math.min(1.18, size); // any wider and a second moon comes in from the side
    const beside = soft(Math.min(1, this.aside));
    // Two people side by side fill the picture. Past its edge there is only a mirror of it: a wall can go on like that, a floor and a moon can't.
    if (this.aside > 0.01 && seen === 1) size = Math.min(size, 1.18 - 0.07 * beside);
    // Beside the words the left of the picture melts away, so a wide movement stands further to the right and a little smaller.
    // The picture is as high as the page and its middle lies three quarters across, so on a narrow laptop its right edge is cut off.
    const edge = SWITCHES.body ? Math.min(0.97, 0.49 + innerWidth / (4 * innerHeight)) : 0.98, left = SWITCHES.body ? 0.29 : 0.32;
    const wide = seen < 1 ? 0 : soft(Math.max(0, Math.min(1, (body.w * 0.5 / size - 0.42) / 0.2))); size = Math.min(this.aside > 0.01 && seen === 1 ? 1.11 : 1.18, Math.max(size, wide * body.w * 0.5 / (edge - left)));
    const middle = seen < 1 ? 0.43 : 0.57 + ((edge + left) / 2 - 0.57) * wide, y0 = moon ? (seen < 1 ? 0 : 0.015) : 0.5 - y * 0.5 - (size * seen) / 2, x0 = x * 0.5 + 0.5 - size * middle;
    const to = { x: seen < 1 ? x0 : Math.max(SWITCHES.body ? -0.09 - 0.12 * wide : -0.09, Math.min(1 - size, x0)), y: SWITCHES.body && size > 1 && seen === 1 && PLACES[this.place].ground !== "water" ? 1 - size : Math.max(0, seen < 1 ? y0 : Math.min(1 - size, y0)), size }, k = this.stale ? 1 : ease(2.4, dt);
    if (SWITCHES.body && seen < 1 && !(part.length && this.shown)) Object.assign(to, this.whole(seen, { top: 0.5 - high0 * 0.5, foot: 0.5 - low0 * 0.5, x: x * 0.5 + 0.5, wide: body.w * 0.5 }));
    this.crop.x += (to.x - this.crop.x) * k; this.crop.y += (to.y - this.crop.y) * k; this.crop.size += (to.size - this.crop.size) * k;
    const q = this.crop, at = (v: number, o: number) => (v - o) / q.size;
    const goal = [at(body.x * 0.5 + 0.5, q.x), at(0.5 - body.y * 0.5, q.y), Math.min(0.62, (Math.max(body.w, body.h) * 0.25 * 1.05) / q.size), PLACES[this.place].keeps];
    this.spot = this.spot.map((v, i) => v + (goal[i] - v) * k) as typeof this.spot;
  }

  /** The crop, as close as someone has come, and where the person is in it. The body can't leave it. */
  private nearer(dt: number, now: Skeleton) {
    const { crop, closer } = this; this.spotNear = null; if (closer.wanted === 1 && closer.now.times === 1) return crop;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), p = new THREE.Vector3(), at = (name: string): [number, number] => { const [x, y, z] = now[name].at; p.set(c * x + s * z, y, c * z - s * x).project(this.camera); return [(p.x * 0.5 + 0.5 - crop.x) / crop.size, (0.5 - p.y * 0.5 - crop.y) / crop.size]; };
    const joints = LIMBS.map((l) => l.map(at)), n = closer.step(dt, joints.flatMap((l) => l.flatMap((a, i) => (i ? [a, [(a[0] + l[i - 1][0]) / 2, (a[1] + l[i - 1][1]) / 2] as [number, number]] : [a]))), this.middle), t = n.times;
    this.spotNear = [(this.spot[0] - n.x) * t, (this.spot[1] - n.y) * t, this.spot[2] * t, this.spot[3]];
    return { x: crop.x + n.x * crop.size, y: crop.y + n.y * crop.size, size: crop.size / t };
  }

  /** Draws one picture. Called by the field, just before it copies it. */
  private draw(dt: number): boolean {
    const { figure, card, player, U, B } = this;
    if (!figure || !card || !player || this.closed) return false;
    const own = player.frame, frame: Frame = this.hand && !this.hand.over ? { ...own, phase: "held", clock: { ...own.clock, ...this.hand.clock }, mistake: null, hold: null } : own, moment = card.moments.find((m) => m.id === frame.clock.moment)!, kt = this.stale ? 1 : ease(3.2, dt), /* the light on the body goes with the picture behind it */ turning = SWITCHES.places && B.uMix.value < 1, kl = turning ? ease(3.2, dt) : kt;
    // the light, and the place
    for (const k in this.lamps) { const to = this.lampsTo[k]; this.lamps[k].lerp(new THREE.Vector3(...to), this.stale && !turning ? 1 : ease(2.6, dt)); }
    this.lamps.sun.normalize();
    U.uSunny.value += (PLACES[this.place][this.lightNow].sunny - U.uSunny.value) * kl; U.uDay.value += ((this.lightNow === "day" ? 1 : 0) - U.uDay.value) * kl; U.uFloor.value += ((PLACES[this.place].ground === "floor" ? 1 : 0) - U.uFloor.value) * kl;
    B.uMix.value = Math.min(1, B.uMix.value + dt / 1.1);
    for (const p of this.pictures.values()) p.refresh();
    U.uTime.value += dt; if (!this.air?.still?.matches) this.water.value = U.uTime.value; U.uRise.value = Math.min(9, U.uRise.value + dt * 0.62);
    // the side we see
    const want = turnTo(this.yaw, TOWARDS + ROUND[frame.view] * (frame.clock.side === "left" ? -1 : 1) + this.drag); this.yaw += (want - this.yaw) * kt;
    this.above += ((frame.view === "above" ? 1 : 0) - this.above) * kt; B.uAbove.value = soft(Math.min(1, this.above * 1.4));
    const pitch = EYE.pitch + this.above * 1.05, cam = this.camera; cam.position.set(Math.cos(EYE.yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(EYE.yaw) * Math.cos(pitch)).multiplyScalar(EYE.far); cam.position.y += EYE.mid * (1 - this.above * 0.5); cam.lookAt(0, EYE.mid * (1 - this.above * 0.5), 0); cam.updateMatrixWorld();
    cam.clearViewOffset(); cam.updateProjectionMatrix();
    // the body
    const { now, right } = this.skeleton(frame, card, dt);
    figure.bones.set(figure.person, now, this.yaw);
    figure.ground?.set(figure.person, now, this.yaw);
    if (right) figure.ghost.set(figure.person, right, this.yaw);
    this.kit.set(card, figure.person, frame.clock.side, frame.range, now, this.yaw);
    this.echo += ((right ? 1 : 0) - this.echo) * ease(5, dt); U.uEcho.value = this.echo; figure.echo.visible = this.echo > 0.02 && !this.signs; // the signs draw the right way as a line, not as a second body
    const lit: Record<string, number> = {};
    if (frame.mistake) for (const p of partsOf(card, frame.mistake)) lit[p] = 1; else { if (frame.phase === "moving" || frame.phase === "held") for (const m of moment.muscles.main) lit[this.works(card, frame, m)] = 0.7; if (frame.light) lit[this.works(card, frame, frame.light)] = 1; }
    for (const k of new Set([...Object.keys(lit), ...Object.keys(this.glow)])) { this.glow[k] = (this.glow[k] ?? 0) + ((lit[k] ?? 0) - (this.glow[k] ?? 0)) * ease(4, dt); if (this.glow[k] < 0.01) delete this.glow[k]; }
    figure.bones.light(this.glow);
    const hot = frame.mistake ? [1, 0.3, 0.2] : [1, 0.62, 0.34]; (U.uHot.value as THREE.Vector3).lerp(new THREE.Vector3(...hot), ease(5, dt));
    const through = frame.clock.through, full = moment.breath === "in" ? soft(through) : moment.breath === "out" ? 1 - soft(through) : moment.breath === "pause" ? this.breath : 0.5 - 0.5 * Math.cos(U.uTime.value * 1.5); this.breath += (full - this.breath) * ease(4, dt); U.uBreath.value = this.breath;
    this.company(frame, dt);
    this.aim(frame, card, this.yaw, dt);
    // where it touches the ground
    const low = ["foot_l", "foot_r", "hand_l", "hand_r", "pelvis", "spine_03"], c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    low.forEach((name, i) => { const at = now[name].at, toe = i < 2 ? now[i ? "ball_r" : "ball_l"].at : at, x = (at[0] + toe[0]) / 2, z = (at[2] + toe[2]) / 2, near = Math.max(0, 1 - at[1] / (i > 3 ? 0.42 : 0.22)); this.touches[i].set(c * x + s * z, c * z - s * x, i > 3 ? 0.26 : 0.13, near); });
    this.air?.step(dt, this.touches, U.uFloor.value < 0.5, cam);
    // the shadow, then the picture from back to front
    const r = this.renderer, side = this.canvas.width, { x, y, size } = this.nearer(dt, now);
    this.sunCam.position.copy(this.lamps.sun).multiplyScalar(4.5).add(new THREE.Vector3(0, 0.8, 0)); this.sunCam.lookAt(0, 0.8, 0); this.sunCam.updateMatrixWorld(); (U.uShadeM.value as THREE.Matrix4).multiplyMatrices(this.sunCam.projectionMatrix, this.sunCam.matrixWorldInverse);
    cam.setViewOffset(1, 1, x, y, size, size); cam.updateProjectionMatrix(); (U.uView.value as THREE.Matrix4).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); (B.uCrop.value as THREE.Vector3).set(x, y, size);
    U.uPx.value = side / (2 * Math.tan((EYE.wide * Math.PI) / 360)) / size; U.uMin.value = 1;
    figure.mirror.visible = (U.uFloor.value < 0.5 || this.air !== null) && this.above < 0.3; this.kit.solid.visible = this.kit.shade.visible = U.uRise.value > 0.95; figure.solid.visible = figure.ground !== null || U.uRise.value > 0.95;
    this.signs?.set({ figure, card, person: figure.person, frame, now, right: Boolean(right), yaw: this.yaw, U, dt, side, small: this.seen < 1, explained: Boolean(this.hand) || (own.showing && this.explains), slow: own.showing || (own.phase === "moving" && own.speed < 0.8), glows: Object.values(this.glow).some((v) => v > 0.3), quiet: this.hushed !== false });
    if (!r) { this.pixels!.draw({ figure, kit: this.kit.solid, U, B, crop: { x, y, size }, lit: this.lit }); this.plain_?.flat(this.canvas.getContext("2d")!, U.uView.value as THREE.Matrix4, U.uDay.value > 0.5 && U.uFloor.value < 0.5); this.signs?.flat(this.canvas.getContext("2d")!); this.stale = false; return true; }
    r.setRenderTarget(this.shadeMap); r.clear(); r.render(this.casts, this.plain); r.setRenderTarget(null);
    r.clear(); r.render(this.back, this.plain); r.render(this.floor, this.plain); r.render(this.world, this.plain); this.signs?.draw(r);
    this.stale = false;
    return true;
  }

  private drawnAt = 0;
  /** Sets up `live` once: the field asks it for a new picture each frame. */
  static make(quality: Quality): LiveStage {
    let stage: LiveStage;
    // a browser can have 3D and still refuse one more picture
    try { stage = new LiveStage(pixelsOnly ? "flat" : quality); } catch (e) { if (quality === "flat") throw e; stage = new LiveStage("flat"); }
    (stage as { live: Live }).live = {
      canvas: stage.canvas, focus: () => stage.spotNear ?? (stage.spot as Focus),
      fresh: () => { const t = performance.now(), dt = Math.min(0.1, (t - stage.drawnAt) / 1000); if (dt < (stage.pixels ? FLAT_STEP : STEP / 2.2)) return false; stage.drawnAt = t; return stage.draw(dt); },
    };
    return stage;
  }
  /** For taking pictures of a certain instant: draws it now, with everything settled. */
  settle(dt = 0) { this.stale = true; this.glide = 1; this.from = null; for (let i = 0; i < 24; i++) this.draw(i ? 0.05 : dt); }

  private picture(place: PlaceName, light: Light): Picture {
    const key = `${place}-${light}`;
    let p = this.pictures.get(key);
    if (!p) this.pictures.set(key, (p = new Picture(still(place, light), this.pixels || !this.films ? null : film(place, light), () => { this.stale ||= !this.shown; })));
    return p;
  }
  close() {
    this.gone.abort(); this.losers.clear();
    this.closed = true; cancelAnimationFrame(this.raf);
    this.figure?.close(); this.kit.close(); this.signs?.close(); this.air?.close(); this.plain_?.close(); for (const p of this.pictures.values()) p.close();
    this.shadeMap.dispose(); this.renderer?.dispose(); this.renderer?.forceContextLoss();
    for (const s of Object.values(this.listeners)) s.clear();
    this.ticks.clear();
  }
}

/** A place: its still first, then its film. */
class Picture {
  readonly map: THREE.Texture; readonly ready: Promise<void>;
  private video: HTMLVideoElement | null = null; private wanted = true; private filmed = false; private shut = false;
  constructor(src: string, private filmSrc: string | null, private changed: () => void) {
    this.map = new THREE.Texture(); this.map.minFilter = this.map.magFilter = THREE.LinearFilter; this.map.generateMipmaps = false;
    const img = new Image(); img.src = src;
    this.ready = img.decode().then(() => { if (!this.filmed) { this.map.image = img; this.map.needsUpdate = true; changed(); } /* the person first, then the moving water */ void bodies().catch(() => {}).then(() => this.roll()); }).catch(() => {});
  }
  private roll() {
    if (this.shut || !this.filmSrc || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const v = document.createElement("video"); v.muted = v.loop = v.playsInline = true; v.preload = "auto"; v.src = this.filmSrc;
    v.addEventListener("playing", () => { v.width = v.videoWidth; v.height = v.videoHeight; this.filmed = true; this.map.dispose(); this.map.image = v; this.changed(); }, { once: true });
    this.video = v; if (this.wanted) void v.play().catch(() => {});
  }
  play(on: boolean) { this.wanted = on; if (this.video) { if (on) void this.video.play().catch(() => {}); else this.video.pause(); } }
  refresh() { if (this.filmed && this.wanted && this.video && this.video.readyState >= 2) this.map.needsUpdate = true; }
  close() { this.shut = true; this.video?.pause(); this.video?.removeAttribute("src"); this.map.dispose(); }
}
