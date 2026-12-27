"use client";
import { useCallback, useSyncExternalStore } from "react";
import en from "../../../content/words/en.json";
import { LANGUAGE_KEY as KEY } from "./head";
import { LANGUAGES, webName, type LanguageId, type Taught } from "./languages";

export type WordKey = keyof typeof en;
type Words = Record<WordKey, string>;
export type Say = (key: WordKey, blanks?: Record<string, string | number>) => string;

/** A line that isn't in a language yet is shown in English. */
const load: Record<Exclude<Taught, "en">, () => Promise<{ default: Partial<Words> }>> = {
  hi: () => import("../../../content/words/hi.json"),
  te: () => import("../../../content/words/te.json"),
  bn: () => import("../../../content/words/bn.json"),
  mr: () => import("../../../content/words/mr.json"),
  ta: () => import("../../../content/words/ta.json"),
  gu: () => import("../../../content/words/gu.json"),
  kn: () => import("../../../content/words/kn.json"),
  od: () => import("../../../content/words/od.json"),
  ml: () => import("../../../content/words/ml.json"),
};
const wordsOf = (l: LanguageId) => (load as Partial<Record<LanguageId, () => Promise<{ default: Partial<Words> }>>>)[l];

interface Now { language: LanguageId; words: Words }
const first: Now = { language: "en", words: en };
let now = first, asked = false;
const listeners = new Set<() => void>();

async function change(language: LanguageId) {
  const words = language === "en" ? en : (await wordsOf(language)?.())?.default;
  if (words) now = { language, words: { ...en, ...words } };
  document.documentElement.lang = webName(now.language);
  listeners.forEach((tell) => tell());
}
const show = () => { delete document.documentElement.dataset.words; };

/** Kept on this device. Languages without words yet are refused. */
export async function chooseLanguage(language: LanguageId): Promise<boolean> {
  if (!LANGUAGES.find((l) => l.id === language)?.ready) return false;
  try { localStorage.setItem(KEY, language); } catch { /* private window */ }
  await change(language);
  return now.language === language;
}

function subscribe(tell: () => void) {
  listeners.add(tell);
  if (!asked) {
    asked = true;
    let kept: string | null = null;
    try { kept = localStorage.getItem(KEY); } catch { /* English */ }
    if (kept && kept !== "en" && kept in load) change(kept as LanguageId).catch(() => {}).then(() => requestAnimationFrame(show)); else show();
  }
  return () => { listeners.delete(tell); };
}

/** "{done} of 7" with its blanks filled in. */
export const fill = (text: string, blanks: Record<string, string | number> = {}) => text.replace(/\{(\w+)\}/g, (whole, name: string) => String(blanks[name] ?? whole));

export function useWords(): { say: Say; language: LanguageId } {
  const { words, language } = useSyncExternalStore(subscribe, () => now, () => first);
  const say = useCallback<Say>((key, blanks) => fill(words[key], blanks), [words]);
  return { say, language };
}
