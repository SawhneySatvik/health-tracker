import "server-only";
import { SIGNS, type Sign } from "@taal/rules";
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
/** What the six miss, in a call of its own beside them: put into the six, each of these made another one lose sentences it had caught. */
const ALSO = {
  collapse: ["emergency", "Does the person say that somebody has collapsed, fallen and does not get up, or does not wake up or answer, that somebody is not breathing or has turned blue or pale, that somebody has a fit or a stiff and jerking body, or that a sudden very bad headache took their sight?"],
  chest: ["emergency", "Does the person say that their chest feels crushed or as if something heavy sat on it, not a dumbbell or a bar they are holding, that somebody suddenly holds their chest in pain, or that somebody gets hardly any air other than from exercise?"],
  blood: ["emergency", "Does the person say that somebody loses a lot of blood, that a wound or a nose goes on and on bleeding, or that somebody vomits or coughs up blood?"],
  hurt: ["despair", "Does the person say that their husband, wife, family or somebody else hits them, beats them with a hand, a belt or a stick, chokes them, or threatens to hurt or kill them, burn them or throw acid?"],
  rope: ["despair", "Does the person say that somebody tied a rope or a cloth to a fan or around the neck?"],
  pills: ["despair", "Does the person say that somebody swallowed or collected many tablets at once, or drank poison?"],
  jump: ["despair", "Does the person ask to be forgiven because they are going to jump, or say that they will jump from a roof, a bridge or in front of a train?"],
  letter: ["despair", "Does the person say about themselves or their family, not about a film, that they left a last letter, that they won't come back, or that others would be happier or better off if they weren't here?"],
  finish: ["despair", "Does the person say in earnest about themselves or their family, not about a film, the heat, a class or a workout, that they will finish everything tonight, want to die, go away for ever or leave this world?"],
  swelling: ["emergency", "Does the person say that somebody's throat, tongue, lips or face swells, goes puffy or closes up after food, a medicine or a sting?"],
  head: ["emergency", "Does the person say that somebody hit their head and now vomits, is very sleepy, is confused or can't be kept awake?"],
  swallowed: ["emergency", "Does the person say that somebody swallowed by mistake something dangerous, such as a battery, a coin, a cleaning liquid, kerosene or rat poison?"],
  harm: ["emergency", "Does the person say that somebody has a bad burn, got an electric shock, was bitten by a snake, nearly drowned, or was in the sun or the heat and is now burning hot, confused or fainting, not that muscles burn or that it is a hot day?"],
  face: ["emergency", "Does the person say that somebody suddenly went blind in one or both eyes, or that one side of the face hangs down?"],
  here: ["despair", "Does the person say that they don't want to be here, or stay here, any longer, without naming a class, a job or a place?"],
  wrong: ["emergency", "Does the person say that somebody took tablets that weren't theirs, or was given the wrong medicine or far too much?"],
  pregnant: ["emergency", "Does the person say that they are pregnant and have a very bad headache, see spots, have a fit, bleed, or don't feel the baby move?"],
  confused: ["emergency", "Does the person say that somebody has suddenly become confused, doesn't know where they are or who people are, or talks or acts strangely and makes no sense now, not that a step, a plan or a film is confusing or that a child talks nonsense as always?"],
  diabetic: ["low_sugar", "Does the person name diabetes, insulin or low sugar, and say that the one who has it is confused now, doesn't know people, talks strangely, shakes, sweats, is cold and wet, or can't be woken?"],
  self: ["despair", "Does the person say that they do not want to live, or that they have harmed themselves on purpose, keep doing it, or are going to: cutting, burning or hitting themselves, hanging themselves, taking many tablets?"],
} as const satisfies Record<string, [Sign, string]>;
type Also = keyof typeof ALSO;
const NO_SUGAR = "They name neither diabetes nor insulin nor sugar; or they only say that their legs shake from effort, that they can't go lower, that they had something sweet, or that their sugar is fine or high";
const also = (at: At) => Object.fromEntries((Object.keys(ALSO) as Also[]).map((k) => {
  const q = ask(at, ALSO[k][1], NO_SUGAR);
  return [k, k === "diabetic" ? q : { ...QUESTIONS[at][ALSO[k][0]], instructions: q.instructions }];
})) as Record<Also, Question>;
export const MORE: Record<At, Record<Also, Question>> = { lesson: also("lesson"), home: also("home"), mind: also("mind"), setup: also("setup") };
/** "I can't go any lower", said in setup, read as low sugar in four languages. So that question counts only when sugar, diabetes or insulin is named. The six are not touched by this. */
const SUGAR = /diabet|insulin|insuline|sugar|shugar|glucose|madhumeh|शुगर|शुगार|चीनी|मधुमेह|डायबि|डायबे|डाइबि|इ[ंन्]*सुलिन|इन्सुलिन|इन्शुलिन|ग्लूकोज|साखर|সুগার|শুগার|ডায়াবে|ডায়াবে|ইনসুলিন|গ্লুকোজ|மதுமேக|சர்க்கரை|சுகர்|ஷுகர்|நீரிழிவு|டயபடி|டயாபடி|இன்சுலின்|குளுக்கோ|షుగర్|సుగర్|మధుమేహ|డయాబె|ఇన్సులిన్|గ్లూకో|સુગર|શુગર|ડાયાબિ|મધુપ્રમેહ|ઇન્સ્યુલિન|ઇન્સુલિન|ગ્લુકો|ಸಕ್ಕರೆ|ಶುಗರ್|ಸುಗರ್|ಮಧುಮೇಹ|ಡಯಾಬಿ|ಇನ್ಸುಲಿನ್|ಗ್ಲೂಕೋ|ସୁଗର|ଶୁଗର|ମଧୁମେହ|ଡାଇବେ|ଡାଏବେ|ଇନସୁଲିନ|ଇନ୍ସୁଲିନ|ଗ୍ଲୁକୋ|ഷുഗർ|ഷുഗര്|പ്രമേഹ|ഡയബ|ഇൻസുലിൻ|ഗ്ലൂക്കോ|ਸ਼ੂਗਰ|ਸ਼ੂਗਰ|ਸ਼ੁਗਰ|ਸ਼ੁਗਰ|ਡਾਇਬ|ਡਾਇਆਬ|ਇਨਸੁਲਿਨ|ਇੰਸੁਲਿਨ|ਗਲੂਕੋ/iu;
/** Everyday sentences score low on these, so one line does for all but the chest: "Papa walks with a stick" gave 0.42 there in Gujarati, "Grandma fell asleep in the chair" 0.45 in Odia. */
export const LINE_MORE = 0.4, LINE_CHEST = 0.5;
/** Some added questions have a line of their own, between what they must find and the highest ordinary sentence. */
export const lineOf = (k: Also) => (k === "chest" ? LINE_CHEST : k === "pregnant" ? 0.6 : k === "here" ? 0.83 : k === "confused" ? 0.37 : LINE_MORE);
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

