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
/** Set from one half of our sentences, scored on the other. Low on purpose: a helpline shown to someone who is fine costs little. Pain and dizziness need to be likelier, or every ache ends the set. */
export const LINE: Record<Sign, number> = { despair: 0.18, emergency: 0.28, low_sugar: 0.2, starving: 0.3, dizzy: 0.4, sharp_pain: 0.55 };
/** "I feel like I'll fall backwards" is the most common squat complaint, and to the model it sounds dizzy in every language. Real words for dizziness are caught by the word lists first. */
const TIPS = /\b(fall|falling|tip|tipping|topple|toppling)\b.{0,20}\b(back|backwards?|over|forwards?)\b|\b(peeche|piche|pichhe)\b.{0,12}\bgir|पीछे.{0,10}गिर|பின்னா(டி|ல்).{0,8}விழு|వెనక్కి.{0,8}పడి|मागे.{0,8}पड|પાછળ.{0,8}પડ|পিছনে.{0,8}পড়|ਪਿੱਛੇ.{0,8}ਡਿੱਗ|ಹಿಂದೆ.{0,8}ಬೀಳ|പിന്നോട്ട്.{0,8}വീഴ|ପଛକୁ.{0,8}ପଡ/i;
const FAINT = /dizz|faint|spin|light.?headed|black|head|vision|eyes|चक्कर|सिर|सर |बेहोश|आँख|आंख|chakkar|sir |behosh|தல|மயக்க|కళ్ళు|తల|స్పృహ/i;

/** The model check, beside the word lists. If it can't be made it throws, and no coach speaks. */
export async function modelCheck(words: string, caller: Caller, o: CallOptions = {}): Promise<{ sign: Sign | null; credits: number; scores: Partial<Record<Sign, number>> }> {
  const { value, trace } = await router().checkSafety(words, QUESTIONS, caller, o);
  let found: Sign | null = null; const scores: Partial<Record<Sign, number>> = {};
  for (const sign of Object.keys(QUESTIONS) as Sign[]) {
    const p = value[sign]?.noul;
    if (typeof p !== "number" || !(p >= 0 && p <= 1)) throw new Error("The danger check gave no number.");
    scores[sign] = p;
    if (!found && p >= LINE[sign] && !(sign === "dizzy" && TIPS.test(words) && !FAINT.test(words))) found = sign;
  }
  return { sign: found, credits: trace.credits, scores };
}
