// What a hand does to the body: turns it, comes closer, and goes through one repetition. Only sums, so that each can be tested by itself.
import type { Card } from "@taal/cards";

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** How fast a turn dies away once the finger lets go, how fast it may be at most, in radians a second, and below what it is over. */
const SLOWS = 4.2, FASTEST = 2.8, OVER = 0.015;
/** A finger that rested this long before it left, in milliseconds, wanted the body to stay. */
const RESTED = 70;

/** A turn that goes on a little after the finger has left, and comes to rest by itself. */
export class Spin {
  private speed = 0; private at = 0; private down = false;
  get still() { return this.speed === 0; }
  grab(now: number) { this.down = true; this.speed = 0; this.at = now; }
  /** The finger moved the body by this much. */
  moved(by: number, now: number) { if (!this.down) return; const s = Math.max(1, now - this.at) / 1000, v = by / Math.max(s, 0.008); this.speed = this.speed * 0.4 + v * 0.6; this.at = now; }
  letGo(now: number, calm = false) { this.down = false; this.speed = calm || now - this.at > RESTED ? 0 : clamp(this.speed, -FASTEST, FASTEST); }
  stop() { this.speed = 0; }
  /** How much further it turns in this time. */
  step(dt: number): number {
    if (this.down || !this.speed) return 0;
    const share = ease(SLOWS, dt), by = (this.speed * share) / SLOWS;
    this.speed *= 1 - share; if (Math.abs(this.speed) < OVER) this.speed = 0;
    return by;
  }
}

/** The nearest anyone comes. In small pixels there is less to see from close by. */
export const NEAREST = { full: 2.6, light: 2.6, flat: 1.7 } as const;
/** Part of the picture: how many times closer, and where its top left corner is, from 0 to 1. */
export interface Near { times: number; x: number; y: number }
/** However close, some of the body is no further than this from the middle of what can be seen. */
const REACH = 0.16;

/** Coming closer, towards where the fingers or the mouse are. */
export class Closer {
  readonly now: Near = { times: 1, x: 0, y: 0 }; private goal = 1; private held: { x: number; y: number; u: number; v: number } | null = null; private pull = [0, 0];
  constructor(public most: number = NEAREST.full) {}
  get wanted() { return this.goal; }
  /** `u` and `v` are where on the picture the fingers are now, and `from` where they were: what was under them stays under them. */
  by(times: number, u: number, v: number, from: readonly [number, number] = [u, v]) {
    const { now } = this; this.goal = clamp(this.goal * times, 1, this.most);
    this.held = { x: now.x + from[0] / now.times, y: now.y + from[1] / now.times, u, v }; this.pull = [0, 0];
  }
  back() { this.goal = 1; }
  gone() { this.goal = 1; this.held = null; this.pull = [0, 0]; Object.assign(this.now, { times: 1, x: 0, y: 0 }); }
  /** `body` holds points of the body on the whole picture, and `middle` is the middle of the part of the picture that a page can show. */
  step(dt: number, body: readonly (readonly [number, number])[], middle: readonly [number, number]): Near {
    const { now, held } = this;
    now.times = Math.exp(Math.log(now.times) + (Math.log(this.goal) - Math.log(now.times)) * ease(11, dt)); if (Math.abs(now.times - this.goal) < 0.002) now.times = this.goal;
    if (now.times === 1 || !held) { this.held = null; this.pull = [0, 0]; now.x = now.y = 0; return now; }
    const room = 1 - 1 / now.times, x = clamp(held.x - held.u / now.times, 0, room), y = clamp(held.y - held.v / now.times, 0, room);
    // the body moves, so what was close to a hand may be empty a moment later: then the picture goes after it
    const need = this.missing([x + middle[0] / now.times, y + middle[1] / now.times], body, (REACH / now.times)), k = ease(6, dt);
    this.pull = this.pull.map((v, i) => v + (need[i] - v) * k);
    now.x = clamp(x + this.pull[0], 0, room); now.y = clamp(y + this.pull[1], 0, room);
    return now;
  }
  private missing(at: [number, number], body: readonly (readonly [number, number])[], reach: number): [number, number] {
    let best = Infinity, way: [number, number] = [0, 0];
    for (const [x, y] of body) { const d = Math.hypot(x - at[0], y - at[1]); if (d < best) { best = d; way = [x - at[0], y - at[1]]; } }
    if (best <= reach || best === Infinity) return [0, 0];
    return [way[0] * (1 - reach / best), way[1] * (1 - reach / best)];
  }
}

