"use client";
import { readDose } from "@taal/rules";
import { dayOf, wholeSetup, type Look, type Profile } from "@taal/store";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import table from "../../../content/words/new/setup.json";
import { useAccount } from "@/device/account";
import { overToday, personOf } from "@/device/person";
import { heldBy, openTaal, useCards, useFood, useTaal, zoneHere } from "@/device/taal";
import { Coach } from "../coach";
import { Help } from "../buddy/Help";
import { Hands } from "../body";
import { Button, Header, IconButton } from "../parts";
import { useMore } from "../shell/more";
import { show, useClear, useStage } from "../shell/useStage";
import { Unopened } from "../shell/Unopened";
import { useWords, type WordKey } from "../shell/words";
import { SWITCHES } from "@/switches";
import { WeekList } from "../week/WeekList";
import { bodyName, wordsOf } from "../week/words";
import { firstWeek, heeded, opens } from "./first";
import { Have } from "./Have";
import type { Draft } from "./Medicines";
import { FIRST_LOOK } from "./PersonStep";
import css from "./setup.module.css";
import { StepForm } from "./StepForm";
import { answerMedicines, answerRest, firstOpen, isAnswered, mayBe, placeOf, screenOf, STEPS, stepsFor, tooYoung, yesOf, type Step } from "./steps";
import { useDanger } from "./useDanger";
import { useSetupTalk } from "./useSetupTalk";

/** What the body does beside each question: the first of these that has a card. */
const MOVES: Partial<Record<Step, string[]>> = { time: ["high_knees", "sit_to_stand"], health: ["easy_seat", "sit_to_stand"], more: ["easy_seat", "sit_to_stand"], active: ["high_knees", "squat"], medicines: ["easy_seat", "sit_to_stand"], person: ["squat"], week: ["surya_namaskar", "squat"] };
/** With `flows` nobody sits in the water while they are asked about their knees or their medicines. */
if (SWITCHES.flows) Object.assign(MOVES, { health: ["squat"], more: ["sit_to_stand", "squat"], medicines: ["sit_to_stand", "squat"] });
const GOAL_MOVES: Record<NonNullable<Profile["setup"]["goal"]>, string[]> = { move: ["high_knees", "squat"], stronger: ["goblet_squat", "squat"], lose: ["high_knees", "squat"], calm: ["easy_seat", "child_pose", "squat"], manage: ["sit_to_stand"] };

/** Long enough to see what was chosen, and to choose again. */
const SEEN = 700;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Something that happens in a moment, unless something else comes first. */
function useSoon() {
  const [clock] = useState(() => { let at: ReturnType<typeof setTimeout> | undefined; const wait = () => clearTimeout(at); return { wait, soon: (then: () => void) => { wait(); at = setTimeout(then, SEEN); } }; });
  useEffect(() => clock.wait, [clock]);
  return clock;
}
/** Whether the last health question has been on the screen. The answer is always in reach now, and nobody should say "none of these" to lines they haven't seen. Null until it is known. */
function useRead(on: boolean, bar: RefObject<HTMLElement | null>): boolean | null {
  const [read, setRead] = useState<boolean | null>(null);
  useEffect(() => {
    const last = on && document.querySelector("#words [data-last]"); if (!last) return;
    // It has to stay there for a moment. The second tap on "Read the rest" or on the "Next" before it would land on "None of these".
    let seen: ReturnType<typeof setTimeout> | undefined;
    const look = new IntersectionObserver(([e]) => { clearTimeout(seen); if (e.isIntersecting) seen = setTimeout(() => setRead(true), SEEN); else setRead((was) => was ?? false); }, { rootMargin: `0px 0px -${bar.current?.offsetHeight ?? 80}px 0px` });
    look.observe(last); return () => { clearTimeout(seen); look.disconnect(); setRead(null); };
  }, [on, bar]);
  return read;
}

