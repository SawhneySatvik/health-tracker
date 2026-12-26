// What the home page needs to know about a day, with its words already in the person's language.
import type { PlaceId } from "@/field";
import type { Beats } from "../parts";

export type RealmId = "move" | "food" | "mind" | "health";
export type TabId = "gym" | "yoga" | "today" | "week" | "talk" | "breathe" | "calm" | "sleep" | "medicines" | "body";
export type Go = "start" | "begin" | "tell" | "week" | "talk" | "sleep" | "all" | "add" | "say" | "done" | "take" | "point";

export interface Tab {
  id: TabId;
  place: PlaceId;
  /** The one next thing, in a sentence or two. */
  next: string;
  /** Why it is this one. */
  why: readonly string[];
  go: Go;
  /** What the person's own body does behind it: the first of these that is here. */
  shows?: readonly string[];
  /** Where the button leads. Without it, the button opens the coach. */
  href?: string;
}
export interface Entry {
  id: string;
  /** As on a clock at home: 6:10. */
  time: string;
  what: string;
  realm: RealmId;
  done: boolean;
  /** Its time has gone by, done or not. It stands above the line at this moment. */
  past?: boolean;
  /** Kept on this device, not sent yet. */
  unsent?: boolean;
  /** The coach guessed this. It waits for a yes. */
  guess?: boolean;
  go?: Go;
  href?: string;
  /** The logs behind this line, so that it can be confirmed or taken back. */
  logs?: readonly string[];
  /** Ticked off with one tap, with no talking: a medicine by its name, or a line of the plan by its id. */
  tick?: { dose: string } | { plan: string };
}
export interface Day {
  /** Not a real person's day. The page says so. */
  sample: boolean;
  gentle: boolean;
  beats: Beats;
  realms: Readonly<Record<RealmId, readonly Tab[]>>;
  now: string;
  today: readonly Entry[];
  /** Why the day is laid out like this. */
  why: string | null;
}
