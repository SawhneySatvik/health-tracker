"use client";
import type { Person } from "@taal/body";
import type { Card, Language } from "@taal/cards";
import { rowOf } from "@taal/rules";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { Lesson } from "@/server/lesson";
import type { LiveStage } from "@/stage";
import { SWITCHES } from "@/switches";
import { Hands, Turner } from "../body";
import { ButtonLink, Header } from "../parts";
import { cardName } from "../shell/cardName";
import { openHref } from "../shell/preview";
import { show, useClear, useStage } from "../shell/useStage";
import { useLesson } from "../shell/useLesson";
import { useWords } from "../shell/words";
import css from "./library.module.css";

/** Whoever shows the movements when nobody has chosen yet. */
const WHO: Person = { shape: "woman", height_cm: 162, build: 0.45, muscle: 0.6, curves: 0.5, skin: "brown", hair: "bun-black", wear: "clay" };
/** The preview's list: the movements that are open, and one row for all that isn't. It knows nothing of plans or of the person. */
export function OpenMoves({ cards: some, moves }: { cards: Lesson; moves: readonly string[] }) {
  const { say, language } = useWords(), cards = useLesson(some), all = moves.map((id) => (cards[language as Language] ?? cards.en!)[id]).filter(Boolean);
  const [open, setOpen] = useState<string>(moves[0]), first = all.find((c) => c.id === open) ?? all[0];
  const { stage, body } = useStage({ person: WHO, first, place: placeOf(first) }), column = useRef<HTMLElement>(null), list = useRef<HTMLUListElement>(null);
  useClear(stage, column);
  useEffect(() => { const s = stage.current; if (body !== "ready" || !s) return; if (s.plays !== first.id) show(s, first); }, [stage, body, first]);
  return (
    <div className={css.page}>
      <Hands stage={stage} className={css.turn} title={say("try.turn")} scrolls={SWITCHES.body ? list : undefined} />
      <main id="words" ref={column} className={css.column}>
        <Header className={css.header} back="/" />
        <section className={css.all}>
          <h1 className={css.title}>{say("preview.list")}</h1>
          <ul ref={list} className={css.list}>
            {all.map((card) => <Row key={card.id} card={card} open={card.id === open} onOpen={() => setOpen(card.id)} stage={stage} />)}
            <li className={css.locked}><i aria-hidden="true" />{say("preview.rest")}</li>
          </ul>
        </section>
      </main>
    </div>
  );
}
const placeOf = (card: Card) => (card.group === "yoga" ? "lake" as const : "gym" as const);

function Row({ card, open, onOpen, stage }: { card: Card; open: boolean; onOpen: () => void; stage: RefObject<LiveStage | null> }) {
  const { say, language } = useWords(), id = `move-${card.id}`, long = rowOf(card.id)?.seconds?.[0], things = card.kit.filter((k) => k !== "mat").map((k) => say(`kit.${k}`)).join(", ");
  return (
    <li data-id={card.id} data-open={open || undefined}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onOpen}><i aria-hidden="true" /><span>{cardName(card, language)}</span><small>{long ? say("move.seconds", { n: long }) : say("preview.times", { n: 5 })}</small></button>
      <div id={id} className={css.more} inert={!open}>
        <div>
          <p>{card.goal}</p>
          <p className={css.soft}>{things ? say("move.needs", { things }) : say("move.needs.none")}</p>
          {open && <Turner stage={stage} card={card} />}
          <div className={css.do}><ButtonLink small href={openHref(card.id)}>{say("preview.go")}</ButtonLink></div>
        </div>
      </div>
    </li>
  );
}
