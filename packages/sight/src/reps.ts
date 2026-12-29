import { ENOUGH, far, JOINTS, lately, lengthOf, middle, spot, type Picture, type Side, type Spot } from "./points.ts";
import { keysOf, moves, onFloor, STAYS, type Plan } from "./plan.ts";
import { see, type Unseen } from "./see.ts";
import { isArm, PARTED, shapeOf, type Key, type Shape } from "./shape.ts";
import type { Fact } from "./squats.ts";
import { buildOf, Follow, type Build } from "./who.ts";

/** Parts of the way to the card's far end. Out is past the first, back is under the second. A trip that never comes as far as the plan's `whole` isn't counted. */
const OUT = 0.4, BACK = 0.3;
/** Nobody has to come all the way back each time. Whoever comes back past the first, as a part of how far they went, and goes out again by the second, has done one and begins the next. Not where one foot goes far behind: there the finder takes one leg for the other in the middle of it. */
const TURN = 0.45, AGAIN = 0.2;
/** Every joint that takes part has to go at least this much of its own way: a jumping jack with the legs alone is none. */
const EACH = 0.38;
/** How well the way they went has to point where the card's does: 1 is the same, 0 is another movement altogether. */
const LIKE = 0.86;
/** A squat leans further forward than this, and a lunge doesn't. */
const UPRIGHT = 18;
/** All in milliseconds, as for the squat. */
const STAND = 1_000, SHORTEST = 350, LONGEST = 20_000, HELD = 200, CALM = 400, /** Back is only back once it lasts, but for the quick ones, where the next begins at once. */ SETTLED = 200, BLINK = 300, LOST = 1_000, GONE = 3_000;
/** Keeping still, and near enough to how the card begins: within a third of the way that joint has to go. Somebody deep in a lunge isn't sitting. */
const STEADY = 12, STEADY_FOOT = 0.08, NEAR = { part: 1 / 3, least: 20, most: 38 };
const STEP = 0.35;
/** One leg and then the other: the next one comes within this many milliseconds, also for somebody who marches slowly. */
const NEXT = 5_000;
/** A card that begins with the feet this far apart is only begun by somebody who stands at least half as wide. Just standing there is not a split squat. */
const STANCE = 25;
/** And how the rest of the body is held before: the arms where the arms do the work, and how far it leans. Arms that hang don't begin with the hands behind the head, and nobody who lies on the floor stands at a wall. */
const ARMS = 45, LEANS = 30, /** A back that isn't upright is that of a row, or of a push-up. Their hips tell them apart. */ UPSIDE = 45, HIPS = 40;
/** An arm that looks shorter than this part of what it should, for most of the trip's far half, points at the camera: an arm raised to the side is no curl. One that looks a little short is counted, and nothing is said about how it is held. With the back bent over nothing else looks like it, and there the arm is often half hidden. */
const REACH = 0.59, CLEAR = 0.7;
/** So much of a lean counts as how they stand, or how the phone does. */
const CROOKED = 20;
/** Somebody else's body in the picture for a moment changes nothing, when they are found again where they stood within this many milliseconds. */
const FOUND = 6_000;

interface Sample { at: number; shape: Shape }
interface Still extends Sample { side: Side; foot: Spot; long: number; build: Build }
interface Way { by: Shape; long: number; parts: Key[]; /** Which of the plan's starts and ends. */ i: number }

/** How far they came, without the one picture in twelve where the finder saw a joint somewhere else. */
const high = (all: number[]) => [...all].sort((a, b) => b - a)[Math.floor(all.length / 12)];

