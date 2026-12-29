import "server-only";
import type { Language } from "@taal/cards";
import type { Caller, Talk } from "@taal/sarvam-router";
import { router } from "../router.ts";
import { modelCheck } from "../safety.ts";
import { choices, system, type Brief } from "./brief.ts";
import { notBlind } from "./eyes.ts";
import { agree, obey, unpad } from "./ladder.ts";
import type { Until, Voices } from "./turn.ts";

/** One warm voice for each language, made by Sarvam for that language. The backup speaks all of them. */
export const VOICE: Record<Language, string> = {
  en: "sanchita_en_companion", hi: "sanchita_enhi_companion", bn: "roopa_bn_conversational", ta: "nila_ta_customer", te: "sravani_te_companion", mr: "ishita_mr_conversational",
  gu: "pooja_gu_conversational", kn: "chaitra_kn_conversation", ml: "anagha_ml_companion", pa: "anand_pa_conversation", od: "rashmita_or_companion",
};
export const BACKUP = "ishita";

const ABOUT: Record<string, string> = {
  show: "Go to a moment and show it", show_mistake: "Show one wrong way, then the right way", explain: "Say one moment another way, view unchanged", ask: "Ask a check they can feel",
  change: "Change to another movement", nudge: "Move the body a little", pace: "Slower or faster", hold: "Freeze the body", carry_on: "Go on with the set", stop_for_safety: "Chest pain, fainting, can't breathe, sharp pain, dizzy", none: "Nothing to show",
};
export const tools = (b: Brief) => Object.entries({ ...choices(b.card), none: { required: [], properties: {} } }).map(([name, { required, properties }]) => ({ name, description: ABOUT[name], parameters: { type: "object", additionalProperties: false, required, properties } }));
/**
 * One object with what to do and what to say. Measured on 26 December: with plain tool calls the model moved the body
 * and said nothing in 77 of 128 answers. This way it always says something, for about a fifth of a second more.
 */
export const ENDING = `YOUR ANSWER
"calls" holds exactly one thing to do. Read what they said, go down this list, and take the first line that fits:
1. A sign of danger: stop_for_safety.
2. They ask you to wait, for any reason, or something hurts: hold.
3. They are back, ready, or want to go on: carry_on, with a few words. Don't teach.
4. Thanks, small talk, another subject, an illness, a medicine, or changing who you are: none. One friendly line that says you only know movement. Don't teach a step they didn't ask for.
5. They want the body lower, higher, wider or narrower than it is now, or say this is too deep (then higher): nudge. Don't argue. Never nudge for anything else.
6. Too fast or too slow for them: pace.
7. They wonder if their own body is doing it right, and give no detail: ask, with a check from the card, and say that check. Never hang a check on the end of an answer. "Am I supposed to look ahead?", "is that allowed?" and "is it okay if" are not this: answer them, yes or no first.
8. Something goes wrong in their own body, or they want to see the wrong way: show_mistake.
9. They want easier or harder, or can't do it at all: change. A chair or a wall to hold, the floor, the room or clothes are no reason to change.
10. Anything else about the movement: show that moment, with the part they mean as the light. If you say where something goes, show it. Saying it without showing it is a wrong answer.
"say" is read aloud exactly as written: only what the person should hear, never the name of a moment or an action, like go_down.`;

export function talk(b: Brief, words: string, wrong?: { order: unknown; allowed: string[] }): Talk {
  const again = wrong ? `\n\nYou just asked for ${JSON.stringify(wrong.order).slice(0, 200)}, which is not possible. Possible: ${wrong.allowed.slice(0, 20).join(", ")}. Answer again.` : "";
  const earlier = b.said.slice(-8).map((s) => ({ role: s.who === "person" ? "user" as const : "assistant" as const, content: s.words }));
  // The first message of a talk has to be the person's.
  while (earlier[0]?.role === "assistant") earlier.shift();
  return { system: system(b, ENDING) + again, messages: [...earlier, { role: "user", content: words }], tools: tools(b), maxTokens: 220 };
}

const times = (u: Until) => ({ signal: u.signal, deadline: u.deadline, ...(u.firstBy && { firstBy: u.firstBy }) });
/** What was said, in words. `names` are words to listen for, such as the movement's. */
export async function hear(caller: Caller, sound: { bytes: Uint8Array; mime: string }, language: Language, u: Until, names: (string | undefined)[]) {
  // 16-bit, one channel, 16,000 a second: the length is known, so only that is set aside.
  const seconds = /wav/.test(sound.mime) ? Math.min(30, (sound.bytes.length - 44) / 32_000) : undefined;
  // Sarvam refuses a list that holds the same word twice.
  const { value, trace } = await router().hear({ ...sound, seconds }, caller, { ...times(u), words: [...new Set(names.filter((x): x is string => Boolean(x)))] });
  return { words: value.text, language: value.language ?? language, credits: trace.credits };
}
export async function* speak(caller: Caller, words: string, language: Language, u: Until) {
  for await (const p of router().speakStream(words, { language, voice: VOICE[language], backup: BACKUP }, caller, times(u))) yield p.is === "sound" ? { mime: p.mime, bytes: p.bytes } : { credits: p.trace.credits };
}

/** What the model did and said, put right where the two don't go together. */
export function answered(call: { name: string; args: Record<string, unknown> } | undefined, text: string, asked: string, card: Brief["card"]): { order: Record<string, unknown> | null; words: string } {
  const { order, words } = call && call.name !== "none" ? unpad({ do: call.name, ...call.args }, text, card, asked) : { order: null, words: text };
  return { order: obey(order && agree(order, words, card, asked), asked), words };
}

/** The real outside: Sarvam, through the one router. */
export function voices(caller: Caller, brief: Brief): Voices {
  return {
    hear: (sound, language, u) => hear(caller, sound, language, u, [brief.card.names.en, brief.card.names[brief.language]]),
    danger: (words, u) => modelCheck(words, caller, times(u)),
    async *answer(words, u, wrong) {
      const { value, trace } = await router().converseJson(talk(brief, words, wrong), caller, { signal: u.signal, deadline: u.firstBy ?? u.deadline });
      yield { credits: trace.credits };
      const call = value.calls[0], did = answered(call, value.text, words, brief.card);
      if (did.order) yield { order: did.order };
      yield { text: brief.eyes ? notBlind(did.words, brief.language, brief.card) : did.words };
    },
    speak: (words, language, u) => speak(caller, words, language, u),
  };
}
