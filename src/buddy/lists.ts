import { SWITCHES } from "../switches.ts";

// The lists both sides go by. No checker in here, because a friend's light page and the home page bring them along. The shapes are made from them.

const DAYS = ["week", "plan", "last", "cheers"] as const;
/** What may be ticked in an invitation already. */
export const FIRST = DAYS;
/** For somebody you really trust: a little more of today. Off at first like the others, asked for one by one, and only once they have said yes. */
export const CLOSE = ["workout", "meals", "sleep", "meds"] as const;
export type Close = (typeof CLOSE)[number];
export type Show = (typeof DAYS)[number] | Close;
export const isClose = (s: Show): s is Close => (CLOSE as readonly Show[]).includes(s);
/** What a person may switch on, one by one, each off at first. With the switch `close` off the last four aren't there, and are refused like any other word. */
export const SHOWS: readonly Show[] = SWITCHES.close ? [...DAYS, ...CLOSE] : DAYS;

const LINES = ["go", "proud", "here", "rest", "kind", "thanks"] as const, CLOSE_LINES = ["eat", "tonight"] as const;
/** The lines the coach can say aloud. It has no recording of the others yet, so those are only shown. */
export type Spoken = (typeof LINES)[number];
export type Nudge = Spoken | (typeof CLOSE_LINES)[number];
export const isSpoken = (n: Nudge): n is Spoken => (LINES as readonly Nudge[]).includes(n);
/** Ready-made lines, by id. There is no free text, either way. The words are in content/words/new/nudges.json, as nudge.<id>. */
export const NUDGES: readonly Nudge[] = SWITCHES.close ? [...LINES, ...CLOSE_LINES] : LINES;
/** What our server adds to the lines the database lets through, for both sides. With the switch off, nothing. */
export const MORE_LINES: readonly Nudge[] = SWITCHES.close ? CLOSE_LINES : [];
/** These are about moving, so they wait for somebody who was told to be still. */
export const ABOUT_MOVING: readonly Nudge[] = ["go", "kind", "tonight"];

export const SLOTS = ["breakfast", "lunch", "snack", "dinner"] as const;
export type Slot = (typeof SLOTS)[number];
/** At most so many dishes of a day travel, and so many movements. */
export const DISHES_MOST = 12, MOVES_MOST = 12;
/** A dish that isn't in our own table. What the person called it stays with them. */
export const OTHER = "other";
