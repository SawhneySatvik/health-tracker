// The live body of the first page. One body plays every scene that has one: while one scene breaks up into the next, the old picture is kept and the body is already the new one.
// This file, and the 3D with it, is loaded only after the page can be read and used.
import type { Card } from "@taal/cards";
import type { Field, Light, PlaceId } from "@/field";
import { FIRST, LiveStage, type PlaceName } from "@/stage";
import { placeOn } from "@/stage/hand";
import { lightOf, placeAt, type PlaceId as Part, type Side } from "../../pain/pain";
import { finest, putUp, takeDown } from "../../shell/useStage";
import { breathAt } from "./path";

type View = Card["views"]["default"];
/**
 * The one mistake the page shows: the chest drops and the legs stay where they were. The card's own mistake also straightens the knees,
 * and then the shins would light up while the words speak of the chest. Only this page's copy of the card has it.
 */
const DROPS = { root_pitch: 60, hip_bend: 144, low_back_bend: 12 };
const dropping = (card: Card): Card => ({ ...card, mistakes: card.mistakes.filter((m) => m.id === "only_bending_forward").map((m) => ({ ...m, pose: DROPS })) });
/** What the body does in one scene. `keeps` is how much of its colour the place holds on to. */
export interface Act { card: Card; place: PlaceName; view?: View; speed?: number; keeps?: number; /** A plain figure does the same beside the coach. */ beside?: boolean }
export type Acts = readonly (Act | null)[];
export interface Hit { part: Part; side?: Side }
type Kept = { player: LiveStage["player"]; turned: number };

export class Body {
  /** The scene the body plays now, and the scene whose picture is kept. */
  private role = -1; private kept = -1; private turned = 0; private closed = false; private readonly left = new Map<number, Kept>(); private readonly first: HTMLCanvasElement; private readonly muscles = new Map<Card, Card["moments"][number]["muscles"][]>();
  private constructor(readonly stage: LiveStage, private readonly field: Field, private readonly acts: Acts, private readonly room: (scene: number) => number) { this.first = stage.live.canvas; }

  static async open(field: Field, o: { acts: Acts; light: Light; scene: number; room: (scene: number) => number }): Promise<Body> {
    // the muscles of a card are lit by hand here, so the body has cards of its own
    const acts: Acts = (structuredClone(o.acts) as Acts).map((a) => (a?.beside ? { ...a, card: dropping(a.card) } : a)), stage = LiveStage.make(finest(field)), body = new Body(stage, field, acts, o.room), first = acts[o.scene] ?? acts.find((a) => a)!;
    stage.films = false;
    try { await stage.open({ person: FIRST.woman, place: first.place, light: o.light }); } catch (e) { stage.close(); throw e; }
    // the other place is asked for at the first sign of a hand, long before anyone can have scrolled there
    const soon = () => { signs.forEach((s) => removeEventListener(s, soon)); if (body.awake) return; body.awake = true; body.ready(); }, signs = ["scroll", "pointermove", "touchstart", "wheel", "keydown", "focusin"] as const; signs.forEach((s) => addEventListener(s, soon, { passive: true, signal: body.gone.signal })); if (scrollY > 0) soon();
    return body;
  }
  private awake = false;
  /** Whatever the body has asked of the page ends with it, or a page that nobody touched would keep it for good. */
  private readonly gone = new AbortController();
  /** The graphics card took the body's picture away, or gave it back. */
  onLost(tell: (lost: boolean) => void) { this.gone.signal.addEventListener("abort", this.stage.onLost(tell), { once: true }); }
  private ready() { if (this.awake && !this.closed) for (const place of new Set(this.acts.flatMap((a) => a?.place ?? []))) void this.stage.soon(place); }
  /** Gives the field its picture. The field may lose some of its colour here, where a scene asks for quiet. */
  show() {
    const { live } = this.stage; putUp(this.field, this.stage);
    this.field.live({ get canvas() { return live.canvas; }, fresh: () => live.fresh(), focus: () => { const [x, y, far, keeps] = live.focus(); return [x, y, far, keeps * (this.acts[this.role]?.keeps ?? 1)]; } });
  }
  has(scene: number) { return Boolean(this.acts[scene]); }
  /** This device turned out to be too slow for 3D, so the films are the better picture. */
  get weak() { return this.stage.live.canvas !== this.first || this.field.kind !== "full"; }
  /** The body, but only while it plays this scene. What a scene does late must not reach the next one. */
  in(scene: number): LiveStage | null { return !this.closed && this.role === scene ? this.stage : null; }

