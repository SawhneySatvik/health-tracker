import { Command, Language, Order, Side, View } from "@taal/cards";
import { Entry } from "@taal/store";
import { z } from "zod";

/**
 * One turn with the coach, as lines of JSON. Shared by the server that sends them and the page that reads them.
 * Before the danger check has passed, only `heard`, `hold` and `danger` may be sent.
 */
export const TurnEvent = z.discriminatedUnion("is", [
  z.strictObject({ is: z.literal("heard"), words: z.string(), language: Language }),
  z.strictObject({ is: z.literal("hold") }),
  z.strictObject({ is: z.literal("command"), command: Command }),
  z.strictObject({ is: z.literal("do"), order: Order }),
  z.strictObject({ is: z.literal("say"), n: z.number().int(), words: z.string() }),
  z.strictObject({ is: z.literal("sound"), n: z.number().int(), mime: z.string(), base64: z.string() }),
  z.strictObject({ is: z.literal("logged"), entries: z.array(Entry), ask: z.string().nullable() }),
  z.strictObject({ is: z.literal("danger"), sign: z.string(), words: z.string(), call: z.array(z.strictObject({ name: z.string(), number: z.string() })) }),
  z.strictObject({ is: z.literal("resting"), why: z.enum(["visitor", "day", "all"]) }),
  /** It couldn't answer in time, or the words made no sense. The body stays held. */
  z.strictObject({ is: z.literal("lost"), why: z.enum(["slow", "unclear", "down"]), words: z.string() }),
  z.strictObject({ is: z.literal("end"), ms: z.strictObject({ heard: z.number(), first_sound: z.number(), all: z.number() }), credits: z.number() }),
]);
export type TurnEvent = z.infer<typeof TurnEvent>;

const short = (n: number) => z.string().max(n);
/** Longer than anyone says in one go. The box to type in stops here too. */
export const LONGEST = 2000;
/** What the page sends with each turn: the words or the sound, and what the body was showing when the person began. */
export const TurnAsk = z.strictObject({
  /** Left out when there is sound. */
  words: z.string().trim().min(1).max(LONGEST).optional(),
  language: Language,
  card: z.string().regex(/^[a-z0-9_]{1,40}$/),
  now: z.strictObject({ move: short(40), moment: short(40), through: z.number().min(0).max(1), rep: z.number().int().min(0).max(999), side: z.union([Side, z.literal("both")]), view: View, speed: z.number().min(0).max(4), holding: z.boolean(), at: z.number() }).nullable(),
  reps: z.number().int().min(1).max(999),
  /** Ways of explaining already used, as "moment:style". */
  tried: z.array(short(60)).max(80),
  said: z.array(z.strictObject({ who: z.enum(["person", "coach"]), words: short(600) })).max(8),
  /** What the coach was saying just then, to tell its echo from the person. */
  saying: short(1200).optional(),
  aloud: z.boolean(),
  /** While the camera watches on their device: what it counted in this set, and the one thing it noticed. Never a picture. */
  eyes: z.strictObject({ reps: z.number().int().min(0).max(999), cue: z.string().regex(/^[a-z_]{2,40}$/).nullable(), clear: z.boolean() }).optional(),
  who: z.strictObject({ gate: z.enum(["go", "gentle", "doctor"]), careful: z.array(short(160)).max(12), conditions: z.array(short(40)).max(20), lowersSugar: z.boolean(), name: short(40).optional(), goal: short(120).optional() }),
});
export type TurnAsk = z.infer<typeof TurnAsk>;
