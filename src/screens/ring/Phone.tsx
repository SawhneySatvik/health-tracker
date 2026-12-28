"use client";
import { useState } from "react";
import { first, next, type Turn } from "@/ring/call";
import table from "../../../content/words/new/ring.json";
import { Button } from "../parts";
import { useMore } from "../shell/more";
import css from "./ring.module.css";

const ANSWERS = ["yes", "not_today", "stop", "hurt"] as const;
/** A call as it would go, written down line by line. The same rules decide as in a real one, and nothing leaves this page. */
export function Phone() {
  const { say, language } = useMore(table), [log, setLog] = useState<{ mine: boolean; text: string }[]>([]), [how, setHow] = useState<Turn["how"]>(null);
  const said = (t: Turn, mine: string | null) => { setLog((l) => [...(mine ? [...l, { mine: true, text: mine }] : []), ...t.say.map((text) => ({ mine: false, text }))]); setHow(t.how); };
  return (
    <section className={css.phone} aria-labelledby="ring-try">
      <h2 id="ring-try">{say("ring.try")}</h2><p>{say("ring.try.text")}</p>
      <ol className={css.log} role="log" aria-live="polite">{log.map((l, i) => <li key={i} data-mine={l.mine || undefined}>{l.text}</li>)}</ol>
      {!log.length ? <div className={css.do}><Button small main onClick={() => said(first(language), null)}>{say("ring.answer")}</Button></div>
        : how ? <div className={css.end}><p role="status">{say("ring.over")}</p><Button small onClick={() => { setLog([]); setHow(null); }}>{say("ring.once_more")}</Button></div>
        : <div className={css.do}>{ANSWERS.map((a) => <Button key={a} small onClick={() => { const words = say(`ring.say.${a}`); said(next({ words }, language, 0), words); }}>{say(`ring.say.${a}`)}</Button>)}</div>}
    </section>
  );
}
