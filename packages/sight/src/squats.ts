import { bendOf, ENOUGH, far, JOINTS, lately, leanOf, lengthOf, middle, spot, type Picture, type Side, type Spot } from "./points.ts";
import { see, type Unseen } from "./see.ts";
import { buildOf, Follow, type Build } from "./who.ts";

/** All that anyone is told. Never an angle, a score or a point of the body. A new one is made only when something in it has changed. */
export interface Fact {
  /** Whole squats since the start. */
  reps: number;
  /** Where the last movement turned round: high is a shallow one. Left out when it wasn't clear enough to say. */
  depth?: "high" | "middle" | "low";
  /** The one thing to change. It stands until the next movement is over, or until we can't see. */
  cue?: Cue | (string & {});
  /** Or why not. Then nothing is corrected. */
  sees: true | Unseen;
  /** They have stood still for a second, so we know how they stand and may begin. */
  ready: boolean;
  /** The count began again, because this may be somebody else than before. It stands until the first squat after that. */
  anew?: true;
  /** Twice now they went only part of the way, and that isn't counted. It stands until a whole one. */
  half?: true;
}
export type Cue = "chest" | "lower";
export interface Allowed {
  /**
   * How far this person's plan lets the knees bend, in the squat card's own degrees (45 to 115). Without it, Taal never asks anyone to go lower:
   * leave it out for a gentle plan, a sore knee, or when nobody has said.
   */
  depthAllowed?: number;
}

/** The squat card's own ranges at the bottom. A test holds them to content/moves/squat.yaml. */
export const CARD = { knee_bend: [45, 115], root_pitch: [14, 40] } as const;
/** No correction closer to a limit than this. In studies the knee is off by 7 to 15 degrees. */
const ROOM = 10;
/** Down is a bend past this, up is back under that, both on top of the person's own standing bend. To be tuned on real people. */
const DOWN = 45, UP = 30;
/** Above the middle of the card's range a squat is shallow. Between there and thighs nearly level is the middle. */
const SHALLOW = (CARD.knee_bend[0] + CARD.knee_bend[1]) / 2 - ROOM, DEEP = 95;
/** The card tells how far the hips tip. From hip to shoulder our own drawn body leans about ten degrees more than that: 47 in a good squat, 70 with its chest dropped. */
const CHEST = CARD.root_pitch[1] + 10 + ROOM;
/** The chest is looked at near the bottom and on the way up. Going down, the hips lead and it tips further for a moment, as it should. */
const NEAR_BOTTOM = 10;

/** All in milliseconds. */
const STAND = 1_000, SHORTEST = 500, LONGEST = 20_000, HELD = 250;
/** How long an answer must last before it is told: a blink isn't "I can't see you". */
const CALM = 400;
/** A gap this long and the movement isn't judged. This long, and it isn't counted either. This long, and we ask them to stand still again. */
const BLINK = 300, LOST = 1_000, GONE = 3_000;
/** Standing still: the knee and the foot move no more than this. A straight leg never reads as zero, but past this it is bent. */
const STEADY = 10, STEADY_FOOT = 0.08, STRAIGHT = 40;
/** A foot that has gone this far, as a part of the body's length, took a step. */
const STEP = 0.2;
/** In a squat the hips come down by at least this. Marching on the spot bends the knee as far, and they don't. */
const DROP = 0.03;

interface Sample { at: number; bend: number; lean: number; /** How far down the picture the hip is. */ hip: number }
interface Still extends Sample { side: Side; foot: Spot; long: number; build: Build }
interface Try { from: number; samples: Sample[]; past: number; unclear: boolean }

/** Counts squats and finds the one thing to change, from one picture's points after the other. It knows nothing of cameras, and keeps no picture. */
export class Squats {
  private now: Fact = { reps: 0, sees: "no_one", ready: false };
  private last = -Infinity; private good = -Infinity; private three: Sample[] = [];
  private answer: { is: true | Unseen; since: number; told: boolean } | null = null;
  private still: Still[] = []; private standing: Still | null = null;
  /** They were up since the last movement, so a new one may begin. */
  private up = false; private going: Try | null = null;
  private tries = 0; private corrected = -Infinity; private before = new Set<Cue>();
  private who = new Follow();
  constructor(private allowed: Allowed = {}) {}

  get fact(): Fact { return this.now; }

  /** One picture's points. Gives back the same fact as before if nothing changed. */
  look(p: Picture): Fact {
    if (p.at <= this.last) return this.now;
    this.last = p.at;
    const s = see(p, this.standing?.side), gap = p.at - this.good;
    if (this.going && gap > BLINK) this.going.unclear = true;
    if (gap > LOST) { this.going = null; this.up = false; this.three = []; this.still = []; this.who.lost(); }
    if (gap > GONE) this.forget();
    if (s.sees) { this.good = p.at; if (this.who.saw(p, s.side)) { this.going = null; this.still = []; } this.move(p, s.side); }
    this.tell(p.at, s.sees || s.why);
    return this.now;
  }

  private show(part: Partial<Fact>) {
    const next = { ...this.now, ...part };
    for (const k of ["depth", "cue", "anew"] as const) if (next[k] === undefined) delete next[k];
    if ((["reps", "depth", "cue", "sees", "ready", "anew"] as const).some((k) => next[k] !== this.now[k])) this.now = next;
  }
  private forget() { this.standing = null; this.going = null; this.up = false; this.still = []; this.before.clear(); this.show({ ready: false }); }

