import type { z } from "zod";
import { danger, help } from "@taal/rules";
import type { Language as Shape } from "@/buddy/shapes.ts";
import words from "../../content/words/new/ring.json" with { type: "json" };
import type { Heard } from "./shapes.ts";

// The whole talk of a reminder call. No model has a part in it. What somebody says is looked at in this order: a danger sign, then "stop calling me", then "not today", then "yes".

type Language = z.infer<typeof Shape>;
type Line = keyof typeof words;
/** How it ended, as the database keeps it. Null: it goes on. */
export interface Turn { say: string[]; how: "talked" | "not_today" | "stop" | null }
const say = (language: Language, ...lines: Line[]) => lines.map((l) => words[l][language]);

/** Without the marks and joiners that are written one way here and another way there. */
const bare = (s: string) => ` ${s.toLowerCase().normalize("NFC").normalize("NFD").replace(/[\u200b-\u200d\u093c\u09bc\u0abc\u0b3c]/g, "").normalize("NFC").replace(/[\p{P}\p{S}\s]+/gu, " ").trim()} `;
const any = (list: string) => { const all = list.split("|").map((w) => bare(w)); return (s: string) => all.some((w) => (/[a-z]/.test(w) ? s.includes(w) : s.includes(w.trim()))); };

/** Said on its own, each of these ends the calls. It is a wide net: a call too few can be asked for again, a call too many can't be taken back. */
const END = any("stop|quit|unsubscribe|never|leave me alone|band karo|band kar do|band kardo|rok do|बंद|बन्द|रोक|कभी नहीं|कभी मत|कधीच|थांब|बन्ध|বন্ধ|থামা|আর না|আর কখন|আর কোনদিন|நிறுத்த|இனிமே வேண்டா|இனிமேல் வேண்டா|இனி வேண்டா|எப்பவும் வேண்டா|ఆపు|ఆపం|ఆపే|మళ్లీ వద్దు|ఇక వద్దు|ఎప్పుడూ వద్దు|બંધ|રોક|ક્યારેય|ફરી ન|ನಿಲ್ಲಿಸ|ಇನ್ನು ಬೇಡ|ಮತ್ತೆ ಬೇಡ|ಎಂದಿಗೂ ಬೇಡ|ഇനി വേണ്ട|നിർത്ത|ഒരിക്കലും|ବନ୍ଦ|ଆଉ ନୁହେଁ|ଆଉ କେବେ|ଆଉ ଦରକାର");
/** These two together do as well, in any order. */
const CALL = any("call|calls|calling|phone|phones|phoning|fone|ring|ringing|फोन|कॉल|ফোন|কল কর|কল দি|போன்|ஃபோன்|கால் பண்ண|கூப்பிட|அழைக்க|ఫోన్|కాల్ చే|పిలవ|ફોન|કોલ|કૉલ|ಫೋನ್|ಕರೆ|ಕಾಲ್ ಮಾಡ|വിളി|ഫോൺ|ഫോണ്|കോൾ|ଫୋନ|କଲ କର|ଡାକ");
const NO = any("no|not|don t|dont|mat|na|nahi|nahin|nako|vendam|vaddu|beda|venda|nathi|मत|नहीं|नही|नको|ना कर|न कर|नका|না|নয়|வேண்டா|பண்ணாத|கூடாது|கூப்பிடாத|அழைக்காத|வேணா|இல்ல|వద్దు|చేయకు|చేయకం|చెయ్యకు|చెయ్యకం|చేయొద్దు|చెయ్యొద్దు|పిలవకు|లేదు|కాదు|ન કર|ના કર|નહીં|નહિ|નથી|ના પાડ|ಬೇಡ|ಇಲ್ಲ|ಮಾಡಬೇಡ|രുത്|വേണ്ട|ഇല്ല|ନାହିଁ|ନୁହେଁ|ନାଇଁ|ନ କର|ନାହି|ନାଁ");
const LATER = any("later|tomorrow|busy|tired|baad mein|kal|बाद में|कल|नंतर|उद्या|थक|পরে|কাল|ক্লান্ত|அப்புறம்|நாளைக்கு|பிறகு|తర్వాత|రేపు|પછી|કાલે|ಆಮೇಲೆ|ನಾಳೆ|പിന്നെ|നാളെ|ପରେ|କାଲି");
const YES = any("yes|yeah|yep|ok|okay|sure|haan|han|ha|theek|chalo|हाँ|हां|हा|ठीक|चलो|चला|जरूर|हो|হ্যাঁ|হাঁ|ঠিক|চল|আচ্ছা|சரி|ஆமா|ஓகே|అవును|సరే|ఓకే|હા|સારું|ઠીક|ಹೌದು|ಸರಿ|ಆಯ್ತು|ശരി|അതെ|ഓക്കേ|ହଁ|ଠିକ|ଚାଲ");
export const wantsNoCalls = (heard: string) => { const s = bare(heard); return END(s) || (CALL(s) && NO(s)); };

/** It says what it is before anything else, and how to be rid of it before it waits. */
export const first = (l: Language): Turn => ({ say: say(l, "ring.c.hello", "ring.c.time", "ring.c.ask"), how: null });
/** `missed`: how often nothing was understood so far. After the second time it says goodbye. */
export function next(h: Heard, l: Language, missed: number): Turn {
  const s = h.words ?? "", sign = s ? danger(s) : null;
  // The fixed words, as everywhere in Taal, and that this machine calls nobody. After chest pain or fainting no call about moving comes until they ask for it again.
  if (sign) return { say: [help(sign, l, false, s).words, ...say(l, "ring.c.machine")], how: sign === "emergency" ? "stop" : "not_today" };
  if (h.key?.includes("9") || wantsNoCalls(s)) return { say: say(l, "ring.c.stop"), how: "stop" };
  const b = bare(s);
  if (NO(b) || LATER(b)) return { say: say(l, "ring.c.not_today"), how: "not_today" };
  if (YES(b)) return { say: say(l, "ring.c.yes"), how: "talked" };
  return missed >= 1 ? { say: say(l, "ring.c.bye"), how: "talked" } : { say: say(l, "ring.c.again", "ring.c.ask"), how: null };
}
