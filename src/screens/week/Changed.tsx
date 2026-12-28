"use client";
import type { DeviceStore, PlanItem, PlannedMeal, Profile } from "@taal/store";
import { useEffect, useRef, useState } from "react";
import table from "../../../content/words/new/changes.json";
import { Button } from "../parts";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import css from "./changed.module.css";
import { LINES, MEALS, undone } from "./changes";
import type { Pair, Side } from "./pairs";

/** The way back from a change. `can` is asked each time the page is drawn: once something else has changed the same list, it can't be had whole, and no Undo is offered. */
export interface Way { can: () => boolean; /** False when it was too late. */ back: () => Promise<boolean> }
export type Told = { is: "changed"; pairs: Pair[]; /** Who did it, when it wasn't the person. */ title?: string; way: Way } | { is: "back" } | { is: "late" } | { is: "failed" } | { is: "no"; words: string };

/** Back to the plan as it was, and to the answers of setup that were changed with it. Whatever was ticked in between stays ticked. */
export function planWay(s: DeviceStore, before: PlanItem[], after: PlanItem[], setup?: Partial<Profile["setup"]>): Way {
  const plan = () => undone(LINES, before, after, s.week());
  return { can: () => Boolean(plan()), back: async () => { const old = plan(); if (!old) return false; await Promise.all([setup && s.saveProfile({ setup: { ...s.profile().setup, ...setup } }), s.savePlan(old)]); return true; } };
}
/** Back to the meals as they were, on the device and not only on the page. */
export function mealsWay(s: DeviceStore, before: PlannedMeal[], after: PlannedMeal[]): Way {
  const meals = () => undone(MEALS, before, after, s.meals());
  return { can: () => Boolean(meals()), back: async () => { const old = meals(); if (!old) return false; await s.saveMeals(old); return true; } };
}

/** One change at a time, told until the next one or until the page is left. `run` saves something and gives back what it did. */
export function useChange() {
  const [told, tell] = useState<Told | null>(null), busy = useRef(false);
  const run = async (save: () => Promise<Told | null>) => { if (busy.current) return; busy.current = true; try { tell(await save()); } catch { tell({ is: "failed" }); } finally { busy.current = false; } };
  return { told, tell, run, /** The next tap somewhere else: a short answer has been read by then, and only a way back stays. */ hush: () => tell((t) => (t?.is === "changed" ? t : null)), undo: () => { if (told?.is === "changed") void run(async () => ((await told.way.back()) ? { is: "back" } : { is: "late" })); } };
}

const FEW = 2;
/**
 * The old and the new side by side, with one way back. It stays at the bottom edge of the screen while the page moves behind it, because what was tapped can be anywhere on a long page.
 * It says what it can't do in the same place, so that there is one place to look at. `here`: right under what was tapped instead, where there is only one place to tap.
 */
export function Changed({ told, onUndo, here }: { told: Told | null; onUndo: () => void; here?: boolean }) {
  const { say } = useWords(), { say: more } = useMore(table), box = useRef<HTMLElement>(null), [whole, setWhole] = useState<Told | null>(null);
  // the button that was tapped is often gone by now, and somebody who uses the keyboard would be thrown back to the top
  useEffect(() => { if (told && (!document.activeElement || document.activeElement === document.body)) box.current?.focus({ preventScroll: true }); if (told && here) box.current?.scrollIntoView({ block: "nearest" }); }, [told, here]);
  const changed = told?.is === "changed" ? told : null, can = changed?.way.can() ?? false, pairs = changed ? (whole === told ? changed.pairs : changed.pairs.slice(0, FEW)) : [], rest = (changed?.pairs.length ?? 0) - pairs.length;
  const words = !told ? "" : told.is === "changed" ? (told.title ?? say("week.changed")) : told.is === "no" ? told.words : more(`changed.${told.is}`);
  const side = (s: Side | null, none: string) => (s ? <>{s.name}{s.more && <small>{s.more}</small>}</> : none), aloud = (s: Side | null, none: string) => (s ? [s.name, s.more].filter(Boolean).join(", ") : none);
  return (
    <aside ref={box} tabIndex={-1} className={css.changed} data-is={told?.is} data-here={here || undefined} data-whole={(changed && whole === told) || undefined} aria-label={say("week.changed")}>
      <div className={css.top}>
        <p role="status">{words}{changed && <span className="unseen"> {changed.pairs.slice(0, FEW).map((p) => `${more("changed.before")}: ${aloud(p.was, more("changed.none"))}. ${more("changed.now")}: ${aloud(p.now, more("changed.gone"))}.`).join(" ")}</span>}</p>
        {can && <Button small onClick={onUndo}>{say("week.undo")}</Button>}
      </div>
      {changed && <table>
        <thead><tr><th scope="col">{more("changed.before")}</th><th scope="col">{more("changed.now")}</th></tr></thead>
        <tbody>{pairs.map((p) => <tr key={p.id}><td>{side(p.was, more("changed.none"))}</td><td>{side(p.now, more("changed.gone"))}</td></tr>)}</tbody>
      </table>}
      {rest > 0 && <button type="button" className={css.rest} onClick={() => setWhole(told)}>{say("plan.more", { n: rest })}</button>}
    </aside>
  );
}
