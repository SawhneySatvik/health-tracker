import { JOINTS, NOSE, spot, type Picture, type Side, type Spot } from "./points.ts";

/** Where the camera has to stand: at their side, or in front of them. */
export type View = "side" | "front";
/**
 * How a body is held, in numbers that can be read off one flat picture. All but `low` are degrees.
 * From the side: `knee`, `hip` and `elbow` are 0 when straight, the legs' of the nearer one, or of the one in front once they part, `arm` is how far the upper arm is from hanging down along the body, `lean` how far the body leans to where it faces.
 * `split` is the angle between the two thighs, which tells a lunge from a squat.
 * From the front, of both sides: `elbow_l`, `arm_l` and so on, `apart`, the angle between the legs, and `shift`, how far the hips are from the middle between the feet, towards their left.
 * `low` is how far the hips have come down, and `shift` how far aside, both as a hundredth of the leg's length: 0 is a straight leg on the floor.
 * `reach` is how long the arm looks, as a hundredth of the back's length. An arm that points at the camera looks short, and its angles say nothing.
 * `sag`, only for what is put right: how far the hips hang below the line from the shoulder to the ankle, as a hundredth of that line. It says something about a body that is held long, as in a push-up.
 * `behind` is 1 when the leg that is measured is the one the other hides, and 0 when it is the nearer one.
 * `wide`, only for what is put right: how much further apart the knees are than the feet. Less than 0 is knees that fall inward.
 */
export type Key = "knee" | "hip" | "elbow" | "arm" | "lean" | "split" | "low" | "elbow_l" | "elbow_r" | "arm_l" | "arm_r" | "apart" | "shift" | "wide" | "sag" | "reach" | "behind";
export type Shape = Partial<Record<Key, number>>;
export const KEYS = { side: ["knee", "hip", "elbow", "arm", "lean", "split", "low"], front: ["elbow_l", "elbow_r", "arm_l", "arm_r", "apart", "shift", "low"] } as const satisfies Record<View, readonly Key[]>;
/** Which keys need the arms to be seen. */
export const isArm = (k: Key) => k.startsWith("arm") || k.startsWith("elbow");

/** Two thighs this far apart are told from each other. */
export const PARTED = 20;
const DEG = 180 / Math.PI, from = (a: Spot, b: Spot): Spot => [b[0] - a[0], b[1] - a[1]], long = (a: Spot) => Math.hypot(a[0], a[1]);
/** Between two directions, 0 to 180. */
const between = (a: Spot, b: Spot) => { const l = long(a) * long(b); return l ? Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / l))) * DEG : 0; };

/** `parts`: the legs part in this movement. Only there is it worth asking which one is in front: a leg that is hidden behind the other is seen all over the place. */
export function shapeOf(p: Picture, view: View, side: Side, parts = false): Shape {
  const at = (i: number) => spot(p, i), limbs = (s: Side) => { const j = JOINTS[s], shoulder = at(j.shoulder), hip = at(j.hip), knee = at(j.knee), ankle = at(j.ankle), elbow = at(j.elbow), wrist = at(j.wrist); return { shoulder, hip, knee, ankle, elbow, wrist, trunk: from(shoulder, hip), upper: from(shoulder, elbow), reach: (100 * (long(from(shoulder, elbow)) + long(from(elbow, wrist)))) / (long(from(shoulder, hip)) || 1) }; };
  const near = limbs(side), other = limbs(side === "left" ? "right" : "left"), legOf = (l: typeof near) => long(from(l.hip, l.knee)) + long(from(l.knee, l.ankle));
  // From the front a bent leg points at the camera and looks short, so there the longer of the two is the measure.
  const leg = (view === "side" ? legOf(near) : Math.max(legOf(near), legOf(other))) || 1, low = 100 * (1 - (Math.max(near.ankle[1], other.ankle[1]) - (view === "side" ? near.hip[1] : (near.hip[1] + other.hip[1]) / 2)) / leg);
  if (view === "side") {
    /* where they face: the nose is on that side of a line up the back, also when they lie or look at the floor, while the toes of a foot that has gone back point down */ const face = from(at(JOINTS[side].ear), at(NOSE)), ahead = Math.sign(near.trunk[1] * face[0] - near.trunk[0] * face[1]) || 1;
    /* the finder takes one leg for the other all the time once they part, so then it is always the one in front that is measured, whichever it is */ const split = between(from(near.hip, near.knee), from(other.hip, other.knee)), before = (l: typeof near) => (l.knee[0] - l.hip[0]) * ahead, front = parts && split > PARTED && before(other) > before(near) ? other : near;
    return {
      knee: between(from(front.hip, front.knee), from(front.knee, front.ankle)), hip: between(near.trunk, from(front.hip, front.knee)),
      elbow: between(near.upper, from(near.elbow, near.wrist)), arm: between(near.trunk, near.upper), lean: Math.atan2(-near.trunk[0] * ahead, near.trunk[1]) * DEG, split, low, reach: near.reach, behind: +(front === other),
      sag: (100 * (near.hip[1] - near.shoulder[1] - ((near.ankle[1] - near.shoulder[1]) * (near.hip[0] - near.shoulder[0])) / (near.ankle[0] - near.shoulder[0] || 1))) / (long(from(near.shoulder, near.ankle)) || 1),
    };
  }
  const l = limbs("left"), r = limbs("right"), /* their left is on the right of an unmirrored picture */ out = Math.sign(l.hip[0] - r.hip[0]) || 1;
  return {
    elbow_l: between(l.upper, from(l.elbow, l.wrist)), elbow_r: between(r.upper, from(r.elbow, r.wrist)), arm_l: between(l.trunk, l.upper), arm_r: between(r.trunk, r.upper),
    apart: between(from(l.hip, l.ankle), from(r.hip, r.ankle)), low,
    shift: (50 * out * (l.hip[0] + r.hip[0] - l.ankle[0] - r.ankle[0])) / leg, wide: (100 * out * (l.knee[0] - r.knee[0] - l.ankle[0] + r.ankle[0])) / leg, reach: Math.min(l.reach, r.reach),
  };
}
