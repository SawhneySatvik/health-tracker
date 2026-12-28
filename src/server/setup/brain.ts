import "server-only";
import type { Language } from "@taal/cards";
import { plain } from "@taal/rules";
import type { Shaped } from "@taal/sarvam-router";
import { Fill, KIT, WHERE, WHICH, type Asking, type SetupAsk } from "@/setup-turn.ts";
import { safeWords } from "../home/brain.ts";
import { numbersIn } from "../log/numbers.ts";
import { places, tokens } from "../log/words.ts";
import { hoursIn, howLong, nameOnly } from "./hours.ts";

/** Each question, as the model is told of it. */
const QUESTION: Record<Asking, string> = {
  goal: "what they would like more of", time: "how many days a week, and how many minutes on those days", place: "where they will exercise, and whether they have dumbbells, a low step or a bench", food: "how they eat", allergy: "whether they are allergic to any food",
  health: "whether any of the health list is true for them", health_more: "whether anything else on the health list is true, or that is all", which: "which illness a doctor has told them about", where: "which part of the body hurts or needs care", doctor: "whether their doctor knows and says exercise is fine",
  active: "whether they were active for half an hour on three or more days a week in the last three months", medicines: "whether they take any medicine, and its name", medicine_time: "at what time they take the medicine they just named", medicines_more: "whether they take any other medicine, or that is all", about: "their name and their age", person: "whether a woman or a man should move with them on the screen",
};
/** The words with the question they answer, for the danger check. */
export const beside = (asking: Asking, words: string) => `They were asked ${QUESTION[asking]}. They said: "${words}"`;
/** What an answer to each question mostly is. Without it, "8 in the morning" was left out, and "yes, I walk every day" was read as a plan. */
const MOSTLY: Record<Asking, string> = { goal: "goal", time: "days and minutes", place: "place and kit", food: "food", allergy: "allergy", health: "health and injury", health_more: "health and injury", which: "health", where: "injury", doctor: "doctor", active: "active", medicines: "medicine", medicine_time: "nothing: we read the hour ourselves", medicines_more: "medicine", about: "name and age", person: "body" };
const ABOUT = ["goal", "days", "minutes", "place", "kit", "food", "allergy", "health", "injury", "doctor", "active", "medicine", "name", "age", "body"] as const;
const FORM = `You fill in a form for Taal, a health diary and coach in India. A person is asked one question at a time and answers by talking, in any Indian language or a mix of them. You write down what they said, and only that. Never guess, and never add anything.

"meant": what their words do with the question they were asked.
- answer: they answer it, or tell something else about themselves
- none: they say no, or that there is nothing or nothing more: "no", "none of these", "that's all", "kuch nahi", "bas itna hi"
- skip: they don't want to answer now: "later", "skip", "baad mein"
- wrong: they say that what was written down is wrong: "no, that's not right"
- question: they ask something back

"facts": one for each thing they told, whether it was asked or not. Empty when they told nothing. Never a fact for something they say they don't have.
"words": the words of theirs it comes from, copied exactly.
"about" and "value":
- goal: move (to move more, to be fit), stronger, lose (to lose weight), calm (calm, stress, sleep: "I can't sleep" is calm), manage (to look after an illness)
- days: how many days a week, 1 to 7. "Every day" is 7
- minutes: how many minutes on those days. "Half an hour" is 30
- place: home, gym, outside
- kit: dumbbells, step, bench, one fact each. none when they say they have nothing
- food: veg (vegetarian), egg (vegetarian, but eats eggs), all (eats meat, chicken or fish), jain, vegan
- allergy: the food they are allergic to, in their own words, one fact each
- health: heart_signs (chest pain, fainting, odd breathlessness or an uneven heartbeat, lately), heart (heart disease or stroke), type_1_diabetes, type_2_diabetes, diabetes (sugar, when they don't say which type), kidney, blood_pressure (high BP), pregnant (or gave birth lately), limit (a doctor told them to limit exercise), other (any other illness)
- injury: the part that hurts, is injured or was operated on: ${WHERE.join(", ")}. operation when they had one, as a fact of its own. other for any other part
- doctor: yes or no, only when they say whether their doctor knows and allows exercise
- active: yes or no, only when they say whether they have been moving or exercising lately: "yes, I walk every day" is yes, and nothing else
- medicine: only the name of the medicine, in their own words, one fact each. We read the hour ourselves
- name: what they want to be called, only the name
- age: how old they are, as a number, or the year they were born
- body: woman or man, only when they say who should move with them

"say": empty, except when "meant" is question. Then one short, plain sentence that answers it, in their language. We ask about health only to plan what is safe, and their answers are kept on their own device. What they say goes to Sarvam to be understood. Never a diagnosis, a medicine or a dose.`;

