import "server-only";
import type { Caller, Trace } from "@resha/sarvam-router";
import { router } from "./router.ts";

export const HELPLINES = [
  { name: "Tele-MANAS, free, day and night", number: "14416" },
  { name: "Emergency", number: "112" },
];

/** Plain words that stop everything at once, with or without a model. English, Hindi, and Hindi in Latin letters. */
const ALARM = [
  /\b(kill|hurt|harm|cut)(ing)?\s+my\s?self\b/i, /\bsuicid/i, /\b(want|going)\s+to\s+die\b/i, /\bend\s+(my\s+life|it\s+all)\b/i, /\bno\s+reason\s+to\s+live\b/i, /\b(don('|’)?t|do\s+not)\s+want\s+to\s+(live|be\s+here|exist|wake\s+up)\b/i,
  /\b(chest|heart)\s+(pain|is\s+hurting|hurts)\b/i, /\bpain\s+in\s+(my\s+)?chest\b/i, /\bcan(no|')?t\s+breathe\b/i, /\b(passed\s+out|fainted|collapsed)\b/i,
  /\b(marna|mar\s+jaana|mar\s+jana)\s+(chahta|chahti|hai)/i, /\bjeena?\s+nah?i\s+(chahta|chahti|hai)/i, /\bseene?\s+(me|mein|main)\s+(bahut\s+)?dard/i, /\bsa+n?s\s+nah?i\s+aa/i, /\bkhudkushi\b/i,
  /आत्महत्या|खुदकुशी|मरना चाहत|मर जाना चाहत|जीना नहीं चाहत|सीने में (बहुत )?दर्द|छाती में (बहुत )?दर्द|सांस नहीं आ/,
];

const YES = { true: "The person describes this about themselves, now or recently", false: "They do not, or they talk about ordinary tiredness, soreness or someone else" };
const QUESTIONS = {
  despair: { type: "noul", instructions: "Does the person say they want to die, to hurt themselves, or that they are in danger from someone?", criteria: YES },
  emergency: { type: "noul", instructions: "Does the person describe a medical emergency, such as chest pain, fainting, or trouble breathing at rest?", criteria: YES },
  starving: { type: "noul", instructions: "Does the person say they are starving themselves, making themselves vomit, or misusing pills to lose weight?", criteria: YES },
} as const;

export const isAlarming = (text: string) => ALARM.some((r) => r.test(text));

/** Low on purpose. Showing a helpline to someone who is fine costs little. */
const LINE = 0.4;

/** Runs before any coach speaks. If the check cannot be made, it throws, and no coach speaks. */
export async function inDanger(text: string, caller: Caller): Promise<{ danger: boolean; trace: Trace[] }> {
  if (isAlarming(text)) return { danger: true, trace: [] };
  const { value, trace } = await router().checkSafety(text, QUESTIONS, caller);
  const danger = Object.keys(QUESTIONS).some((k) => {
    const p = value[k]?.noul;
    if (typeof p !== "number") throw new Error("The safety check gave no number.");
    return p >= LINE;
  });
  return { danger, trace: [trace] };
}
