"use client";
import { addDays, dayOf, type PlanItem, type Profile } from "@taal/store";
import { useMemo, useState } from "react";
import table from "../../../content/words/new/plan.json";
import { cycleStart, remake, type Held } from "@/device/person";
import { openTaal } from "@/device/taal";
import { Button } from "../parts";
import { weightOff } from "../progress/past";
import form from "../setup/setup.module.css";
import { shortDays } from "../shell/languages";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import css from "./again.module.css";
import { dayLine, dayMinutes } from "./words";

type Setup = Profile["setup"];
const GOALS = ["move", "stronger", "lose", "calm", "manage"] as const, PLACES = ["home", "gym", "outside"] as const, DAYS = [1, 2, 3, 4, 5, 6, 7], MINUTES = [10, 15, 20, 30, 45, 60];
export interface Old { plan: PlanItem[]; setup: Setup }

/** Other days, minutes, place or goal, with the week as it is and as it would be beside each other. Nothing changes before the yes, and what is done stays. */
export function PlanAgain({ held, plan, onDone, onClose }: { held: Held; plan: PlanItem[]; onDone: (old: Old) => void; onClose: () => void }) {
  const { say } = useWords(), { say: more, language } = useMore(table), old = held.profile.setup, [now, set] = useState<Partial<Setup>>({}), [state, setState] = useState<"" | "saving" | "failed">("");
  const setup = { ...old, ...now }, today = dayOf(held.now, held.zone), start = cycleStart(held), small = held.cards.length > 0;
  const next = useMemo(() => (small ? remake({ ...held, profile: { ...held.profile, setup: { ...held.profile.setup, ...now } } }, plan) : plan), [held, now, plan, small]);
  const days = Array.from({ length: 7 }, (_, n) => addDays(start, n)).filter((d) => d >= today), name = shortDays(language);
  const line = (all: PlanItem[], day: string) => { const mine = all.filter((i) => i.day === day), n = dayMinutes(mine, held.cards); return { words: dayLine(mine, held.cards, say), minutes: n ? say("plan.minutes", { n }) : "" }; };
  const rows = days.map((day) => { const a = line(plan, day), b = line(next, day); return { day, a, b, other: a.words !== b.words || a.minutes !== b.minutes }; }), same = !rows.some((r) => r.other);
  const chips = <T extends string | number>(title: string, all: readonly T[], on: T | undefined, word: (t: T) => string, tap: (t: T) => void) => (
    <><h2>{title}</h2><div className={form.chips} role="group" aria-label={title}>{all.map((t) => <button key={t} type="button" aria-pressed={t === on} onClick={() => tap(t)}>{word(t)}</button>)}</div></>
  );
  const yes = async () => {
    setState("saving");
    try { const s = await openTaal(), was = s.week(); await s.saveProfile({ setup: { ...s.profile().setup, ...now } }); await s.savePlan(remake({ ...held, profile: s.profile(), entries: s.all() }, was)); onDone({ plan: was, setup: old }); } catch { setState("failed"); }
  };
  return (
    <div className={css.again}>
      {chips(say("setup.time.days"), DAYS, setup.days, String, (d) => set({ ...now, days: d }))}
      {chips(say("setup.time.minutes"), MINUTES, setup.minutes, String, (minutes) => set({ ...now, minutes }))}
      {chips(say("setup.place"), PLACES, setup.place, (p) => say(`setup.place.${p}`), (place) => set({ ...now, place }))}
      {/* Losing weight is no choice here while talk of weight is off, unless it is what they have. */}
      {chips(say("setup.goal"), GOALS.filter((g) => g !== "lose" || old.goal === "lose" || !weightOff(held)), setup.goal, (g) => say(`setup.goal.${g}`), (goal) => set({ ...now, goal }))}
      <table className={css.both}>
        <thead><tr><td /><th scope="col">{more("plan.now")}</th><th scope="col">{more("plan.new")}</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.day} data-other={r.other || undefined}><th scope="row">{name.format(new Date(`${r.day}T12:00:00Z`))}</th><td>{r.a.words}{r.a.minutes && <small>{r.a.minutes}</small>}</td><td>{r.b.words}{r.b.minutes && <small>{r.b.minutes}</small>}</td></tr>)}</tbody>
      </table>
      <p role="status" className={css.same}>{state === "failed" ? more("plan.failed") : same ? more("plan.same") : ""}</p>
      <div className={css.do}><Button main disabled={same || state === "saving"} onClick={() => void yes()}>{more("plan.yes")}</Button><Button onClick={onClose}>{more("plan.keep")}</Button></div>
    </div>
  );
}
export function AgainWords({ which }: { which: "plan.again" | "plan.again.text" }) { return useMore(table).say(which); }
