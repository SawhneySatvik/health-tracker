"use client";
import type { Card } from "@taal/cards";
import { allowed, worksOn, writeDose, type Verdict } from "@taal/rules";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { changePlan, personOf } from "@/device/person";
import { arrived, heldBy, openTaal, useCards, useMinute, useTaal } from "@/device/taal";
import { Button, ButtonLink, LightSwitch, Mark } from "../parts";
import { FIRST_LOOK } from "../setup/PersonStep";
import { show, useClear, useStage } from "../shell/useStage";
import { Unopened } from "../shell/Unopened";
import { useWords, type Say, type WordKey } from "../shell/words";
import { cardName, noWords, wordsOf } from "../week/words";
import { findMoves, GROUPS, type Group } from "./find";
import css from "./library.module.css";
import { placeFor, usualDose } from "./workout";
import { dateName } from "../shell/languages";

const nothing = () => () => {};
/** Every movement there is: by part of the body, by name, or by what is in the room. The body shows the one that is open. */
export function LibraryPage() {
  const { say, language } = useWords(), taal = useTaal(), cards = useCards(), now = useMinute();
  const [words, setWords] = useState(""), [group, setGroup] = useState<Group>("all"), [open, setOpen] = useState<string | null>(null);
  const held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]), who = held?.profile.ready_at ? personOf(held) : null;
  const found = useMemo(() => findMoves(cards, group, words), [cards, group, words]), here = cards.find((c) => c.id === open), first = here ?? found[0] ?? cards[0];
  // Someone who came from a day of their week can put the movement in that day.
  const router = useRouter(), day = useSyncExternalStore(nothing, () => new URLSearchParams(location.search).get("day"), () => null), [no, setNo] = useState<string | null>(null);
  const into = day && who && taal.plan.some((i) => i.day === day) ? new Intl.DateTimeFormat(dateName(language), { weekday: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`)) : null;
  const add = (card: Card) => {
    const r = changePlan(held!, taal.plan, { on: card.group === "breath" ? "breath" : "move", do: "add", what: card.id }, day!);
    if (r.verdict.ok) void openTaal().then((s) => s.savePlan(r.plan)).then(() => router.push("/week")); else setNo(noWords(r.verdict.rule, say));
  };
  const { stage, body } = useStage({ person: taal.profile ? (taal.profile.look ?? FIRST_LOOK.woman) : null, first, place: placeFor(first) });
  const column = useRef<HTMLElement>(null), list = useRef<HTMLUListElement>(null), playing = useRef<string | null>(null);
  useClear(stage, column);
  const shown = first?.id;
  useEffect(() => { const s = stage.current; if (body !== "ready" || !s || !first) return; if (playing.current && playing.current !== first.id) show(s, first); playing.current = first.id; }, [body, shown]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = useCallback((id: string | null) => { setOpen(id); setNo(null); }, []);
  // an opened row, or one that grew because it says no, stays in view
  useEffect(() => { if (!open) return; const wait = setTimeout(() => list.current?.querySelector(`[data-id="${open}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 360); return () => clearTimeout(wait); }, [open, no]);
  const change = (next: { words?: string; group?: Group }) => { if (next.words !== undefined) setWords(next.words); if (next.group) setGroup(next.group); setOpen(null); list.current?.scrollTo({ top: 0 }); };

  return (
    <div className={css.page}>
      <div className={css.turn} onWheel={(e) => list.current?.scrollBy({ top: e.deltaY })} onPointerMove={(e) => { if (e.buttons || e.pointerType === "touch") stage.current?.turn(e.movementX * 0.011); }} title={say("try.turn")} aria-hidden="true" />
      <main id="words" ref={column} className={css.column}>
        <header className={css.header}><Mark href="/home" /><LightSwitch /></header>
        <section className={css.all}>
          <h1 className="unseen">{say("move.all")}</h1>
          <label className={css.find}><span className="unseen">{say("move.find")}</span><input type="search" value={words} placeholder={say("move.find")} onChange={(e) => change({ words: e.target.value })} enterKeyHint="search" autoComplete="off" spellCheck={false} />{!words && <small aria-hidden="true">{say("move.find.hint")}</small>}</label>
          <div className={css.groups} role="group" aria-label={say("move.group")}>{GROUPS.map((g) => <button key={g} type="button" aria-pressed={group === g} onClick={() => change({ group: g })}>{say(`move.group.${g}`)}</button>)}</div>
          {!cards.length ? <div className={css.none}>{arrived(cards) ? <p role="status">{say("move.soon")}</p> : <Unopened failed={taal.failed} small />}</div> : !found.length ? (
            <div className={css.none} role="status"><h2>{say("move.none")}</h2><p>{say("move.none.text")}</p><Button small onClick={() => change({ words: "", group: "all" })}>{say("move.none.go")}</Button></div>
          ) : (
            <ul ref={list} className={css.list} key={`${group} ${words}`}>{found.map((card) => {
              const dose = usualDose(card, held ?? { entries: [] }, who ?? undefined);
              return <Row key={card.id} card={card} open={open === card.id} verdict={who ? allowed(card, who) : { ok: true }} much={dose ? wordsOf({ kind: "move", what: writeDose(card.id, { ...dose, kg: undefined }) }, cards, say).much : ""} cards={cards} say={say} language={language} onOpen={pick} into={into} no={open === card.id ? no : null} onAdd={() => add(card)} />;
            })}</ul>
          )}
        </section>
      </main>
    </div>
  );
}

function Row({ card, open, verdict, much, cards, say, language, onOpen, into, no, onAdd }: { card: Card; open: boolean; verdict: Verdict; much: string; cards: readonly Card[]; say: Say; language: string; onOpen: (id: string | null) => void; into: string | null; no: string | null; onAdd: () => void }) {
  const name = cardName(card, language), instead = verdict.ok ? undefined : cards.find((c) => c.id === verdict.use), id = `move-${card.id}`;
  const parts = [...new Set(worksOn(card).slice(0, 4).map((m) => say(`muscle.${m}` as WordKey)))].join(", "), things = card.kit.map((k) => say(`kit.${k}`)).join(", ");
  return (
    <li data-id={card.id} data-open={open || undefined}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => onOpen(open ? null : card.id)}><i aria-hidden="true" /><span>{name}</span><small>{verdict.ok ? much : say("move.not_now")}</small></button>
      <div id={id} className={css.more} inert={!open}>
        <div>
          <p>{card.goal}</p>
          <p className={css.soft}>{parts && `${say("move.works", { parts })} `}{things ? say("move.needs", { things }) : say("move.needs.none")}</p>
          {(!verdict.ok || no) && <p className={css.no} role="status">{no ?? noWords(verdict.ok ? "" : verdict.rule, say)}</p>}
          <div className={css.do}>{verdict.ok ? <>{into && <Button small onClick={onAdd}>{say("week.add.to", { day: into })}</Button>}<ButtonLink small href={`/move/now?do=${card.id}`}>{say("move.do")}</ButtonLink></> : instead && <Button small onClick={() => onOpen(instead.id)}>{say("move.instead", { name: cardName(instead, language) })}</Button>}</div>
        </div>
      </div>
    </li>
  );
}
