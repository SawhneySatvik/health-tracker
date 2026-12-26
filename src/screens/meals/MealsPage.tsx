"use client";
import { mealNumbers, type MealSlot } from "@taal/rules";
import { addDays, dayOf, type PlannedMeal } from "@taal/store";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useField } from "@/field";
import { eatMeal, mealsNow, newMeals, swapPlanned, uneatMeal, usePlates } from "@/device/meals";
import { personOf } from "@/device/person";
import { heldBy, openTaal, useCards, useFood, useMinute, useTaal } from "@/device/taal";
import { homeClock } from "../home/real";
import { Button, ButtonLink, LightSwitch, Mark } from "../parts";
import { useClear } from "../shell/useStage";
import { Unopened } from "../shell/Unopened";
import { useWords } from "../shell/words";
import css from "./meals.module.css";
import { dayMeals, mealLine, noMeals } from "./words";

/** Seven days of meals for someone who asked. One tap swaps a meal, one tap says it was eaten. */
export function MealsPage() {
  const { say, language } = useWords(), field = useField(), taal = useTaal(), cards = useCards(), food = useFood(), now = useMinute(), { dishes, failed } = usePlates(), column = useRef<HTMLElement>(null);
  const held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]), begun = Boolean(taal.profile?.ready_at), kept = taal.store?.meals();
  const week = useMemo(() => (held && begun && dishes && kept ? mealsNow(held, kept, dishes) : null), [held, begun, dishes, kept]);
  const today = held ? dayOf(held.now, held.zone) : "", [picked, setPicked] = useState<string | null | undefined>(undefined), open = picked === undefined ? today : picked, [stuck, setStuck] = useState<{ key: string; rule?: string } | null>(null);
  useClear(useRef(null), column);
  useLayoutEffect(() => { if (field) void field.go("thali"); }, [field]);

  const save = async (meals: PlannedMeal[]) => (await openTaal()).saveMeals(meals), key = (m: PlannedMeal) => `${m.day} ${m.slot}`;
  const make = () => { const r = newMeals(held!, dishes!); if (r.ok) { setStuck(null); setPicked(undefined); void save(r.meals); } else setStuck({ key: "", rule: r.rule }); };
  const swap = (m: PlannedMeal) => { if (week?.is !== "week") return; const next = swapPlanned(held!, week.meals, m, dishes!); setStuck(next ? null : { key: key(m) }); if (next) void save(next); };
  const eat = async (m: PlannedMeal) => { const s = await openTaal(); if (week?.is === "week" && !s.meals().find((x) => key(x) === key(m))?.entry_id) await s.saveMeals(week.meals); await (m.entry_id ? uneatMeal(s, m) : eatMeal(s, held!, m, dishes!)); };
  const dayName = new Intl.DateTimeFormat(language === "hi" ? "hi-IN" : "en-IN", { weekday: "short", timeZone: "UTC" }), slot = (s: MealSlot) => { const w = say(`day.meal.${s}`); return w.charAt(0).toUpperCase() + w.slice(1); };

  const list = (meals: PlannedMeal[], w: Extract<typeof week, { is: "week" }>) => Array.from({ length: 7 }, (_, n) => addDays(meals[0].day, n)).map((day) => {
    const mine = meals.filter((m) => m.day === day), sum = mealNumbers(mine, personOf(held!), dishes!), all = mine.every((m) => m.entry_id);
    return (
      <li key={day} data-open={open === day || undefined}>
        <button type="button" aria-expanded={open === day} onClick={() => { setPicked(open === day ? null : day); setStuck(null); }}><b data-today={day === today || undefined}>{dayName.format(new Date(`${day}T12:00:00Z`))}</b><i data-done={all || undefined} aria-hidden="true" /><span>{dayMeals(mine, food.dishes)}</span></button>
        <div className={css.day} inert={open !== day}><div>
          <ul>{mine.map((m) => (
            <li key={m.slot} data-eaten={m.entry_id ? "" : undefined}>
              <h3>{slot(m.slot)} <small>{homeClock(w.times[m.slot])}{w.why[m.slot] && `, ${say("meals.medicine")}`}</small></h3>
              <p>{mealLine(m, { counted: w.counted, names: food.dishes, dishes: dishes! }, say)}</p>
              {day <= today && <Button small aria-pressed={Boolean(m.entry_id)} onClick={() => void eat(m)}>{say(m.entry_id ? "meals.eaten" : "meals.eat")}</Button>}
              {day >= today && !m.entry_id && <Button small onClick={() => swap(m)}>{say("week.swap")}</Button>}
              {stuck?.key === key(m) && <p role="status" className={css.no}>{say("week.no_swap")}</p>}
            </li>))}</ul>
          {sum && <p className={css.sum}>{say("meals.day", { low: tens(sum.kcal[0]), high: tens(sum.kcal[1]), least: Math.round(sum.protein_g[0]), most: Math.round(sum.protein_g[1]) })}</p>}
        </div></div>
      </li>
    );
  });

  const rule = stuck?.rule ?? (week?.is === "none" ? week.rule : null);
  return (
    <div className={css.page}>
      <main id="words" ref={column} className={css.column}>
        <header className={css.header}><Mark href="/home" /><LightSwitch /></header>
        <section className={css.all}>
          {taal.ready && !begun ? <><h1>{say("move.setup")}</h1><p>{say("move.setup.text")}</p><div className={css.do}><ButtonLink main href="/setup">{say("home.setup")}</ButtonLink></div></>
            : !week ? <Unopened failed={taal.failed || (failed && "moves")} scene={false} />
            : week.is === "none" ? <><h1>{say("meals.title")}</h1><p role="status">{say(rule ? noMeals(rule) : "meals.ask")}</p><div className={css.do}>{rule ? <ButtonLink href={rule === "see_someone:screen_2" ? "/setup" : "/home"}>{say(rule === "see_someone:screen_2" ? "home.setup" : "home.go.say")}</ButtonLink> : <Button main onClick={make}>{say("meals.make")}</Button>}</div></>
            : <><h1>{say("meals.title")}</h1><p>{say("meals.text")}</p>{week.ask.map((a) => <p key={a} className={css.asks}>{say(a === "two_meal_times" ? "medicine.clash" : "meals.no_time")}</p>)}<ol className={css.week}>{list(week.meals, week)}</ol></>}
        </section>
      </main>
    </div>
  );
}
const tens = (n: number) => Math.round(n / 10) * 10;