/** The page that has stood there for a moment. Its buttons are where those of the page before were, so a quick second tap mustn't answer the next question, or go back twice. */
function useSettled(step: Step | null): Step | null {
  const [settled, setSettled] = useState<Step | null>(null);
  useEffect(() => { const t = setTimeout(() => setSettled(step), SEEN); return () => { clearTimeout(t); setSettled(null); }; }, [step]);
  return settled;
}
/** The bar fades out over the words above it. Less than the room under the last line, or that line would never show. */
const FADE = 10;
/** Nothing stands half behind the bar at the bottom: a line shows once all of it fits above it. */
function useWhole(on: Step | null, column: RefObject<HTMLElement | null>, bar: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const lines = on && column.current ? [...column.current.querySelectorAll("[data-line]")] : []; if (!lines.length) return;
    const look = new IntersectionObserver((all) => { for (const e of all) e.target.toggleAttribute("data-cut", Boolean(e.rootBounds) && e.boundingClientRect.bottom > e.rootBounds!.bottom + 1); }, { rootMargin: `0px 0px -${(bar.current?.offsetHeight ?? 80) + FADE}px 0px`, threshold: [0, 0.25, 0.5, 0.75, 0.9, 0.97, 1] });
    for (const l of lines) look.observe(l); return () => look.disconnect();
  }, [on, column, bar]);
}