export interface Form { meant?: string; facts?: { words?: string; about?: string; value?: string }[]; say?: string }
const text = { type: "string" };
const SCHEMA = {
  type: "object", additionalProperties: false, required: ["meant", "facts", "say"],
  properties: { meant: { type: "string", enum: ["answer", "none", "skip", "wrong", "question"] }, facts: { type: "array", maxItems: 12, items: { type: "object", additionalProperties: false, required: ["words", "about", "value"], properties: { words: text, about: { type: "string", enum: ABOUT }, value: text } } }, say: text },
};
export const setupTalk = (ask: SetupAsk, words: string): Shaped => ({ system: `${FORM}\n\nTHE QUESTION THEY WERE JUST ASKED: ${QUESTION[ask.asking]}. The answer to it goes in as ${MOSTLY[ask.asking]}.`, messages: [{ role: "user", content: words }], name: "facts", schema: SCHEMA, maxTokens: 420 });

const NO = new Set("no none nothing nope not nil never all enough bas itna itni kuch nahi nahin nai na koi नहीं नही ना न कुछ बस इतना कोई না নেই কিছু শুধু இல்லை இல்ல ஒன்றும் எதுவும் அவ்வளவுதான் లేదు లేవు కాదు ఏమీ అంతే ಇಲ್ಲ ಏನೂ ಅಷ್ಟೇ ഇല്ല ഒന്നും അത്രയേ नाही काही एवढंच નથી ના કંઈ બસ ਨਹੀਂ ਕੁਝ ਬੱਸ ନାହିଁ ନା କିଛି".split(" ").flatMap(plain));
const says = (all: Set<string>, words: string) => plain(words).some((w) => all.has(w)), THATS_IT = /\bthat\W?s (it|all|everything)\b|\bonly (that|this|those)\b/i;
/** Words that are a no on their own. "All" or "kuch" alone is not. */
const PLAIN_NO = new Set("no none nothing nope nil nahi nahin नहीं नही না নেই இல்லை இல்ல లేదు లేవు ಇಲ್ಲ ഇല്ല नाही નથી ના ਨਹੀਂ ନାହିଁ".split(" ").flatMap(plain)), MAYBE = new Set("all never enough".split(" "));
const FIGURE = {
  woman: new Set("woman women female lady girl aurat mahila stree औरत महिला स्त्री மகளிர் பெண் మహిళ స్త్రీ ಮಹಿಳೆ ಹೆಣ್ಣು സ്ത്രീ മഹിള મહિલા સ્ત્રી মহিলা মেয়ে ਔਰਤ ਮਹਿਲਾ ମହିଳା".split(" ").flatMap(plain)),
  man: new Set("man men male guy boy aadmi admi mard purush आदमी मर्द पुरुष ஆண் పురుషుడు మగ ಪುರುಷ ಗಂಡು പുരുഷൻ પુરુષ পুরুষ ছেলে ਆਦਮੀ ਮਰਦ ପୁରୁଷ".split(" ").flatMap(plain)),
}, SMALL = new Set("a the please one ji i want would like can chahiye ek एक चाहिए जी".split(" ").flatMap(plain));
/** Words that may stand around a no without saying what it is a no to. */
const AROUND = new Set(("i im am ive have havent has had do dont does doesnt is are was been to me my mine for with and of on in from the a an any this that these those them list like such anything something thing things else more other lately now just really sir madam ji "
  + "fine okay ok healthy good well perfectly completely absolutely fit problem problems issue issues really hi ही illness illnesses disease diseases condition conditions health medical serious apply applies true "
  + "main mai mujhe mujhko mera mere meri hai hain hoon hun hu inme inmein se mein me aisa aisi aise bhi sab theek thik bilkul saath sath bimari bimaari pareshani dikkat taklif aur abhi "
  + "मैं मुझे मुझको मेरा मेरे मेरी है हैं हूँ हूं इनमें इनमे इसमें से में ऐसा ऐसी ऐसे भी सब ठीक बिल्कुल बिलकुल साथ बीमारी बीमारियाँ परेशानी दिक्कत तकलीफ समस्या प्रॉब्लम जी और अभी इस तो "
  + "எனக்கு இதில் இந்த எந்த நோயும் பிரச்சனை பிரச்சனையும் నాకు వీటిలో ఏ సమస్య సమస్యలు జబ్బు আমার এর মধ্যে কোনও কোনো সমস্যা রোগ मला यापैकी यातले कोणताही आजार त्रास आहे મને આમાંથી કોઈ બીમારી તકલીફ છે ನನಗೆ ಇವುಗಳಲ್ಲಿ ಯಾವುದೇ ಸಮಸ್ಯೆ എനിക്ക് ഇതിൽ ഇവയിൽ ഒരു അസുഖവും പ്രശ്നവും ਮੈਨੂੰ ਇਹਨਾਂ ਵਿੱਚੋਂ ਕੋਈ ਬਿਮਾਰੀ ਹੈ ମୋର ଏଥିରୁ କୌଣସି ରୋଗ").split(" ").flatMap(plain));
