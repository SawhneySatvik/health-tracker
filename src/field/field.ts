// One field of square pixels: the place, the page's grid, the headlines and the coach are all drawn here,
// on one canvas, in one loop. This file decides what is on show and when; the layers do the drawing.
import { NO_AIR } from "./air";
import { dust } from "./dust";
import { films, type Shot } from "./films";
import { gpu, type Gpu, type Values } from "./gl";
import type { Focus, Live } from "./live";
import { orbLayer, orbState, type Orb } from "./orb";
import { picture } from "./picture";
import { placeOf, type Light, type PlaceId } from "./places";
import { read } from "./read";
import { rgb, TONES, type Rgb } from "./tones";
import { words } from "./words";

/** The same question the stylesheets ask: picture on top, or picture on the right. */
export const TALL = "(max-width: 34em), (max-aspect-ratio: 9/10)";
const CALM = "(prefers-reduced-motion: reduce)";

const CHANGE = 1300, OTHER_LIGHT = 1700;
/** Past this much of a change the new word has formed, and the page can show the real one. */
const LANDED = 0.84;

export interface Field {
  /**
   * The picture breaks up and re-forms as another place, or as nothing. `word` forms out of its pixels.
   * `turn` is for the live body, when it is to do something else: it is called once the old picture is kept, and the change goes from that to the new one.
   */
  go(place: PlaceId | null, o?: { word?: HTMLElement | null; landed?: () => void; at_once?: boolean; turn?: () => void }): Promise<void>;
  /** Stays part-way between two places, k from 0 to 1. For a page whose scroll moves the pixels. */
  hold(from: PlaceId, to: PlaceId, k: number): void;
  /** The headlines that leave and arrive while it is held part-way. */
  words(leaving: HTMLElement | null, arriving: HTMLElement | null): void;
  /**
   * What `go("live")` shows: a canvas that someone else draws as it happens. It breaks up and re-forms like any film.
   * Both lights use the same canvas, so whoever draws it changes its light. `null` takes it away: go somewhere else first.
   */
  live(source: Live | null): void;
  /** Keeps the live body's picture as it is now, to be held as `was` while the body becomes something else. For a page whose scroll changes the body. */
  stood(): void;
  /** The same place at the other time of day. */
  light(light: Light): void;
  /** Where the words begin, asked every frame: px from the left, or from the top on a tall screen. The picture ends before it. */
  keep(edge: (() => number) | null): void;
  /** How far the picture steps back for a page that needs the room, 0 to 1, asked every frame. */
  back(amount: (() => number) | null): void;
  /** How much of the dust may fly over the words, 0 to 1. */
  over(amount: number): void;
  /** How fast the film runs. 1 is as filmed. */
  speed(rate: number): void;
  /** Gets stills ready before they are needed. */
  ready(places: PlaceId[]): void;
  /** Only the coach is drawn, see-through, above the page. For a page that has its own body on it. */
  clear(on: boolean): void;
  /** Holds everything still, as when the device asks for less movement. */
  calm(on: boolean): void;
  /** Runs before each frame. */
  follow(tell: (seconds: number) => void): () => void;
  /** Told when a place can't be shown. */
  onMissing(tell: (place: PlaceId) => void): () => void;
  /** Told which places have no picture now, when one goes missing and when it is there after all. For a page that says so scene by scene. */
  onLost(tell: (places: ReadonlySet<PlaceId>) => void): () => void;
  /** Asks once more for the pictures that are missing, as when the line is back. */
  again(): Promise<void>;
  /** The places of an element's pixels, for the orb to gather. */
  pixels(elements: HTMLElement[]): Float32Array<ArrayBuffer>;
  readonly orb: Orb;
  readonly tall: boolean;
  /** `flat` is a plain picture, for a device that can't draw this. */
  readonly kind: "full" | "light" | "flat";
  /** Milliseconds one frame takes, measured now. */
  measure(frames?: number): number;
  close(): void;
}

interface End { place: PlaceId | null; light: Light }
interface Change { to: End; ms: number; landed?: () => void; done: () => void; way: 1 | -1 }

