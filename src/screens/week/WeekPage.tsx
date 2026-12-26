"use client";
import { readDose, type PlanChange } from "@taal/rules";
import { addDays, dayOf, type PlanItem } from "@taal/store";
import { useEffect, useMemo, useRef, useState } from "react";
import { emptyDays } from "@/device/catchup";
import { useCouncil } from "@/device/council";
import { changePlan, cycleStart, swapsFor } from "@/device/person";
import { heldBy, openTaal, useCards, useFood, useMinute, usePlan, useTaal } from "@/device/taal";
import { Button, ButtonLink, LightSwitch, Mark } from "../parts";
import { FIRST_LOOK } from "../setup/PersonStep";
import { show, useClear, useStage } from "../shell/useStage";
import { Unopened } from "../shell/Unopened";
import { useWords } from "../shell/words";
import { placeFor } from "../move/workout";
import { Ideas } from "./Ideas";
import { WeekList } from "./WeekList";
import { cardName, noWords, withMinutes } from "./words";
import css from "./page.module.css";
import { dateName } from "../shell/languages";

/** The seven days we are in. Every line that is still to come can be swapped, made lighter, moved or taken out, as far as the rules allow. */
export function WeekPage() {
  const { say, language } = useWords(), taal = useTaal(), cards = useCards(), food = useFood(), now = useMinute();
  const held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]), ready = Boolean(taal.profile?.ready_at);
  usePlan(ready ? held : null, taal);
  useCouncil(ready ? held : null, taal, language);
  const today = held ? dayOf(held.now, held.zone) : "", start = held ? cycleStart(held) : "", missed = held && ready ? emptyDays(held.entries, dayOf(taal.profile!.ready_at!, held.zone), today) : [];
  const [day, setDay] = useState<string | null>(null), [asking, setAsking] = useState<{ id: string; what: "swap" | "shift" } | null>(null), [no, setNo] = useState<string | null>(null), [before, setBefore] = useState<PlanItem[] | null>(null);

  // the body does the first movement of the day that is open
  const move = readDose(taal.plan.find((i) => i.day === (day ?? today) && i.kind === "move")?.what ?? "")?.id, first = cards.find((c) => c.id === move) ?? cards.find((c) => c.id === "easy_seat") ?? cards[0];
  const { stage, body } = useStage({ person: taal.profile ? (taal.profile.look ?? FIRST_LOOK.woman) : null, first, place: placeFor(first) });
  const column = useRef<HTMLElement>(null), playing = useRef<string | null>(null), shown = first?.id;
  useClear(stage, column);
  useEffect(() => { const s = stage.current; if (body !== "ready" || !s || !first) return; if (playing.current && playing.current !== first.id) show(s, first); playing.current = first.id; }, [body, shown]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (plan: PlanItem[]) => (await openTaal()).savePlan(plan);
  const make = (c: PlanChange, on: string) => {
    const r = changePlan(held!, taal.plan, c, on);
    setAsking(null);
    if (!r.verdict.ok) { setNo(noWords(withMinutes(r.verdict.rule, held!.profile.setup.minutes ?? 20), say)); return; }
    setNo(null); setBefore(taal.plan); void save(r.plan);
  };
  const dayName = (d: string) => new Intl.DateTimeFormat(dateName(language), { weekday: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const edit = (i: { id?: string; kind: string; what: string; day: string }) => {
    const item = taal.plan.find((x) => x.id === i.id), id = readDose(i.what)?.id ?? i.what, on = i.kind as PlanChange["on"];
    if (!item || !held) return null;
    if (asking && asking.id === i.id && asking.what === "swap") { const all = swapsFor(held, taal.plan, item); return all.length ? all.map((c) => <Button small key={c.id} onClick={() => make({ on, do: "swap", what: id, to: c.id }, i.day)}>{cardName(c, language)}</Button>) : <p>{say("week.no_swap")}</p>; }
    if (asking?.id === i.id) return Array.from({ length: 7 }, (_, n) => addDays(start, n)).filter((d) => d >= today && d !== i.day).map((d) => <Button small key={d} onClick={() => make({ on, do: "shift", what: id, to: d }, i.day)}>{dayName(d)}</Button>);
    return (
      <>
        {i.kind === "move" && <Button small onClick={() => { setNo(null); setAsking({ id: item.id, what: "swap" }); }}>{say("week.swap")}</Button>}
        {i.kind === "move" && <Button small onClick={() => make({ on, do: "lighten", what: id }, i.day)}>{say("week.fewer")}</Button>}
        {i.kind !== "meal" && <Button small onClick={() => { setNo(null); setAsking({ id: item.id, what: "shift" }); }}>{say("week.shift")}</Button>}
        <Button small onClick={() => make({ on, do: "remove", what: id }, i.day)}>{say("week.out")}</Button>
      </>
    );
  };

  return (
    <div className={css.page}>
      <div className={css.turn} onPointerMove={(e) => { if (e.buttons || e.pointerType === "touch") stage.current?.turn(e.movementX * 0.011); }} aria-hidden="true" />
      <main id="words" ref={column} className={css.column}>
        <header className={css.header}><Mark href="/home" /><LightSwitch /></header>
        <section className={css.all}>
          {!ready && taal.ready ? <><h1>{say("move.setup")}</h1><p>{say("move.setup.text")}</p><div className={css.do}><ButtonLink main href="/setup">{say("home.setup")}</ButtonLink></div></> : !held || !taal.plan.length ? (held && !held.cards.length ? <><h1 role="status">{say("week.title")}</h1><p>{say("move.soon")}</p></> : <Unopened failed={taal.failed} />) : (
            <>
              <h1>{say("week.title")}</h1>
              <p className={css.said} role="status">{no ? <span className={css.no}>{no}</span> : before ? <>{say("week.changed")} <button type="button" onClick={() => { void save(before); setBefore(null); }}>{say("week.undo")}</button></> : say("week.text")}</p>
              <WeekList items={taal.plan} start={start} today={today} cards={cards} small={food.words} open={today} edit={edit} onOpen={(d) => { setDay(d); setAsking(null); setNo(null); }}
                foot={(d) => <><Ideas day={d} /><p className={css.add}><ButtonLink small href={`/move?day=${d}`}>{say("week.add")}</ButtonLink>{missed.includes(d) && <> <ButtonLink small href="/home?catchup">{say("catch.open")}</ButtonLink></>}</p></>} />
              <p className={css.more}><ButtonLink small href="/meals">{say("week.meals")}</ButtonLink></p>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
