"use client";
import type { Card, Language } from "@taal/cards";
import { useEffect, useState } from "react";
import type { Lesson } from "@/server/lesson";
import { useWords } from "./words";

const kept = new Map<string, Promise<Record<string, Card> | null>>();
const fetched = (l: string) => { const now = kept.get(l) ?? fetch(`/api/lesson/${l}`).then((r) => (r.ok ? r.json() as Promise<Record<string, Card>> : null)).catch(() => { kept.delete(l); return null; }); kept.set(l, now); return now; };
/** The same movements with the language on screen added. English and Hindi came with the page. */
export async function inLanguage(cards: Lesson, language: string): Promise<Lesson> {
  if (cards[language as Language]) return cards;
  const own = await fetched(language);
  return own ? { ...cards, [language]: own } : cards;
}
export function useLesson(cards: Lesson): Lesson {
  const { language } = useWords(), [all, set] = useState(cards);
  useEffect(() => { let on = true; void inLanguage(cards, language).then((x) => { if (on) set(x); }); return () => { on = false; }; }, [cards, language]);
  return all;
}
