"use client";
import type { Card } from "@taal/cards";
import { dayOf, type Look, type Profile } from "@taal/store";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { newWeek, personOf } from "@/device/person";
import { heldBy, openTaal, useCards, useFood, useTaal, zoneHere } from "@/device/taal";
import { Coach } from "../coach";
import { Button, IconButton, LightSwitch, Mark } from "../parts";
import { show, useClear, useStage } from "../shell/useStage";
import { Unopened } from "../shell/Unopened";
import { useWords, type WordKey } from "../shell/words";
import { WeekList } from "../week/WeekList";
import type { Draft } from "./Medicines";
import { FIRST_LOOK } from "./PersonStep";
import css from "./setup.module.css";
import { StepForm } from "./StepForm";
import { answerHealth, answerMedicines, firstOpen, isAnswered, screenOf, stepsFor, tooYoung, type Step } from "./steps";
import { useSetupTalk } from "./useSetupTalk";

/** What the body does beside each question: the first of these that has a card. */
const MOVES: Partial<Record<Step, string[]>> = { time: ["high_knees", "sit_to_stand"], health: ["easy_seat", "sit_to_stand"], more: ["easy_seat", "sit_to_stand"], active: ["high_knees", "squat"], medicines: ["easy_seat", "sit_to_stand"], person: ["squat"], week: ["surya_namaskar", "squat"] };
const GOAL_MOVES: Record<NonNullable<Profile["setup"]["goal"]>, string[]> = { move: ["high_knees", "squat"], stronger: ["goblet_squat", "squat"], lose: ["high_knees", "squat"], calm: ["easy_seat", "child_pose", "squat"], manage: ["sit_to_stand"] };

