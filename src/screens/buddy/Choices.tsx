"use client";
import type { Show } from "@/buddy/shapes";
import table from "../../../content/words/new/buddy.json";
import { useMore } from "../shell/more";
import { Flip } from "./Flip";
import { PARTS } from "./offered";
import css from "./buddy.module.css";

export interface Chosen { shows: Show[]; quiet_ok: boolean }
/** The four things that may be shown, and whether they may be told after three quiet days. Below them stands what is never shown, whatever is on. */
export function Choices({ chosen, busy, never = true, onChange }: { chosen: Chosen; busy?: boolean; /** Off where it is said beside a picture of it. */ never?: boolean; onChange: (change: Partial<Chosen>) => void }) {
  const { say } = useMore(table);
  return (
    <>
      <ul className={css.flips}>
        {PARTS.map((s) => <Flip key={s} busy={busy} on={chosen.shows.includes(s)} name={say(`show.${s}`)} text={say(`show.${s}.text`)} onFlip={(on) => onChange({ shows: PARTS.filter((x) => (x === s ? on : chosen.shows.includes(x))) })} />)}
        <Flip busy={busy} on={chosen.quiet_ok} name={say("show.quiet")} text={say("show.quiet.text")} onFlip={(on) => onChange({ quiet_ok: on })} />
      </ul>
      {never && <p className={css.never}>{say("show.never")}</p>}
    </>
  );
}
