"use client";
import { readDose, type PlanChange } from "@taal/rules";
import { addDays, dayOf, type PlanItem } from "@taal/store";
import { useEffect, useMemo, useRef, useState } from "react";
import { emptyDays } from "@/device/catchup";
import { useCouncil } from "@/device/council";
import { changePlan, cycleStart, overToday, swapsFor } from "@/device/person";
import { heldBy, openTaal, useCards, useFood, useMinute, usePlan, useTaal } from "@/device/taal";
import { Hands } from "../body";
import { Button, ButtonLink, Header } from "../parts";
import { FIRST_LOOK } from "../setup/PersonStep";
import { show, useClear, useStage } from "../shell/useStage";
import { Unopened } from "../shell/Unopened";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import { placeFor } from "../move/workout";
import { EASY, easyFirst } from "./again";
import { LINES, rowsOf } from "./changes";
import { Changed, planWay, useChange } from "./Changed";
import { Ideas } from "./Ideas";
import { dayPairs, linePairs, setupPairs } from "./pairs";
import { AgainWords, PlanAgain, type Old } from "./PlanAgain";
import { WeekList } from "./WeekList";
import { cardName, noWords, withMinutes } from "./words";
import { SWITCHES } from "@/switches";
import welcome from "../../../content/words/new/welcome.json";
import css from "./page.module.css";
import { dateName } from "../shell/languages";

/** The week as it was when they went to pick a move for it. The page with the moves saves, and comes back here. */
let left: PlanItem[] | null = null;

