"use client";
import { useState } from "react";
import type { Came, Nudge, Shown } from "@/buddy/shapes";
import table from "../../../content/words/new/buddy.json";
import lines from "../../../content/words/new/nudges.json";
import { Button } from "../parts";
import { dayWords } from "../progress/dates";
import { useMore } from "../shell/more";
import { offered } from "./offered";
import css from "./buddy.module.css";

/** How many of the ones that came in are shown. The rest have been read. */
const LAST = 3;
/** What came in, newest first, and the ready-made lines to send. There is no place to type, on either side. */
export function Nudges({ name, them, came, can, left, hush, onSend }: { name: string; them: Shown | null; came: readonly Came[]; can: readonly Nudge[]; left: number; /** A danger sign came today: what came in waits until tomorrow. */ hush?: boolean; /** True when it went. */ onSend: (what: Nudge) => Promise<boolean> }) {
  const { say, language } = useMore(table), { say: line } = useMore(lines), [busy, setBusy] = useState(false), [sent, setSent] = useState<Nudge | null>(null);
  const today = came.length ? came[0].day : "", shown = hush ? [] : came.slice(0, LAST), all = offered(can, them, shown), quiet = Boolean(them?.quiet);
  const send = async (what: Nudge) => { if (busy) return; setBusy(true); setSent(null); if (await onSend(what)) setSent(what); setBusy(false); };
  return (
    <>
      {shown.length > 0 && <section className={css.came}><h2>{say("buddy.came", { name })}</h2><ul>{shown.map((n) => <li key={n.id} data-new={!n.seen || undefined}><span>{line(`nudge.${n.what}`)}</span>{n.day !== today && <small>{dayWords(n.day, language, { weekday: "long" })}</small>}</li>)}</ul></section>}
      <section className={css.send}>
        <h2>{say("buddy.nudge", { name })}</h2>
        {quiet && <p>{say("buddy.quiet")}</p>}
        {left > 0 && <div className={css.lines}>{all.map((n, i) => <Button key={n} main={quiet && i === 0} aria-disabled={busy} data-sent={sent === n || undefined} onClick={() => void send(n)}>{line(`nudge.${n}`)}</Button>)}</div>}
        <p className={css.left} role="status">{sent && <><i aria-hidden="true" />{say("buddy.sent")}. </>}{left > 0 ? say("buddy.left", { n: left }) : say("buddy.why.enough")}</p>
      </section>
    </>
  );
}
