import "server-only";
import { SIGNS } from "@taal/rules";
import type { Caller } from "@taal/sarvam-router";
import { hear, speak } from "../coach/voices.ts";
import { router } from "../router.ts";
import { modelCheck } from "../safety.ts";
import type { Asking } from "@/setup-turn.ts";
import { beside, type Form } from "./brain.ts";
import type { SetupVoices } from "./turn.ts";

/** The real outside for setup by voice: Sarvam, through the one router. */
export const setupVoices = (caller: Caller, asking: Asking): SetupVoices => ({
  hear: (sound, language, u) => hear(caller, sound, language, u, []),
  // A short answer makes no sense to the check without its question: "type 1" read as low sugar, "bas itna hi" as giving up.
  // A longer one is also checked as talk at home is, because that wording catches more. Either of them stops.
  async danger(words, u) {
    const o = { signal: u.signal, deadline: u.deadline }, long = words.trim().split(/\s+/).length > 3;
    const all = await Promise.all([modelCheck(beside(asking, words), caller, o, "setup", !long), ...(long ? [modelCheck(words, caller, o, "home")] : [])]); // The added questions are asked once.
    return { sign: SIGNS.find((x) => all.some((a) => a.sign === x)) ?? null, credits: all.reduce((n, a) => n + a.credits, 0) };
  },
  speak: (words, language, u) => speak(caller, words, language, u),
  async answer(t, u) {
    const { value, trace } = await router().understand<Form>(t, caller, { signal: u.signal, deadline: u.deadline });
    if (typeof value?.meant !== "string" || !Array.isArray(value.facts)) throw new Error("The form came back wrong.");
    return { form: value, credits: trace.credits };
  },
});
