"use client";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { useField, type PlaceId } from "@/field";
import { SWITCHES } from "@/switches";
import { Header } from "../parts";
import { useClear } from "../shell/useStage";
import css from "./buddy.module.css";

/** With the flows on, nobody stands behind these words: a page about somebody else, or for a friend, shows no stranger. It is the lake, empty. */
const EMPTY: PlaceId | false = SWITCHES.flows && "shore";

/** Words on one side, a filmed place on the other. `at` says which screen this is: when it changes, its heading takes the focus and is read aloud. */
export function Frame({ place, at, home, beside, children }: { place: PlaceId; at: string; home: string; beside?: ReactNode; children: ReactNode }) {
  const field = useField(), column = useRef<HTMLElement>(null), was = useRef(at);
  useLayoutEffect(() => { if (field) void field.go(EMPTY || place); }, [field, place]);
  useClear(useRef(null), column);
  useEffect(() => { if (was.current === at) return; const first = was.current === "wait"; was.current = at; if (first) return; column.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true }); scrollTo({ top: 0 }); }, [at]);
  return (
    <div className={css.page} data-empty={Boolean(EMPTY) || undefined}>
      <main id="words" ref={column} className={css.column}>
        <Header className={css.header} to={home} back={home}>{beside}</Header>
        <section key={at} className={css.all} aria-busy={at === "wait" || undefined}>{children}</section>
      </main>
    </div>
  );
}
/** Seven squares filling one after another, while an answer is on its way. */
export const Waiting = ({ words }: { words: string }) => <p className={css.waiting} role="status"><span aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ animationDelay: `${i * 0.12}s` }} />)}</span><span className="unseen">{words}</span></p>;
