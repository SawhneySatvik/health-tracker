"use client";
import { useWords, type WordKey } from "../shell/words";
import css from "./parts.module.css";

export type Beat = "done" | "rest" | "open";
/** Always seven, felt as 3, 2, 2. */
export type Beats = readonly [Beat, Beat, Beat, Beat, Beat, Beat, Beat];

const NAMES: Record<Beat, WordKey> = { done: "part.beat.done", rest: "part.beat.rest", open: "part.beat.open" };
/** Rest is one of the beats, so it counts. */
export const beaten = (beats: Beats) => beats.filter((b) => b !== "open").length;

/** Filled is done, dotted is rest, outline is to come. */
export function Week({ beats, size = 14 }: { beats: Beats; size?: number }) {
  const { say } = useWords();
  const label = `${say("part.week", { done: beaten(beats) })}: ${beats.map((b) => say(NAMES[b])).join(", ")}`;
  return (
    <span className={css.week} role="img" aria-label={label} style={{ "--beat": `${size}px` } as React.CSSProperties}>
      {beats.map((beat, i) => <i key={i} data-beat={beat} />)}
    </span>
  );
}
