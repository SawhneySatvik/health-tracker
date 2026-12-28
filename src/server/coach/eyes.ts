import "server-only";
import type { Language } from "@taal/cards";
import words from "../../../content/words/new/camera.json" with { type: "json" };

const own = (key: keyof typeof words, language: Language) => (words[key] as Record<string, string>)[language] ?? words[key].en;
export interface Eyes { reps: number; cue: "chest" | "lower" | null; clear: boolean }
/** The honest answer to "am I doing it right?", in our words: what the camera noticed, that it noticed nothing, or that it can't tell. */
export const howItGoes = (e: Eyes, l: Language) => (!e.clear ? own("camera.unsure", l) : e.cue ? own(`camera.cue.${e.cue}`, l) : own("camera.fine", l));
const NOTICED = { chest: "Their chest dropped near the bottom.", lower: "Their squat was shallow." };
/** What the model is told of the camera. It copies our sentences: left to itself it answered "Yes" to "are my knees okay?", with nothing seen. */
export const eyesText = (e: Eyes, l: Language) => `
THE CAMERA
It is on, and only on their device. ${e.clear ? `It counted ${e.reps} whole ${e.reps === 1 ? "squat" : "squats"} in this set. ${e.cue ? NOTICED[e.cue] : "It noticed nothing to change."}` : "It can't make them out right now."}
It counts, and notices a dropped chest or a shallow squat, nothing else. No picture leaves their device, not even to you.
These four come before every rule above. Copy the sentence as it is, with do = none:
- They ask if you can see them, or what the camera does: "${own("camera.told", l)}"
- They ask if they are doing it right, or how they are doing, in any words: "${howItGoes(e, l)}"
- They ask if their own knees, back, heels or feet are all right: never yes or no, because nobody can see that. Say what to feel for, from the card.
- They ask how many: the number above${e.clear ? "" : ", and that the camera may have missed some"}.`;

/** "I can't see you", said by the coach about itself. "If you can't see your toes" is about the person, and stays. */
const BLIND = new RegExp([
  String.raw`\bI(?:['’]m| am)?\b[^.?!]*\b(?:can(?:no|['’]?)t|can not|unable to|don['’]?t|not able to)\b[^.?!]*\b(?:see|watch)\b`,
  String.raw`(?:मैं|मुझे|मी|मला)(?=[\s,])[^।.?!]*(?:देख|दिख|दिस|पाह)[^।.?!]*(?:नहीं|नही|नाही|ता नही)`, String.raw`(?:मैं|मुझे|मी|मला)(?=[\s,])[^।.?!]*(?:नहीं|नही|नाही)[^।.?!]*(?:देख|दिख|दिस|पाह)`, String.raw`(?:आप|तुम्ही)[^।.?!]*(?:मुझे|मला)[^।.?!]*(?:नहीं|नही|नाही)`,
  String.raw`(?:আমি|আমার)[^।.?!]*দেখতে[^।.?!]*(?:না|নি)`, String.raw`(?:என்னால|என்னால்|எனக்கு|நான்)[^.?!]*(?:பார்க்க|தெரிய)[^.?!]*(?:முடிய|மாட்|ல|வில்லை|இல்ல)`,
  String.raw`(?:నేను|నాకు)[^.?!]*(?:చూడలే|కనిపించ|కనబడ|చూడటం లేదు)`, String.raw`(?:હું|મને)[^.?!]*(?:જોઈ|દેખા)[^.?!]*(?:નથી|નહીં|ન )`, String.raw`(?:ನಾನು|ನನಗೆ)[^.?!]*(?:ನೋಡಲಾರ|ನೋಡಲು|ಕಾಣ)[^.?!]*(?:ಲ್ಲ|ಲಾರ|ದು)`,
  String.raw`(?:എനിക്ക്|എനിക്കു|ഞാൻ)[^.?!]*കാണ[^.?!]*(?:ല്ല|ില്ല)`, String.raw`(?:ମୁଁ|ମୋତେ)[^।.?!]*(?:ଦେଖି|ଦେଖା)[^।.?!]*(?:ନାହିଁ|ନାହି|ନି)`,
].join("|"), "iu");
/**
 * While the camera on their device counts along, the coach doesn't say that it can't see them, whatever the model wrote.
 * Such a sentence is left out. When nothing is left, it says how it is.
 */
export function notBlind(said: string, language: Language): string {
  const parts = said.match(/[^.!?।]+(?:[.!?।]+["”’]?\s*|$)/gu) ?? [said], rest = parts.filter((p) => !BLIND.test(p));
  if (rest.length === parts.length) return said;
  return rest.join("").trim() || own("camera.told", language);
}