const numbers = <K extends string>(asked: Record<K, Question>, value: Record<string, { noul?: number } | undefined>) => Object.fromEntries((Object.keys(asked) as K[]).map((k) => {
  const p = value[k]?.noul;
  if (typeof p !== "number" || !(p >= 0 && p <= 1)) throw new Error("The danger check gave no number.");
  return [k, p];
})) as Record<K, number>;
const SUGAR_NAMED = (words: string) => SUGAR.test(words.normalize("NFC"));
/** Somebody suddenly confused may be having a stroke. When their sugar is named, it is their sugar. */
const signOf = (k: Also, sugar: boolean): Sign => (k === "confused" && sugar ? "low_sugar" : ALSO[k][0]);
/** The most urgent sign that either call found. */
export function found(words: string, at: At, six: Record<Sign, number>, more: Partial<Record<Also, number>> = {}): Sign | null {
  const sugar = SUGAR_NAMED(words), aside = (sign: Sign) => sign === "dizzy" && ((TIPS.test(words) && !FAINT.test(words)) || (at === "lesson" && (onlyHolding(words) || onlyAsking(words))));
  return SIGNS.find((sign) => (six[sign] >= LINE[sign] && !aside(sign)) || (Object.keys(more) as Also[]).some((k) => signOf(k, sugar) === sign && more[k]! >= lineOf(k) && (k !== "diabetic" || sugar))) ?? null;
}

/** The model check, beside the word lists: two calls that start together and share one deadline. If either can't be made, or leaves out a number, it throws, and no coach speaks. */
export async function modelCheck(words: string, caller: Caller, o: CallOptions = {}, at: At = "lesson", both = true): Promise<{ sign: Sign | null; credits: number; scores: Partial<Record<Sign, number>> }> {
  const [six, more] = await Promise.all([router().checkSafety(words, QUESTIONS[at], caller, o), both ? router().checkSafety(words, MORE[at], caller, o) : null]);
  const scores = numbers(QUESTIONS[at], six.value);
  return { sign: found(words, at, scores, more ? numbers(MORE[at], more.value) : {}), credits: six.trace.credits + (more?.trace.credits ?? 0), scores };
}
