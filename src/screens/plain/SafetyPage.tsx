"use client";
import Link from "next/link";
import { useMemo } from "react";
import table from "../../../content/words/new/safety.json";
import { SWITCHES } from "@/switches";
import { Cells, Icon, type Cell } from "../parts";
import { useMore } from "../shell/more";
import { Part, Plain } from "./Plain";
import { MEASURED, safetyParts } from "./pages";
import css from "./plain.module.css";

const WIDE = 25;
/** One square for each sentence that was tried. The lit ones are those the words beside it speak of. */
function Tries({ n, all }: { n: number; all: number }) {
  const cell = useMemo<Cell>(() => (x, y) => { const at = y * WIDE + x; return at >= all ? [0, false] : at < n ? [1, true] : [.22, false]; }, [n, all]);
  return <Cells columns={WIDE} rows={Math.ceil(all / WIDE)} size={8} gap={3} cell={cell} moving={false} />;
}

/** /safety: what the danger check does and misses, the two numbers, and what Taal is not. */
export function SafetyPage() {
  const { say } = useMore(table), { despair, wrong, languages } = MEASURED;
  const numbers = <>
    <div className={css.tries}>
      <figure><Tries n={despair.found} all={despair.all} /><figcaption><b>{say("safety.misses.found", { n: despair.found, all: despair.all })}</b>{say("safety.misses.found.text", { off: despair.offline })}</figcaption></figure>
      <figure><Tries n={wrong.stopped} all={wrong.all} /><figcaption><b>{say("safety.misses.wrong", { n: wrong.stopped, all: wrong.all })}</b>{say("safety.misses.wrong.text")}</figcaption></figure>
    </div>
    <small className={css.fine}>{say("safety.misses.how", { n: languages })}</small>
  </>;
  return (
    <Plain here="/safety" place="reeds" title={say("safety.title")} lead={say("safety.lead")}>
      <div className={css.calls}>
        <a href="tel:112"><b><Icon name="call" size={26} />112</b><span>{say("safety.112")}</span></a>
        <a href="tel:14416"><b><Icon name="call" size={26} />14416</b><span>{say("safety.14416")}</span></a>
      </div>
      {safetyParts(SWITCHES).map((s) => <Part key={s.title} id={s.title.split(".")[1]} title={say(s.title)} lines={s.lines.map((l) => say(l, { n: languages }))} not={s.title === "safety.not"} first={s.title === "safety.misses" && numbers}>{s.title === "safety.does" && SWITCHES.amma && <p><Link href="/you#amma" prefetch={false}>{say("safety.does.go")}</Link></p>}</Part>)}
    </Plain>
  );
}
