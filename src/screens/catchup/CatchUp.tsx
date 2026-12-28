"use client";
import { addDays, dayOf, type Entry } from "@taal/store";
import { useEffect, useRef, useState, type Ref, type RefObject } from "react";
import { BACK, LONGEST_TALK, MOST_WORDS } from "@/catchup-turn";
import { answers } from "@/device/catchup";
import type { Held } from "@/device/person";
import { useTaal } from "@/device/taal";
import type { LogLine } from "@/home-turn";
import { SWITCHES } from "@/switches";
import changes from "../../../content/words/new/changes.json";
import welcome from "../../../content/words/new/welcome.json";
import { homeClock, hours, logLine } from "../home/real";
import { daysMoved } from "../move/easy";
import { Button, ButtonLink, Header, Icon } from "../parts";
import { dayWords } from "../progress/dates";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import { EASY, easyFirst } from "../week/again";
import css from "./catchup.module.css";
import { useCatchUp, type Card, type Doubt, type Step } from "./useCatchUp";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const SLOTS = ["breakfast", "lunch", "snack", "dinner"] as const;
/** Twelve squares that fill with the voice. */
const BARS = 12;

/** The button that was just pressed is gone from the page. Whoever moves with the keyboard, or listens to the page, goes on from here instead of from the top. */
function usePlace(at: RefObject<HTMLElement | null>, change: unknown) {
  const was = useRef(change);
  useEffect(() => { if (was.current === change) return; was.current = change; if (document.activeElement === document.body) at.current?.focus({ preventScroll: true }); }, [at, change]);
}