/** Counts one movement, there and back, from what its card says. It knows nothing of cameras, and keeps no picture. */
export class Reps {
  private now: Fact = { reps: 0, sees: "no_one", ready: false };
  private last = -Infinity; private good = -Infinity; private three: Sample[] = [];
  private answer: { is: true | Unseen; since: number; told: boolean } | null = null;
  private still: Still[] = []; private standing: Still | null = null; private up = false;
  private going: { from: number; samples: Sample[]; unclear: boolean; /** Since when they seem to be back. */ back?: number; /** The farthest, and the nearest since. */ top: number; low: number; turn: number } | null = null;
  private halves = 0; private old: { standing: Still; at: number } | null = null; private tries = 0; private corrected = -Infinity; private before = false; private who = new Follow();
  /** Quick lifts of one leg and then the other. The finder sees the leg behind jump up while they only stand there, but never the nearer one, so a lift of the one behind counts only beside one of the nearer. */ private turns: boolean; private lifted = { near: -Infinity, behind: -Infinity, counted: -Infinity };
  private begins = ""; private parts: Set<Key>; private keys: Key[]; private read: Key[]; private starts: Shape[]; private ways: Way[]; private near: Shape[]; private arms: boolean; /** Its feet leave their place, so a step means nothing. */ private steps: boolean; private parted: boolean; /** It begins with one foot far behind the other. The finder takes one leg for the other even while nothing moves. */ private astride: boolean; /** So, or on the floor where one leg hides the other: where the feet are can't be relied on. */ private vague: boolean;

  constructor(private plan: Plan) {
    this.keys = keysOf(plan); this.starts = plan.starts ?? plan.ends.map(() => plan.start);
    // What is only looked at to put it right is kept beside the rest, and takes no part in counting.
    this.read = [...new Set([...this.keys, ...(plan.fault && "key" in plan.fault ? [plan.fault.key] : []), ...(plan.ends[0].reach ? ["reach" as const] : []), ...(plan.least ? ["behind" as const] : [])])];
    this.ways = plan.ends.map((_, i) => this.wayOf(i, this.starts[i]));
    this.near = this.starts.map((s, i) => { const same = this.ways.filter((w) => this.alike(this.starts[w.i], s) || w.i === i); return Object.fromEntries(this.keys.map((k) => [k, Math.min(NEAR.most, Math.max(NEAR.least, NEAR.part * Math.max(...same.map((w) => Math.abs(w.by[k]!)))))])); });
    this.parts = new Set(this.ways.flatMap((w) => w.parts)); this.arms = [...this.parts].some(isArm); this.astride = this.starts.some((s) => (s.split ?? 0) >= STANCE); this.vague = this.astride || onFloor(plan); this.steps = this.parts.has("split") || this.parts.has("apart") || this.astride; this.parted = [...this.starts, ...plan.ends].some((s) => (s.split ?? 0) > PARTED); this.turns = this.parted && plan.least !== undefined;
  }
  get fact(): Fact { return this.now; }

  /** From how somebody stands to the card's far end. Whoever stands with the elbow a little bent has less of a way to go, and the end is the same for all. */
  private wayOf(i: number, start: Shape): Way {
    const end = this.plan.ends[i], card = this.starts[i], parts = this.keys.filter((k) => moves(k, end[k]! - card[k]!)), by: Shape = Object.fromEntries(this.keys.map((k) => [k, end[k]! - (parts.includes(k) ? start : card)[k]!]));
    return { by, long: Math.hypot(...Object.values(by)), parts, i };
  }
  private alike(a: Shape, b: Shape) { return this.keys.every((k) => a[k] === b[k]); }

  look(p: Picture): Fact {
    if (p.at <= this.last) return this.now;
    this.last = p.at;
    const s = see(p, this.standing?.side, { view: this.plan.view, arms: this.arms }), gap = p.at - this.good;
    if (this.going && gap > BLINK) this.going.unclear = true;
    if (gap > LOST) { this.going = null; this.up = false; this.three = []; this.still = []; this.who.lost(); }
    if (gap > GONE) this.forget();
    if (s.sees) { this.good = p.at; if (this.who.saw(p, s.side)) { this.going = null; this.still = []; } this.move(p, s.side); }
    this.tell(p.at, s.sees || s.why);
    return this.now;
  }

