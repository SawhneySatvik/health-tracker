"use client";
import type { Card } from "@taal/cards";
import { addDays } from "@taal/store";
import { useState, type ReactNode } from "react";
import { useWords } from "../shell/words";
import css from "./week.module.css";
import { dayLine, dayMinutes, reasons, wordsOf, type Planned, type SmallWords } from "./words";
import { shortDays } from "../shell/languages";

type Shown = Planned & { id?: string; state?: string };
/** Seven days. One opens at a time, with what is in it and why. */
export function WeekList({ items, start, today, closed, cards, small, open: first = null, lit, edit, foot, onOpen, onPick }: { items: readonly Shown[]; start: string; today?: string; /** A day whose lines stay as they are, though it isn't past: moving is over for today after a danger sign. */ closed?: string; cards: readonly Card[]; small?: SmallWords; open?: string | null; /** The lines that were changed just now. */ lit?: ReadonlySet<string>; /** What can be done with one line that is still to come. */ edit?: (item: Shown) => ReactNode; foot?: (day: string) => ReactNode; onOpen?: (day: string | null) => void; /** Another line was tapped, or the same one again. */ onPick?: () => void }) {
  const { say, language } = useWords(), [open, setOpen] = useState<string | null>(first), [picked, setPicked] = useState<string | null>(null);
  const flip = (day: string) => { const next = open === day ? null : day; setOpen(next); setPicked(null); onOpen?.(next); };
  const name = shortDays(language);
  return (
    <ol className={css.week}>
      {Array.from({ length: 7 }, (_, n) => addDays(start, n)).map((day) => {
        const mine = items.filter((i) => i.day === day), minutes = dayMinutes(mine, cards), moves = mine.some((i) => i.kind === "move"), done = mine.length > 0 && mine.every((i) => i.state === "done"), why = reasons(mine.filter((i) => i.kind !== "meal").flatMap((i) => i.why), say);
        return (
          <li key={day} data-open={open === day || undefined}>
            <button type="button" aria-expanded={open === day} onClick={() => flip(day)}>
              <b data-today={day === today || undefined}>{name.format(new Date(`${day}T12:00:00Z`))}</b><i data-beat={done ? "done" : moves ? "open" : "rest"} aria-hidden="true" /><span>{dayLine(mine, cards, say)}</span>{minutes > 0 && <small>{say("plan.minutes", { n: minutes })}</small>}
            </button>
            <div className={css.day} inert={open !== day}>
              <div>
                <ul>{mine.map((i, k) => { const w = wordsOf(i, cards, say, small); const can = edit && i.id && i.state === "to_do" && i.kind !== "rest" && (!today || day >= today) && day !== closed, on = can && picked === i.id;
                  return <li key={i.id ?? k} data-done={i.state === "done" || undefined} data-lit={(i.id && lit?.has(i.id)) || undefined}>{can ? <button type="button" aria-expanded={Boolean(on)} onClick={() => { setPicked(on ? null : i.id!); onPick?.(); }}>{w.name}</button> : <span>{w.name}</span>}<small>{w.much}</small>{on && <div className={css.edit}>{edit(i)}</div>}</li>; })}</ul>
                <ul className={css.why}>{why.map((w) => <li key={w}>{w}</li>)}</ul>
                {foot && (!today || day >= today) && foot(day)}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