/** The last few days, told in one go and written down day by day, each only after a yes. */
export function CatchUp({ held, dish, online, canHear, top, foot, onDanger, onClose }: { held: Held; dish: (id: string) => string; online: boolean; canHear: boolean; top: Ref<HTMLElement>; foot: Ref<HTMLElement>; onDanger: (sign: string) => void; onClose: () => void }) {
  const { say, language } = useWords(), title = useRef<HTMLHeadingElement>(null), today = dayOf(held.now, held.zone);
  const what = (l: { kind: string; data: unknown }) => logLine(l as Entry, { held, dish }, say).what, it = useCatchUp({ held, language, online, words: what, onDanger }), { step } = it;
  const { say: more } = useMore(changes), { say: hello } = useMore(welcome), { plan } = useTaal(), leave = () => { it.close(); onClose(); };
  // Whether they came back after some days is settled when the page opens: what they write down here would make it look as if they had been there all along.
  const [cameBack] = useState(() => easyFirst(held, plan)), easy = cameBack && !daysMoved(held.entries).includes(today);
  /** Every day has had its yes, so one thing is next, and it isn't another gap to fill. */
  const all = SWITCHES.flows && step === "days" && it.cards.length > 0 && it.cards.every((c) => c.kept) && !it.doubts.length, next = useRef<HTMLDivElement>(null);
  useEffect(() => { if (all) next.current?.scrollIntoView({ block: "nearest" }); }, [all]);
  useEffect(() => { title.current?.focus({ preventScroll: true }); scrollTo({ top: 0, behavior: "instant" }); }, [step]);
  usePlace(title, it.doubts.length);

  const named = (day: string) => (day === today ? say("home.today") : dayWords(day, language, { weekday: "long", day: "numeric", month: "short" })), weekday = (day: string) => dayWords(day, language, { weekday: "long" });
  const when = (l: LogLine) => {
    const slot = l.kind === "meal" && SLOTS.find((s) => s === l.data.slot), at = l.time === "said" ? homeClock(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: held.zone }).format(new Date(l.happened_at))) : "";
    // A night has two dates, so it says which one it is.
    return l.kind === "sleep" ? say("catch.night", { day: weekday(dayOf(l.happened_at, held.zone)) }) : [slot && say(`day.meal.${slot}`), at].filter(Boolean).join(", ");
  };
  const head = (words: string, status?: boolean) => <h1 ref={title} tabIndex={-1}>{status ? <span role="status">{words}</span> : words}</h1>;
  const talk = (main: boolean, words = say("catch.talk")) => <Button main={main} onClick={() => void it.talk()}>{words}</Button>, type = (main = false) => <Button main={main} onClick={it.type}>{say("catch.type")}</Button>, again = <Button main onClick={it.again}>{say("state.try_again")}</Button>;
  const told = it.text && <div className={css.heard}><p><b>{say("catch.heard")}</b> {it.text}</p>{/* Read again, a day that is written down already would be written twice. */}{!it.cards.some((c) => c.kept) && <Button small onClick={it.type}>{say("catch.change")}</Button>}</div>;

  return (
    <div className={css.page} data-step={step}>
      <Header className={css.header}><button type="button" onClick={leave}>{say("catch.close")}</button></Header>
      <section ref={top} className={css.all}>
        {SWITCHES.flows && step === "start" ? <>{head(say("catch.title"))}<p>{more("told.any")}</p>{online ? <><p>{say("catch.text")}</p><p className={css.like}>{say("catch.like")}</p><div className={css.do}>{canHear ? <>{talk(true)}{type()}</> : type(true)}</div><p className={css.note}>{say("catch.note")}</p></> : <><p role="status">{more("told.no_signal")}</p><div className={css.do}><Button main onClick={leave}>{say("catch.close")}</Button></div></>}</>
          : step === "start" ? <>{head(say("catch.title"))}<p>{say("catch.text")}</p><p className={css.like}>{say("catch.like")}</p>{!online && <p role="status">{say("catch.offline")}</p>}<div className={css.do}>{canHear ? <>{talk(true)}{type()}</> : type(true)}</div><p className={css.note}>{say("catch.note")}</p></>
          : step === "type" ? <form onSubmit={(e) => { e.preventDefault(); it.send(); }}>{head(say("catch.title"))}<p>{say("catch.text")}</p>
              <label className={css.field}><span>{say("catch.field")}</span><textarea rows={5} maxLength={MOST_WORDS} value={it.text} placeholder={say("catch.like").replace(/[“”]/g, "")} onChange={(e) => it.setText(e.target.value)} /></label>
              <div className={css.do}><Button main type="submit" disabled={!it.text.trim()}>{say("catch.read")}</Button>{canHear && talk(false, say("catch.speak"))}</div><p className={css.note}>{say("catch.note")}</p></form>
          : step === "waiting" ? head(say("catch.waiting"), true)
          : step === "talk" ? <>
              {head(say("catch.listening"))}
              <p className={css.level}><span aria-hidden="true">{Array.from({ length: BARS }, (_, n) => <i key={n} data-on={it.level * BARS > n || undefined} />)}</span><small>{say("catch.time", { now: clock(it.seconds), all: clock(LONGEST_TALK) })}</small></p>
              {it.shown.words && <p className={css.said} aria-live="polite">{it.shown.words}</p>}
              <div className={css.do}><Button main onClick={it.done}>{say("catch.done")}</Button></div>
            </>
          : step === "reading" ? <>{head(say("catch.reading"), true)}<p className={css.wait} aria-hidden="true">{Array.from({ length: 7 }, (_, n) => <i key={n} style={{ animationDelay: `${n * 0.12}s` }} />)}</p>{(it.text || it.shown.words) && <p className={css.said}>{it.text || it.shown.words}</p>}</>
          : step === "days" ? <>
              {head(say("catch.days"))}<p>{say("catch.days.text")}</p>
              {it.doubts.map((d) => <Unclear key={d.id} doubt={d} days={(d.maybe ?? Array.from({ length: BACK + 1 }, (_, n) => addDays(today, -n))).map((day) => ({ day, name: named(day) }))} onDay={(day) => void it.on(d, day)} onLeave={() => it.leave(d.id)} />)}
              {it.cards.map((c) => <OneDay key={c.id} card={c} name={named(c.day)} what={what} when={when} onTake={(n) => it.take(c.id, n)} onAnswer={(lines) => it.answer(c.id, lines)} onYes={() => void it.yes(c)} onBack={() => void it.back(c)} />)}
              {it.unread.length > 0 && <p className={css.left}>{say("catch.left", { words: it.unread.join(". ") })}</p>}
              {it.plans.length > 0 && <p className={css.left}>{say("catch.later", { words: it.plans.join(". ") })}</p>}
              {told}<div ref={next} className={css.do}>{all && (easy ? <ButtonLink main href={EASY}>{hello("back.title")}</ButtonLink> : <Button main onClick={leave}>{say("catch.close")}</Button>)}<Button onClick={it.restart}>{say("catch.more")}</Button></div>
            </>
          : <>{head(say("catch.title"))}<p role="alert">{say(`catch.${step satisfies Exclude<Step, "start" | "type" | "waiting" | "talk" | "reading" | "days">}`)}</p>
              {/* It says the words are still here, so they are shown, and a story too long to check can be made shorter. While sound is still waiting to be sent, that comes first. */}
              {(step === "unread" || (["lost", "long", "offline", "resting"].includes(step) && !it.shown.failed)) && told}
              <div className={css.do}>
                {step === "refused" || step === "missing" ? type(true) : step === "nothing" ? <>{talk(true, say("state.try_again"))}{type()}</> : step === "unread" ? talk(true, say("catch.more")) : again}
                {step === "some" && <Button onClick={it.without}>{say("catch.go_on")}</Button>}
              </div></>}
      </section>
      <footer ref={foot} className={css.foot} />
    </div>
  );
}

