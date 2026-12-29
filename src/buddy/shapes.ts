import { z } from "zod";
import { SWITCHES } from "../switches.ts";
import { DISHES_MOST, FIRST, MOVES_MOST, NUDGES, SHOWS } from "./lists.ts";
import type * as List from "./lists.ts";

// What the pages and our server say to each other about the buddy, notifications, and moving together. Safe for the browser: no server code in it.

/** The languages a page can be shown in. The same ten as TAUGHT in src/screens/shell/languages.ts; a test compares them. */
export const LANGUAGES = ["en", "hi", "bn", "ta", "te", "mr", "gu", "kn", "ml", "od"] as const;
export const Language = z.enum(LANGUAGES);
const Day = z.iso.date(), Zone = z.string().min(1).max(60), When = z.iso.datetime({ offset: true });
/** An hour the person chose, such as "18:30". */
export const Clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export { NAME_MOST, plainName } from "./name.ts";
export { NUDGES, SHOWS } from "./lists.ts";
/** As it is typed. Our server makes it plain, and refuses one with no letter in it, and one that says somebody is in danger. */
const Typed = z.string().max(200);

export const Show = z.enum(SHOWS as readonly [Show, ...Show[]]), Shows = z.array(Show).max(SHOWS.length);
export type Show = List.Show;
const Tick = z.strictObject({ show: Show, on: z.boolean() });
/** In an invitation. The four are for somebody who is there already, so nobody finds them ticked in a link. */
const First = z.array(z.enum(FIRST)).max(FIRST.length);

export const Nudge = z.enum(NUDGES as readonly [Nudge, ...Nudge[]]);
export type Nudge = List.Nudge;
/** Who sees the other's days may send the first list. Who shows their own may send the second. Someone who does both may send any. */
export const TO_WHO_SHOWS: Nudge[] = ["go", "proud", "here", "rest", "kind"], TO_WHO_SEES: Nudge[] = ["thanks", "go", "proud", "here"];
export const NUDGES_A_DAY = 3;

const Id = z.string().regex(/^[a-z0-9_]{1,60}$/), Named = z.strictObject({ id: Id, name: z.string() }), some = (n: number) => z.number().int().min(0).max(n);
/** Half hours, and nothing finer. */
const Hours = z.number().min(0).max(24).multipleOf(0.5);
/** Two small numbers. There is no place in it for a name, a dose, a time or which one. */
const Meds = z.strictObject({ taken: some(99), of: z.number().int().min(1).max(99) }).refine((m) => m.taken <= m.of);
const bySlot = <T extends z.ZodType>(of: T) => z.strictObject({ breakfast: of.optional(), lunch: of.optional(), snack: of.optional(), dinner: of.optional() });

/**
 * What the device sends of today, and only what is ticked. Ids of our own and small numbers: free text has no way in.
 * `moves` are movements we have a card for. Null means that nothing is written down yet.
 */
export const Closer = z.strictObject({
  day: Day,
  workout: z.strictObject({ moves: z.array(Id).max(MOVES_MOST), minutes: some(1440), reps: some(9999), on: z.boolean() }).nullable().optional(),
  meals: bySlot(z.array(Id).min(1).max(DISHES_MOST)).refine((m) => Object.values(m).flat().length <= DISHES_MOST).nullable().optional(),
  sleep: Hours.nullable().optional(),
  meds: Meds.nullable().optional(),
});
export type Closer = z.infer<typeof Closer>;
/** The same as it is shown: the names come from our cards and our table of dishes, in the reader's language. */
const Closely = {
  /** `workout`: `more` counts the movements that aren't named. `on`: it is going on now. When it isn't any more, nothing says why. */
  workout: z.strictObject({ names: z.array(z.string()).max(3), more: some(MOVES_MOST), minutes: some(1440), reps: some(9999), on: z.boolean() }).nullable().optional(),
  meals: bySlot(z.array(Named).min(1).max(DISHES_MOST)).nullable().optional(),
  sleep: Hours.nullable().optional(),
  meds: Meds.nullable().optional(),
};

/**
 * Everything one person can ever see of the other. This list is the whole of it: our server builds the answer from it field by field, and an extra field stops the answer.
 * What isn't switched on is not there at all.
 */
