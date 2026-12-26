"use client";
import { useCards, useTaal } from "@/device/taal";
import { useWords } from "../shell/words";
import css from "./week.module.css";
import { ideaWords, outcomeWords } from "./words";

/** What the four specialists said about one day, what became of it, and which rule decided. Nothing at all on a day when nobody had an idea. */
export function Ideas({ day }: { day: string }) {
  const { say, language } = useWords(), taal = useTaal(), cards = useCards(), mine = taal.store?.council().ideas.filter((i) => i.day === day) ?? [], minutes = taal.profile?.setup.minutes ?? 20;
  const said = mine.map((i) => ({ i, words: ideaWords(i, cards, say, language) })).filter((x) => x.words);
  if (!said.length) return null;
  return (
    <section className={css.ideas} aria-label={say("ideas.title")}>
      <ul>{said.map(({ i, words }) => <li key={i.id} data-outcome={i.outcome}><b>{say(`home.${i.from}`)}</b><p>{words} <span>{outcomeWords(i, minutes, say)}</span></p></li>)}</ul>
    </section>
  );
}