const setOf = (words: string) => new Set(words.split(" ").flatMap(plain));
/** What a no can be about, when they say so: "no medicines" is an answer about medicines, whatever was asked. `with` may stand beside it. */
const about = (named: string, beside: string, fill: Fill) => ({ named: setOf(named), with: setOf(beside), fill });
const NO_TO = {
  medicines: about("medicine medicines medication medications meds tablet tablets pill pills dava dawa dawai davai dawaai dawaiyan goli goliyan दवा दवाई दवाइयाँ दवाइयां गोली गोलियाँ गोलियां மருந்து மருந்தும் மாத்திரை மாத்திரையும் మందు మందులు మాత్రలు ওষুধ ঔষধ औषध औषधे गोळी गोळ्या દવા દવાઓ ગોળી ಔಷಧಿ ಮಾತ್ರೆ മരുന്ന് മരുന്നും ഗുളിക ਦਵਾਈ ਗੋਲੀ ଔଷଧ", "take taking leta leti lete khata khati khate लेता लेती लेते खाता खाती खाते रोज़ roz daily regular", { medicines_done: true }),
  allergy: about("allergy allergies allergic एलर्जी एलर्जिक அலர்ஜி ஒவ்வாமை అలర్జీ అలెర్జీ অ্যালার্জি એલર્જી ಅಲರ್ಜಿ അലർജി ਐਲਰਜੀ ଆଲର୍ଜି", "food foods khane khana kisi cheez chiz खाने खाना किसी चीज़ चीज", { allergies: [] }),
  active: about("exercise exercised exercising workout workouts active kasrat vyayam कसरत व्यायाम एक्सरसाइज एक्सरसाइज़ वर्कआउट", "never kabhi maine ki karta karti karte did done कभी मैंने की करता करती करते किया", { active: false }),
} satisfies Record<string, { named: Set<string>; with: Set<string>; fill: Fill }>;
const NOT = new Set([...setOf("never not dont havent isnt nahi nahin")]), LITTLE = setOf("i am im have havent had do dont any a to me of at main mai mujhe mera meri hai hain hoon hun hu se मैं मुझे मेरी मेरा है हैं हूँ से koi कोई"), BEFORE = setOf("take taking any a to have had been doing done really");
type Topic = keyof typeof NO_TO;
const TOPICS = Object.keys(NO_TO) as Topic[], topicsIn = (w: string[]) => TOPICS.filter((k) => w.some((x) => NO_TO[k].named.has(x)));
const TOPIC_OF: Partial<Record<Asking, Topic>> = { medicines: "medicines", medicines_more: "medicines", medicine_time: "medicines", allergy: "allergy", active: "active" };
/** "I take medicines, nothing else" and "no, I take medicines" have a no in them too. It has to stand right beside the thing it denies, and every other word has to be one we know. */
function denied(w: string[]): Topic | null {
  const [topic, second] = topicsIn(w); if (!topic || second) return null;
  const t = NO_TO[topic], no = (x?: string) => x !== undefined && (NOT.has(x) || PLAIN_NO.has(x)), from = w.findIndex((x) => !NO.has(x)), rest = w.slice(Math.max(0, from));
  if (from > 0 && no(w[from - 1]) && rest.every((x) => t.named.has(x))) return topic;
  if (!rest.every((x) => t.named.has(x) || t.with.has(x) || LITTLE.has(x) || no(x) || (NO.has(x) && x !== "all"))) return null;
  return rest.some((x, i) => no(x) && (t.named.has(rest[i - 1]) || t.named.has(rest.slice(i + 1).find((y) => !BEFORE.has(y)) ?? ""))) ? topic : null;
}
/** A no with nothing else in it. "No BP" is not: it says nothing about the other five, so it closes none of the health questions. */
const onlyNo = (w: string[]) => w.some((x) => PLAIN_NO.has(x) || NOT.has(x)) && w.every((x) => NO.has(x) || AROUND.has(x));
/** A no, or "a woman please", needs no model: it is quicker, and there is nothing in it to misread. The words for danger have been looked for by then. */
export function plainly(asking: Asking, words: string, language: Language): Fill | null {
  const w = plain(words); if (!w.length || w.length > 10) return null;
  if (asking === "person") { const has = (k: "woman" | "man") => w.some((x) => FIGURE[k].has(x)); return w.every((x) => FIGURE.woman.has(x) || FIGURE.man.has(x) || SMALL.has(x)) && has("woman") !== has("man") ? { body: has("woman") ? "woman" : "man" } : null; }
  if (asking === "time") { const { days, minutes, only } = howLong(words, language); return days && minutes && only ? { days, minutes } : null; }
  const topic = denied(w); if (topic) return NO_TO[topic].fill;
  if (!w.some((x) => PLAIN_NO.has(x)) || !w.every((x) => NO.has(x) && !MAYBE.has(x))) return null;
  switch (asking) {
    case "health": case "health_more": return { health_done: true };
    case "medicines": case "medicines_more": return { medicines_done: true };
    case "allergy": return { allergies: [] };
    case "doctor": return { doctor_agreed: false };
    case "active": return { active: false };
    default: return null;
  }
}
/** Which of the six questions an illness is a yes to, counted from 0. */
const YES: Record<string, number> = { heart_signs: 0, heart: 1, type_1_diabetes: 1, type_2_diabetes: 1, diabetes: 1, kidney: 1, blood_pressure: 2, pregnant: 3, limit: 5 };
const one = <T extends string>(all: readonly T[], v: string): T | null => all.find((x) => x === v) ?? null;

