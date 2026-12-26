import { Command, Language } from "@taal/cards";
import { Medicine } from "@taal/store";
import { z } from "zod";
import { Fill } from "./setup-turn.ts";
import { LONGEST } from "./turn.ts";

// One turn of talk outside a workout: telling the day, changing the plan, or asking something. Shared by the server and the page.
const short = (n: number) => z.string().max(n), id = z.string().regex(/^[a-z0-9_]{1,40}$/), day = z.iso.date(), clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const PLACES = ["week", "library", "medicines", "progress", "you", "workout", "breathe"] as const;
export type Place = (typeof PLACES)[number];
export const SLOTS = ["breakfast", "lunch", "snack", "dinner", "other"] as const;

/** Of the lesson's commands, these are the ones that mean something at home. "Done", "next" or "again" are ordinary words here. */
export const atHome = (c: Command, realm: string): "voice" | "start" | null => (["stop", "wait", "louder", "quieter"].includes(c) ? "voice" : c === "carry_on" && realm !== "mind" ? "start" : null);

export const REMEMBER = ["like", "dislike", "habit", "worked", "allergy", "injury", "condition"] as const;

/** What the coach asks of the plan. The rules on the device decide whether it happens. */
export const PlanWish = z.strictObject({ do: z.enum(["add", "remove", "swap", "shift", "lighten"]), /** A movement, or every one of that day. */ what: z.union([id, z.literal("all")]), /** Left out of a swap when they only want something else: the rules pick it. */ to: id.optional(), day, to_day: day.optional() });
export type PlanWish = z.infer<typeof PlanWish>;

/** A line for the log, as our server read it. `data` is checked again when the device writes it down. */
export const LogLine = z.object({ kind: z.string().max(20), data: z.record(z.string(), z.unknown()), happened_at: z.iso.datetime({ offset: true }), time: z.enum(["said", "part", "now"]), sure: z.enum(["said", "guess"]), piece: z.string() });
export type LogLine = z.infer<typeof LogLine>;

export const HomeEvent = z.discriminatedUnion("is", [
  z.strictObject({ is: z.literal("heard"), words: z.string(), language: Language }),
  z.strictObject({ is: z.literal("command"), command: Command }),
  z.strictObject({ is: z.literal("lines"), lines: z.array(LogLine), ask: z.strictObject({ words: z.string(), choices: z.array(z.strictObject({ words: z.string(), lines: z.array(LogLine) })) }).nullable() }),
  z.strictObject({ is: z.literal("plan"), wish: PlanWish }),
  z.strictObject({ is: z.literal("open"), place: z.enum(PLACES), move: id.optional() }),
  z.strictObject({ is: z.literal("mood"), mood: z.enum(["low", "okay", "good"]) }),
  /** Something about them worth knowing next month too. The device decides whether it is kept, and asks first when it is about health. */
  z.strictObject({ is: z.literal("remember"), kind: z.enum(REMEMBER), fact: z.string().min(1).max(140), words: z.string().max(500) }),
  /** What they answered in setup. */
  z.strictObject({ is: z.literal("fill"), fill: Fill }),
  z.strictObject({ is: z.literal("say"), words: z.string() }),
  z.strictObject({ is: z.literal("sound"), mime: z.string(), base64: z.string() }),
  z.strictObject({ is: z.literal("danger"), sign: z.string(), words: z.string(), call: z.array(z.strictObject({ name: z.string(), number: z.string() })) }),
  z.strictObject({ is: z.literal("resting"), why: z.enum(["visitor", "day", "all"]) }),
  /** `kept`: the words weren't read, so the device keeps them for later. */
  z.strictObject({ is: z.literal("lost"), why: z.enum(["unclear", "down"]), words: z.string(), keep: z.boolean() }),
  z.strictObject({ is: z.literal("end"), ms: z.strictObject({ heard: z.number(), first_sound: z.number(), all: z.number() }), credits: z.number() }),
]);
export type HomeEvent = z.infer<typeof HomeEvent>;

export const HomeAsk = z.strictObject({
  /** Left out when there is sound. */
  words: z.string().trim().min(1).max(LONGEST).optional(),
  language: Language, realm: z.enum(["move", "food", "mind", "health"]),
  /** When it was said. Typed with no signal, that can be hours ago. */
  now: z.iso.datetime({ offset: true }), zone: short(60),
  /** Only read it into the log: no answer. */
  only_log: z.boolean(), aloud: z.boolean(),
  said: z.array(z.strictObject({ who: z.enum(["person", "coach"]), words: short(600) })).max(8),
  saying: short(1200).optional(),
  medicines: z.array(Medicine).max(40),
  /** They have something, or take something, that can bring sugar down. */
  lowers_sugar: z.boolean().default(false),
  meals: z.strictObject({ breakfast: clock, lunch: clock, dinner: clock }).nullable(),
  usual: z.partialRecord(z.enum(SLOTS), z.array(z.strictObject({ dish: short(80), how_much: short(80).optional() })).max(6)),
  about: z.strictObject({
    name: short(80).nullable(), goal: short(120).nullable(), gate: z.enum(["go", "gentle", "doctor"]), careful: z.array(short(160)).max(16),
    /** Plain sentences, made by code from the person's own logs. */
    facts: z.array(short(200)).max(24),
    /** What they once asked to be remembered, or said yes to. Never anything from Mind. */
    knows: z.array(short(200)).max(40),
    week: z.array(z.strictObject({ day, name: short(20), moves: z.array(id).max(16), done: z.boolean() })).max(7),
  }),
});
export type HomeAsk = z.infer<typeof HomeAsk>;
