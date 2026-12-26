import type { Limit, Route, Step, Task } from "./types.ts";

/** Documented pay-as-you-go limits, in requests a minute. Checked 26 December 2026. */
export const LIMITS: Record<Limit, number> = {
  stt: 150, tts: 150, dictate: 150, cloning: 60, translate: 60, chat_sarvam: 60, chat_open: 50, decide: 120,
  doc_parse: 200, dubbing: 5,
  // Not documented. Kept low on purpose.
  voice_agents: 5, managed_agents: 10,
};

const step = (product: Step["product"], model: string, limit: Limit, timeoutMs: number, usualMs = 400, firstMs?: number): Step => ({ product, model, limit, timeoutMs, usualMs, firstMs });

// The waits are a first guess, from what Sarvam publishes.
const talk = step("Sarvam 105B", "sarvam-105b-conversations", "chat_sarvam", 12_000, 250, 1_800);
const think = step("Sarvam 105B", "sarvam-105b", "chat_sarvam", 30_000, 1_500);
// Another product with its own limit, so it still answers when the first one is down or full. It calls tools, and doesn't think first.
const gemma = step("Token Factory", "gemma4", "chat_open", 20_000, 400, 2_500);
const glm = step("Token Factory", "glm5.3-flash", "chat_open", 30_000, 1_500);
const prism = step("Sarvam Prism", "sarvam-prism", "decide", 6_000, 200);
const clef = step("Token Factory", "clef", "decide", 6_000, 300);

const once = { attempts: 1, repeatable: false, cacheSeconds: 0 };
const DAY = 86_400;

/**
 * The only place in the project where a model has a name. Callers ask for a task.
 * A fallback has to be able to do the same job: JSON for JSON, images for images, the same languages for speech.
 */
export const ROUTES: Record<Task, Route> = {
  hear:            { steps: [step("Saaras", "saaras:v4", "stt", 20_000)], attempts: 3, repeatable: true, cacheSeconds: 0, maxCredits: 1 },
  // One try on each model: with someone waiting, the other model is a better use of the time than the same one again.
  converse:        { steps: [talk, gemma], attempts: 1, repeatable: true, cacheSeconds: 0, maxCredits: 1 },
  converse_json:   { steps: [talk, gemma], attempts: 1, repeatable: true, cacheSeconds: 0, maxCredits: 1 },
  speak_stream:    { steps: [step("Bulbul", "bulbul:v4-flash", "tts", 60_000, 250, 1_500), step("Bulbul", "bulbul:v3", "tts", 60_000, 400, 2_000)], attempts: 2, repeatable: true, cacheSeconds: 0, maxCredits: 4 },
  catch_up:        { steps: [step("Dictate", "dictate-v1-2026-11-05", "dictate", 30_000)], attempts: 2, repeatable: true, cacheSeconds: 0, maxCredits: 1 },
  structure_log:   { steps: [think, glm], attempts: 2, repeatable: true, cacheSeconds: 3600, maxCredits: 1 },
  coach_reply:     { steps: [talk, gemma], attempts: 2, repeatable: true, cacheSeconds: 0, maxCredits: 1 },
  coach_propose:   { steps: [think, glm], attempts: 2, repeatable: true, cacheSeconds: 0, maxCredits: 2 },
  check_safety:    { steps: [prism, clef], attempts: 2, repeatable: true, cacheSeconds: 3600, maxCredits: 0.5 },
  said_or_guessed: { steps: [prism, clef], attempts: 2, repeatable: true, cacheSeconds: 3600, maxCredits: 0.5 },
  read_plate:      { steps: [gemma, glm], attempts: 2, repeatable: true, cacheSeconds: 0, maxCredits: 2 },
  embed:           { steps: [step("Token Factory", "embeddinggemma-2", "decide", 10_000)], attempts: 3, repeatable: true, cacheSeconds: 30 * DAY, maxCredits: 1 },
  speak:           { steps: [step("Bulbul", "bulbul:v4-flash", "tts", 15_000), step("Bulbul", "bulbul:v3", "tts", 15_000)], attempts: 2, repeatable: true, cacheSeconds: 7 * DAY, maxCredits: 4 },
  translate:       { steps: [step("Mayura / Sarvam Translate", "sarvam-translate:v1", "translate", 12_000), step("Mayura / Sarvam Translate", "mayura:v1", "translate", 12_000)], attempts: 2, repeatable: true, cacheSeconds: 30 * DAY, maxCredits: 4 },
  transliterate:   { steps: [step("Mayura / Sarvam Translate", "transliterate", "translate", 10_000)], attempts: 2, repeatable: true, cacheSeconds: 30 * DAY, maxCredits: 4 },
  detect_language: { steps: [step("Mayura / Sarvam Translate", "text-lid", "translate", 6_000)], attempts: 2, repeatable: true, cacheSeconds: DAY, maxCredits: 1 },
  read_document:   { steps: [step("Document AI", "sarvam-vision-v1", "doc_parse", 30_000)], ...once, maxCredits: 10 },
  make_voice:      { steps: [step("Content Studio", "instant-voice-cloning", "cloning", 40_000)], ...once, maxCredits: 1 },
  // Never kept here: once a voice is deleted, nothing may be left that sounds like it.
  speak_as:        { steps: [step("Content Studio", "instant-voice-cloning", "cloning", 40_000)], attempts: 2, repeatable: true, cacheSeconds: 0, maxCredits: 4 },
  delete_voice:    { steps: [step("Content Studio", "instant-voice-cloning", "cloning", 15_000)], attempts: 2, repeatable: true, cacheSeconds: 0, maxCredits: 0 },
  dub_clip:        { steps: [step("Content Studio", "dubbing", "dubbing", 40_000)], ...once, maxCredits: 160 },
  call_checkin:    { steps: [step("Voice Agents", "outbound-call", "voice_agents", 20_000)], ...once, maxCredits: 25 },
  // Only the address of the talk. The talk itself goes straight from the browser to Sarvam.
  evening_talk:    { steps: [step("Voice Agents", "web-call", "voice_agents", 8_000)], ...once, maxCredits: 7 },
  weekly_review:   { steps: [step("Managed Agents", "weekly-review", "managed_agents", 120_000)], ...once, maxCredits: 10 },
  cowork:          { steps: [step("Cowork", "none", "managed_agents", 1_000)], ...once, maxCredits: 0 },
};