/** One question at a time, by tapping or by talking. Every answer is saved the moment it is given. */
export function SetupPage() {
  const flow = SWITCHES.flows, { say: ask } = useMore(table), { say, language } = useWords(), router = useRouter(), taal = useTaal(), cards = useCards(), food = useFood();
  const { profile } = taal, [at, setAt] = useState<Step | null>(null), /** They have a week already. It is never replaced by going through the questions again. */ [have, setHave] = useState(false);
  const [typing, setTyping] = useState(false), [wrong, setWrong] = useState(false), [waits, setWaits] = useState(false), danger = useDanger(), /** Only the days or minutes are being changed, and then the plan is next again. */ [change, setChange] = useState(false);
  // Goes on where it was left, and then only moves when asked to.
  if (profile && !at) { setAt(firstOpen(profile)); setHave(Boolean(profile.ready_at) && !tooYoung(profile.birth_year)); }
  const step = profile && at && !have ? mayBe(at, profile) : null, steps = profile ? stepsFor(profile) : [], n = step ? steps.indexOf(step) : 0;
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const save = (change: (now: Profile) => Partial<Profile>) => { saving.current = saving.current.then(async () => { const s = await openTaal(); await s.saveProfile(change(s.profile())); }).catch(() => {}); };
  // Only once the last answer is saved, since it decides what is asked next.
  const { soon, wait } = useSoon();
  const turn = (to: Step) => { wait(); setTyping(false); const now = taal.store?.profile(); if (now?.ready_at && !tooYoung(now.birth_year)) return setHave(true); setAt(to); };
  const go = async (by: 1 | -1) => { wait(); if (!danger.left()) return; await saving.current; if (change) { setChange(false); turn("week"); return scrollTo({ top: 0 }); } const now = stepsFor(taal.store!.profile()); turn(now[Math.max(0, Math.min(now.length - 1, now.indexOf(step!) + by))]); scrollTo({ top: 0 }); };
  // One tap was all this page asks for, so it goes on by itself. Another tap in between begins the moment again.
  const ahead = () => { if (!still()) soon(() => void go(1)); };

  // the body beside the question. After a danger sign it stands still
  const [now] = useState(() => new Date()), over = overToday(profile, now);
  const wants = step === "goal" && profile?.setup.goal ? GOAL_MOVES[profile.setup.goal] : (step && MOVES[step]) || ["squat"];
  const move = wants.map((id) => cards.find((c) => c.id === id)).find(Boolean) ?? cards.find((c) => c.id === "squat");
  const look: Look | null = profile && (profile.look ?? FIRST_LOOK.woman);
  const { stage, body } = useStage({ person: look, first: move, place: step === "place" && profile?.setup.place === "gym" ? "gym" : "lake", still: over });
  const column = useRef<HTMLElement>(null), typed = useRef<Draft>(null);
  useClear(stage, column);
  useEffect(() => { const s = stage.current; if (body !== "ready" || !s || !move) return; if (s.plays !== move.id) show(s, move, over); }, [body, move, stage, over]);
  useEffect(() => { document.querySelector<HTMLElement>("#words h1")?.focus({ preventScroll: true }); }, [step, danger.found]);

  const held = heldBy(taal, cards, now);
  const week = useMemo(() => (step === "week" && held ? firstWeek(held) : []), [step, held?.profile, held?.cards]); // eslint-disable-line react-hooks/exhaustive-deps
  const starting = useRef(false);
  /** On to the day. With no signal the browser would show its own error page, so this one stays, says that the week is kept, and goes on by itself later. */
  const leave = useCallback(async () => { if (await opens("/home")) router.push("/home"); else setWaits(true); }, [router]);
  const start = async () => {
    if (starting.current) return; starting.current = true;
    try {
      await saving.current; const s = await openTaal(), p = s.profile(), today = dayOf(now, zoneHere());
      if (tooYoung(p.birth_year)) return setAt("about");
      // A week that is there already, from another window or another device, stays. So does whatever was done.
      if (!p.ready_at) { await s.savePlan([...s.week().filter((i) => i.day < today || i.state === "done"), ...week]); await s.saveProfile({ ready_at: new Date().toISOString(), look: p.look ?? FIRST_LOOK.woman }); }
      await leave();
    } finally { starting.current = false; }
  };
  useEffect(() => { if (!waits) return; const again = () => void leave(), t = setInterval(again, 10_000); addEventListener("online", again); return () => { clearInterval(t); removeEventListener("online", again); }; }, [waits, leave]);

  // Somebody who joined this device to their account has their answers on the others too, unless they took that back or the sign-in ended.
  const { stage: account } = useAccount(), shared = Boolean(taal.store && !taal.store.person().local) && !["paused", "ended", "gone", "other"].includes(account ?? "");
  const { it, shown, ...talk } = useSetupTalk({ profile, step, onLeave: (to) => { setChange(false); turn(to); }, note: shared ? ask("keep.talk") : say("setup.talk.note") }), talking = Boolean(shown && !["away", "leaving"].includes(shown.state));

  const done = profile && step ? isAnswered(step, profile) : false, young = tooYoung(profile?.birth_year ?? null);
  const settled = useSettled(step), early = settled !== step, bar = useRef<HTMLDivElement>(null), read = useRead(flow && step === "health", bar), health = profile ? yesOf(profile) : [];
  useWhole(flow && !danger.found && (step === "health" || step === "goal") ? step : null, column, bar);
  const back = () => { if (early) return; if (n > 0) return void go(-1); wait(); if (history.length > 1) router.back(); else router.push("/"); }, on = () => { if (!early) void go(1); };
  // After chest pain or fainting the first health question is open again, and nobody goes on past it.
  const calm = () => { danger.close(); if (step && profile && STEPS.indexOf(step) > STEPS.indexOf("health") && screenOf(profile)[0] === null) turn("health"); };

  const moves = week.some((i) => i.kind === "move");
  const title = !step || !profile || (step === "week" && !held) ? <Unopened failed={taal.failed} wait="setup.loading" /> : <h1 tabIndex={-1}>{flow && step === "time" ? ask("ask.time") : say(`setup.${step === "week" && !moves ? "title" : step}` as WordKey)}</h1>;
  const form = step && profile && step !== "week" && <StepForm step={step} profile={profile} save={save} hear={danger.hear} onWrong={setWrong} draft={typed} light={(w) => stage.current?.obey({ do: "show", moment: move!.moments[0].id, loop: "whole", light: w })} flow={flow ? { onWhole: ahead, onTyping: setTyping } : undefined} />;
  const plan = step === "week" && held && (() => {
    const watched = personOf(held).facts.gate === "doctor", gentle = week.some((i) => i.why.includes("gentle")), named = flow && moves ? heeded(held) : [];
    return <>
      <p>{say(watched ? "setup.week.doctor" : !moves ? "setup.week.soon" : over ? "why.today_over" : gentle ? "setup.week.gentle" : "setup.week.text")}</p>
      {named.length > 0 && <p className={css.heeds}>{ask("week.heeds", { what: named.map((w) => bodyName(w, say)).join(", ") })}</p>}
      {flow && moves && <small className={css.unchecked}>{say("setup.week.small")}</small>}
      {week.length > 0 && <WeekList items={week} start={dayOf(now, zoneHere())} today={dayOf(now, zoneHere())} cards={cards} small={food.words} foot={flow ? (day) => <Sets items={week.filter((i) => i.day === day)} cards={cards} /> : undefined} />}
      {!flow && moves && <small>{say("setup.week.small")}</small>}
    </>;
  })();
  const main = !step || !profile || (step === "week" && !held) ? null
    : flow && step === "health" && read === false ? <Button main onClick={() => scrollBy({ top: innerHeight * 0.6, behavior: still() ? "instant" : "smooth" })}>{ask("ask.rest")}</Button>
    : step === "health" ? <Button main disabled={early || (flow && read === null)} onClick={() => { save(answerRest); void go(1); }}>{say(health.length ? "setup.health.some" : "setup.health.none")}</Button>
    : step === "medicines" ? <Button main disabled={early} onClick={() => { if (!danger.left()) return; const more = typed.current?.take(); save((now) => answerMedicines(now, more ? [...now.medicines, more] : now.medicines)); void go(1); }}>{say(profile.medicines.length || typing ? "setup.next" : "setup.medicines.none")}</Button>
    : step === "week" ? <Button main disabled={early} onClick={() => void start()}>{say(waits ? "state.try_again" : "setup.week.start")}</Button>
    : <Button main disabled={early || (step === "about" && (young || wrong)) || (!done && !["more", "person", "about"].includes(step))} onClick={() => { if (step === "person" && !profile.look) save(() => ({ look })); void go(1); }}>{say("setup.next")}</Button>;
  const kept = waits && step === "week" && <p className={css.kept} role="status">{ask("start.waits")}</p>, small = step === "goal" && <small lang={language} data-line="">{shared ? ask("keep.account") : say("setup.small")}</small>;
  // What stands in the place of the questions: the help that was needed, or the week that is there already.
  const instead = danger.found ? <Help found={danger.found} onBack={calm} /> : have ? held ? <Have held={held} plan={taal.plan} over={over} /> : <Unopened failed={taal.failed} wait="setup.loading" /> : null;

  return (
    <div className={css.page} data-step={step ?? undefined} data-flow={flow || undefined} data-talking={talking || undefined} data-help={danger.found ? "" : undefined}>
      <Hands stage={stage} className={css.turn} />
      <main id="words" ref={column} className={css.column} inert={talking}>
        {flow ? <Header className={css.header}>{step && <span className={css.many}>{say("setup.step", placeOf(step))}</span>}</Header>
          : <Header className={css.header}>{step && <span className={css.squares} role="img" aria-label={say("setup.step", { n: n + 1, all: steps.length })}>{steps.map((s, k) => <i key={s} data-on={k < n ? "done" : k === n ? "now" : undefined} />)}</span>}</Header>}
        {instead ? <section className={css.ask} key={danger.found ? "help" : "have"}>{instead}</section> : flow ? (
          <section className={css.whole}>
            <div className={css.ask} key={step ?? "none"}>
              {title}{form}{plan}
              {small}
              {step === "week" && held && !waits && <button type="button" className={css.quiet} onClick={() => { turn("time"); setChange(true); scrollTo({ top: 0 }); }}>{say("setup.week.change")}</button>}
              {step && profile && <Later step={step} profile={profile} gone={done} onTap={on} />}
            </div>
            {step && main && <div ref={bar} className={css.bar} data-waits={waits || undefined}>
              <span className={css.beats} aria-hidden="true">{Array.from({ length: placeOf(step).all }, (_, k) => <i key={k} data-on={k + 1 < placeOf(step).n ? "done" : k + 1 === placeOf(step).n ? "now" : undefined} />)}</span>
              {kept}
              {!waits && <Button onClick={back}>{say("setup.back")}</Button>}
              {step !== "week" && <IconButton icon="mic" name={say("setup.talk")} onClick={() => { wait(); if (danger.left()) void talk.begin(true); }} />}
              {main}
            </div>}
          </section>
        ) : (
          <section className={css.ask} key={step ?? "none"}>
            {title}
            {form}
            {plan}
            {kept}
            {step && main && <div className={css.do}>
              {main}
              {step !== "week" && <IconButton icon="mic" name={say("setup.talk")} onClick={() => { if (danger.left()) void talk.begin(true); }} />}
              {step === "week" && !waits && <Button onClick={() => turn("time")}>{say("setup.week.change")}</Button>}
              {n > 0 && step !== "week" && <Button onClick={back}>{say("setup.back")}</Button>}
              {!done && !(step === "about" && wrong) && !["week", "medicines", "person", "more"].includes(step) && <button type="button" className={css.skip} onClick={on}>{say("setup.skip")}</button>}
            </div>}
            {small}
          </section>
        )}
      </main>
      <Coach
        state={shown?.state ?? "away"} level={it?.level} heard={shown?.heard} reply={shown?.reply.replace(/'/g, "’")} did={shown?.did} calls={shown?.calls} note={talk.note} allTries={talk.signs || "list"} mic={shown?.mic ?? "off"} tries={talk.tries}
        from={() => [...column.current!.querySelectorAll<HTMLElement>("h1, li, h2")]}
        body={() => ({ x: innerWidth * 0.7, y: innerHeight * 0.25, w: innerWidth * 0.18, h: innerHeight * 0.5 })}
        onArrived={() => it?.arrived()} onLeft={() => it?.left()} onClose={talk.leave} onMic={() => it?.toggleMic()} onSend={(t) => it?.type(t)} onTry={talk.tap}
      />
    </div>
  );
}

/** "Not now", and what comes of it. It keeps its room once there is an answer, so nothing jumps under the finger. */
function Later({ step, profile, gone, onTap }: { step: Step; profile: Profile; gone: boolean; onTap: () => void }) {
  const { say } = useWords(), { say: ask } = useMore(table), { goal, days, minutes, place, food_type } = wholeSetup(profile.setup, zoneHere());
  const plan: Partial<Record<Step, string>> = { goal: say(`setup.goal.${goal}`), time: say("setup.did.time", { days, minutes }), place: say(`setup.place.${place}`), food: say(`setup.food.${food_type}`) }, what = plan[step];
  const words = what ? ask("ask.skip.plan", { what: what.charAt(0).toLowerCase() + what.slice(1) }) : step === "health" || step === "active" ? ask(`ask.skip.${step}`) : null;
  return words && <button type="button" className={css.quiet} data-line="" data-gone={gone || undefined} disabled={gone} onClick={onTap}>{words}</button>;
}
/** What "2 × 8" means, said with a line that stands above it. */
function Sets({ items, cards }: { items: readonly { kind: string; what: string }[]; cards: Parameters<typeof wordsOf>[1] }) {
  const { say } = useWords(), { say: ask } = useMore(table), all = items.filter((i) => i.kind === "move").map((i) => ({ i, d: readDose(i.what) })), one = all.find(({ d }) => d?.reps) ?? all.find(({ d, i }) => d?.seconds && wordsOf(i, cards, say).much.includes("×"));
  return one ? <p className={css.sets}>{ask(one.d?.reps ? "ask.sets" : "ask.holds", { what: wordsOf(one.i, cards, say).much.split(",")[0] })}</p> : null;
}