export function createField(host: HTMLElement, start: { light: Light }): Field | null {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance" });
  if (!gl) return null;
  canvas.setAttribute("aria-hidden", "true");
  host.append(canvas);

  const tallQuery = matchMedia(TALL), calmQuery = matchMedia(CALM);
  const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  let askedCalm = false, weak = false, clear = false, closed = false, touched = true;
  const calm = () => askedCalm || calmQuery.matches;
  const reel = films(host, { moving: () => !calm() && !weak && !saving, told: () => { touched = true; const gone = reel.lost(light); losers.forEach((tell) => tell(gone)); } });
  const coach = orbState(start.light);

  // ---- what is on show
  let light = start.light, a: End = { place: null, light }, b: End = { place: null, light }, k = 0;
  let change: Change | null = null, next: (() => void) | null = null, held = false, dropNext: (() => void) | null = null;
  let leaving: HTMLElement | null = null, arriving: HTMLElement | null = null, reread = true;
  let keep: (() => number) | null = null, back: (() => number) | null = null, over = 1, room = [0, 0];
  const page: Rgb = rgb(TONES[light].page), ink: Rgb = rgb(TONES[light].ink);
  const mouse = [0, 0, 0], followers = new Set<(s: number) => void>(), missing = new Set<(p: PlaceId) => void>(), losers = new Set<(p: ReadonlySet<PlaceId>) => void>();
  let moved = 0;

  // ---- the graphics card. All of this is made again after a lost context.
  let g: Gpu, layers: { picture: ReturnType<typeof picture>; dust: ReturnType<typeof dust>; words: ReturnType<typeof words>; orb: ReturnType<typeof orbLayer> } | null = null;
  const textures = new Map<string, { texture: WebGLTexture; used: number; shot: Shot }>();
  let blank: WebGLTexture;

  function build() {
    g = gpu(gl!);
    textures.clear();
    const count = weak ? 24000 : tallQuery.matches ? 46000 : 150000;
    layers = { picture: picture(g), dust: dust(g, count), words: words(g), orb: orbLayer(g, coach) };
    blank = g.texture();
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, 1, 1, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    reel.refresh();
    reread = touched = true;
  }

  /** Puts a place's newest frame on the card. Says whether there is anything to see. */
  function bind(unit: number, end: End, wanted: boolean): boolean {
    gl!.activeTexture(unit ? gl!.TEXTURE1 : gl!.TEXTURE0);
    const shot = end.place && reel.shot(end.place, end.light);
    if (!shot?.source) { gl!.bindTexture(gl!.TEXTURE_2D, blank); return false; }
    let t = textures.get(shot.key);
    if (!t) {
      if (textures.size >= 6) {
        const [oldest, old] = [...textures].sort((x, y) => x[1].used - y[1].used)[0];
        g.drop(old.texture); textures.delete(oldest);
        old.shot.fresh = true;
      }
      textures.set(shot.key, (t = { texture: g.texture(), used: 0, shot }));
      shot.fresh = true;
    }
    t.used = performance.now();
    gl!.bindTexture(gl!.TEXTURE_2D, t.texture);
    if (shot.fresh && wanted) { gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, shot.source); shot.fresh = false; touched = true; }
    return true;
  }

  // ---- changing from one place to another
  function filmsOn() {
    const seen = [a, b].filter((e, i) => e.place && e.light === light && (i ? k > 0 || change : k < 1)).map((e) => e.place!);
    if (seen.length) void reel.show([...new Set(seen)], light);
  }

  function finish() {
    const c = change;
    change = null;
    if (c) { if (c.way === 1) { a = c.to; c.landed?.(); } k = 0; b = a; leaving = arriving = null; c.done(); }
    filmsOn();
    const go = next;
    next = dropNext = null;
    go?.();
  }

  function begin(to: End, ms: number, o: { word?: HTMLElement | null; landed?: () => void }, done: () => void) {
    b = to; held = false; leaving = null; arriving = o.word ?? null; reread = touched = true;
    change = { to, ms, landed: o.landed, done, way: 1 };
    // coming out of nothing, there is no old picture to wait for
    k = a.place ? 0.0001 : 0.42;
    if (calm() || clear) { k = 1; finish(); } else filmsOn();
  }

  /** Starts when the new still is in, and after any change that is already running has hurried to its end. */
  function changeTo(to: End, ms: number, o: { word?: HTMLElement | null; landed?: () => void; turn?: () => void }): Promise<void> {
    return new Promise((done) => {
      const run = () => {
        if (o.turn && a.place === "live") { reel.keep(); a = { place: "was", light: a.light }; }
        o.turn?.();
        begin(to, ms, o, done);
      };
      let started = false;
      const start_ = () => {
        if (started) return;
        started = true;
        dropNext?.();
        if (!change) return run();
        change.way = k < 0.3 && a.place ? -1 : 1;
        next = run; dropNext = done;
      };
      if (!to.place) return start_();
      const late = setTimeout(start_, 1500), place = to.place;
      void reel.load(place, to.light).then((ok) => {
        if (closed) return done();
        if (!ok) missing.forEach((tell) => tell(place));
        clearTimeout(late);
        start_();
      });
    });
  }

  /** The 3D body is what the page is about, so it moves even when less movement is asked for. */
  const liveOn = () => (a.place === "live" && k < 1) || (b.place === "live" && k > 0);
  const focus = (place: PlaceId | null): Focus => (place === "live" ? reel.focus() : place === "was" ? reel.stood() : placeOf(place ?? "lake").focus);

  /** The live body's place has its own air, drawn with it. */
  const air = (place: PlaceId | null) => (place && place !== "live" && place !== "was" ? placeOf(place).air : NO_AIR);

  // ---- one frame
  function advance(dt: number, now: number) {
    if (change) {
      const hurry = next ? 3.2 : 1;
      k += (change.way * dt * 1000 * hurry) / change.ms;
      if (k > LANDED && change.landed) { change.landed(); change.landed = undefined; }
      if (k >= 1 || k <= 0) finish();
      touched = true;
    }
    const tone = TONES[light], speed = calm() ? 1 : Math.min(1, dt * 5);
    for (const [have, want] of [[page, rgb(tone.page)], [ink, rgb(tone.ink)]]) want.forEach((v, i) => { if (Math.abs(v - have[i]) > 0.001) touched = true; have[i] += (v - have[i]) * speed; });
    moved = Math.max(0, moved - dt * 0.7);
    mouse[2] += (Math.min(1, moved * 1.6) - mouse[2]) * Math.min(1, dt * 7);
    if (coach.busy) touched = true;
    if (liveOn() && reel.look()) touched = true;
    // the page may have moved under a picture that is otherwise holding still
    const edges = [keep?.() ?? (tallQuery.matches ? H * 0.49 : W * 0.3), back?.() ?? 0];
    if (edges.some((v, i) => Math.abs(v - room[i]) > 0.002)) { room = edges; touched = true; }
    coach.step(dt, light, calm());
    if (layers && !gl!.isContextLost() && (touched || !calm())) { draw(now); touched = false; }
  }

  const began = performance.now();
  let W = 0, H = 0, P = 1;
  function resize() {
    const w = host.clientWidth, h = host.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    const p = weak ? 1 : w * h * dpr * dpr > 8.5e6 ? Math.min(dpr, 1.5) : dpr;
    if (w === W && h === H && p === P) return;
    W = w; H = h; P = p;
    canvas.width = Math.round(W * P); canvas.height = Math.round(H * P);
    reread = touched = true;
  }

  function draw(now: number) {
    if (!layers || !W || !H) return;
    gl!.viewport(0, 0, canvas.width, canvas.height);
    gl!.enable(gl!.BLEND);
    gl!.blendFunc(gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA);
    if (clear) { gl!.clearColor(0, 0, 0, 0); gl!.clear(gl!.COLOR_BUFFER_BIT); }
    else {
      const tall = tallQuery.matches, flying = k > 0 && k < 1;
      const values: Values = {
        S: [W, H], t: calm() ? 3 : (now - began) / 1000, tall: tall ? 1 : 0, k, P, keep: room[0], back: room[1], M: calm() ? [0, 0, 0] : mouse, page, ink,
        FA: focus(a.place), FB: focus(b.place), AA: air(a.place), AB: air(b.place), dA: a.light === "day" ? 1 : 0, dB: b.light === "day" ? 1 : 0,
        A: 0, B: 1, hasA: bind(0, a, k < 1) ? 1 : 0, hasB: bind(1, b, k > 0) ? 1 : 0,
      };
      gl!.disable(gl!.BLEND);
      layers.picture.draw(values);
      gl!.enable(gl!.BLEND);
      layers.dust.draw(values, flying, over);
      if (flying && (held || change)) {
        if (reread) { const grid = tall ? 1.7 : 2; layers.words.set(leaving && read(leaving, grid), arriving && read(arriving, grid)); reread = false; }
        if (leaving || arriving) layers.words.draw(values);
      }
    }
    layers.orb.draw({ w: W, h: H, ratio: P, light, ink });
  }

  let raf = 0, was = performance.now(), odd = false;
  const times: number[] = []; let timed = false;
  /** A weak device shows itself in its first second: then the films stop, and it draws half as often, at half the detail. */
  function judge(gap: number) {
    if (weak || times.length >= 50 || !a.place || change || calm()) return;
    // a live body takes time of its own, and looks after itself
    const live = liveOn(); if (live !== timed) { timed = live; times.length = 0; }
    times.push(gap);
    if (times.length < (live ? 30 : 50)) return;
    const middle = [...times].sort((x, y) => x - y)[times.length >> 1];
    if (live) times.length = 50;
    if (middle < (live ? 48 : 26)) return;
    weak = true;
    g.free(); build(); resize(); filmsOn(); reel.pause(false);
  }
  function loop(now: number) {
    raf = requestAnimationFrame(loop);
    if (weak && (odd = !odd)) return;
    const gap = now - was, dt = Math.min(0.05, gap / 1000);
    was = now;
    judge(gap);
    resize();
    followers.forEach((tell) => tell(dt));
    advance(dt, now);
  }
  const run = () => { cancelAnimationFrame(raf); reel.pause(document.hidden); if (!document.hidden && !closed) { was = performance.now(); touched = true; raf = requestAnimationFrame(loop); } };

  // ---- the page around it
  const listen = new AbortController(), { signal } = listen;
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); layers = null; }, { signal });
  canvas.addEventListener("webglcontextrestored", () => { if (!closed) build(); }, { signal });
  document.addEventListener("visibilitychange", run, { signal });
  // squares make way for a mouse, but not under a hand that is turning the body
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && !(e.target as Element).closest?.("[data-still]")) { mouse[0] = e.clientX; mouse[1] = e.clientY; moved = 1; } }, { passive: true, signal });
  calmQuery.addEventListener("change", () => { touched = true; filmsOn(); reel.pause(false); }, { signal });
  void document.fonts.ready.then(() => { reread = true; });

  try { build(); } catch (e) { console.error(e); canvas.remove(); reel.close(); listen.abort(); return null; }
  run();

  const has = <T,>(set: Set<T>, one: T) => { set.add(one); return () => { set.delete(one); }; };
  return {
    go(place, o = {}) {
      const to = { place, light };
      if (!change && !held && !o.turn && a.place === place && a.light === light) { o.landed?.(); return Promise.resolve(); }
      if (held) { held = false; a = k > 0.5 ? b : a; k = 0; b = a; }
      if (o.at_once) { o.turn?.(); a = b = to; k = 0; change = null; touched = true; filmsOn(); o.landed?.(); return Promise.resolve(); }
      return changeTo(to, CHANGE, o);
    },
    hold(from, to, at) {
      const still_ = at <= 0 || at >= 1;
      // a change of light, or the first arrival, plays to its end unless the page is being scrolled
      if (change && still_) return;
      if (change) { const c = change; a = c.to; change = null; next = dropNext = null; c.done(); }
      if (!a.place && !held) return;
      const same = held && a.place === from && b.place === to && k === at && a.light === light;
      if (same) return;
      const pair = !held || a.place !== from || b.place !== to || a.light !== light, seen = `${k > 0}${k < 1}`;
      held = true; a = { place: from, light }; b = { place: to, light }; k = Math.min(1, Math.max(0, at)); touched = true;
      // the next place's film, a megabyte, only once someone scrolls towards it. Its still is there already
      if (pair || seen !== `${k > 0}${k < 1}`) filmsOn();
    },
    words(out, into) { if (leaving !== out || arriving !== into) { leaving = out; arriving = into; } reread = true; },
    live(source) {
      if (!source) for (const key of ["live", "was"]) { const old = textures.get(key); if (old) { g.drop(old.texture); textures.delete(key); } }
      reel.live(source);
      touched = true;
    },
    stood() { reel.keep(); touched = true; },
    light(to) {
      if (to === light) return;
      light = to; touched = true; const gone = reel.lost(light); losers.forEach((tell) => tell(gone));
      const now = held && k > 0.5 ? b : a;
      if (held && k > 0 && k < 1) { a = { ...a, light }; b = { ...b, light }; [a, b].forEach((e) => e.place && void reel.load(e.place, light)); return filmsOn(); }
      if (!now.place) return;
      held = false; a = now; k = 0; b = a;
      void changeTo({ place: now.place, light }, OTHER_LIGHT, {});
    },
    keep(edge) { keep = edge; touched = true; },
    back(amount) { back = amount; touched = true; },
    over(amount) { over = amount; },
    speed: reel.speed,
    ready(places) { void (async () => { for (const p of places) await reel.load(p, light); })(); },
    clear(on) { clear = on; touched = true; },
    calm(on) { askedCalm = on; touched = true; filmsOn(); reel.pause(false); },
    follow: (tell) => has(followers, tell),
    onMissing: (tell) => has(missing, tell),
    onLost(tell) { tell(reel.lost(light)); return has(losers, tell); },
    async again() { if (await reel.again()) filmsOn(); touched = true; },
    pixels(elements) {
      const parts = elements.map((e) => read(e, tallQuery.matches ? 1.7 : 2)), all = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
      let at = 0;
      for (const p of parts) { all.set(p, at); at += p.length; }
      return all;
    },
    orb: coach.orb,
    get tall() { return tallQuery.matches; },
    get kind() { return weak ? "light" as const : "full" as const; },
    measure(frames = 40) {
      const one = new Uint8Array(4), from = performance.now();
      for (let i = 0; i < frames; i++) { draw(performance.now()); gl!.readPixels(0, 0, 1, 1, gl!.RGBA, gl!.UNSIGNED_BYTE, one); }
      return (performance.now() - from) / frames;
    },
    close() {
      closed = true;
      cancelAnimationFrame(raf);
      listen.abort();
      reel.close();
      g.free();
      gl!.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
      followers.clear(); missing.clear(); losers.clear();
    },
  };
}