/** One stretch of the slider: a moment of the card, and from where to where it goes. */
export interface Stretch { moment: string; from: number; to: number; seconds: number }
/** A long hold is one place on the slider, not most of it. */
const LONGEST = 4;
const kept = new WeakMap<Card, Stretch[]>();
/** One repetition, from 0 to 1. Getting ready is not part of it: at 0 the body is ready, and at 1 it is where the next one begins. */
export function stretches(card: Card): Stretch[] {
  let out = kept.get(card); if (out) return out;
  const list = card.moments.length > 1 && /^(set_up|sit_tall|start|ready)/.test(card.moments[0].id) ? card.moments.slice(1) : card.moments, long = list.map((m) => Math.min(LONGEST, m.seconds)), all = long.reduce((a, b) => a + b, 0);
  let at = 0; out = list.map((m, i) => { const from = at / all; at += long[i]; return { moment: m.id, from, to: i === list.length - 1 ? 1 : at / all, seconds: m.seconds }; });
  kept.set(card, out); return out;
}
export function clockAt(card: Card, u: number): { moment: string; through: number } {
  const all = stretches(card), at = clamp(Number.isFinite(u) ? u : 0, 0, 1), s = all.find((x) => at < x.to) ?? all[all.length - 1];
  return { moment: s.moment, through: clamp((at - s.from) / (s.to - s.from), 0, 1) };
}
/** Where a moment is on the slider. Before the repetition begins it is at its start. */
export function placeOn(card: Card, moment: string, through: number): number { const s = stretches(card).find((x) => x.moment === moment); return s ? s.from + (s.to - s.from) * clamp(through, 0, 1) : 0; }

/** What this needs of the body's own clock. Nothing here can make that clock tick or count. */
export interface Clocked { readonly frame: { phase: string; showing: boolean; clock: { moment: string; through: number } }; hold(): void; resume(): void }
/** A set that someone counts is never moved by hand, nor is a rest, nor a workout that is over. */
export const mayScrub = (player: Clocked, counted: boolean): boolean => { const { phase } = player.frame; return phase !== "rest" && phase !== "done" && !(counted && phase === "moving"); };

/** One repetition in the hand. While it is there the body's own clock is held, and afterwards it goes on from where it was. */
export class ByHand {
  private now: number; private stopped: boolean; private readonly phase: string;
  /** It goes on by itself, from where the hand left it to the end of the repetition. Still nothing is counted. */
  runs = false;
  constructor(private readonly card: Card, private readonly player: Clocked, public at: number) {
    const { phase, clock } = player.frame; this.now = placeOn(card, clock.moment, clock.through);
    this.stopped = phase === "moving"; if (this.stopped) player.hold();
    this.phase = player.frame.phase;
  }
  get clock() { return clockAt(this.card, this.now); }
  get place() { return this.runs ? this.now : this.at; }
  /** Someone else has told the body to go on, so the hand has nothing to say any more. */
  get over() { return this.player.frame.phase !== this.phase; }
  to(u: number) { this.at = clamp(Number.isFinite(u) ? u : 0, 0, 1); this.runs = false; }
  run() { if (this.at >= 1) this.at = this.now = 0; else this.now = this.at; this.runs = true; }
  /** Returns true once it has run to the end. */
  step(dt: number, speed = 1): boolean {
    if (!this.runs) { this.now += (this.at - this.now) * ease(18, dt); if (Math.abs(this.at - this.now) < 0.0005) this.now = this.at; return false; }
    const s = stretches(this.card).find((x) => this.now < x.to); if (s) this.now += (dt * speed * (s.to - s.from)) / s.seconds;
    if (this.now < 1 && s) return false;
    this.now = this.at = 1; this.runs = false; return true;
  }
  /** Gives the body back to its own clock, where that was. */
  letGo() { if (this.stopped && !this.over) this.player.resume(); }
}