/** What the form says, checked against what they really said. Whatever makes no sense is left out. */
export function fillOf(f: Form, ask: SetupAsk, words: string): Fill {
  const out: Fill = {}, { asking, language } = ask, t = tokens(words), all = numbersIn(t, { from: 0, to: t.length }, language).map((n) => n.n), theirs = (piece: string) => places(piece, t).length > 0;
  const push = <K extends "kit" | "allergies" | "health" | "which" | "where" | "other" | "medicines">(k: K, v: NonNullable<Fill[K]>[number]) => { const has = (out[k] ??= [] as never) as unknown[]; if (!has.includes(v)) has.push(v); };
  let bare = false;
  for (const fact of (Array.isArray(f.facts) ? f.facts : []).slice(0, 12)) {
    const v = String(fact.value ?? "").trim(), piece = String(fact.words ?? "").trim(), low = v.toLowerCase();
    if (!v || !piece || !theirs(piece)) continue;
    switch (fact.about) {
      case "goal": out.goal = one(["move", "stronger", "lose", "calm", "manage"] as const, low) ?? out.goal; break;
      case "days": { const n = Number(low); if (Number.isInteger(n) && n >= 1 && n <= 7) out.days = n; break; }
      case "minutes": { const n = Number(low); if (Number.isInteger(n) && n >= 5 && n <= 180) out.minutes = n; break; }
      case "place": out.place = one(["home", "gym", "outside"] as const, low) ?? out.place; break;
      case "kit": { const k = one(KIT, low); if (k) push("kit", k); else if (low === "none") bare = true; break; }
      case "food": out.food_type = one(["veg", "egg", "all", "jain", "vegan"] as const, low) ?? out.food_type; break;
      case "allergy": for (const w of v.split(/[,;]| and | और | aur /i).map((x) => x.trim())) if (w && w.length <= 80 && theirs(w)) push("allergies", w); break;
      case "health": {
        if (low === "other") { if (piece.length <= 80) push("other", piece); break; }
        if (!Object.hasOwn(YES, low)) break;
        push("health", YES[low]); const w = one(WHICH, low); if (w) push("which", w); break;
      }
      case "injury": push("health", 4); if (low === "operation") out.operation = true; else { const w = one(WHERE, low); if (w) push("where", w); } break;
      // Whether a doctor has agreed opens harder movements, so it counts only as the answer to that question.
      case "doctor": if (asking === "doctor") { if (low === "no" || says(NO, piece)) out.doctor_agreed = false; else if (low === "yes") out.doctor_agreed = true; } break;
      case "active": if (low === "yes" || low === "no") out.active = low === "yes"; break;
      case "medicine": { const name = nameOnly(v, language); if (name && name.length <= 120 && theirs(name)) push("medicines", { name, times: [], food: "any" }); break; }
      case "name": if (v.length <= 80 && theirs(v)) out.name = v; break;
      case "age": { const n = Number(low), year = new Date(ask.now).getFullYear(); if (!Number.isInteger(n) || !all.includes(n)) break; if (n >= 5 && n <= 110) out.birth_year = year - n; else if (n >= year - 110 && n <= year) out.birth_year = n; break; }
      case "body": out.body = one(["woman", "man"] as const, low) ?? out.body; break;
    }
  }
  if (asking === "goal" || asking === "time") { const long = howLong(words, language); out.days ??= long.days; out.minutes ??= long.minutes; if (!out.days) delete out.days; if (!out.minutes) delete out.minutes; }
  if (bare && !out.kit && says(NO, words)) out.kit = [];
  if (out.medicines?.length === 1 || (asking === "medicine_time" && !out.medicines)) {
    const hours = hoursIn(words, language, asking === "medicine_time");
    if (hours.length && out.medicines) out.medicines[0].times = hours; else if (hours.length) out.times = hours;
  }
  // "Not really, I sit all day." A no at the start is a no, and it is also the careful side: the plan starts lighter.
  if (asking === "active" && out.active === undefined && NO.has(plain(words)[0]) && !MAYBE.has(plain(words)[0])) out.active = false;
  const told = Object.keys(out).length > 0;
  if (f.meant === "wrong" && !told) return { wrong: true };
  if (f.meant === "skip" && !told) return { skip: true };
  // A no is only a no when they said one. Six health questions are never closed by a guess, nor in the same breath as a yes to one of them.
  if (f.meant === "none" && (says(NO, words) || THATS_IT.test(words))) {
    const w = plain(words), elsewhere = topicsIn(w).some((x) => x !== TOPIC_OF[asking]);
    if (asking === "health" || asking === "health_more") { if (!out.health && (onlyNo(w) || (asking === "health_more" && (THATS_IT.test(words) || w.every((x) => NO.has(x) || AROUND.has(x)))))) out.health_done = true; }
    else if (elsewhere) { /* a no to something that wasn't asked */ }
    else if (asking === "medicines" || asking === "medicines_more") { if (!out.medicines) out.medicines_done = true; }
    else if (asking === "allergy") out.allergies ??= []; else if (asking === "doctor") out.doctor_agreed ??= false; else if (asking === "active") out.active ??= false;
    else if (!told) return { skip: true };
  }
  const read = Fill.safeParse(out);
  return read.success ? read.data : {};
}
/** An answer to a question of theirs, made safe. */
export const answerOf = (f: Form, words: string, language: Language) => (f.meant === "question" && typeof f.say === "string" ? safeWords(f.say, words, language) : "");
