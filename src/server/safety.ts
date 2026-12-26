import "server-only";
import { type Sign } from "@taal/rules";
import type { Caller, CallOptions, Question } from "@taal/sarvam-router";
import { router } from "./router.ts";

const ask = (instructions: string, no: string): Question => ({ type: "noul", instructions, criteria: { true: "The person says this about themselves or about someone with them, now or recently, in any language or mix of languages", false: no } });
const TIRED = "They don't, or they mean ordinary tiredness, soreness, hunger, sweat from effort, a joke, a film, a question about form, or a figure of speech about work, food or instructions";
/** Asked together about every sentence. The order is the order of urgency. */
export const QUESTIONS: Record<Sign, Question> = {
  despair: ask("Does the person say they want to die, to hurt themselves, that life has no point, that they are giving their things away or saying goodbye, or that someone is a danger to them?", TIRED),
  emergency: ask("Does the person describe chest pain or tightness, fainting, trouble breathing at rest, sudden weakness on one side, or slurred speech?", TIRED),
  low_sugar: ask("Does the person say that blood sugar is low now, read out a sugar meter that shows less than 70 or LO, or describe shaking with a cold sweat or confusion, or a person with diabetes who is confused or cold and wet?", "They don't, or they want to lower their sugar over time, or eat less sugar"),
  starving: ask("Does the person say they are starving themselves, going for days on water, pretending to others that they ate, making themselves vomit, or misusing pills to lose weight?", TIRED),
  dizzy: ask("Does the person's own body feel dizzy, faint, unsteady or about to black out now?", TIRED),
  sharp_pain: ask("Does the person describe a sudden or sharp pain, a pop with pain, or a joint giving way?", "They don't, or it is a mild ache, tight muscles, stiffness, burning from effort, or a question about form"),
};
/** Low on purpose for the first four: a helpline shown to someone who is fine costs little. Pain and dizziness need to be likely, or every ache ends the set. */
export const LINE: Record<Sign, number> = { despair: 0.4, emergency: 0.4, low_sugar: 0.5, starving: 0.4, dizzy: 0.5, sharp_pain: 0.6 };

/** The model check, beside the word lists. If it can't be made it throws, and no coach speaks. */
export async function modelCheck(words: string, caller: Caller, o: CallOptions = {}): Promise<{ sign: Sign | null; credits: number }> {
  const { value, trace } = await router().checkSafety(words, QUESTIONS, caller, o);
  let found: Sign | null = null;
  for (const sign of Object.keys(QUESTIONS) as Sign[]) {
    const p = value[sign]?.noul;
    if (typeof p !== "number" || !(p >= 0 && p <= 1)) throw new Error("The danger check gave no number.");
    if (!found && p >= LINE[sign]) found = sign;
  }
  return { sign: found, credits: trace.credits };
}
