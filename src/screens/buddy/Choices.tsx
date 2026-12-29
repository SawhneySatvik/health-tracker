"use client";
import type { ReactNode } from "react";
import { FIRST, SHOWS } from "@/buddy/lists";
import type { Show } from "@/buddy/shapes";
import table from "../../../content/words/new/buddy.json";
import { useMore } from "../shell/more";
import { Flip } from "./Flip";
import { neverSees } from "./never";
import css from "./buddy.module.css";

export interface Chosen { shows: Show[]; quiet_ok: boolean }
/** The four things of their days that may be shown, and whether they may be told after three quiet days. Below them stands what is never shown, by what is on right now. `children`: the four of today, once somebody has said yes. */
export function Choices({ chosen, busy, never = true, onChange, onTick, children }: { chosen: Chosen; busy?: boolean; /** Off where it is said beside a picture of it. */ never?: boolean; onChange: (change: Partial<Chosen>) => void; /** Says only the one thing that was tapped, where somebody is there already. Without it the whole list is said. */ onTick?: (show: Show, on: boolean) => void; children?: ReactNode }) {
  const { say, language } = useMore(table);
  return (
    <>
      <ul className={css.flips}>
        {FIRST.map((s) => <Flip key={s} busy={busy} on={chosen.shows.includes(s)} name={say(`show.${s}`)} text={say(`show.${s}.text`)} onFlip={(on) => (onTick ? onTick(s, on) : onChange({ shows: SHOWS.filter((x) => (x === s ? on : chosen.shows.includes(x))) }))} />)}
        <Flip busy={busy} on={chosen.quiet_ok} name={say("show.quiet")} text={say("show.quiet.text")} onFlip={(on) => onChange({ quiet_ok: on })} />
      </ul>
      {children}
      {never && <p className={css.never}>{neverSees("show", chosen.shows, language)}</p>}
    </>
  );
}
