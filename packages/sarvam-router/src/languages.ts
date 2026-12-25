import { RouterError } from "./errors.ts";

export const LANGUAGES = {
  hi: "Hindi", bn: "Bengali", ta: "Tamil", te: "Telugu", mr: "Marathi", gu: "Gujarati",
  kn: "Kannada", ml: "Malayalam", pa: "Punjabi", od: "Odia", en: "English",
} as const;
export type Language = keyof typeof LANGUAGES;

const names = new Map<string, Language>(Object.entries(LANGUAGES).map(([code, name]) => [name.toLowerCase(), code as Language]));
names.set("oriya", "od").set("or", "od").set("bangla", "bn");

/** Takes "Hindi", "hi", "hi-IN", "or-IN" or "od-IN" and gives our own short code. */
export function toLanguage(input: string): Language {
  const s = input.trim().toLowerCase().replace("_", "-").replace(/-in$/, "");
  const found = names.get(s) ?? (s in LANGUAGES ? (s as Language) : undefined);
  if (!found) throw new RouterError("bad_request", "That language is not supported.");
  return found;
}

/** Dictate and realtime speech write Odia as or-IN. Everything else we call writes od-IN. */
export const toSarvam = (lang: Language, endpoint: "dictate" | "realtime" | "other" = "other") =>
  lang === "od" && endpoint !== "other" ? "or-IN" : `${lang}-IN`;
