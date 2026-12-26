import "server-only";
import type { Language } from "@taal/cards";
import type { Caller, Talk } from "@taal/sarvam-router";
import { router } from "../router.ts";
import { modelCheck } from "../safety.ts";
import { choices, system, type Brief } from "./brief.ts";
import type { Until, Voices } from "./turn.ts";

/** One warm voice for each language, made by Sarvam for that language. The backup speaks all of them. */
export const VOICE: Record<Language, string> = {
  en: "sanchita_en_companion", hi: "sanchita_enhi_companion", bn: "roopa_bn_conversational", ta: "nila_ta_customer", te: "sravani_te_companion", mr: "ishita_mr_conversational",
  gu: "pooja_gu_conversational", kn: "chaitra_kn_conversation", ml: "anagha_ml_companion", pa: "anand_pa_conversation", od: "rashmita_or_companion",
};
export const BACKUP = "ishita";

const ABOUT: Record<string, string> = {
  show: "Go to a moment and show it", show_mistake: "Show one wrong way, then the right way", explain: "Say one moment another way, view unchanged", ask: "Ask a check they can feel",
  change: "Change to another movement", nudge: "Move the body a little", pace: "Slower or faster", hold: "Freeze the body", carry_on: "Go on with the set", stop_for_safety: "Chest pain, fainting, can't breathe, sharp pain, dizzy",
};
export const tools = (b: Brief) => Object.entries(choices(b.card)).map(([name, { required, properties }]) => ({ name, description: ABOUT[name], parameters: { type: "object", additionalProperties: false, required, properties } }));
/** With tools: the action and the words come in the same answer. */
export const WITH_TOOLS = `YOUR ANSWER
Call at most one tool, and always write the words to say in the same answer. The words are read aloud exactly as written: only what the person should hear, never the name of a tool.`;

export function talk(b: Brief, words: string, wrong?: { order: unknown; allowed: string[] }): Talk {
  const again = wrong ? `\n\nYou just asked for ${JSON.stringify(wrong.order).slice(0, 200)}, which is not possible. Possible: ${wrong.allowed.slice(0, 20).join(", ")}. Answer again.` : "";
  const earlier = b.said.slice(-8).map((s) => ({ role: s.who === "person" ? "user" as const : "assistant" as const, content: s.words }));
  // The first message of a talk has to be the person's.
  while (earlier[0]?.role === "assistant") earlier.shift();
  return { system: system(b, WITH_TOOLS) + again, messages: [...earlier, { role: "user", content: words }], tools: tools(b), maxTokens: 220 };
}

/** The real outside: Sarvam, through the one router. */
export function voices(caller: Caller, brief: Brief): Voices {
  const times = (u: Until) => ({ signal: u.signal, deadline: u.deadline, ...(u.firstBy && { firstBy: u.firstBy }) });
  return {
    async hear(sound, language, u) {
      // 16-bit, one channel, 16,000 a second: the length is known, so only that is set aside.
      const seconds = /wav/.test(sound.mime) ? Math.min(30, (sound.bytes.length - 44) / 32_000) : undefined;
      const heardAs = [brief.card.names.en, brief.card.names[brief.language]].filter((x): x is string => Boolean(x));
      const { value, trace } = await router().hear({ ...sound, seconds }, caller, { ...times(u), words: heardAs });
      return { words: value.text, language: value.language ?? language, credits: trace.credits };
    },
    danger: (words, u) => modelCheck(words, caller, times(u)),
    async *answer(words, u, wrong) {
      for await (const p of router().converse(talk(brief, words, wrong), caller, times(u))) {
        if (p.is === "text") yield { text: p.text };
        else if (p.is === "call") yield { order: { do: p.call.name, ...p.call.args } };
        else yield { credits: p.trace.credits };
      }
    },
    async *speak(words, language, u) {
      for await (const p of router().speakStream(words, { language, voice: VOICE[language], backup: BACKUP }, caller, times(u))) yield p.is === "sound" ? { mime: p.mime, bytes: p.bytes } : { credits: p.trace.credits };
    },
  };
}
