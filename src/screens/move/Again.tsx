"use client";
import type { PlanItem } from "@taal/store";
import planWords from "../../../content/words/new/plan.json";
import welcome from "../../../content/words/new/welcome.json";
import type { Held } from "@/device/person";
import { SWITCHES } from "@/switches";
import { ButtonLink } from "../parts";
import { dayWords } from "../progress/dates";
import { cardName } from "../shell/cardName";
import { useMore } from "../shell/more";
import { againItems, workoutsDone } from "./easy";
import css from "./move.module.css";

export function EasyTitle() { return useMore(welcome).say("back.title"); }

/** The workout of one day once more. Only a button where the rules would let it start today. It is loaded anew, so nothing of the last one is left. */
export function DoAgain({ held, plan, day, small }: { held: Held; plan: readonly PlanItem[]; day: string; small?: boolean }) {
  const { say } = useMore(planWords);
  return SWITCHES.replan && !againItems(held, plan, day).bar ? <ButtonLink whole small={small} href={`/move/now?again=${day}`}>{say("again.do")}</ButtonLink> : null;
}
/** The last finished workouts, each with its movements, for the page about progress. */
export function Finished({ held, plan }: { held: Held; plan: readonly PlanItem[] }) {
  const { say, language } = useMore(planWords), all = SWITCHES.replan ? workoutsDone(held) : [];
  if (!all.length) return null;
  const name = (id: string) => { const c = held.cards.find((x) => x.id === id); return c ? cardName(c, language) : null; };
  return (
    <section className={css.finished}>
      <h2>{say("again.title")}</h2>
      <ul>{all.map(({ day, moves }) => <li key={day}><b>{dayWords(day, language)}</b><span>{moves.map(name).filter(Boolean).join(", ")}</span><DoAgain held={held} plan={plan} day={day} small /></li>)}</ul>
    </section>
  );
}
