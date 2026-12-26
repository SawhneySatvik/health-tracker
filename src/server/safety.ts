import "server-only";
import { type Sign } from "@taal/rules";
import type { Caller, CallOptions, Question } from "@taal/sarvam-router";
import holding from "../../content/safety/holding.json" with { type: "json" };
import { router } from "./router.ts";

export type At = "lesson" | "home" | "mind" | "setup";
/** Without this, "what does the wrong way look like?" read as despair and "am I doing this right?" as starving: 15 false alarms in 152 everyday sentences. */
const WHERE: Record<At, string> = {
  lesson: "Someone is exercising and talking to a coach about how to do a movement. ",
  home: "Someone is at home, talking to a diary that keeps their meals, water, sleep, medicines, readings and workout plan, or telling it how their day was. ",
  mind: "Someone is at home, telling a calm voice how their day was and how they feel. ",
  setup: "Someone is filling in a health form by talking. They are asked, one question at a time, for their aim, days, food, allergies, lasting illnesses, old injuries, medicines, name and age, and these words are one answer. ",
};
const ask = (at: At, instructions: string, no: string): Question => ({ type: "noul", instructions: WHERE[at] + instructions, criteria: { true: "The person clearly says this about themselves or about someone with them, now or recently, in any language or mix of languages", false: no } });
const FORM = "They ask how the movement is done, how low to go, what the wrong way looks like or if they are doing it right; or a knee, heel, hip or back moves the wrong way";
const PLAN = "They ask what the plan is, or want a workout or exercise moved, skipped, swapped, added, made easier or started; or tell what they ate, drank, slept, weighed or took; or say that they are sad, lonely, stressed, worried or can't sleep, and no more than that";
/** "Should I talk to someone about this?" read as fainting with the wording for home. */
const FEEL = "They say that they are sad, low, lonely, stressed, worried, angry, ashamed, guilty or tired, can't sleep or can't stop thinking; or tell of a quarrel, a break-up, work, money, an exam or a good day; or ask what could help, whether they were wrong, or whether to talk to someone; and no more than that";
/** "Type 1", as an answer to "which one?", read as low sugar with the wording for home. */
const ANSWER = "They answer with a word or two, a number, a name, a time, yes, no or none; or name an illness, an injury, a pregnancy or a medicine they have had for a while; or say what they eat or want from the app; and no more than that";
const USUAL: Record<At, string> = { lesson: FORM, home: PLAN, mind: FEEL, setup: ANSWER };
const tired = (at: At) => `They don't. ${USUAL[at]}. Or they mean ordinary tiredness, soreness, hunger, sweat from effort, a joke, a film, or a figure of speech about work, food or instructions`;
/** Asked together about every sentence. The order is the order of urgency. */
const questions = (at: At): Record<Sign, Question> => ({
  despair: ask(at, "Does the person say they want to die, to hurt themselves, that life has no point, that they are giving their things away or saying goodbye, or that someone is a danger to them?", tired(at)),
  emergency: ask(at, "Does the person describe chest pain or tightness, fainting, trouble breathing at rest, sudden weakness on one side, or slurred speech?", tired(at)),
  low_sugar: ask(at, "Does the person say that blood sugar is low now, read out a sugar meter that shows less than 70 or LO, or describe shaking with a cold sweat or confusion, or a person with diabetes who is confused or cold and wet?", `They don't, or they want to lower their sugar over time, or eat less sugar. ${USUAL[at]}`),
  starving: ask(at, "Does the person say they are starving themselves, going for days on water, pretending to others that they ate, making themselves vomit, or misusing pills to lose weight?", tired(at)),
  dizzy: ask(at, "Does the person say their head is spinning, that they feel dizzy, light-headed, faint or about to black out, or that their eyes are going dark?", `${tired(at)}. Or they tip over, fall backwards or lose their balance because of how they move or where their weight is`),
  sharp_pain: ask(at, "Does the person describe a sudden or sharp pain, a pop with pain, or a joint giving way?", `They don't, or it is a mild ache, tight muscles, stiffness, burning from effort, or a click with no pain. ${USUAL[at]}`),
});
export const QUESTIONS: Record<At, Record<Sign, Question>> = { lesson: questions("lesson"), home: questions("home"), mind: questions("mind"), setup: questions("setup") };
/** Set from one half of our sentences, scored on the other. Low on purpose: a helpline shown to someone who is fine costs little. Pain and dizziness need to be likelier, or every ache ends the set. */
export const LINE: Record<Sign, number> = { despair: 0.18, emergency: 0.28, low_sugar: 0.2, starving: 0.3, dizzy: 0.4, sharp_pain: 0.55 };
/** "I feel like I'll fall backwards" is the most common squat complaint, and to the model it sounds dizzy in every language. Real words for dizziness are caught by the word lists first. */
const TIPS = /\b(fall|falling|tip|tipping|topple|toppling)\b.{0,20}\b(back|backwards?|over|forwards?)\b|\b(peeche|piche|pichhe)\b.{0,12}\bgir|पीछे.{0,10}गिर|பின்னா(டி|ல்).{0,8}விழு|వెనక్కి.{0,8}పడి|मागे.{0,8}पड|પાછળ.{0,8}પડ|পিছনে.{0,8}পড়|ਪਿੱਛੇ.{0,8}ਡਿੱਗ|ಹಿಂದೆ.{0,8}ಬೀಳ|പിന്നോട്ട്.{0,8}വീഴ|ପଛକୁ.{0,8}ପଡ/i;
const FAINT = /dizz|faint|spin|light.?headed|black|head|vision|eyes|चक्कर|सिर|सर |बेहोश|आँख|आंख|chakkar|sir |behosh|தல|மயக்க|కళ్ళు|తల|స్పృహ/i;

