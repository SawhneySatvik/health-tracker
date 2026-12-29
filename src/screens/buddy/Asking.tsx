"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { NAME_MOST, plainName } from "@/buddy/name";
import type { With } from "@/buddy/shapes";
import table from "../../../content/words/new/buddy.json";
import changes from "../../../content/words/new/changes.json";
import { Button } from "../parts";
import form from "../setup/setup.module.css";
import { SWITCHES } from "@/switches";
import { useMore } from "../shell/more";
import { neverSees } from "./never";
import { useSaid, type Said } from "./said";
import { Theirs } from "./Theirs";
import { useOwnTaal } from "./useWith";
import css from "./buddy.module.css";

/** Only for somebody with a Taal of their own: it brings everything that is kept on the device. */
const Preview = dynamic(() => import("./Preview").then((m) => m.Preview), { ssr: false });

/**
 * Before the yes: what they will see, what will be seen of them, and what neither ever sees. One clear yes, and a no that costs nothing.
 * Not one day of whoever asks is known here yet, and that is said, so nothing is drawn that could be taken for one.
 */
export function Asking({ asked, busy, note, onYes, onNo, onTake }: { asked: Extract<With, { state: "asked" }>; busy: boolean; note: Said | null; onYes: (name: string) => void; onNo: () => void; onTake: (name: string) => void }) {
  const { say, language } = useMore(table), { say: more } = useMore(changes), words = useSaid(), [name, setName] = useState(asked.you ?? ""), own = useOwnTaal(true), box = useRef<HTMLDivElement>(null), who = { name: asked.from }, mine = plainName(name);
  // the answer to a tap is never under the edge of the screen, and neither is the button to try again
  useEffect(() => { if (note) box.current?.scrollIntoView({ block: "nearest" }); }, [note]);
  return (
    <>
      <h1 tabIndex={-1}>{say("with.asks", who)}</h1>
      <p>{more("will.friend", who)}</p>
      <Theirs title={say("with.see")} note={more("will.after")} never={neverSees("with", asked.shows, language) + (SWITCHES.close ? ` ${say("with.more", who)}` : "")}>
        <ul className={css.sees}><li>{say("with.see.always")}</li>{asked.shows.map((s) => <li key={s}>{say(`with.see.${s}`)}</li>)}{asked.quiet_ok && <li>{say("with.see.quiet")}</li>}</ul>
      </Theirs>
      <form onSubmit={(e) => { e.preventDefault(); onYes(name.trim()); }}>
        <label className={form.field}><span>{say("with.name")}</span><input value={name} maxLength={NAME_MOST} autoComplete="given-name" onChange={(e) => setName(e.target.value)} /></label>
        {/* the same two lines as on their page, from the moment of the yes */}
        <Theirs title={more("will.of_you", who)} never={more("will.of_you.never", who)}><h3>{say("buddy.here", { name: mine || say("buddy.someone") })}</h3><p>{say("buddy.only", { name: mine || say("buddy.someone") })}</p></Theirs>
        <div ref={box} className={css.answer}>
          {note && <p className={css.why} role="alert">{words(note)}</p>}
          <div className={css.do}><Button main type="submit" aria-disabled={busy}>{say("with.yes")}</Button><Button aria-disabled={busy} onClick={onNo}>{say("with.no")}</Button></div>
        </div>
        {own && <div className={css.own}><p>{say("with.take.text", who)}</p><div className={css.screen}><Preview name={mine || say("buddy.me")} /></div><Button aria-disabled={busy} onClick={() => onTake(name.trim())}>{say("with.take")}</Button></div>}
      </form>
    </>
  );
}