  /** The body becomes what this scene shows. A scene that was left goes on from exactly where it was. */
  enter(scene: number, greets = false) {
    const act = this.acts[scene], { stage } = this; if (!act || this.role === scene) return;
    if (this.role >= 0) this.left.set(this.role, { player: stage.player, turned: this.turned });
    this.name(null); this.glow(null); this.role = scene;
    const old = this.left.get(scene); stage.become(act.card, act.place);
    if (old) stage.player = old.player; else { stage.play(act.card, { reps: 999, speed: act.speed }); if (act.view) stage.player!.look(act.view); if (greets) this.greet(stage.player!); else stage.player!.start(); }
    this.turned = 0; if (old?.turned) this.by(old.turned);
    stage.beside(act.beside ? { card: act.card, delay: 0.3 } : null);
    stage.room(this.room(scene));
  }
  /** Seen from the side at first, then it turns to you, breathes, and begins. */
  private greet(p: NonNullable<LiveStage["player"]>) { p.look("side"); setTimeout(() => p.look("three_quarter"), 1500); setTimeout(() => p.start(), 3600); }
  /** The two ends of the change between a scene and the one after it. Null: that end isn't a body. */
  ends(from: number, k: number): [PlaceId | null, PlaceId | null] {
    const to = from + 1, a = this.has(from), b = this.has(to), { field, stage } = this;
    if (k <= 0 || k >= 1 || !a || !b) { const now = k >= 1 ? to : k <= 0 ? from : a ? from : to; if (this.has(now)) this.enter(now); return [a ? "live" : null, b ? "live" : null]; }
    const swap = (old: number, next: number) => { field.stood(); this.kept = old; this.enter(next); };
    if (this.role === from) { if (this.kept !== to) swap(from, to); }
    else if (this.role === to) { if (this.kept !== from) swap(to, from); }
    // someone flew past the scenes in between, so the old picture is drawn now
    else { this.enter(from); stage.live.fresh(); swap(from, to); }
    return this.role === from ? ["live", "was"] : ["was", "live"];
  }
  /** The plain figure lets its chest drop, or does it well. */
  company(drops: boolean) { const act = this.acts[this.role]; if (act?.beside) this.stage.beside({ card: act.card, delay: 0.3, ...(drops && { mistake: "only_bending_forward" }) }); }
  light(light: Light) { this.kept = -1; this.stage.lighting(this.stage.where, light); this.ready(); }
  /** Where the page's words begin moves the picture's own frame. */
  fit() { if (this.role >= 0) this.stage.room(this.room(this.role)); }
  /** The body follows a breath, wherever the hand has taken it. */
  breathe(seconds: number) { const act = this.acts[this.role]; if (!act) return; const { part, through } = breathAt(seconds), m = act.card.moments.filter((x) => x.breath !== "easy")[part]; if (m) this.stage.scrub(placeOn(act.card, m.id, through)); }

  // ---- a hand on the body
  grab() { this.stage.grab(); }
  by(turn: number) { this.turned += turn; this.stage.turn(turn); this.stage.letGo(true); }
  /** It turns on a little after the finger, and gets there softly. */
  glide(turn: number) { this.turned += turn; this.stage.step(turn); }
  get way() { return Math.round((Math.atan2(Math.sin(this.turned), Math.cos(this.turned)) * 180) / Math.PI); }
  touch(u: number, v: number, around: number): Hit | null { const hit = this.stage.touch(u, v, around); return hit && placeAt(hit); }
  /** Stops the body and lights one part of it, or lets it go on with its own muscles lit. */
  name(hit: Hit | null) { this.glow(hit && lightOf(hit.part, hit.side)); if (hit) this.stage.player?.hold(); else if (this.named) this.stage.player?.resume(); this.named = Boolean(hit); }
  private named = false;
  /** Lights one part in place of the muscles that work, without coming any closer. */
  glow(part: string | null) {
    const act = this.acts[this.role]; if (!act) return;
    const { moments } = act.card; if (!this.muscles.has(act.card)) this.muscles.set(act.card, moments.map((m) => m.muscles));
    moments.forEach((m, i) => { m.muscles = part ? { main: [part], help: [] } : this.muscles.get(act.card)![i]; });
  }
  close() { this.closed = true; this.gone.abort(); this.left.clear(); takeDown(this.field, this.stage); }
}
