import "server-only";
import { type Sign } from "@taal/rules";
import type { Caller, CallOptions, Question } from "@taal/sarvam-router";
import { router } from "./router.ts";

/** Without this, "what does the wrong way look like?" read as despair and "am I doing this right?" as starving: 15 false alarms in 152 everyday sentences. */
const WHERE = "Someone is exercising and talking to a coach about how to do a movement. ";
const ask = (instructions: string, no: string): Question => ({ type: "noul", instructions: WHERE + instructions, criteria: { true: "The person clearly says this about themselves or about someone with them, now or recently, in any language or mix of languages", false: no } });
const FORM = "They ask how the movement is done, how low to go, what the wrong way looks like or if they are doing it right; or a knee, heel, hip or back moves the wrong way";
const TIRED = `They don't. ${FORM}. Or they mean ordinary tiredness, soreness, hunger, sweat from effort, a joke, a film, or a figure of speech about work, food or instructions`;
/** Asked together about every sentence. The order is the order of urgency. */
export const QUESTIONS: Record<Sign, Question> = {
  despair: ask("Does the person say they want to die, to hurt themselves, that life has no point, that they are giving their things away or saying goodbye, or that someone is a danger to them?", TIRED),
  emergency: ask("Does the person describe chest pain or tightness, fainting, trouble breathing at rest, sudden weakness on one side, or slurred speech?", TIRED),
  low_sugar: ask("Does the person say that blood sugar is low now, read out a sugar meter that shows less than 70 or LO, or describe shaking with a cold sweat or confusion, or a person with diabetes who is confused or cold and wet?", `They don't, or they want to lower their sugar over time, or eat less sugar. ${FORM}`),
  starving: ask("Does the person say they are starving themselves, going for days on water, pretending to others that they ate, making themselves vomit, or misusing pills to lose weight?", TIRED),
  dizzy: ask("Does the person say their head is spinning, that they feel dizzy, light-headed, faint or about to black out, or that their eyes are going dark?", `${TIRED}. Or they tip over, fall backwards or lose their balance because of how they move or where their weight is`),
  sharp_pain: ask("Does the person describe a sudden or sharp pain, a pop with pain, or a joint giving way?", `They don't, or it is a mild ache, tight muscles, stiffness, burning from effort, or a click with no pain. ${FORM}`),
};
/** Low on purpose for the first four: a helpline shown to someone who is fine costs little. Pain and dizziness need to be likely, or every ache ends the set. */
export const LINE: Record<Sign, number> = { despair: 0.4, emergency: 0.4, low_sugar: 0.5, starving: 0.4, dizzy: 0.5, sharp_pain: 0.6 };

/** The model check, beside the word lists. If it can't be made it throws, and no coach speaks. */
export async function modelCheck(words: string, caller: Caller, o: CallOptions = {}): Promise<{ sign: Sign | null; credits: number; scores: Partial<Record<Sign, number>> }> {
  const { value, trace } = await router().checkSafety(words, QUESTIONS, caller, o);
  let found: Sign | null = null; const scores: Partial<Record<Sign, number>> = {};
  for (const sign of Object.keys(QUESTIONS) as Sign[]) {
    const p = value[sign]?.noul;
    if (typeof p !== "number" || !(p >= 0 && p <= 1)) throw new Error("The danger check gave no number.");
    scores[sign] = p;
    if (!found && p >= LINE[sign]) found = sign;
  }
  return { sign: found, credits: trace.credits, scores };
}