  private show(part: Partial<Fact>) {
    const next = { ...this.now, ...part };
    for (const k of ["cue", "anew", "half"] as const) if (next[k] === undefined) delete next[k];
    if ((["reps", "cue", "sees", "ready", "anew", "half"] as const).some((k) => next[k] !== this.now[k])) this.now = next;
  }
  private forget() { if (this.standing) this.old = { standing: this.standing, at: this.last }; this.standing = null; this.going = null; this.up = false; this.still = []; this.before = false; this.show({ ready: false }); }
  /** What we can see is told once it has lasted. The very first answer is told at once. */
  private tell(at: number, is: true | Unseen) {
    if (this.answer?.is !== is) this.answer = { is, since: at, told: !this.answer };
    if (this.answer.told || at - this.answer.since >= CALM) { this.answer.told = true; this.show(is === true ? { sees: true } : { sees: is, cue: undefined }); }
  }

  /** How far they have come from how they stood, on the way to each far end: 0 is where they began, 1 the card's end. */
  private along(shape: Shape): number[] { const s = this.standing!.shape; return this.ways.map(({ by, long }) => this.keys.reduce((sum, k) => sum + (shape[k]! - s[k]!) * by[k]!, 0) / long ** 2); }

  private move(p: Picture, side: Side) {
    // The middle one of three: a single wild picture changes nothing.
    this.three = [...this.three, { at: p.at, shape: shapeOf(p, this.plan.view, side, this.parted) }].slice(-3);
    const now: Sample = { at: p.at, shape: Object.fromEntries(this.read.map((k) => [k, middle(this.three.map((s) => s.shape[k]!))])) }, /* where they are: by a foot, or by the hips where the feet are mixed up */ foot = spot(p, JOINTS[side][this.vague ? "hip" : "ankle"]);
    if (!this.going) { const mine = { ...now, side, foot, long: lengthOf(p, side), build: buildOf(p, side) }; this.stand(mine); if (!this.standing && this.old && now.at - this.old.at < FOUND && this.who.found(mine, this.old.standing)) { this.standing = this.old.standing; this.show({ ready: true }); } }
    if (!this.standing) return;
    const gone = Math.max(...this.along(now.shape));
    if (this.going) {
      this.going.samples.push(now);
      const g = this.going; if (gone > g.top) { g.top = g.low = gone; g.turn = g.samples.length; } else if (gone < g.low) { g.low = gone; g.turn = g.samples.length; }
      if (now.at - g.from > LONGEST) this.forget();
      else if (!this.plan.least && !this.parted && g.low < TURN * Math.min(1, g.top) && gone > g.low + AGAIN) { const rest = g.samples.splice(g.turn); this.finish(g, g.samples.at(-1)!.at); this.up = false; this.going = { from: rest[0].at, samples: rest, unclear: false, top: gone, low: gone, turn: rest.length }; }
      else if (gone >= BACK) this.going.back = undefined; else if (now.at - (this.going.back ??= now.at) >= (this.plan.least ? 0 : SETTLED)) this.finish(this.going, now.at);
    } else if (gone < BACK) { this.up = true; if (!this.steps && far(foot, this.standing.foot) > STEP * this.standing.long) this.forget(); }
    else if (gone > OUT && this.up) { this.still = []; this.going = { from: now.at, samples: [now], unclear: false, top: gone, low: gone, turn: 1 }; this.up = false; }
  }

