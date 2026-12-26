"use client";
import { useId, useState, type ReactNode } from "react";
import { useWords } from "../shell/words";
import { Icon } from "./Icon";
import css from "./parts.module.css";

/** A guess waits for a yes. Until then "Right?" stands beside it. */
export function Guess({ thing, sure, onSure }: { thing: string; sure?: boolean; onSure?: () => void }) {
  const { say } = useWords(), [yes, setYes] = useState(false);
  if (sure || yes) return <span className={css.said}><Icon name="check" size={12} />{say("part.guess.yes")}</span>;
  return <button type="button" className={css.guess} aria-label={say("part.guess.ask", { thing })} onClick={() => { setYes(true); onSure?.(); }}>{say("part.guess")}</button>;
}

/** Kept on this device, not sent yet: a hollow square. */
export function Unsent() {
  const { say } = useWords();
  return <span className={css.unsent}><i aria-hidden="true" />{say("part.unsent")}</span>;
}

/** Opens the reasons under the thing itself, never in a new window. */
export function WhyThis({ reasons, children }: { reasons: readonly string[]; children?: ReactNode }) {
  const { say } = useWords(), [open, setOpen] = useState(false), id = useId();
  return (
    <div className={css.why}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{say("part.why")}<Icon name="more" size={12} /></button>
      <div id={id} className={css.reasons} data-open={open || undefined} inert={!open}>
        <ul>{reasons.map((r) => <li key={r}>{r}</li>)}{children}</ul>
      </div>
    </div>
  );
}