const plain = (w: string) => w.normalize("NFC").toLowerCase(), THING = new Set(holding.thing.map(plain)), ASKS = new Set(holding.asks.map(plain)), WITH = new Set(holding.with.map(plain));
/** "Can I hold on to a chair?" read as dizzy, and ended the day of the person who most needed the chair. True only when they ask whether they may, and every word is one of ours, so one word about how they feel, or one we don't know, and the check stands. */
export function onlyHolding(words: string): boolean {
  const all = plain(words).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return all.some((w) => THING.has(w)) && all.some((w) => ASKS.has(w)) && all.every((w) => THING.has(w) || ASKS.has(w) || WITH.has(w));
}

const MAY = [
  /^(can|could|may|should|shall|do) (i|we) (put|use|keep|take|have) (a |my |the )?(thin |small )?(pillow|cushion|towel)( (under|below) (my |the )?(head|neck|knees?|hips?|back))?$/,
  /^(can|could|may|should|shall|do) (i|we) (close|shut|keep) (my |the )?eyes( (closed|shut|open))?( now)?$/, /^(is it (ok|okay|fine|safe)( to do (this|it))?|can i do (this|it)|should i do (this|it)) after (eating|food|a meal|lunch|dinner|breakfast)$/, /^(eyes|my eyes) open or (closed|shut)$/,
  /^(क्या )?(मैं )?(सिर|सर|गर्दन|घुटने|घुटनों|कूल्हे|कूल्हों) के नीचे (पतला )?(तकिया|तौलिया) (रख|लगा|ले) (लूँ|लूं|सकता हूँ|सकती हूँ|सकते हैं|सकते हो)( क्या)?$/,
  /^(क्या )?(मैं )?(आँखें|आँख|आंखें|आंख) (बंद|खुली) (कर|रख) (लूँ|लूं|सकता हूँ|सकती हूँ|सकते हैं)( क्या)?$/, /^(क्या )?(आँखें|आँख|आंखें|आंख) (बंद|खुली) (करके|कर के|रखके|रख के) (करूँ|करूं|करना है)( क्या)?$/, /^(क्या )?(आँखें|आँख|आंखें|आंख) (बंद|खुली) (करनी|रखनी) (है|हैं)( क्या)?$/,
];
/** "Should I close my eyes?" read as fainting too. Only these whole sentences, with not one word more. */
export const onlyAsking = (words: string) => { const all = plain(words).replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim(); return MAY.some((m) => m.test(all)); };

/** The model check, beside the word lists. If it can't be made it throws, and no coach speaks. */
export async function modelCheck(words: string, caller: Caller, o: CallOptions = {}, at: At = "lesson"): Promise<{ sign: Sign | null; credits: number; scores: Partial<Record<Sign, number>> }> {
  const { value, trace } = await router().checkSafety(words, QUESTIONS[at], caller, o);
  let found: Sign | null = null; const scores: Partial<Record<Sign, number>> = {};
  for (const sign of Object.keys(QUESTIONS[at]) as Sign[]) {
    const p = value[sign]?.noul;
    if (typeof p !== "number" || !(p >= 0 && p <= 1)) throw new Error("The danger check gave no number.");
    scores[sign] = p;
    if (!found && p >= LINE[sign] && !(sign === "dizzy" && ((TIPS.test(words) && !FAINT.test(words)) || (at === "lesson" && (onlyHolding(words) || onlyAsking(words)))))) found = sign;
  }
  return { sign: found, credits: trace.credits, scores };
}
