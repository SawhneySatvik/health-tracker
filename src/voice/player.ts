import type { BodyMoment } from "@taal/body";
import type { Card, Order, Side, View } from "@taal/cards";

export type Phase = "ready" | "moving" | "held" | "rest" | "done";
export interface Clock { moment: string; through: number; side: Side | "both" }
/** What the page draws: the clock for the body, and how to look at it. */
export interface Frame {
  phase: Phase; clock: Clock; rep: number; reps: number; set: number; sets: number; restLeft: number;
  view: View; light: string | null; speed: number; mistake: string | null; range: Record<string, number>;
  /** Something is being shown outside the set. It never counts. */
  showing: boolean;
  /** Seconds still to hold, and how many in all. Only while a hold is on. */
  hold: { left: number; of: number } | null;
}
export type Tick =
  | { tick: "moment"; moment: string } | { tick: "count"; n: number } | { tick: "rep"; rep: number; left: number }
  | { tick: "shown" } | { tick: "side_done" } | { tick: "set_done"; set: number } | { tick: "rest"; seconds: number } | { tick: "all_done" };
export interface Plan { card: Card; reps: number; sets: number; rest: number; side?: Side; speed?: number; /** One moment that lasts as long as the plan says, not as long as the card does. */ hold?: { moment: string; seconds: number } }

const SPEEDS = [0.4, 0.55, 0.75, 1, 1.25];
/** One step of a nudge, and which joints it moves. */
const NUDGE: Record<"lower" | "higher" | "wider" | "narrower", { like: RegExp; by: number }> = {
  lower: { like: /^(knee_bend|hip_bend|ankle_up|root_pitch)/, by: 5 }, higher: { like: /^(knee_bend|hip_bend|ankle_up|root_pitch)/, by: -5 },
  wider: { like: /^hip_out/, by: 4 }, narrower: { like: /^hip_out/, by: -4 },
};

/**
 * The body's own clock for a set. Pure: give it the time that passed, it says what to draw.
 * It knows nothing of the person: only what the body is showing.
 */
export class Player {
  private card: Card; private i = 0; private t = 0; private rep = 1; private set = 1; private phase: Phase = "ready"; private restLeft = 0;
  private speed: number; private view: View; private light: string | null = null; private side: Side | "both"; private lastCount = 0;
  /** Set while a moment is being shown again and again, outside the set. */
  private showing: { loop: "moment" | "whole"; from: number; left: number; slow: boolean } | null = null;
  private wrong: { id: string; stage: "wrong" | "right"; left: number } | null = null;
  readonly range: Record<string, number> = {};
  /** While this says yes, a moment lasts until it says no. Used when the coach needs longer than the movement. */
  wait: () => boolean = () => false;
  constructor(private plan: Plan, private tell: (t: Tick) => void = () => {}) {
    this.card = plan.card; this.speed = plan.speed ?? 1; this.view = plan.card.views.default;
    this.side = plan.card.sides === "both" ? "both" : plan.side ?? "right";
  }
  private get list() { return this.card.moments; }
  /** The first moment is getting ready. Reps go round the rest, unless there is only one. */
  private get from() { return this.list.length > 1 && /^(set_up|sit_tall|start|ready)/.test(this.list[0].id) ? 1 : 0; }
  /** How long this moment lasts now. A showing is always as short as the card. */
  private lasts(m: Card["moments"][number]) { return !this.showing && this.plan.hold?.moment === m.id ? this.plan.hold.seconds : m.seconds; }
  get frame(): Frame {
    const held = !this.showing && this.plan.hold?.moment === this.list[this.i].id;
    const wrong = this.wrong?.stage === "wrong" ? this.wrong.id : null;
    return { phase: this.phase, clock: { moment: this.list[this.i].id, through: Math.min(1, this.t / this.list[this.i].seconds), side: this.side }, rep: this.rep, reps: this.plan.reps, set: this.set, sets: this.plan.sets, restLeft: this.restLeft, view: this.view, light: this.light, speed: this.speed, mistake: wrong, range: this.range, showing: Boolean(this.showing || this.wrong), hold: held ? { left: Math.max(0, this.plan.hold!.seconds - this.t), of: this.plan.hold!.seconds } : null };
  }
  now(at = Date.now()): BodyMoment {
    const f = this.frame;
    return { move: this.card.id, moment: f.clock.moment, through: f.clock.through, rep: f.rep, side: this.side, view: this.view, speed: this.showing?.slow ? this.speed / 2 : this.speed, holding: this.phase !== "moving", at };
  }
  start() { if (this.phase === "ready" || this.phase === "held") { this.phase = "moving"; this.showing = null; this.wrong = null; this.light = null; this.tell({ tick: "moment", moment: this.list[this.i].id }); } }
  hold() { if (this.phase === "moving") this.phase = "held"; }
  /** Moves on from exactly where it was held, as if nothing had happened. */
  resume() { if (this.phase === "held") this.phase = "moving"; }
  /** A demonstration never counts as a rep. */
  private show(i: number, loop: "moment" | "whole", slow: boolean) { this.i = i; this.t = 0; this.showing = { loop, from: i, left: loop === "whole" ? 1 : 3, slow }; this.phase = "moving"; this.tell({ tick: "moment", moment: this.list[i].id }); }

