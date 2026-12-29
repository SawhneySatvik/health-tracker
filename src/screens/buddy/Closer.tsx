"use client";
import { useEffect, useRef, useState } from "react";
import { CLOSE, type Close, type Show } from "@/buddy/lists";
import { useCards, useTaal } from "@/device/taal";
import table from "../../../content/words/new/buddy.json";
import { Button } from "../parts";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import { Day } from "./Day";
import { Flip } from "./Flip";
import { Waiting } from "./Frame";
import { useCloser } from "./Preview";
import css from "./buddy.module.css";

/** A little more of today, for somebody they really trust. Nothing here is praised or proposed, and a buddy can't ask for it. A tick is for the friend who is there now: after a new link all of it is off again. It says only the one thing that was tapped, and it is saved only after a plain question with the real picture of it. Taking one back asks nothing. */
export function Closer({ name, shows, busy, look, onTick }: { name: string; shows: readonly Show[]; busy?: boolean; /** Asks our server how it stands now. True when it answered. */ look: () => Promise<boolean>; onTick: (show: Close, on: boolean) => void }) {
  const { say } = useMore(table), [asked, setAsked] = useState<Close | null>(null);
  useCards(); // so that the picture is there as soon as one is tapped
  /** Another tab may have changed it in the meantime, so this looks first. If it is on by then, there is nothing left to ask. */
  const ask = async (part: Close) => { if (await look()) setAsked(part); }, done = (part: Close) => { setAsked(null); document.getElementById(`close-${part}`)?.focus(); };
  return (
    <section className={css.closer}>
      <h3>{say("close.title")}</h3>
      <p>{say("close.text")}</p>
      <ul className={css.flips}>
        {CLOSE.map((s) => <Flip key={s} id={`close-${s}`} busy={busy} on={shows.includes(s)} name={say(`show.${s}`)} text={say(`show.${s}.text`)} onFlip={(on) => { if (on) void ask(s); else { setAsked(null); onTick(s, false); } }}>
          {asked === s && !shows.includes(s) && <Question part={s} name={name} busy={busy} onYes={() => { done(s); onTick(s, true); }} onNo={() => done(s)} />}
        </Flip>)}
      </ul>
    </section>
  );
}

/** What exactly the other one will see, from this very day, before anything is saved. There is no yes to it until the picture stands there. Both answers look alike. */
function Question({ part, name, busy, onYes, onNo }: { part: Close; name: string; busy?: boolean; onYes: () => void; onNo: () => void }) {
  const { say } = useMore(table), { say: word } = useWords(), seen = useCloser([part]), { failed } = useTaal(), head = useRef<HTMLParagraphElement>(null);
  useEffect(() => { head.current?.focus({ preventScroll: true }); head.current?.parentElement?.scrollIntoView({ block: "nearest" }); }, []);
  return (
    <div className={css.question} role="group" aria-labelledby="close-ask">
      <p id="close-ask" ref={head} tabIndex={-1}>{say(`close.ask.${part}`, { name })}</p>
      <div className={css.screen}>{seen ? <><Day shown={seen} /><small>{say("close.real")}</small></> : failed ? <p>{say("buddy.away")}</p> : <Waiting words={word("home.loading")} />}</div>
      <div className={css.do}><Button aria-disabled={busy || !seen} onClick={() => { if (seen && !busy) onYes(); }}>{say("close.yes")}</Button><Button onClick={onNo}>{say("close.no")}</Button></div>
    </div>
  );
}