/** One question at a time, by tapping or by talking. Every answer is saved the moment it is given, on this device only. */
export function SetupPage() {
  const { say, language } = useWords(), router = useRouter(), taal = useTaal(), cards = useCards(), food = useFood();
  const { profile } = taal, [at, setAt] = useState<Step | null>(null), [ticked, setTicked] = useState<number[] | null>(null);
  // Goes on where it was left, and then only moves when asked to.
  if (profile && !at) setAt(firstOpen(profile));
  const step = profile ? at : null, steps = profile ? stepsFor(profile) : [], n = step ? steps.indexOf(step) : 0;
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const save = (change: (now: Profile) => Partial<Profile>) => { saving.current = saving.current.then(async () => { const s = await openTaal(); await s.saveProfile(change(s.profile())); }).catch(() => {}); };
  // Only once the last answer is saved, since it decides what is asked next.
  const go = async (by: 1 | -1) => { await saving.current; const now = stepsFor(taal.store!.profile()); setTicked(null); setAt(now[Math.max(0, Math.min(now.length - 1, now.indexOf(step!) + by))]); scrollTo({ top: 0 }); };

  // the body beside the question
  const wants = step === "goal" && profile?.setup.goal ? GOAL_MOVES[profile.setup.goal] : (step && MOVES[step]) || ["squat"];
  const move = wants.map((id) => cards.find((c) => c.id === id)).find(Boolean) ?? cards.find((c) => c.id === "squat");
  const look: Look | null = profile && (profile.look ?? FIRST_LOOK.woman);
  const { stage, body } = useStage({ person: look, first: move, place: step === "place" && profile?.setup.place === "gym" ? "gym" : "lake" });
  const column = useRef<HTMLElement>(null), typed = useRef<Draft>(null), playing = useRef<Card | undefined>(undefined);
  useClear(stage, column);
  useEffect(() => { const s = stage.current; if (body !== "ready" || !s || !move) return; if (playing.current && playing.current.id !== move.id) show(s, move); playing.current = move; }, [body, move, stage]);
  useEffect(() => { document.querySelector<HTMLElement>("#words h1")?.focus({ preventScroll: true }); }, [step]);

  const [now] = useState(() => new Date()), held = heldBy(taal, cards, now);
  const week = useMemo(() => (step === "week" && held ? newWeek(held) : []), [step, held?.profile, held?.cards]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = async () => {
    await saving.current; const s = await openTaal();
    await s.savePlan(week); await s.saveProfile({ ready_at: new Date().toISOString(), look: s.profile().look ?? FIRST_LOOK.woman });
    router.push("/home");
  };

  const { it, shown, ...talk } = useSetupTalk({ profile, step, onLeave: (to) => { setTicked(null); setAt(to); } }), talking = Boolean(shown && !["away", "leaving"].includes(shown.state));

  const done = profile && step ? isAnswered(step, profile) : false, young = tooYoung(profile?.birth_year ?? null);
  const health = ticked ?? (profile ? [0, 1, 2, 3, 4, 5].filter((k) => screenOf(profile)[k] === true) : []);

  return (
    <div className={css.page} data-step={step ?? undefined} data-talking={talking || undefined}>
      <div className={css.turn} onPointerMove={(e) => { if (e.buttons || e.pointerType === "touch") stage.current?.turn(e.movementX * 0.011); }} aria-hidden="true" />
      <main id="words" ref={column} className={css.column} inert={talking}>
        <header className={css.header}><Mark />{step && <span className={css.squares} role="img" aria-label={say("setup.step", { n: n + 1, all: steps.length })}>{steps.map((s, k) => <i key={s} data-on={k < n ? "done" : k === n ? "now" : undefined} />)}</span>}<LightSwitch /></header>
        <section className={css.ask} key={step ?? "none"}>
          {!step || !profile || (step === "week" && !held) ? <Unopened failed={taal.failed} wait="setup.loading" /> : <h1 tabIndex={-1}>{say(`setup.${step === "week" && !week.some((i) => i.kind === "move") ? "title" : step}` as WordKey)}</h1>}

          {step && profile && step !== "week" && <StepForm step={step} profile={profile} save={save} ticks={health} onTicks={setTicked} draft={typed} light={(w) => stage.current?.obey({ do: "show", moment: move!.moments[0].id, loop: "whole", light: w })} />}

          {step === "week" && held && (() => {
            const moves = week.some((i) => i.kind === "move"), watched = personOf(held).facts.gate === "doctor", gentle = week.some((i) => i.why.includes("gentle"));
            return <>
              <p>{say(watched ? "setup.week.doctor" : !moves ? "setup.week.soon" : gentle ? "setup.week.gentle" : "setup.week.text")}</p>
              {week.length > 0 && <WeekList items={week} start={dayOf(now, zoneHere())} today={dayOf(now, zoneHere())} cards={cards} small={food.words} />}
              {moves && <small>{say("setup.week.small")}</small>}
            </>;
          })()}

          {step && profile && (step !== "week" || held) && <div className={css.do}>
            {step === "health" ? <Button main onClick={() => { save((now) => answerHealth(now, health)); void go(1); }}>{say(health.length ? "setup.health.some" : "setup.health.none")}</Button>
              : step === "medicines" ? <Button main onClick={() => { const more = typed.current?.take(); save((now) => answerMedicines(now, more ? [...now.medicines, more] : now.medicines)); void go(1); }}>{say(profile.medicines.length ? "setup.next" : "setup.medicines.none")}</Button>
              : step === "week" ? <Button main onClick={() => void start()}>{say("setup.week.start")}</Button>
              : <Button main disabled={(step === "about" && young) || (!done && !["more", "person", "about"].includes(step))} onClick={() => { if (step === "person" && !profile.look) save(() => ({ look })); void go(1); }}>{say("setup.next")}</Button>}
            {step !== "week" && <IconButton icon="mic" name={say("setup.talk")} onClick={() => void talk.begin(true)} />}
            {step === "week" && <Button onClick={() => setAt("time")}>{say("setup.week.change")}</Button>}
            {n > 0 && step !== "week" && <Button onClick={() => go(-1)}>{say("setup.back")}</Button>}
            {!done && !["week", "medicines", "person", "more"].includes(step) && <button type="button" className={css.skip} onClick={() => go(1)}>{say("setup.skip")}</button>}
          </div>}
          {step === "goal" && <small lang={language}>{say("setup.small")}</small>}
        </section>
      </main>
      <Coach
        state={shown?.state ?? "away"} level={it?.level} heard={shown?.heard} reply={shown?.reply.replace(/'/g, "’")} did={shown?.did} calls={shown?.calls} note={talk.note} allTries={talk.signs || "list"} mic={shown?.mic ?? "off"} tries={talk.tries}
        from={() => [...column.current!.querySelectorAll<HTMLElement>("h1, li, h2")]}
        body={() => ({ x: innerWidth * 0.62, y: innerHeight * 0.25, w: innerWidth * 0.18, h: innerHeight * 0.5 })}
        onArrived={() => it?.arrived()} onLeft={() => it?.left()} onClose={talk.leave} onMic={() => it?.toggleMic()} onSend={(t) => it?.type(t)} onTry={talk.tap}
      />
    </div>
  );
}
