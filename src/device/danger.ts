// What stays after a danger sign: marks, with no words of the person's.
import { help, type Sign } from "@taal/rules";
import type { Profile, Screen } from "@taal/store";
import { overUntil } from "./person";
import { openTaal, zoneHere } from "./taal";

/**
 * The workouts of today are over. After one about food, nothing here talks of calories or weight any more.
 * After chest pain or fainting the first health question is open again, so nobody is given a workout until they have answered it.
 */
export function afterDanger(p: Profile, sign: Sign, now: Date, zone: string): Partial<Profile> {
  const marks: Profile["marks"] = [];
  if (help(sign, "en", true).over || sign === "sharp_pain") marks.push({ kind: "today_over", until: overUntil(now, zone) });
  if (sign === "starving") marks.push({ kind: "no_weight_goals", until: null });
  const again = sign === "emergency" && p.setup.screen;
  return { marks: [...p.marks.filter((m) => !marks.some((n) => n.kind === m.kind)), ...marks], ...(again && { setup: { ...p.setup, screen: [null, ...p.setup.screen!.slice(1)] as Screen } }) };
}
export async function markDanger(sign: Sign): Promise<void> { const store = await openTaal(); await store.saveProfile(afterDanger(store.profile(), sign, new Date(), zoneHere())); }
