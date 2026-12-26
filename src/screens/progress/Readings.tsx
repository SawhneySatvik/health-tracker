"use client";
import type { ReactNode } from "react";
import { openTaal } from "@/device/taal";
import { Guess } from "../parts";
import type { Say } from "../shell/words";
import { dayWords } from "./dates";
import type { Ladder, Measured, Told } from "./past";
import css from "./readings.module.css";
import { dateName } from "../shell/languages";

/** What a reading says, without its name: "136/84", "142, fasting", "70.5 kg". */
export const toldWords = (r: Pick<Told, "low" | "high" | "when">, kind: Measured, say: Say) =>
  kind === "pressure" ? `${r.high}/${r.low}` : kind === "weight" ? say("plan.kg", { n: r.high }) : [r.high, r.when && r.when !== "other" && say(`progress.sugar.${r.when}`)].filter(Boolean).join(", ");
const timeWords = (at: string, language: string) => new Intl.DateTimeFormat(dateName(language), { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(`2026-01-01T${at}:00Z`));

/** The rows of the list behind a drawing, the newest first. A guess has its question beside it, as everywhere. */
export const toldRows = (all: readonly Told[], kind: Measured, say: Say, language: string): [string, ReactNode][] => all.toReversed().map((r) => {
  const words = toldWords(r, kind, say);
  return [`${dayWords(r.day, language)}, ${timeWords(r.at, language)}`, r.guess ? <span key={r.id} className={css.guess}>{words} <Guess thing={words} onSure={() => void openTaal().then((s) => s.fix(r.id, {}))} /></span> : words];
});

/**
 * Readings as squares: a column for each, as high as its number, with only the person's own lowest and highest beside it.
 * No goal, no line and no colour says what is good. The newest is in the colour of the text, because it is the one being looked for.
 */
export function Squares({ of: l, language }: { of: Ladder; language: string }) {
  const newest = l.days.findLast((d) => d.marks.length)?.marks.at(-1)?.id;
  return (
    <div className={css.ladder} style={{ "--rows": l.rows } as React.CSSProperties}>
      <span className={css.ends}><b>{l.high}</b>{l.low !== l.high && <b>{l.low}</b>}</span>
      <div className={css.days}>
        {l.days.map((d) => d.marks.length ? d.marks.map((m, n) => (
          <span key={m.id} data-same={n > 0 || undefined} data-new={m.id === newest || undefined} data-guess={m.guess || undefined}>
            {Array.from({ length: m.to - m.from + 1 }, (_, k) => <i key={k} style={{ gridRow: l.rows - m.from - k }} data-between={(k > 0 && k < m.to - m.from) || undefined} />)}
          </span>
        )) : <span key={d.day}><i data-none="" style={{ gridRow: l.rows }} /></span>)}
      </div>
      <small>{dayWords(l.days[0].day, language)}</small><small>{dayWords(l.days.at(-1)!.day, language)}</small>
    </div>
  );
}