  /** How they begin is measured on themselves, over one second without moving, and only where the card begins too. */
  private stand(now: Still) {
    this.still = lately([...this.still, now], STAND);
    const { still } = this, usual = (of: (s: Still) => number) => middle(still.map(of));
    if (now.at - still[0].at < STAND * 0.9 || still.length < ENOUGH) return;
    const shape: Shape = Object.fromEntries(this.read.map((k) => [k, usual((s) => s.shape[k]!)])), takes = (k: Key) => this.parts.has(k);
    if (this.keys.some((k) => { const all = still.map((s) => s.shape[k]!).sort((a, b) => a - b), few = this.vague ? Math.floor(all.length / 4) : 0; return all.at(-1 - few)! - all[few] > STEADY * (takes(k) ? 1 : 1.6); })) return;
    // Which of the card's beginnings it is. Any far end may come next: the finder can take one leg for the other on the way down.
    const begins = this.starts.map((s, i) => i).filter((i) => { const s = this.starts[i]; return this.keys.every((k) => (!takes(k) || Math.abs(shape[k]! - s[k]!) <= this.near[i][k]!) && (!(k === "split" || k === "apart") || s[k]! < STANCE || Math.abs(shape[k]! - s[k]!) <= s[k]! / 2) && Math.abs(shape[k]! - s[k]!) <= (k === "lean" ? LEANS : k === "hip" && s.lean! > UPSIDE ? HIPS : this.arms && k.startsWith("arm") ? ARMS : Infinity)); });
    if (!begins.length) return;
    if (still.some((s) => s.side !== now.side || far(s.foot, now.foot) > STEADY_FOOT * now.long)) return;
    const stood = { build: now.build.map((_, i) => usual((s) => s.build[i])), foot: [usual((s) => s.foot[0]), usual((s) => s.foot[1])] as const, long: usual((s) => s.long) }, again = !this.standing;
    const other = (again || !this.who.sure) && this.who.another(stood, again);
    if (other) { this.before = false; this.tries = this.halves = 0; this.corrected = -Infinity; }
    this.up ||= !this.standing;
    // Of two such seconds the one nearer to how the card begins counts, so that a rest half way there changes nothing.
    const off = (x: Shape) => Math.min(...begins.map((i) => Math.hypot(...this.keys.map((k) => x[k]! - this.starts[i][k]!)))), was = other || begins.join() !== this.begins ? undefined : this.standing?.shape;
    this.standing = { ...now, ...stood, shape: was && off(was) < off(shape) ? was : shape }; this.begins = begins.join(); this.ways = this.starts.map((_, i) => this.wayOf(i, this.standing!.shape));
    this.show(other && this.now.reps ? { ready: true, reps: 0, cue: undefined, anew: true } : { ready: true });
  }

  /** They are back. Was that the movement, all of it, and was there something in it? */
  private finish(t: { from: number; samples: Sample[]; unclear: boolean; top: number }, at: number) {
    this.going = null; this.up = true;
    if (at - t.from < (this.plan.least ?? SHORTEST)) return;
    const wide = Math.max(...t.samples.map((x) => x.shape.split ?? 0)), behind = this.turns && middle(t.samples.filter((x) => x.shape.split! >= wide / 2).map((x) => x.shape.behind!)) === 1, { lifted } = this;
    if (this.turns && !behind) lifted.near = at;
    const s = this.standing!.shape;
    const way = this.ways.find((w, i) => {
      const all = t.samples.map((x) => this.along(x.shape)[i]), top = high(all), part = top < this.plan.whole; if (part && !this.short(t.samples, w)) return false;
      const there = t.samples.filter((_, n) => all[n] > Math.min(1, top) * 0.92), by = (k: Key) => middle(there.map((x) => x.shape[k]!)) - s[k]!;
      const like = (keys: Key[]) => keys.every((k) => !w.parts.includes(k) || by(k) / w.by[k]! >= EACH) && keys.reduce((sum, k) => sum + by(k) * w.by[k]!, 0) / (Math.hypot(...keys.map(by)) * Math.hypot(...keys.map((k) => w.by[k]!))) >= LIKE;
      // The finder can take the leg behind for the one in front, and then nothing tells a lunge from a squat but the body, which stays upright.
      const { reach } = this.plan.ends[w.i]; if (reach && (this.starts[w.i].lean ?? 0) <= UPSIDE && middle(t.samples.filter((_, n) => all[n] > top / 2).map((x) => x.shape.reach!)) < reach * REACH) return false;
      if (this.keys.some((k) => STAYS[k] !== undefined && !w.parts.includes(k) && !(k === "split" && this.astride) && Math.abs(by(k) - w.by[k]!) > (this.plan.stays?.[k] ?? STAYS[k]!) * (k === "split" && this.arms ? 1.7 : 1))) return false;
      return there.length > 1 && (like(part ? this.keys.filter((k) => !this.same(k)) : this.keys) || (w.parts.includes("split") && Math.abs(by("lean")) < UPRIGHT && like(this.keys.filter((k) => k !== "split"))));
    });
    if (!way) { if (!t.unclear && !behind && t.top < this.plan.whole && this.toward(t.samples)) { if (++this.halves >= 2) this.show({ half: true }); } return; }
    this.halves = 0;
    let n = 1;
    if (this.turns) {
      if (behind && at - lifted.near > NEXT) { if (at - lifted.counted > NEXT) lifted.behind = at; return; }
      // The very first one was the leg behind, and now the nearer one shows that they do lift their legs.
      if (behind) lifted.near = -Infinity; else if (at - lifted.behind <= NEXT) n = 2;
      lifted.behind = -Infinity; lifted.counted = at;
    }
    const one: Partial<Fact> = { reps: this.now.reps + n, anew: undefined, half: undefined }; this.tries++;
    if (t.unclear) { this.before = false; return this.show({ ...one, cue: undefined }); }
    const { fault } = this.plan, is = fault !== undefined && this.wrong(t.samples, way), again = is && this.before; this.before = is;
    const cue = again && this.tries - this.corrected >= 2 ? fault!.id : undefined; if (cue) this.corrected = this.tries;
    this.show({ ...one, cue });
  }