  step(ms: number) {
    let s = ms / 1000;
    if (this.phase === "rest") { this.restLeft = Math.max(0, this.restLeft - s); if (!this.restLeft && !this.wait()) { this.resting = false; this.phase = "moving"; this.i = this.from; this.t = 0; this.tell({ tick: "moment", moment: this.list[this.i].id }); } return; }
    if (this.phase !== "moving") return;
    if (this.wrong) { this.wrong.left -= s; if (this.wrong.left <= 0) { if (this.wrong.stage === "wrong") this.wrong = { ...this.wrong, stage: "right", left: 2.5 }; else { this.wrong = null; this.rest(); } } return; }
    const m = this.list[this.i], seconds = this.lasts(m);
    // A hold is counted in real seconds, however slowly they like to move.
    s *= seconds !== m.seconds ? 1 : this.showing?.slow ? this.speed / 2 : this.speed;
    // A tab that slept for a minute must not play a minute at once.
    s = Math.min(s, 0.25);
    this.t += s;
    const n = Math.min(Math.ceil(seconds), Math.floor(this.t) + 1);
    if (!this.showing && n !== this.lastCount && this.t < seconds) { this.lastCount = n; this.tell({ tick: "count", n }); }
    if (this.t < seconds) return;
    if (this.wait()) { this.t = seconds; return; }
    this.lastCount = 0;
    if (this.showing) return this.nextShown();
    const last = this.i === this.list.length - 1;
    if (!last) return this.go(this.i + 1);
    this.tell({ tick: "rep", rep: this.rep, left: this.plan.reps - this.rep });
    if (this.card.sides === "alternate" && this.side !== "both") this.side = this.side === "left" ? "right" : "left";
    if (this.rep < this.plan.reps) { this.rep++; return this.go(this.from); }
    this.endSet();
  }
  private go(i: number) { this.i = i; this.t = 0; this.tell({ tick: "moment", moment: this.list[i].id }); }
  private endSet() {
    const otherSide = this.card.sides === "one_then_other" && this.side === (this.plan.side ?? "right");
    if (otherSide) { this.tell({ tick: "side_done" }); this.side = this.side === "left" ? "right" : "left"; this.rep = 1; return this.go(this.from); }
    this.tell({ tick: "set_done", set: this.set });
    if (this.set >= this.plan.sets) { this.phase = "done"; this.t = this.list[this.i].seconds; this.tell({ tick: "all_done" }); return; }
    if (this.card.sides === "one_then_other") this.side = this.plan.side ?? "right";
    this.set++; this.rep = 1; this.phase = "rest"; this.resting = true; this.restLeft = this.plan.rest; this.tell({ tick: "rest", seconds: this.plan.rest });
  }
  private nextShown() {
    const s = this.showing!;
    if (s.loop === "moment") { this.t = 0; if (--s.left <= 0) { this.t = this.list[this.i].seconds; this.rest(); } return; }
    if (this.i < this.list.length - 1) return this.go(this.i + 1);
    if (--s.left <= 0) { this.t = this.list[this.i].seconds; this.rest(); } else this.go(this.from);
  }
  /** What was being shown is over. The body waits. */
  private resting = false;
  private rest() { this.showing = null; this.phase = this.resting ? "rest" : "held"; this.tell({ tick: "shown" }); }

  /** What the coach asked for. Names were checked before they came here. */
  obey(o: Order) {
    const at = (id: string) => Math.max(0, this.list.findIndex((m) => m.id === id));
    switch (o.do) {
      case "show": this.wrong = null; if (o.view) this.view = o.view; this.light = o.light ?? null; return this.show(at(o.moment), o.loop ?? "moment", o.speed === "slow");
      case "explain": this.light = null; return this.show(at(o.moment), "moment", false);
      case "show_mistake": { const m = this.card.mistakes.find((x) => x.id === o.id); if (!m) return; this.i = at(m.moment); this.t = this.list[this.i].seconds; this.view = m.view; this.wrong = { id: m.id, stage: "wrong", left: 3 }; this.phase = "moving"; return; }
      case "nudge": return this.nudge(o.what);
      case "pace": return this.pace(o.to);
      case "hold": case "ask": return this.hold();
      case "carry_on": return this.carryOn();
      case "stop_for_safety": this.phase = "done"; return;
      case "change": return this.hold();
    }
  }
  /** Goes on with the set from the start of the rep that was interrupted. */
  carryOn() { if (this.phase === "rest") { this.restLeft = 0.01; return; } if (this.phase !== "done") { if (this.phase !== "ready") { this.i = this.from; this.t = 0; } this.phase = "held"; this.start(); } }
  skipRest() { if (this.phase === "rest") this.restLeft = 0.01; }
  look(view: View) { this.view = view; }
  otherSide() { if (this.side !== "both") { this.side = this.side === "left" ? "right" : "left"; this.i = this.from; this.t = 0; } }
  again() { this.show(this.i, "moment", false); }
  pace(to: "slower" | "faster") { const i = SPEEDS.findIndex((s) => s >= this.speed - 0.01); this.speed = SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, (i < 0 ? 3 : i) + (to === "faster" ? 1 : -1)))]; }
  /** This set is over now, however many were done. */
  endNow() { if (this.phase !== "moving" && this.phase !== "held") return; this.showing = null; this.wrong = null; this.phase = "moving"; this.endSet(); }
  finish() { this.phase = "done"; this.tell({ tick: "all_done" }); }
  get left() { return this.plan.reps - this.rep + 1; }
  /** The person's own range moves by one step, within what the card allows. */
  private nudge(what: keyof typeof NUDGE) {
    const { like, by } = NUDGE[what];
    for (const m of this.list) for (const [k, [low, high]] of Object.entries(m.range ?? {})) {
      if (!like.test(k)) continue;
      const pose = m.pose[k as keyof typeof m.pose]!, share = k.startsWith("knee") || k.startsWith("hip_out") ? 1 : k.startsWith("hip_bend") ? 0.95 : 0.3;
      this.range[k] = Math.min(high - pose, Math.max(low - pose, (this.range[k] ?? 0) + by * share));
    }
  }
}
