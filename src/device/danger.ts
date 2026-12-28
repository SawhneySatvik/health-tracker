// What stays after a danger sign: marks, with no words of the person's.
import { help, type Sign } from "@taal/rules";
import type { Profile, Screen } from "@taal/store";
import { holdFor, holdOf } from "./buddy";
import { somebodyHere } from "./here";
import { rings } from "./hold";
import { overToday, overUntil } from "./person";
import { openTaal, zoneHere } from "./taal";

/**
 * The workouts of today are over. After one about food, nothing here talks of calories or weight any more.
 * After chest pain or fainting the first health question is open again, so nobody is given a workout until they have answered it.
 * Two marks more take the quiet along to their other devices, where there is something that could ring.
 */
export function afterDanger(p: Profile, sign: Sign, now: Date, zone: string): Partial<Profile> {
  const marks: Profile["marks"] = [], until = overUntil(now, zone);
  if (help(sign, "en", true).over || sign === "sharp_pain") marks.push({ kind: "today_over", until });
  if (rings()) marks.push({ kind: "quiet", until }, ...(holdOf(sign) === "until_moved" ? [{ kind: "still" as const, until }] : []));
  if (sign === "starving") marks.push({ kind: "no_weight_goals", until: null });
  const again = sign === "emergency" && p.setup.screen;
  return { marks: [...p.marks.filter((m) => !marks.some((n) => n.kind === m.kind)), ...marks], ...(again && { setup: { ...p.setup, screen: [null, ...p.setup.screen!.slice(1)] as Screen } }) };
}
/** Nothing cheerful rings or is shown for the rest of the day either. That needs no store, never throws, and comes first. */
export async function markDanger(sign: Sign): Promise<void> { holdFor(sign); const store = await openTaal(); await store.saveProfile(afterDanger(store.profile(), sign, new Date(), zoneHere())); }
/** Whether an earlier sign has ended the day for whoever has their days on this device. */
export async function dayOver(now = new Date()): Promise<boolean> { return (await somebodyHere()) && overToday((await openTaal()).profile(), now); }
/** For a page that promises to save nothing. It holds for a first visitor. Where somebody already has their days here, a sign counts as on every other page. */
export async function markIfHere(sign: Sign): Promise<void> { if (await somebodyHere()) await markDanger(sign); }
