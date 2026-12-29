import { far, JOINTS, lengthOf, middle, NOSE, spot, type Picture, type Side, type Spot } from "./points.ts";

// Whether it is still the same person. It asks for a body that stands still and is seen from the side, and knows nothing of what they do in between, so it holds for any movement that is counted.
// It never learns who somebody is. It holds six shares of one body's length, where it stood and how large it was, and that goes with the page.

/** How a body is built: each part as a share of the way from shoulder to ankle, so that it is the same near and far. */
export type Build = readonly number[];
export function buildOf(p: Picture, side: Side): Build {
  const { ear, shoulder, hip, knee, ankle, toe } = JOINTS[side], at = (i: number) => spot(p, i), long = lengthOf(p, side) || 1;
  return [[shoulder, hip], [hip, knee], [knee, ankle], [ear, shoulder], [ear, NOSE], [ankle, toe]].map(([a, b]) => far(at(a), at(b)) / long);
}
/**
 * How far any one part may be off, tried out on films of our own drawn bodies. The finder gives one body the same build near and far to within 0.006, and to within 0.02 when it is seen from the other side or by a tilted phone.
 * Past the second it is somebody else, such as a child after a grown-up. Between the two nobody can say. Two people who are built alike can't be told apart by this, and that is why a leap counts by itself.
 */
const ALIKE = 0.015, CLEARLY = 0.05;
export function sameBuild(a: Build, b: Build): "same" | "other" | "unsure" {
  const off = Math.max(...a.map((x, i) => Math.abs(x - b[i])));
  return off <= ALIKE ? "same" : off > CLEARLY ? "other" : "unsure";
}

/** From one picture to the next a body goes no further than this, in its own lengths: so much at once, because the finder isn't exact, and so much a second. A run is about two. */
const TWITCH = 0.15, SPEED = 2.5;
/** Nor does it grow or shrink by more than this at once. */
const GROWN = Math.log(1.35);
/** Back where they stood, and as large: this near, in their own lengths. */
const PLACE = 0.2, LARGE = Math.log(1.15);

interface Where { at: number; x: number; y: number; long: number }
export interface Stood { build: Build; foot: Spot; long: number }

/** Follows one body from picture to picture. */
export class Follow {
  private three: Where[] = []; private was: Where | null = null;
  private known: Stood | null = null; private unseen = false; private leapt = false;

  /** Every picture in which they can be seen well. True when the body is suddenly somewhere else, so that nothing measured before belongs to it. */
  saw(p: Picture, side: Side): boolean {
    const [x, y] = spot(p, JOINTS[side].hip);
    // The middle one of three: a single wild picture is no leap.
    this.three = [...this.three, { at: p.at, x, y, long: lengthOf(p, side) }].slice(-3);
    const usual = (of: (w: Where) => number) => middle(this.three.map(of)), now: Where = { at: p.at, x: usual((w) => w.x), y: usual((w) => w.y), long: usual((w) => w.long) }, { was } = this;
    const leap = was !== null && (Math.hypot(now.x - was.x, now.y - was.y) > (TWITCH + (SPEED * (now.at - was.at)) / 1000) * was.long || Math.abs(Math.log(now.long / was.long)) > GROWN);
    this.was = now; this.leapt ||= leap;
    return leap;
  }
  /** They were out of sight for so long that somebody else may have come. */
  lost() { this.unseen = true; this.three = []; this.was = null; }
  /**
   * They stand still. Is it somebody else than the last time, or can't we say? `again` when their place was lost too, so that all of it is measured anew.
   * Followed all the way, it is the same person unless they are clearly built otherwise. Out of sight and back in another place, only a body built alike goes on. After a leap nobody does, except where they stood before.
   */
  another(now: Stood, again: boolean): boolean {
    const { known } = this, is = known && sameBuild(known.build, now.build);
    const back = known && far(now.foot, known.foot) < PLACE * known.long && Math.abs(Math.log(now.long / known.long)) < LARGE;
    const other = is !== null && (is === "other" || (this.leapt ? !back : this.unseen && again && is !== "same"));
    this.known = now; this.unseen = this.leapt = false;
    return other;
  }
  /** After they were lost, or somebody else's body was in their place: back where they stood, as large, and not clearly built otherwise. Whoever was out of sight has to be built alike, because somebody else may have come. */
  found(now: Stood, was: Stood): boolean { const is = sameBuild(was.build, now.build); return (this.unseen || this.leapt) && far(now.foot, was.foot) < PLACE * was.long && Math.abs(Math.log(now.long / was.long)) < LARGE && (this.unseen ? is === "same" : is !== "other"); }
  /** Nothing has happened since that makes it worth asking. */
  get sure() { return this.known !== null && !this.unseen && !this.leapt; }
}
