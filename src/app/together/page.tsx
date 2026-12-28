import type { Card, Language } from "@taal/cards";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TogetherPage } from "@/screens/together/TogetherPage";
import { ALL } from "@/screens/together/run";
import { LANGUAGES } from "@/buddy/shapes";
import { card } from "@/server/cards";
import { SWITCHES } from "@/switches";
import words from "../../../content/words/new/together.json";

export const metadata: Metadata = { title: words["together.go"].en, robots: { index: false, follow: false }, referrer: "no-referrer" };
/** The few movements of the three minutes, with their names in every language. Nothing else is needed to do them. */
export default function Page() {
  if (!SWITCHES.together || !SWITCHES.buddy) notFound();
  const cards = Object.fromEntries(ALL.flatMap((id): [string, Card][] => {
    const c = card(id); if (!c) return [];
    return [[id, { ...c, names: { ...c.names, ...Object.fromEntries(LANGUAGES.flatMap((l) => { const name = card(id, l as Language)?.names[l as Language]; return name ? [[l, name]] : []; })) } }]];
  }));
  return <TogetherPage cards={cards} />;
}