export const Shown = z.strictObject({
  name: z.string(),
  /** Their own today, which turns at 4 in the morning where they are. */
  day: Day, today: z.enum(["moved", "rest", "not_yet"]),
  /** `week`: the last seven days with today, oldest first. Only days with a movement or a rest. A day that isn't there is simply left blank, never marked. */
  week: z.array(z.strictObject({ day: Day, what: z.enum(["moved", "rest"]) })).max(7).optional(),
  /** `plan`: which of the next seven days, from today, hold a workout. Never what is in it. */
  plan: z.array(Day).max(7).optional(),
  /** `last`: the last movement they finished, named in the language that was asked for. Null when there is none. */
  last: z.strictObject({ id: z.string(), name: z.string() }).nullable().optional(),
  /** `cheers`: how many nudges they had in the last seven days. */
  cheers: z.number().int().min(0).optional(),
  /** The four of today, each only when it is ticked. Null: nothing is written down yet. */
  ...Closely,
  /** Three quiet days, and they said you may be told. Then offer the nudge `kind`, first. False says nothing. */
  quiet: z.boolean(),
});
export type Shown = z.infer<typeof Shown>;

/** A nudge that came in. */
export const Came = z.strictObject({ id: z.uuid(), what: Nudge, day: Day, seen: z.boolean() });
export type Came = z.infer<typeof Came>;
/** What stands between two people: what came in the last seven days, newest first; how many are left today; and which may be sent. */
const Between = { nudges: z.array(Came), left: z.number().int().min(0).max(NUDGES_A_DAY), can: z.array(Nudge) };

/** What someone lets the other see. `shares` is false for a buddy who only looks. */
export const Mine = z.strictObject({ shares: z.boolean(), shows: Shows, quiet_ok: z.boolean() });
export type Mine = z.infer<typeof Mine>;

/** The two of them, as the one who is signed in sees it. */
export const Pair = z.strictObject({
  /** `person` invited, `buddy` took the invitation with their own account. */
  side: z.enum(["person", "buddy"]),
  /** `asked`: nobody has said yes yet. */
  state: z.enum(["asked", "on"]),
  me: z.string(), other: z.string().nullable(), until: When,
  mine: Mine,
  /** The other is signed in to Taal too, and doesn't use the link any more. */
  app: z.boolean(),
  /** Exactly what the other sees of me, made by the same lines of code. Null when I show nothing. */
  seen_as: Shown.nullable(),
  /** What I see of the other. Null when they show nothing, or nobody said yes yet. */
  them: Shown.nullable(),
  ...Between,
});
export type Pair = z.infer<typeof Pair>;
export const Standing = z.discriminatedUnion("in", [
  z.strictObject({ in: z.literal(false) }),
  z.strictObject({
    in: z.literal(true),
    /** They said yes to keeping health data in the account. Without it there is no inviting, and no showing. */
    agreed: z.boolean(),
    pair: Pair.nullable(),
    /** In the last seven days a buddy stopped, or the link ran out. Never said about somebody who stopped it themself. */
    ended: z.boolean(),
  }),
]);
export type Standing = z.infer<typeof Standing>;
/** After `invite` and `again` the token comes along, this once. The link is `${location.origin}/with#${token}`. */
export const Invited = z.strictObject({ token: z.string(), standing: Standing });