  /** Not all of it, and only for the one thing that is put right: the legs jumped wide, and the arms stopped half way. It counts, and it is said. */
  private short(all: Sample[], way: Way): boolean {
    const f = this.plan.fault; if (!f || !("key" in f) || f.over !== way.by[f.key]! < 0 || !way.parts.includes(f.key)) return false;
    const rest = way.parts.filter((k) => !this.same(k)); if (!rest.length) return false;
    const s = this.standing!.shape, long = rest.reduce((sum, k) => sum + way.by[k]! ** 2, 0);
    return Math.max(...all.map((x) => rest.reduce((sum, k) => sum + (x.shape[k]! - s[k]!) * way.by[k]!, 0) / long)) >= this.plan.whole;
  }

  /** What the one mistake is about: that joint on both sides, and the rest of the arm with it. */
  private same(k: Key): boolean { const f = this.plan.fault; return f !== undefined && "key" in f && (k.replace(/_[lr]$/, "") === f.key.replace(/_[lr]$/, "") || (isArm(k) && isArm(f.key))); }
  /** It was this movement, only not all of it. */
  private toward(all: Sample[]): boolean {
    const s = this.standing!.shape;
    return this.ways.some((w, i) => { const gone = all.map((x) => this.along(x.shape)[i]), top = high(gone), there = all.filter((_, n) => gone[n] > top * 0.92), by = this.keys.map((k) => middle(there.map((x) => x.shape[k]!)) - s[k]!); return this.keys.reduce((sum, k, n) => sum + by[n] * w.by[k]!, 0) / (Math.hypot(...by) * w.long || 1) >= LIKE; });
  }

  /** Whether the one thing we look for was in it. */
  private wrong(all: Sample[], way: Way): boolean {
    const f = this.plan.fault!, i = this.ways.indexOf(way), gone = all.map((x) => this.along(x.shape)[i]), top = Math.min(1, high(gone));
    if ("quick" in f) { const high = gone.findLastIndex((g) => g > top * 0.75), low = gone.findIndex((g, n) => n > high && g < top * 0.4); return all[low < 0 ? all.length - 1 : low].at - all[high].at < f.quick; }
    const read = (x: Shape) => (f.key.endsWith("_l") ? (x[f.key]! + x[f.key.replace("_l", "_r") as Key]!) / 2 : x[f.key]!);
    const own = f.from === undefined ? 0 : this.standing!.shape[f.key]! - f.from, past = f.past + (f.key === "lean" ? Math.max(-CROOKED, Math.min(CROOKED, own)) : own);
    const there = f.all ? all : all.filter((_, n) => gone[n] > top * 0.85), { reach } = this.plan.ends[way.i]; let ms = 0;
    if (reach && isArm(f.key) && middle(there.map((x) => x.shape.reach!)) < reach * CLEAR) return false;
    there.forEach((x, n) => { const is = read(x.shape); if (n && (f.over ? is > past : is < past && is > (f.meant ?? -Infinity))) ms += Math.min(200, x.at - there[n - 1].at); });
    return ms >= Math.min(HELD, (there.at(-1)!.at - there[0].at) * 0.6);
  }
}
