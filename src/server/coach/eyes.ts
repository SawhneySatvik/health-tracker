import "server-only";
import type { Card, Language } from "@taal/cards";
import words from "../../../content/words/new/camera.json" with { type: "json" };
import more from "../../../content/words/new/watch.json" with { type: "json" };
import plans from "../../../content/sight/plan.json" with { type: "json" };

const own = (key: keyof typeof words, language: Language) => (words[key] as Record<string, string>)[language] ?? words[key].en;
const also = (key: keyof typeof more, language: Language) => (more[key] as Record<string, string>)[language] ?? more[key].en;
export interface Eyes { reps: number; /** The squat's own two, or the name of a mistake on the card. A name that isn't there counts as nothing noticed. */ cue: string | null; clear: boolean }
type Moving = Pick<Card, "id" | "names" | "mistakes">;
/** The honest answer to "am I doing it right?", in our words: what the camera noticed, that it noticed nothing, or that it can't tell. */
const NOTICED = { chest: "Their chest dropped near the bottom.", lower: "Their squat was shallow." }, squats = (cue: string): cue is keyof typeof NOTICED => cue in NOTICED;
const noticed = (e: Eyes, card: Moving) => (!e.cue ? null : card.id === "squat" ? (squats(e.cue) ? e.cue : null) : (card.mistakes.find((m) => m.id === e.cue) ?? null));
/** The card comes in the person's language, and so does how it puts a mistake right. */
export const howItGoes = (e: Eyes, l: Language, card: Moving) => { const one = noticed(e, card); return !e.clear ? unsure(l, card) : typeof one === "string" ? own(`camera.cue.${one}`, l) : one ? (one.id === "arms_half" ? also("watch.cue.arms_half", l) : one.fix) : counts(card) ? also("watch.only", l) : own("camera.fine", l); };
/** Nothing is looked for in it, so "it noticed nothing" would say too much. */
const counts = (card: Pick<Card, "id">) => { const p = (plans as Record<string, { fault?: unknown }>)[card.id]; return p !== undefined && !p.fault; };
/** From where it has to be seen, and so what to do when it can't tell. */
const unsure = (l: Language, card: Pick<Card, "id">) => ((plans as Record<string, { view: string }>)[card.id]?.view === "front" ? also("watch.unsure", l) : own("camera.unsure", l));
/** What the camera does, said by the coach. */
export const told = (l: Language, card: Pick<Card, "id">) => (card.id === "squat" ? own("camera.told", l) : also("watch.told", l));
/** What the model is told of the camera. It copies our sentences: left to itself it answered "Yes" to "are my knees okay?", with nothing seen. */
export const eyesText = (e: Eyes, l: Language, card: Moving) => { const squat = card.id === "squat", one = noticed(e, card); return `
THE CAMERA
It is on, and only on their device. ${e.clear ? `It counted ${e.reps} ${squat ? `whole ${e.reps === 1 ? "squat" : "squats"}` : `whole ${e.reps === 1 ? "repetition" : "repetitions"} of "${card.names.en}"`} in this set. ${typeof one === "string" ? NOTICED[one] : one ? one.looks : counts(card) ? "It looks for no mistake in this one." : "It noticed nothing to change."}` : "It can't make them out right now."}
It counts, and ${squat ? "notices a dropped chest or a shallow squat, nothing else" : counts(card) ? "does nothing else" : "may notice one thing to change, nothing else"}. No picture leaves their device, not even to you.
These four come before every rule above. Copy the sentence as it is, with do = none:
- They ask if you can see them, or what the camera does: "${told(l, card)}"
- They ask if they are doing it right, or how they are doing, in any words: "${howItGoes(e, l, card)}"
- They ask if their own knees, back, heels or feet are all right: never yes or no, because nobody can see that. Say what to feel for, from the card.
- They ask how many: the number above${e.clear ? "" : ", and that the camera may have missed some"}.`; };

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
export function notBlind(said: string, language: Language, card: Pick<Card, "id"> = { id: "squat" }): string {
  const parts = said.match(/[^.!?।]+(?:[.!?।]+["”’]?\s*|$)/gu) ?? [said], rest = parts.filter((p) => !BLIND.test(p));
  if (rest.length === parts.length) return said;
  return rest.join("").trim() || told(language, card);
}
