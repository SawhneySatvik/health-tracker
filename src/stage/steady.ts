import type { Skeleton } from "@taal/body";

type Turn = Skeleton[string]["turn"]; type At = Skeleton[string]["at"];
/** How a joint was moving: metres a second, and the turn it made in the last picture. */
interface Going { at: At; turn: Turn; in: number }
interface Gap { at: At; turn: Turn }
/** How far a joint may be from where its own speed was taking it, in metres: a fixed part, and more the longer it has been since the last picture. */
const FREE = 0.008, PUSH = 7;
/** How fast a gap closes: after a tenth of a second a third of it is left. */
const CLOSE = 11;
/** Longer without a picture than this, in seconds, and there is nothing to compare with. */
const LONG = 0.12;

/** The movements made after the first 54. Those were looked at and approved with their own small steps in, so they are drawn as they were. */
export const EVENED: ReadonlySet<string> = new Set("arm_circles arnold_press bicycle_crunch bulgarian_split_squat chest_fly concentration_curl cossack_squat crunch curtsy_lunge diamond_push_up donkey_kick dumbbell_sumo_squat fire_hydrant forward_lunge frog_pump front_raise good_morning half_kneeling_hip_rock hollow_hold incline_push_up jump_squat kickstand_deadlift knee_drive_step_up leg_swings neck_side_stretch one_leg_balance one_leg_calf_raise one_leg_deadlift open_book push_press russian_twist shrug side_bend side_plank skater_hop squat_calf_raise squat_to_stand suitcase_carry thruster triceps_kickback wall_shoulder_stretch zottman_curl".split(" "));

const times = (a: Turn, b: Turn): Turn => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const undo = (q: Turn): Turn => [-q[0], -q[1], -q[2], q[3]];
/** A share of a small turn. */
function share(q: Turn, t: number): Turn { const s = q[3] < 0 ? -1 : 1, x = q.map((v, i) => (i < 3 ? v * s * t : 1 + (v * s - 1) * t)) as Turn, l = Math.hypot(...x); return x.map((v) => v / l) as Turn; }
const each = (f: (i: number) => number): At => [f(0), f(1), f(2)];

/**
 * Now and then the body finds a slightly different way to stand from one picture to the next: a knee that was here is
 * suddenly there. Then what is drawn goes on as it was going, and the gap to where it should be closes in a moment.
 * A movement without such a step comes out exactly as it went in.
 */
export class Steady {
  private last: Skeleton | null = null; private going: Record<string, Going> = {}; private gap: Record<string, Gap> | null = null; private left = 0;
  /** After a change of movement or person nothing before counts. */
  forget() { this.last = null; this.going = {}; this.gap = null; }
  /** `target` is where the body should be, `dt` the seconds since the last picture. */
  next(target: Skeleton, dt: number): Skeleton {
    const { last, going } = this; this.last = target;
    if (!last || dt <= 0 || dt > LONG) { this.going = {}; this.gap = null; return target; }
    const names = Object.keys(target).filter((k) => last[k]), off = (k: string) => Math.hypot(...each((i) => target[k].at[i] - last[k].at[i] - going[k].at[i] * dt));
    const stepped = names.some((k) => going[k] && off(k) > FREE + PUSH * dt * dt);
    this.left *= Math.exp(-CLOSE * dt);
    if (stepped) {
      const was = this.gap, left = this.left; this.gap = {}; this.left = 1;
      for (const k of names) {
        const g = going[k], to = target[k], from = last[k], old = was?.[k];
        this.gap[k] = {
          at: each((i) => (old ? old.at[i] * left : 0) + from.at[i] + (g?.at[i] ?? 0) * dt - to.at[i]),
          turn: times(old ? share(old.turn, left) : [0, 0, 0, 1], times(g ? times(share(g.turn, dt / g.in), from.turn) : from.turn, undo(to.turn))),
        };
      }
    } else {
      this.going = Object.fromEntries(names.map((k) => [k, { at: each((i) => (target[k].at[i] - last[k].at[i]) / dt), turn: times(target[k].turn, undo(last[k].turn)), in: dt }]));
      if (this.left < 0.01) this.gap = null;
    }
    const { gap, left } = this; if (!gap) return target;
    return Object.fromEntries(Object.entries(target).map(([k, b]) => { const g = gap[k]; return [k, g ? { at: each((i) => b.at[i] + g.at[i] * left), turn: times(share(g.turn, left), b.turn) } : b]; }));
  }
}