/** The device sends the last seven days whole, with today, as it knows them, and the rest days ahead. A day that is missing was neither. */
export const Days = z.array(z.strictObject({ day: Day, what: z.enum(["moved", "rest"]) })).max(15);
export const BuddyAsk = z.discriminatedUnion("do", [
  z.strictObject({ do: z.literal("invite"), me: Typed, other: Typed.optional(), shows: First, quiet_ok: z.boolean(), language: Language, zone: Zone }),
  /** A new link while nobody has said yes. The old one opens nothing from then on. After the yes it is for a friend with another phone: their key ends too, and it waits for a yes again. Not for a friend with an account. */
  z.strictObject({ do: z.literal("again") }),
  z.strictObject({ do: z.literal("change"), me: Typed.optional(), shares: z.boolean().optional(), shows: Shows.optional(), quiet_ok: z.boolean().optional(),
    /** One thing, on or off, put into what stands on our server now. It is the only way one of the four is ever switched on: a whole list from an old page can take one out, and never bring one in. */
    tick: (SWITCHES.close ? Tick : z.never()).optional() as z.ZodOptional<typeof Tick>,
    /** Which yes a tick for one of the four is meant for: the `until` of the pair, as the page shows it. Every yes has a new one, so a tick can't pass on to whoever comes after them. Neither of the two is there with the switch off. */
    yes: (SWITCHES.close ? When : z.never()).optional() as z.ZodOptional<typeof When> }).refine((c) => !(c.tick && c.shows)),
  z.strictObject({ do: z.literal("show"), days: Days, plan: z.array(Day).max(7).optional(), last: z.string().max(60).nullable().optional(), zone: Zone, /** The four of today. Refused with the switch off, as anything we don't know. */ closer: (SWITCHES.close ? Closer : z.never()).optional() as z.ZodOptional<typeof Closer> }),
  z.strictObject({ do: z.literal("nudge"), what: Nudge }),
  z.strictObject({ do: z.literal("seen"), ids: z.array(z.uuid()).min(1).max(30) }),
  z.strictObject({ do: z.literal("stop") }),
  /** Someone who has Taal takes the invitation with their own account. */
  z.strictObject({ do: z.literal("take"), token: z.string().max(200), me: Typed, shares: z.boolean(), shows: First, quiet_ok: z.boolean(), zone: Zone }),
]);
export type BuddyAsk = z.infer<typeof BuddyAsk>;
/** `kept`: false when there is no buddy to show it to, and then nothing was written down. */
export const Kept = z.strictObject({ kept: z.boolean() });

/** With the link only. */
export const WithAsk = z.discriminatedUnion("do", [
  z.strictObject({ do: z.literal("look"), token: z.string().max(200), language: Language }),
  /** `key`: 32 bytes that this device made up. From this yes on it is the token, and the one in the link that was sent opens nothing any more. The device keeps it before it asks, so that a lost answer loses nothing. */
  z.strictObject({ do: z.literal("yes"), token: z.string().max(200), key: z.string().regex(/^[\w-]{43}$/), name: Typed.optional(), language: Language, zone: Zone }),
  z.strictObject({ do: z.literal("nudge"), token: z.string().max(200), what: Nudge, language: Language }),
  z.strictObject({ do: z.literal("seen"), token: z.string().max(200), ids: z.array(z.uuid()).min(1).max(30), language: Language }),
  z.strictObject({ do: z.literal("stop"), token: z.string().max(200) }),
]);
export type WithAsk = z.infer<typeof WithAsk>;
export const With = z.discriminatedUnion("state", [
  /** Before the yes: who asks, and what would be seen. No day of theirs is in it, and never one of the four, because those are only ticked for somebody who is there. `you` is the name the person gave, `language` the one they asked in. */
  z.strictObject({ state: z.literal("asked"), from: z.string(), you: z.string().nullable(), shows: First, quiet_ok: z.boolean(), language: Language, until: When }),
  z.strictObject({ state: z.literal("on"), you: z.string().nullable(), until: When, them: Shown, ...Between }),
  /** The answer to `stop`, once. After it the link opens nothing. */
  z.strictObject({ state: z.literal("over") }),
]);
export type With = z.infer<typeof With>;

