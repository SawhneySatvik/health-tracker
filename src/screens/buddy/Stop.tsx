"use client";
import table from "../../../content/words/new/buddy.json";
import { Button } from "../parts";
import { useMore } from "../shell/more";
import css from "./buddy.module.css";

/** Asks once, and says what it does. For the page behind the link too. */
export function Stop({ sure, busy, onAsk, onStop }: { sure: boolean; busy: boolean; onAsk: (sure: boolean) => void; onStop: () => void }) {
  const { say } = useMore(table);
  return sure ? <div className={css.stop} role="alert"><p>{say("buddy.stop.sure")}</p><div className={css.do}><Button main autoFocus onClick={() => onAsk(false)}>{say("buddy.stop.no")}</Button><Button aria-disabled={busy} onClick={onStop}>{say("buddy.stop.yes")}</Button></div></div>
    : <div className={css.small}><button type="button" onClick={() => onAsk(true)}>{say("buddy.stop")}</button></div>;
}
