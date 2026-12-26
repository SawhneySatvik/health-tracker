/** Rupees, from docs.sarvam.ai/api/getting-started/pricing on 26 December 2026. One credit is taken as one rupee until measured. */
const PER_MILLION: Record<string, { in: number; out: number; cached?: number }> = {
  "sarvam-105b": { in: 10, out: 25, cached: 0.25 }, "sarvam-105b-conversations": { in: 10, out: 25, cached: 0.25 }, "sarvam-prism": { in: 4, out: 0 },
  "gemma4": { in: 35, out: 90, cached: 10 }, "glm5.3-flash": { in: 13.5, out: 45, cached: 2.5 }, "clef": { in: 20, out: 0 }, "embeddinggemma-2": { in: 2, out: 0 },
};
const PER_THOUSAND_CHARS: Record<string, number> = {
  "bulbul:v4-flash": 2, "bulbul:v3": 3, "instant-voice-cloning": 2, "mayura:v1": 2, "sarvam-translate:v1": 2, "transliterate": 2, "text-lid": 0.35,
};
const PER_MINUTE: Record<string, number> = { "saaras:v4": 0.49, "dictate-v1-2026-11-05": 0.5, "outbound-call": 3.9, "web-call": 3.5, "dubbing": 40 };

/** `cached` is the part of the input that Sarvam already held, at a lower price. */
export const tokenCost = (model: string, input: number, output = 0, cached = 0) => {
  const p = PER_MILLION[model];
  if (!p) throw new Error(`No price for ${model}`);
  return ((input - cached) * p.in + cached * (p.cached ?? p.in) + output * p.out) / 1e6;
};
export const charCost = (model: string, chars: number) => (chars * PER_THOUSAND_CHARS[model]!) / 1000;
export const minuteCost = (model: string, seconds: number) => (seconds * PER_MINUTE[model]!) / 60;
/** Talks with an agent are paid by the minute that was begun: 61 seconds are two. */
export const begunMinutesCost = (model: string, seconds: number) => minuteCost(model, Math.ceil(seconds / 60) * 60);
export const PAGE_COST = 0.5;
/** Rough and on the high side: Indian scripts take more tokens for each character than English. */
export const guessTokens = (text: string) => Math.ceil(text.length / 2);
/** Speech runs at about 14 characters a second. Guessed low, so that enough time is set aside. */
export const guessSeconds = (text: string, pace = 1) => text.length / 11 / pace;