function OneDay({ card: c, name, what, when, onTake, onAnswer, onYes, onBack }: { card: Card; name: string; what: (l: LogLine) => string; when: (l: LogLine) => string; onTake: (n: number) => void; onAnswer: (lines: LogLine[]) => void; onYes: () => void; onBack: () => void }) {
  const { say } = useWords(), taps = c.ask && !c.kept ? answers(c.ask) : [], left = [...(c.ask && !taps.length && !c.kept ? [c.ask.piece] : []), ...c.left], id = `day${c.id}`, title = useRef<HTMLHeadingElement>(null);
  usePlace(title, `${!!c.kept} ${c.busy} ${taps.length}`);
  return (
    <section className={css.day} aria-labelledby={id} data-kept={c.kept ? "" : undefined}>
      <h2 ref={title} tabIndex={-1} id={id}>{name}</h2>
      {c.lines.length > 0 && <ul>{c.lines.map(({ line, off }, n) => (c.kept && off ? null : (
        <li key={n} data-off={off || undefined}><p><b>{what(line)}</b>{when(line) && <span>{when(line)}</span>}</p>{!c.kept && <button type="button" aria-pressed={off} aria-label={`${say("home.remove")}: ${what(line)}`} onClick={() => onTake(n)}><Icon name="close" size={16} /></button>}</li>)))}</ul>}
      {taps.length > 0 && <div className={css.ask}><p>{c.ask!.words} <q>{c.ask!.piece}</q></p><div role="group" aria-label={c.ask!.words}>{taps.map((a, n) => <button type="button" key={n} onClick={() => onAnswer(a.lines)}>{a.words ?? (c.ask!.rest?.kind === "sleep" ? hours(a.n!, say) : say("catch.minutes", { n: a.n! }))}</button>)}</div></div>}
      {left.length > 0 && <p className={css.left}>{say("catch.left", { words: left.join(". ") })}</p>}
      {c.failed && <p role="alert" className={css.left}>{say("catch.unkept")}</p>}
      {c.kept ? <p className={css.kept} role="status"><i aria-hidden="true" />{say("catch.kept")} <button type="button" disabled={c.busy} onClick={onBack}>{say("talk.undo")}</button></p>
        : c.lines.some((l) => !l.off) && <Button main small disabled={c.busy} onClick={onYes}>{say("catch.yes")}<span className="unseen">: {name}</span></Button>}
    </section>
  );
}

/** The day is asked for, never guessed. */
function Unclear({ doubt: d, days, onDay, onLeave }: { doubt: Doubt; days: { day: string; name: string }[]; onDay: (day: string) => void; onLeave: () => void }) {
  const { say } = useWords(), id = `which${d.id}`;
  return (
    <section className={css.day} aria-labelledby={id}>
      <h2 id={id}>{days.length ? say("catch.which") : <q>{d.words}</q>}</h2>
      {days.length ? <p className={css.quote}><q>{d.words}</q></p> : <p className={css.left}>{say("catch.old")}</p>}
      <div className={css.ask}><div role="group" aria-labelledby={id}>{days.map(({ day, name }) => <button type="button" key={day} disabled={d.busy} onClick={() => onDay(day)}>{name}</button>)}<button type="button" data-soft="" disabled={d.busy} onClick={onLeave}>{say("catch.leave")}</button></div></div>
      {d.failed && <p role="alert" className={css.left}>{say("catch.lost")}</p>}
    </section>
  );
}
