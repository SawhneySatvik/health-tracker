"use client";
import type { ReactNode } from "react";
import { SLOTS, type Close } from "@/buddy/lists";
import type { Shown } from "@/buddy/shapes";
import table from "../../../content/words/new/buddy.json";
import { squares } from "../parts/Icon";
import { webName } from "../shell/languages";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import css from "./buddy.module.css";

/** Drawn square by square, like everything of ours: the moon, a bowl, a tablet, and somebody with their arms up. */
const DRAWN: Record<Close, readonly string[]> = {
  sleep: ["....###.....", "..####......", ".####.......", ".###........", "####........", "####........", "####........", "#####......#", ".#####...##.", ".##########.", "..########..", "....####...."],
  meals: ["...#...#....", "....#...#...", "...#...#....", "............", "############", "############", ".##########.", ".##########.", "..########..", "...######...", "............", "..########.."],
  meds: ["............", "............", "...######...", ".####.#####.", ".####.#####.", "#####.######", "#####.######", ".####.#####.", ".####.#####.", "...######...", "............", "............"],
  workout: ["#..........#", "##..####..##", ".##.####.##.", "..##.##.##..", "...######...", "....####....", "....####....", "....####....", "...##..##...", "...##..##...", "..##....##..", "..##....##.."],
};

/**
 * Today as a small story: how the night was, what they ate, their medicines, and how they moved. Whole sentences, and only of what is shown.
 * Where nothing is written down yet, that is all it says. It is never called missed, and never coloured.
 */
export function Day({ shown }: { shown: Pick<Shown, Close> }) {
  const { say, language } = useMore(table), { say: word } = useWords(), { workout, meals, sleep, meds } = shown, stop = ["hi", "bn", "od"].includes(language) ? "।" : ".";
  const all = (names: readonly string[]) => new Intl.ListFormat(webName(language), { type: "conjunction" }).format(names), none = (part: Close) => <><b>{say(`day.${part}`)}</b>{say("day.none")}</>;
  const long = (n: number) => word(n > 1 ? "setup.did.minutes" : "plan.minutes", { n });
  const lines: [Close, ReactNode, boolean?][] = [
    ...(sleep === undefined ? [] : [["sleep", sleep === null ? none("sleep") : say("day.slept", { time: word("day.hours.whole", { h: sleep }) })] as [Close, ReactNode]]),
    ...(meals === undefined ? [] : [["meals", meals === null ? none("meals") : SLOTS.flatMap((s) => (meals[s] ? [say(`day.${s}`, { dishes: all(meals[s].map((d) => d.name)) })] : [])).map((s) => <span key={s}>{s}</span>)] as [Close, ReactNode]]),
    ...(meds === undefined ? [] : [["meds", meds === null ? none("meds") : <><b>{say("day.meds")}</b>{say("day.taken", meds)}</>] as [Close, ReactNode]]),
    ...(workout === undefined ? [] : [["workout", workout === null ? none("workout") : <>
      {workout.on && <span className={css.going}><i aria-hidden="true" />{say("day.on")}</span>}
      {workout.names.length > 0 && <span>{all([...workout.names, ...(workout.more ? [say("day.more", { n: workout.more })] : [])])}{stop}</span>}
      {(workout.minutes > 0 || workout.reps > 0) && <span>{[workout.minutes > 0 && say("day.about", { time: long(workout.minutes) }), workout.reps > 0 && say("day.reps", { n: workout.reps })].filter(Boolean).join(" ")}</span>}
    </>] as [Close, ReactNode]]),
  ];
  if (!lines.length) return null;
  return <ul className={css.day}>{lines.map(([part, text]) => <li key={part} data-part={part}><svg viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true"><path d={squares(DRAWN[part])} /></svg><div>{text}</div></li>)}</ul>;
}