/** `quiet` is about the buddy. `back` is one message to the person themself after three quiet days. Each is off until it is switched on. */
export const KINDS = ["nudge", "workout", "medicine", "quiet", "back"] as const, LINK_KINDS = ["nudge", "quiet"] as const;
export const Kind = z.enum(KINDS);
export type Kind = z.infer<typeof Kind>;
/** As `subscription.toJSON()` gives it. `expirationTime` may come along and isn't kept. */
export const Address = z.strictObject({
  endpoint: z.string().max(1000), expirationTime: z.number().nullable().optional(),
  keys: z.strictObject({ p256dh: z.string().regex(/^[\w-]{87}=?$/), auth: z.string().regex(/^[\w-]{22}(==)?$/) }),
});
export type Address = z.infer<typeof Address>;
/** `days`: 0 is Sunday. A workout is never announced between 21:00 and 8:00. */
export const WorkoutAt = z.strictObject({ at: Clock, days: z.array(z.number().int().min(0).max(6)).min(1).max(7) });
export const PushOpen = z.strictObject({ key: z.string().nullable(), on_time: z.boolean() });
export const PushAsk = z.discriminatedUnion("do", [
  z.strictObject({ do: z.literal("look"), endpoint: z.string().max(1000).optional() }),
  z.strictObject({ do: z.literal("on"), address: Address, kinds: z.array(Kind).min(1).max(KINDS.length), language: Language, zone: Zone }),
  z.strictObject({ do: z.literal("off"), endpoint: z.string().max(1000) }),
  /** Times only. Never a name, never what for. */
  z.strictObject({ do: z.literal("times"), workout: WorkoutAt.nullable(), medicine: z.array(Clock).max(12) }),
  z.strictObject({ do: z.literal("days"), days: Days }),
  /** `today`: nothing but medicines until 4 in the morning. `until_moved`: that, and no word about moving until they have moved. `off`: go on. No reason is asked or kept. */
  z.strictObject({ do: z.literal("hold"), how: z.enum(["today", "until_moved", "off"]) }),
]);
export type PushAsk = z.infer<typeof PushAsk>;
export const PushStanding = z.strictObject({ kinds: z.array(Kind), workout: WorkoutAt.nullable(), medicine: z.array(Clock) });
export type PushStanding = z.infer<typeof PushStanding>;
export const PushWithAsk = z.discriminatedUnion("do", [
  z.strictObject({ do: z.literal("look"), token: z.string().max(200), endpoint: z.string().max(1000).optional() }),
  z.strictObject({ do: z.literal("on"), token: z.string().max(200), address: Address, kinds: z.array(z.enum(LINK_KINDS)).min(1).max(LINK_KINDS.length), language: Language, zone: Zone }),
  z.strictObject({ do: z.literal("off"), token: z.string().max(200), endpoint: z.string().max(1000) }),
]);
export const PushWith = z.strictObject({ kinds: z.array(z.enum(LINK_KINDS)) });
/** What a notification carries to public/sw.js. `url` is a path of ours. The link's token is never in it. */
export const Notice = z.strictObject({ title: z.string(), body: z.string(), tag: z.string(), url: z.string(), language: Language });
export type Notice = z.infer<typeof Notice>;

/** `here`: still here, or just looking. `ready`: I'm ready. `wait`: not ready after all. `leave`: gone. */
export const Step = z.enum(["here", "ready", "wait", "leave"]);
export type Step = z.infer<typeof Step>;
export const TogetherAsk = z.strictObject({ do: Step }), TogetherWithAsk = z.strictObject({ do: Step, token: z.string().max(200) });
/** `now` and `start` are milliseconds by the database's clock. The start on a device's own clock is `Date.now() + start - now`, less half of what the answer took. */
export const Room = z.strictObject({ now: z.number(), start: z.number().nullable(), me: z.strictObject({ ready: z.boolean() }), them: z.strictObject({ here: z.boolean(), ready: z.boolean() }) });
export type Room = z.infer<typeof Room>;

/** Why something was refused, in a word for the page. The words for people are the page's. */
export const Why = z.enum([
  "nothing", // The link opens nothing: never did, ran out, or was stopped. One answer for all.
  "answered", // Somebody has said yes to this invitation, or the friend has a newer link. Whose it was isn't said.
  "often", // The link was used too often. A minute later it works again.
  "out", "no_yes", "gone", "away", // About the account, as on /api/account and /api/sync
  "none", // There is no buddy right now, or nobody has said yes yet
  "busy", // One of the two has a buddy already
  "own", // Your own invitation
  "enough", // Three nudges today, or too many invitations
  "name", // No letters in that name
  "closed", // Not set up on this server: no database, or no keys for notifications
  "place", // Not a push service we know
  "night", // A workout can't be announced between 21:00 and 8:00
]);
export type Why = z.infer<typeof Why>;
