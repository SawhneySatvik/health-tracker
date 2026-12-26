import { z } from "zod";
import { Order, check } from "./order.ts";
import { Base, Condition, Hand, Kit, Language, POSE_KEYS, Side, Style, View, type PoseKey } from "./words.ts";

const id = z.string().regex(/^[a-z][a-z0-9_]*$/, "Use small letters, digits and _");
const text = z.string().trim().min(1);
/** A line the coach may say. Short, because it is said while the person is moving. */
const cue = text.refine((s) => s.split(/\s+/).length <= 12, "At most 12 words");
const poseKey = z.enum(POSE_KEYS as [PoseKey, ...PoseKey[]]);
const degrees = z.number().min(-360).max(360);
export const Pose = z.partialRecord(poseKey, degrees);
export type Pose = z.infer<typeof Pose>;

export const Contact = z.strictObject({
  part: z.enum(["heel", "ball", "knee", "hip", "hand", "forearm", "elbow", "chest", "back", "shoulders", "head", "shin", "side"]),
  side: Side.optional(),
  on: z.enum(["floor", "wall", "chair", "step", "bench"]),
});
export type Contact = z.infer<typeof Contact>;

export const Moment = z.strictObject({
  id,
  /** Where the body is when this moment ends. */
  pose: Pose,
  /** How far a small nudge may take a joint. */
  range: z.partialRecord(poseKey, z.tuple([degrees, degrees])).optional(),
  contacts: z.array(Contact),
  /** A jump that goes somewhere: how many metres to the left, or below zero to the right. Only while nothing touches the floor. */
  go: z.number().min(-1).max(1).optional(),
  hands: Hand.optional(),
  seconds: z.number().positive().max(60),
  /** What leads the movement. */
  first: z.array(poseKey).optional(),
  breath: z.enum(["in", "out", "easy", "pause"]),
  muscles: z.strictObject({ main: z.array(id), help: z.array(id) }),
  feel: text,
  stuck: text,
});
export type Moment = z.infer<typeof Moment>;

export const Ask = z.strictObject({ id, means: text, say: text, show: Order, quick: z.literal(true).optional() });
export type Ask = z.infer<typeof Ask>;
export const Mistake = z.strictObject({ id, looks: text, why: text, fix: cue, moment: id, view: View, pose: Pose });
export type Mistake = z.infer<typeof Mistake>;
export const Change = z.strictObject({ to: id, why: text });
export type Change = z.infer<typeof Change>;

/** Every card answers at least these. */
export const EIGHT = ["which_side", "how_far", "breathe", "where_feel", "slower", "from_the_side", "it_hurts", "dont_understand"] as const;

export const Card = z.strictObject({
  id,
  version: z.number().int().positive(),
  /** A professional who checked it. Not the same as being approved for the app. */
  reviewed_by: text.nullable(),
  names: z.partialRecord(Language, text).refine((n) => n.en, "Needs an English name").transform((n) => n as Partial<Record<Language, string>> & { en: string }),
  heard_as: z.array(text),
  not_same_as: z.array(id),
  goal: text,
  group: z.enum(["gym", "dumbbell", "yoga", "breath"]),
  base: Base,
  space: text,
  kit: z.array(Kit),
  sides: z.enum(["both", "alternate", "one_then_other"]),
  moments: z.array(Moment).min(1),
  keep: z.array(text).min(1),
  tempo: z.strictObject({ usual: text, learning: text, count: text }),
  load: z.strictObject({ grip: Hand, path: text, put_down: text, let_go: text }).optional(),
  /** By moment. Up to five ways of saying the same thing. */
  say: z.record(id, z.partialRecord(Style, cue)),
  checks: z.array(z.strictObject({ id, ask: text, no_means: text })).min(1),
  mistakes: z.array(Mistake).min(1),
  asks: z.array(Ask),
  views: z.record(z.string(), View).refine((v) => v.default, "Needs a default view").transform((v) => v as Record<string, View> & { default: View }),
  easier: z.array(Change),
  harder: z.array(Change),
  swap: z.array(Change),
  caution: z.array(z.strictObject({ who: Condition, do: z.enum(["avoid", "easier", "short_hold", "ask_doctor"]), use: id.optional() })),
  not_today: z.array(Condition),
  evidence: z.record(z.string(), z.enum(["study", "expert", "ours"])),
}).superRefine((card, ctx) => {
  const wrong = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  const moments = card.moments.map((m) => m.id);
  if (new Set(moments).size !== moments.length) wrong(["moments"], "Two moments share a name");
  for (const m of moments) if (!card.say[m]?.action) wrong(["say", m], "Every moment needs at least an `action` line");
  for (const m of Object.keys(card.say)) if (!moments.includes(m)) wrong(["say", m], "No such moment");
  card.mistakes.forEach((x, i) => { if (!moments.includes(x.moment)) wrong(["mistakes", i, "moment"], "No such moment"); });
  card.moments.forEach((m, i) => {
    if (m.go && m.contacts.length) wrong(["moments", i, "go"], "Only a body with nothing on the floor can travel");
    for (const [k, [low, high]] of Object.entries(m.range ?? {})) {
      const at = m.pose[k as PoseKey];
      if (low > high || at === undefined || at < low || at > high) wrong(["moments", i, "range", k], "The pose must sit inside its range");
    }
  });
  for (const q of EIGHT) if (!card.asks.some((a) => a.id === q)) wrong(["asks"], `No answer to ${q}`);
  card.asks.forEach((a, i) => { const c = check(a.show, card as Card); if (!c.ok) wrong(["asks", i, "show"], `Not on this card. Allowed: ${c.allowed.join(", ")}`); });
  if (card.group === "dumbbell" && !card.load) wrong(["load"], "A dumbbell move needs grip, path and how to put it down");
  card.caution.forEach((c, i) => { if (c.do === "easier" && !c.use) wrong(["caution", i, "use"], "Say which easier move to use"); });
});
export type Card = z.infer<typeof Card>;
