import "server-only";
import type { Caller } from "@taal/sarvam-router";
import type { HomeAsk } from "@/home-turn.ts";
import { router } from "../router.ts";
import { modelCheck } from "../safety.ts";
import { hear, speak } from "../coach/voices.ts";
import { readLog, sarvam } from "../log/read.ts";
import type { Form } from "./brain.ts";
import type { HomeVoices } from "./turn.ts";

/** Medicines go along as words to listen for, so that they are heard right. Not from Mind: there only the words and the name leave. */
export const listenFor = (ask: Pick<HomeAsk, "realm" | "medicines">): string[] => (ask.realm === "mind" ? [] : ask.medicines.filter((m) => m.active).map((m) => m.name.split(/\s/)[0]));
/** The real outside for talk at home: Sarvam, through the one router. */
export const homeVoices = (caller: Caller, ask: HomeAsk): HomeVoices => ({
  hear: (sound, language, u) => hear(caller, sound, language, u, listenFor(ask)),
  danger: (words, u) => modelCheck(words, caller, { signal: u.signal, deadline: u.deadline }, ask.realm === "mind" ? "mind" : "home"),
  speak: (words, language, u) => speak(caller, words, language, u),
  async answer(t, u) {
    const { value, trace } = await router().understand<Form>(t, caller, { signal: u.signal, deadline: u.deadline });
    if (typeof value?.want !== "string" || typeof value.say !== "string") throw new Error("The form came back wrong.");
    return { form: value, credits: trace.credits };
  },
  read: (words, danger, language) => readLog({ words, language, now: new Date(ask.now), zone: ask.zone, medicines: ask.medicines, usual: ask.usual, ...(ask.meals && { meals: ask.meals }) }, caller, { ...sarvam(caller), danger }),
});
