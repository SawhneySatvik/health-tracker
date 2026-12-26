// Which place was touched, what is written down about it, and what that changes today. No model is asked, and no cause is ever named.
import { readDose } from "@taal/rules";
import type { DataOf, PlanItem, Profile } from "@taal/store";
import type { Touched } from "@/stage";

export type PlaceId = "head" | "neck" | "chest" | "belly" | "upper_back" | "lower_back" | "shoulder" | "arm" | "elbow" | "forearm" | "wrist" | "hand" | "hip" | "thigh" | "knee" | "shin" | "calf" | "ankle" | "foot";
export type Side = "left" | "right" | "both";
export type HowBad = "little" | "lot" | "stuck" | "sharp";
interface Place { id: PlaceId; light: string; sided: boolean; /** From where it is seen best. */ from: "front" | "back" }
const place = (id: PlaceId, light: string, sided = true, from: Place["from"] = "front"): Place => ({ id, light, sided, from });

/** Every place the log, the rules and the light all know. */
export const PLACES: Readonly<Record<PlaceId, Place>> = {
  head: place("head", "head", false), neck: place("neck", "neck", false, "back"), chest: place("chest", "chest", false), belly: place("belly", "belly", false), upper_back: place("upper_back", "upper_back", false, "back"), lower_back: place("lower_back", "lower_back", false, "back"),
  shoulder: place("shoulder", "shoulders"), arm: place("arm", "arms"), elbow: place("elbow", "elbows", true, "back"), forearm: place("forearm", "forearm"), wrist: place("wrist", "wrists"), hand: place("hand", "hands"),
  hip: place("hip", "hips"), thigh: place("thigh", "thigh_inner"), knee: place("knee", "knees"), shin: place("shin", "shin"), calf: place("calf", "calf", true, "back"), ankle: place("ankle", "ankles"), foot: place("foot", "feet"),
};
/** The list, in the order of the body. */
export const GROUPS = {
  middle: ["head", "neck", "chest", "belly", "upper_back", "lower_back"], arm: ["shoulder", "arm", "elbow", "forearm", "wrist", "hand"], leg: ["hip", "thigh", "knee", "shin", "calf", "ankle", "foot"],
} as const satisfies Record<string, readonly PlaceId[]>;

/** What the stage lights. One side when a side was named, or both. */
export const lightOf = (id: PlaceId, side?: Side) => (PLACES[id].sided && side && side !== "both" ? `${side}:${PLACES[id].light}` : PLACES[id].light);

/** Where this person's hips end and the waist begins, above the middle of the pelvis, and how far up the ankle goes, above its joint. In metres. */
const WAIST = 0.03, ANKLE = 0.08;
/** Further in than this share of the way to the shoulder joint, and lower than the collarbone, the front of a shoulder is still the chest. Someone who points there may mean their heart. */
const CHEST = 0.74;
const BONES: [RegExp, PlaceId][] = [
  [/^head$/, "head"], [/^neck/, "neck"], [/^(shoulder)_/, "shoulder"], [/^(upperarm|arm_)/, "arm"], [/^elbow/, "elbow"], [/^(lowerarm|forearm)/, "forearm"], [/^wrist/, "wrist"], [/^(hand|thumb|index|middle|ring|pinky)_/, "hand"],
  [/^hip_/, "hip"], [/^(thigh|leg_)/, "thigh"], [/^knee/, "knee"], [/^(ankle|calf)/, "ankle"], [/^(foot|ball)/, "foot"],
];
/** The place under the finger, and its side: the person's own left, whichever way they are turned. */
export function placeAt({ bone, way, at, joints }: Touched): { part: PlaceId; side?: Side } {
  const back = way[2] < -0.2, waist = at[1] > joints.pelvis[1] + WAIST, chest = Math.abs(at[0]) < joints.upperarm_l[0] * CHEST && at[1] < joints.clavicle_l[1] - 0.01;
  if (/^(spine_03|clavicle)/.test(bone) || (/^shoulder/.test(bone) && !back && chest)) return { part: back ? "upper_back" : "chest" };
  // the seat belongs to the hips, though its middle hangs on the pelvis
  if (/^pelvis/.test(bone) && back && !waist) return { part: "hip", side: at[0] > 0 ? "left" : "right" };
  if (/^(spine_0[12]|pelvis)/.test(bone) || (/^hip/.test(bone) && waist)) return { part: back ? "lower_back" : "belly" };
  const part = /^calf/.test(bone) && at[1] > joints.foot_l[1] + ANKLE ? (back ? "calf" : "shin") : BONES.find(([like]) => like.test(bone))?.[1] ?? "belly";
  return { part, ...(PLACES[part].sided && { side: bone.endsWith("_l") ? "left" as const : "right" as const }) };
}

/** Pain in the chest is danger before anything else is asked. A sharp pain, or a joint that won't move, stops the day. */
export const dangerOf = (id: PlaceId, how?: HowBad): "emergency" | "sharp_pain" | null => (id === "chest" ? "emergency" : how === "sharp" || how === "stuck" ? "sharp_pain" : null);

/** The log keeps 0 to 10. These stand for the words that were tapped. Nobody is shown the number. */
const BAD = { little: 3, lot: 7, stuck: 10 } as const;
export interface PainLog { kind: "pain"; data: DataOf["pain"]; source: "tap"; sure: "said" }
/** What is written down. Both sides are kept as no side, which the rules read as the whole part. Nothing for the chest: like every danger sign it leaves a mark and no words. */
export function toLog(id: PlaceId, side: Side | undefined, how: HowBad): PainLog | null {
  if (id === "chest") return null;
  return { kind: "pain", data: { part: id, ...(side && side !== "both" && PLACES[id].sided && { side }), ...(how === "sharp" ? { sharp: true } : { how_bad: BAD[how] }) }, source: "tap", sure: "said" };
}

/** Puts back what a danger sign left, for someone who tapped the wrong place. What was there before the tap stays. */
export function withoutDanger(now: Profile, before: Profile): Partial<Profile> {
  const had = before.marks.find((m) => m.kind === "today_over");
  return { marks: [...now.marks.filter((m) => m.kind !== "today_over"), ...(had ? [had] : [])], setup: { ...now.setup, screen: before.setup.screen } };
}

export interface Changes { out: PlanItem[]; instead: [PlanItem, PlanItem][]; less: PlanItem[] }
/** What is different in today's plan. The rules carry each line along, so a line that was changed keeps its id. Null: nothing is. */
export function changes(before: readonly PlanItem[], after: readonly PlanItem[]): Changes | null {
  const c: Changes = { out: [], instead: [], less: [] }, id = (i: PlanItem) => readDose(i.what)?.id ?? i.what;
  for (const was of before) {
    const is = after.find((i) => i.id === was.id);
    if (!is) c.out.push(was); else if (id(is) !== id(was)) c.instead.push([was, is]); else if (is.what !== was.what) c.less.push(is);
  }
  return c.out.length || c.instead.length || c.less.length ? c : null;
}
