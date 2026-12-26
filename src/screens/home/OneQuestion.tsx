"use client";
import { USUAL_MEALS } from "@taal/rules";
import { dayOf, type Profile, type Setup } from "@taal/store";
import { useState } from "react";
import type { Held } from "@/device/person";
import { openTaal } from "@/device/taal";
import { Button, ButtonLink } from "../parts";
import form from "../setup/setup.module.css";
import { tooYoung } from "../setup/steps";
import { useWords } from "../shell/words";
import css from "./home.module.css";
import type { LaterId } from "./later";

const MEALS = ["breakfast", "lunch", "dinner"] as const, TALK = ["full", "less", "counts"] as const;
const within = (text: string, low: number, high: number) => { const n = Number(text.replace(",", ".")); return text.trim() && n >= low && n <= high ? n : null; };

/** One question under the day, answered with a tap or two. "Not now" is as easy as an answer. */
export function OneQuestion({ id, held }: { id: LaterId; held: Held }) {
  const { say } = useWords(), { profile: p } = held, medicine = p.medicines.find((m) => m.active && !m.times.length);
  const [meals, setMeals] = useState<NonNullable<Setup["meal_times"]>>({ ...USUAL_MEALS }), [time, setTime] = useState(""), [year, setYear] = useState(""), [cm, setCm] = useState(""), [kg, setKg] = useState(""), [sex, setSex] = useState<Setup["sex"]>(p.setup.sex ?? null);
  const save = async (change?: Partial<Profile>) => { const s = await openTaal(); if (change) await s.saveProfile(change); await s.saveAsked(id, dayOf(held.now, held.zone)); };
  const setup = (change: Partial<Setup>) => save({ setup: { ...p.setup, ...change } });
  const born = within(year, held.now.getFullYear() - 110, held.now.getFullYear()), young = born !== null && tooYoung(born, held.now), tall = within(cm, 100, 250), heavy = within(kg, 20, 400);
  const number = (name: "later.size.cm" | "later.size.kg" | "setup.about.year", value: string, set: (v: string) => void) => <label className={form.field}><span>{say(name)}</span><input inputMode="decimal" autoComplete="off" maxLength={5} value={value} onChange={(e) => set(e.target.value)} /></label>;
  const send = (ready: boolean, what: () => Promise<void>) => <Button small main disabled={!ready} onClick={() => void what()}>{say("later.save")}</Button>;
  return (
    <section className={css.later} aria-labelledby="later">
      <h3 id="later">{say(`later.${id}`, id === "medicine_time" ? { name: medicine?.name ?? "" } : {})}</h3>
      {id === "meals" && <div className={form.times}>{MEALS.map((m) => <label key={m}><span>{say(`later.meals.${m}`)}</span><input type="time" value={meals[m]} onChange={(e) => setMeals({ ...meals, [m]: e.target.value })} /></label>)}</div>}
      {id === "medicine_time" && <div className={form.times}><input type="time" aria-label={say("setup.medicines.time")} value={time} onChange={(e) => setTime(e.target.value)} /></div>}
      {id === "year" && number("setup.about.year", year, setYear)}
      {young && <small role="alert">{say("setup.about.adult")}</small>}
      {id === "size" && <><div className={css.two}>{number("later.size.cm", cm, setCm)}{number("later.size.kg", kg, setKg)}</div><p>{say("later.size.sex")}</p><div className={form.chips} role="group" aria-label={say("later.size.sex")}>{(["woman", "man"] as const).map((x) => <button key={x} type="button" aria-pressed={sex === x} onClick={() => setSex(x)}>{say(`try.${x}`)}</button>)}</div></>}
      {id === "coach" && <div className={form.chips} role="group" aria-labelledby="later">{TALK.map((t) => <button key={t} type="button" onClick={() => void save({ talk_level: t })}>{say(`you.coach.${t}`)}</button>)}</div>}
      <div className={css.do}>
        {id === "health" && <ButtonLink small main href="/you#health">{say("later.health.go")}</ButtonLink>}
        {id === "meals" && send(MEALS.every((m) => meals[m]), () => setup({ meal_times: meals }))}
        {id === "medicine_time" && send(Boolean(time && medicine), () => save({ medicines: p.medicines.map((m) => (m.id === medicine!.id ? { ...m, times: [time] } : m)) }))}
        {id === "year" && send(born !== null && !young, () => save({ birth_year: born! }))}
        {id === "size" && send(Boolean(tall && heavy && sex), () => setup({ height_cm: tall, weight_kg: heavy, sex }))}
        <Button small onClick={() => void save()}>{say("setup.skip")}</Button>
      </div>
    </section>
  );
}
