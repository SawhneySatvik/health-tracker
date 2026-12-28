import { Condition, Kit, Side } from "@taal/cards";
import { z } from "zod";

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "A time like 08:30");
const answer = z.boolean().nullable();

/** What setup asks. Everything can be left open: leaving half way keeps what was given. The same as a row in `setup`. */
export const Setup = z.strictObject({
  goal: z.enum(["move", "stronger", "lose", "calm", "manage"]), days: z.number().int().min(1).max(7), minutes: z.number().int().min(5).max(180),
  place: z.enum(["home", "gym", "outside"]), kit: z.array(Kit), food_type: z.enum(["veg", "egg", "all", "jain", "vegan"]),
  /** The eight health questions, in order. `null` is not answered, and counts as a yes. */
  screen: z.tuple([answer, answer, answer, answer, answer, answer, answer, answer]), doctor_agreed: z.boolean(),
  height_cm: z.number().min(100).max(250).nullable(), weight_kg: z.number().min(20).max(400).nullable(), sex: z.enum(["woman", "man"]).nullable(),
  time_zone: z.string().min(1).max(60), meal_times: z.strictObject({ breakfast: clock, lunch: clock, dinner: clock }).nullable(),
});
export type Setup = z.infer<typeof Setup>;
export type Screen = Setup["screen"];

export const Concern = z.strictObject({
  id: z.uuid(), kind: z.enum(["pain", "injury", "condition", "allergy", "pregnancy"]),
  /** A condition from the fixed list, or the person's own word for an allergy or an illness. */
  what: z.union([Condition, z.string().trim().min(1).max(80)]), side: Side.optional(), state: z.enum(["now", "better", "gone"]),
});
export type Concern = z.infer<typeof Concern>;

/** As written on the strip. Taal never fills in a strength or a time. */
export const Medicine = z.strictObject({
  id: z.uuid(), name: z.string().trim().min(1).max(120), ingredient: z.string().max(200), strength: z.string().max(60).nullable(),
  times: z.array(clock).max(8), food: z.enum(["with", "before", "after", "any"]), active: z.boolean(),
});
export type Medicine = z.infer<typeof Medicine>;

/**
 * Says that a rule is on, and never why. `until` is empty for one that a person has to take off.
 * `quiet`: nothing cheerful rings or is shown before `until`. `still`: and no word about moving after that either, until they have moved again. `moved` is the day they did.
 */
export const Mark = z.strictObject({ kind: z.enum(["today_over", "no_weight_goals", "quiet", "still"]), until: z.iso.datetime({ offset: true }).nullable(), moved: z.iso.date().optional() });
export type Mark = z.infer<typeof Mark>;

/** How the body on screen looks. The same shape as `Person` in @taal/body. It is never read as the person's own weight or height. */
export const Look = z.strictObject({
  shape: z.enum(["woman", "man"]), height_cm: z.number().min(130).max(210), build: z.number().min(0).max(1), muscle: z.number().min(0).max(1), curves: z.number().min(0).max(1),
  skin: z.string().max(20), hair: z.string().max(30), wear: z.string().max(20),
});
export type Look = z.infer<typeof Look>;

/** Who someone is, as far as plans need to know. Kept on the device. */
export const Profile = z.strictObject({
  name: z.string().trim().min(1).max(80).nullable(), birth_year: z.number().int().min(1900).max(2100).nullable(), talk_level: z.enum(["full", "less", "counts"]),
  look: Look.nullable(), setup: Setup.partial(), concerns: z.array(Concern), medicines: z.array(Medicine), marks: z.array(Mark),
  /** When setup was finished, and the first day of the first week. Empty until then. */
  ready_at: z.iso.datetime({ offset: true }).nullable(),
});
export type Profile = z.infer<typeof Profile>;
export const NOBODY: Profile = { name: null, birth_year: null, talk_level: "full", look: null, setup: {}, concerns: [], medicines: [], marks: [], ready_at: null };

/** The setup with its gaps filled. A health question left open stays open, so skipping them never opens a workout. */
export const wholeSetup = (s: Partial<Setup>, zone: string): Setup => ({
  goal: "move", days: 3, minutes: 20, place: "home", kit: [], food_type: "veg", screen: [null, null, null, null, null, null, null, null], doctor_agreed: false,
  height_cm: null, weight_kg: null, sex: null, time_zone: zone, meal_times: null, ...s,
});
/** The marks that still hold. */
export const marksNow = (marks: Mark[], now: number) => marks.filter((m) => !m.until || Date.parse(m.until) > now).map((m) => m.kind);