/** The seven days we are in. Every line that is still to come can be swapped, made lighter, moved or taken out, as far as the rules allow. */
export function WeekPage() {
  const { say, language } = useWords(), taal = useTaal(), cards = useCards(), food = useFood(), now = useMinute();
  const held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]), ready = Boolean(taal.profile?.ready_at);
  usePlan(ready ? held : null, taal);
  useCouncil(ready ? held : null, taal, language);
  const today = held ? dayOf(held.now, held.zone) : "", start = held ? cycleStart(held) : "", missed = held && ready ? emptyDays(held.entries, dayOf(taal.profile!.ready_at!, held.zone), today) : [];
  const [day, setDay] = useState<string | null>(null), [asking, setAsking] = useState<{ id: string; what: "swap" | "shift" } | null>(null), [no, setNo] = useState<string | null>(null), [before, setBefore] = useState<PlanItem[] | null>(null), [again, setAgain] = useState(false), [wasSetup, setWasSetup] = useState<Old["setup"] | null>(null);

  const back = held !== null && ready && !overToday(taal.profile, now) && easyFirst(held, taal.plan), { say: hello } = useMore(welcome);

  // the body does the first movement of the day that is open
  const move = readDose(taal.plan.find((i) => i.day === (day ?? today) && i.kind === "move")?.what ?? "")?.id, first = cards.find((c) => c.id === move) ?? cards.find((c) => c.id === "easy_seat") ?? cards[0];
  const over = overToday(taal.profile, now);
  const { stage, body } = useStage({ person: taal.profile ? (taal.profile.look ?? FIRST_LOOK.woman) : null, first, place: placeFor(first), still: over });
  const column = useRef<HTMLElement>(null), shown = first?.id;
  useClear(stage, column);
  useEffect(() => { const s = stage.current; if (body !== "ready" || !s || !first) return; if (s.plays !== first.id) show(s, first, over); }, [body, shown]); // eslint-disable-line react-hooks/exhaustive-deps

  const { told, tell, run, hush, undo } = useChange(), dayName = (d: string) => new Intl.DateTimeFormat(dateName(language), { weekday: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`)), how = { cards, say, dayName, small: food.words };
  /** Read, changed and saved in one go, and then old and new beside each other. */
  const change = (c: PlanChange, on: string) => {
    setAsking(null);
    void run(async () => {
      const s = await openTaal(), was = s.week(), r = changePlan(held!, was, c, on);
      if (!r.verdict.ok) return { is: "no", words: noWords(withMinutes(r.verdict.rule, held!.profile.setup.minutes ?? 20), say) };
      await s.savePlan(r.plan);
      const now = s.week(), rows = rowsOf(LINES, was, now);
      return rows.length ? { is: "changed", pairs: linePairs(rows, how), way: planWay(s, was, now) } : null;
    });
  };
  const replanned = (old: Old) => void run(async () => { const s = await openTaal(), now = s.week(), setup = s.profile().setup; return { is: "changed", pairs: [...setupPairs(old.setup, setup, say), ...dayPairs(old.plan, now, how)], way: planWay(s, old.plan, now, old.setup) }; });
  // one more move, picked on the page with all of them
  useEffect(() => {
    const was = left; if (!SWITCHES.flows || !held || !was) return; left = null;
    const rows = rowsOf(LINES, was, taal.plan);
    if (rows.length === 1 && !rows[0].was && rows[0].now!.why.includes("you_asked")) void run(async () => ({ is: "changed", pairs: linePairs(rows, how), way: planWay(await openTaal(), was, taal.plan) }));
  }, [held]); // eslint-disable-line react-hooks/exhaustive-deps
  // the specialists may change the plan while the page is open, without a tap: that is shown the same way, and can be taken back as well
  const ideas = taal.store?.council().ideas, seen = useRef<{ plan: PlanItem[]; was: PlanItem[]; ideas: typeof ideas }>(null);
  useEffect(() => {
    if (!SWITCHES.flows || !held || !ideas) return;
    const old = seen.current, was = old ? (old.plan === taal.plan ? old.was : old.plan) : taal.plan, came = old?.ideas ? ideas.filter((i) => i.outcome !== "dropped" && !old.ideas!.some((o) => o.id === i.id)) : [];
    seen.current = { plan: taal.plan, was, ideas };
    const now = taal.plan, rows = came.length ? rowsOf(LINES, was, now) : []; if (!rows.length) return;
    void run(async () => {
      const s = await openTaal(), way = planWay(s, was, now), mine = new Set(came.map((i) => i.id));
      return { is: "changed", title: say("ideas.title"), pairs: linePairs(rows, how), way: { ...way, back: async () => { if (!(await way.back())) return false; await s.saveCouncil({ ideas: s.council().ideas.map((i) => (mine.has(i.id) ? { ...i, outcome: "dropped" as const, rule: "you_asked" } : i)) }); return true; } } };
    });
  }, [ideas, taal.plan, held]); // eslint-disable-line react-hooks/exhaustive-deps
  const lit = useMemo(() => new Set(SWITCHES.flows && told?.is === "changed" ? told.pairs.map((p) => p.id) : []), [told]);

  const save = async (plan: PlanItem[], setup?: Old["setup"] | null) => { const s = await openTaal(); if (setup) await s.saveProfile({ setup }); await s.savePlan(plan); };
  const make = (c: PlanChange, on: string) => {
    if (SWITCHES.flows) return change(c, on);
    const r = changePlan(held!, taal.plan, c, on);
    setAsking(null);
    if (!r.verdict.ok) { setNo(noWords(withMinutes(r.verdict.rule, held!.profile.setup.minutes ?? 20), say)); return; }
    setNo(null); setWasSetup(null); setBefore(taal.plan); void save(r.plan);
  };
  const edit = (i: { id?: string; kind: string; what: string; day: string }) => {
    const item = taal.plan.find((x) => x.id === i.id), id = readDose(i.what)?.id ?? i.what, on = i.kind as PlanChange["on"];
    if (!item || !held) return null;
    // A tap too many costs nothing: from both lists there is a way back to the four choices.
    const leave = <button key="leave" type="button" className={css.leave} onClick={() => setAsking(null)}>{say("setup.back")}</button>;
    if (asking && asking.id === i.id && asking.what === "swap") { const all = swapsFor(held, taal.plan, item); return <>{all.length ? all.map((c) => <Button small key={c.id} onClick={() => { make({ on, do: "swap", what: id, to: c.id }, i.day); if (SWITCHES.flows && stage.current) show(stage.current, c); }}>{cardName(c, language)}</Button>) : <p>{say("week.no_swap")}</p>}{leave}</>; }
    if (asking?.id === i.id) return Array.from({ length: 7 }, (_, n) => addDays(start, n)).filter((d) => d >= today && d !== i.day).map((d) => <Button small key={d} onClick={() => make({ on, do: "shift", what: id, to: d }, i.day)}>{dayName(d)}</Button>).concat(leave);
    return (
      <>
        {i.kind === "move" && <Button small onClick={() => { setNo(null); hush(); setAsking({ id: item.id, what: "swap" }); }}>{say("week.swap")}</Button>}
        {i.kind === "move" && <Button small onClick={() => make({ on, do: "lighten", what: id }, i.day)}>{say("week.fewer")}</Button>}
        {i.kind !== "meal" && <Button small onClick={() => { setNo(null); hush(); setAsking({ id: item.id, what: "shift" }); }}>{say("week.shift")}</Button>}
        <Button small onClick={() => make({ on, do: "remove", what: id }, i.day)}>{say("week.out")}</Button>
      </>
    );
  };

  return (
    <div className={css.page}>
      <Hands stage={stage} className={css.turn} quiet={over} />
      <main id="words" ref={column} className={css.column}>
        <Header className={css.header} to="/home" back="/home" />
        <section className={css.all}>
          {!ready && taal.ready ? <><h1>{say("move.setup")}</h1><p>{say("move.setup.text")}</p><div className={css.do}><ButtonLink main href="/setup">{say("home.setup")}</ButtonLink></div></> : !held || !taal.plan.length ? (held && !held.cards.length ? <><h1><span role="status">{say("week.title")}</span></h1><p>{say("move.soon")}</p></> : <Unopened failed={taal.failed} />) : again ? (
            <>
              <h1><AgainWords which="plan.again" /></h1>
              <p className={css.said}><AgainWords which="plan.again.text" /></p>
              <PlanAgain held={held} plan={taal.plan} onClose={() => { setAgain(false); scrollTo({ top: 0 }); }} onDone={(old) => { if (SWITCHES.flows) replanned(old); else { setBefore(old.plan); setWasSetup(old.setup); } setAgain(false); scrollTo({ top: 0 }); }} />
            </>
          ) : (
            <>
              <h1>{say("week.title")}</h1>
              {over ? <p className={css.said} role="status">{say("why.today_over")}</p> : back ? <><p className={css.said}>{hello("back.next")}</p><div className={css.do}><ButtonLink main href={EASY}>{hello("back.title")}</ButtonLink></div></> : SWITCHES.flows ? <p className={css.said}>{say("week.text")}</p> : <p className={css.said} role="status">{no ? <span className={css.no}>{no}</span> : before ? <>{say("week.changed")} <button type="button" onClick={() => { void save(before, wasSetup); setBefore(null); setWasSetup(null); }}>{say("week.undo")}</button></> : say("week.text")}</p>}
              <WeekList items={taal.plan} start={start} today={today} closed={over ? today : undefined} cards={cards} small={food.words} open={today} lit={lit} edit={edit} onOpen={(d) => { setDay(d); setAsking(null); setNo(null); hush(); }} onPick={() => setAsking(null)}
                foot={(d) => over && d === today ? null : <><Ideas day={d} /><p className={css.add} onClickCapture={() => { left = taal.plan; }}><ButtonLink small href={`/move?day=${d}`}>{say("week.add")}</ButtonLink>{missed.includes(d) && <> <ButtonLink small href="/home?catchup">{say("catch.open")}</ButtonLink></>}</p></>} />
              <p className={css.more}><ButtonLink small href="/meals">{say("week.meals")}</ButtonLink>{SWITCHES.replan && <> <Button small onClick={() => { setAgain(true); setNo(null); setBefore(null); tell(null); scrollTo({ top: 0 }); }}><AgainWords which="plan.again" /></Button></>}</p>
              {SWITCHES.flows && <Changed told={told} onUndo={undo} />}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
