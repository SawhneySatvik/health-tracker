"use client";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink, Guess, Unsent } from "../parts";
import type { ScreenState } from "../shell/state";
import { useWords } from "../shell/words";
import type { Day, Entry } from "./day";
import css from "./home.module.css";

type Tick = (e: Entry, what: "tick" | "sure" | "remove") => void;
/** The whole day in one list, with a line at this moment. */
export function Today({ day, state, onTalk, onTick, children }: { day: Day; state: ScreenState; onTalk: () => void; onTick: Tick; children?: ReactNode }) {
  const { say } = useWords(), before = day.today.filter((e) => e.done || e.past), later = day.today.filter((e) => !e.done && !e.past);
  const none = state === "loading" ? "home.loading" : state === "error" ? "home.error" : day.today.length ? null : "home.empty.today";
  return (
    <section id="today" className={css.today}>
      <h2>{say("home.today")}</h2>
      {none ? (
        <>
          <p className={css.none}>{say(none)}</p>
          {state === "empty" && <Button main onClick={onTalk}>{say("home.empty.go")}</Button>}
        </>
      ) : (
        <>
          <ul>
            {before.map((e) => <Row key={e.id} entry={e} onTalk={onTalk} onTick={onTick} />)}
            <li className={css.moment}><span>{say("home.now", { time: day.now })}</span></li>
            {later.map((e) => <Row key={e.id} entry={e} onTalk={onTalk} onTick={onTick} />)}
          </ul>
          {day.why && <p className={css.because}><b>{say("sample.today.why.title")}</b> {day.why}</p>}
        </>
      )}
      {children}
    </section>
  );
}

function Row({ entry: e, onTalk, onTick }: { entry: Entry; onTalk: () => void; onTick: Tick }) {
  const { say } = useWords(), [open, setOpen] = useState(false), go = e.go && say(`home.go.${e.go}`), of = <span className="unseen">: {e.what}</span>;
  return (
    <li data-done={e.done || undefined}>
      <time>{e.time}</time>
      <i role="img" aria-label={say(e.done ? "part.beat.done" : "part.beat.open")} data-unsent={e.unsent || undefined} />
      {e.logs ? <button type="button" className={css.what} aria-expanded={open} aria-label={say("home.open", { thing: e.what })} onClick={() => setOpen(!open)}>{e.what}</button> : <span>{e.what}</span>}
      <span className={css.end}>
        {open ? <Button small onClick={() => onTick(e, "remove")}>{say("home.remove")}{of}</Button>
          : e.unsent ? <Unsent /> : e.guess ? <Guess thing={e.what} onSure={() => onTick(e, "sure")} />
          : go ? (e.href ? <ButtonLink small href={e.href}>{go}{of}</ButtonLink> : <Button small onClick={e.tick ? () => onTick(e, "tick") : onTalk}>{go}{of}</Button>) : <small>{say(`home.${e.realm}`)}</small>}
      </span>
    </li>
  );
}
