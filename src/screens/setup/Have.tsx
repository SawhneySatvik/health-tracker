"use client";
import type { PlanItem } from "@taal/store";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import table from "../../../content/words/new/setup.json";
import type { Held } from "@/device/person";
import { openTaal, useFood } from "@/device/taal";
import { SWITCHES } from "@/switches";
import { Button, ButtonLink } from "../parts";
import { shortDays } from "../shell/languages";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import { Changed, planWay, useChange } from "../week/Changed";
import { dayPairs, setupPairs } from "../week/pairs";
import { AgainWords, PlanAgain, type Old } from "../week/PlanAgain";
import css from "./setup.module.css";
import { screenOf } from "./steps";

/** For somebody who is set up already. Nothing is asked again here, and their week only changes after they have seen the old and the new side by side and said yes. `over`: no new week on a day that ended with a danger sign. */
export function Have({ held, plan, over }: { held: Held; plan: PlanItem[]; over: boolean }) {
  const { say, language } = useWords(), { say: ask } = useMore(table), [again, setAgain] = useState(false), { told, run, undo } = useChange(), { words: small } = useFood(), title = useRef<HTMLHeadingElement>(null);
  const open = screenOf(held.profile).slice(0, 6).some((a) => a === null), name = shortDays(language), turn = (to: boolean) => { setAgain(to); scrollTo({ top: 0 }); };
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, [again]);
  const replanned = (old: Old) => void run(async () => {
    const s = await openTaal(), now = s.week(), how = { cards: held.cards, say, small, dayName: (d: string) => name.format(new Date(`${d}T12:00:00Z`)) };
    return { is: "changed", pairs: [...setupPairs(old.setup, s.profile().setup, say), ...dayPairs(old.plan, now, how)], way: planWay(s, old.plan, now, old.setup) };
  });
  if (again) return <>
    <h1 ref={title} tabIndex={-1}><AgainWords which="plan.again" /></h1>
    <p><AgainWords which="plan.again.text" /></p>
    <PlanAgain held={held} plan={plan} onClose={() => turn(false)} onDone={(old) => { replanned(old); turn(false); }} />
  </>;
  return <>
    <h1 ref={title} tabIndex={-1}>{ask("have.title")}</h1>
    <p>{ask("have.text")}</p>
    {open && <p>{say("you.health.open")}</p>}
    <div className={css.do}>
      <ButtonLink main href="/home">{say("move.after.home")}</ButtonLink>
      {over ? null : SWITCHES.replan ? <Button onClick={() => turn(true)}><AgainWords which="plan.again" /></Button> : <ButtonLink href="/you#time">{say("setup.week.change")}</ButtonLink>}
    </div>
    <Link className={css.quiet} href={open ? "/you#health" : "/you"} prefetch={false}>{open ? say("you.health") : ask("have.you")}</Link>
    <Changed here told={told} onUndo={undo} />
  </>;
}