  /** What we can see is told once it has lasted. The very first answer is told at once. */
  private tell(at: number, is: true | Unseen) {
    if (this.answer?.is !== is) this.answer = { is, since: at, told: !this.answer };
    if (this.answer.told || at - this.answer.since >= CALM) { this.answer.told = true; this.show(is === true ? { sees: true } : { sees: is, cue: undefined }); }
  }

  private move(p: Picture, side: Side) {
    // The middle one of three: a single wild picture changes nothing.
    this.three = [...this.three, { at: p.at, bend: bendOf(p, side), lean: leanOf(p, side), hip: spot(p, JOINTS[side].hip)[1] }].slice(-3);
    const now: Sample = { at: p.at, bend: middle(this.three.map((s) => s.bend)), lean: middle(this.three.map((s) => s.lean)), hip: middle(this.three.map((s) => s.hip)) }, foot = spot(p, JOINTS[side].ankle);
    if (this.standing && far(foot, this.standing.foot) > STEP * this.standing.long) this.forget();
    if (!this.going) this.stand({ ...now, side, foot, long: lengthOf(p, side), build: buildOf(p, side) });
    if (!this.standing) return;
    const bent = now.bend - this.standing.bend;
    if (this.going) {
      this.going.samples.push(now); if (bent > DOWN) this.going.past++;
      if (now.at - this.going.from > LONGEST) this.forget(); else if (bent < UP) this.finish(this.going, now.at);
    } else if (bent < UP) this.up = true;
    else if (this.up) { this.still = []; this.going = { from: now.at, samples: [now], past: bent > DOWN ? 1 : 0, unclear: false }; this.up = false; }
  }

  /** How they stand is measured on themselves, over one second without moving. The straightest such second counts, in case the first one was with soft knees. */
  private stand(now: Still) {
    this.still = lately([...this.still, now], STAND);
    const { still } = this, bends = still.map((s) => s.bend), usual = (of: (s: Still) => number) => middle(still.map(of));
    if (now.at - still[0].at < STAND * 0.9 || still.length < ENOUGH) return;
    if (Math.max(...bends) > STRAIGHT || Math.max(...bends) - Math.min(...bends) > STEADY || still.some((s) => s.side !== now.side || far(s.foot, now.foot) > STEADY_FOOT * now.long)) return;
    const stood = { build: now.build.map((_, i) => usual((s) => s.build[i])), foot: [usual((s) => s.foot[0]), usual((s) => s.foot[1])] as const, long: usual((s) => s.long) }, again = !this.standing;
    // Nobody takes over another one's count, nor how the other one stood. When we can't say who it is, it begins again too, and that is told.
    const other = (again || !this.who.sure) && this.who.another(stood, again);
    if (other) { this.standing = null; this.before.clear(); this.tries = 0; this.corrected = -Infinity; }
    this.up ||= !this.standing;
    this.standing = { ...now, ...stood, bend: Math.min(middle(bends), this.standing?.bend ?? STRAIGHT), hip: usual((s) => s.hip) };
    this.show(other && this.now.reps ? { ready: true, reps: 0, depth: undefined, cue: undefined, anew: true } : { ready: true });
  }

  /** They are up again. Was that a squat, and was there something in it? */
  private finish(t: Try, at: number) {
    this.going = null; this.up = true;
    const { hip, long } = this.standing!;
    if (at - t.from < SHORTEST || Math.max(...t.samples.map((s) => s.hip)) - hip < DROP * long) return;
    const whole = t.past >= 3, one: Partial<Fact> = whole ? { reps: this.now.reps + 1, anew: undefined } : {};
    this.tries++;
    if (t.unclear) { this.before.clear(); return this.show({ ...one, depth: undefined, cue: undefined }); }
    const { bend, faults } = this.judge(t.samples, whole), again = [...faults].filter((f) => this.before.has(f));
    this.before = faults;
    // The chest first: going lower with a dropped chest helps nobody.
    const cue = this.tries - this.corrected < 2 ? undefined : (["chest", "lower"] as const).find((f) => again.includes(f));
    if (cue) this.corrected = this.tries;
    this.show({ ...one, depth: bend < SHALLOW ? "high" : bend < DEEP ? "middle" : "low", cue });
  }

  private judge(all: Sample[], whole: boolean): { bend: number; faults: Set<Cue> } {
    const top = Math.max(...all.map((s) => s.bend)), low = all.findIndex((s) => s.bend > top - NEAR_BOTTOM), bend = middle(all.filter((s) => s.bend > top - NEAR_BOTTOM).map((s) => s.bend));
    const faults = new Set<Cue>(), tipped = all.reduce((ms, s, i) => ms + (i > low && s.lean > CHEST ? s.at - all[i - 1].at : 0), 0);
    if (whole && tipped >= HELD) faults.add("chest");
    if (this.allowed.depthAllowed !== undefined && bend < Math.min(this.allowed.depthAllowed - ROOM, SHALLOW)) faults.add("lower");
    return { bend, faults };
  }
}
