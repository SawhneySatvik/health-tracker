import { SHOWS, type Show } from "@/buddy/lists";
import { SWITCHES } from "@/switches";
import table from "../../../content/words/new/buddy.json";
import type { Taught } from "../shell/languages";
import { sayIn } from "../shell/say";

/**
 * "They never see ...", made from what is really ticked. A tick for the meals takes the word food out of it, and one for the medicines leaves only their names in.
 * Weight, readings, mood, pain, danger signs and why a day was missed can't be ticked, so they always stay. `show` speaks to the person, `with` to the buddy.
 * With the switch off it is the sentence as it always was.
 */
export function neverSees(who: "show" | "with", ticked: readonly Show[], language: Taught): string {
  const say = sayIn(table, language); if (!SWITCHES.close) return say(who === "show" ? "show.never" : "with.never");
  const on = (s: Show) => ticked.includes(s), all = [say("never.weight"), say("never.readings"), !on("meals") && say("never.food"), !on("sleep") && say("never.sleep"), say("never.mood"), say("never.pain"), say("never.danger"), say(on("meds") ? "never.names" : "never.medicines")].filter((w) => w !== false);
  return say(who === "show" ? "show.never.of" : "with.never.of", { list: language === "en" ? `${all.slice(0, -1).join(", ")} or ${all.at(-1)}` : all.join(", ") });
}
/** What is ticked, as somebody can tell who only sees the page. */
export const tickedIn = (seen: object): Show[] => SHOWS.filter((s) => s in seen);
