"use client";
import { mealNumbers, type MealSlot } from "@taal/rules";
import { dayOf, type PlannedMeal } from "@taal/store";
import { useEffect, useMemo, useRef, useState } from "react";
import table from "../../../content/words/new/meals.json";
import { useField } from "@/field";
import { eatDishes, loggedOf, mealsNow, newMeals, swapDish, swapPlanned, usePlates, wholeOf } from "@/device/meals";
import { personOf } from "@/device/person";
import { heldBy, openTaal, useCards, useFood, useMinute, useTaal } from "@/device/taal";
import { drawingOf, pictureOf } from "@/plate";
import { clockIn, homeClock } from "../home/real";
import { Button, ButtonLink, Header } from "../parts";
import { shortDays } from "../shell/languages";
import { useLight } from "../shell/light";
import { useMore } from "../shell/more";
import { Unopened } from "../shell/Unopened";
import { useClear } from "../shell/useStage";
import { useWords } from "../shell/words";
import { apart, MEALS, rowsOf } from "../week/changes";
import { Changed, mealsWay, useChange } from "../week/Changed";
import { mealPairs } from "../week/pairs";
import css from "./plated.module.css";
import { usePlate } from "./usePlate";
import { daysOf, nextMeal } from "./which";
import { mealLine, noMeals } from "./words";

const NONE: ReadonlySet<string> = new Set();
const tens = (n: number) => Math.round(n / 10) * 10, key = (m: Pick<PlannedMeal, "day" | "slot">) => `${m.day} ${m.slot}`;
const noon = (day: string) => new Date(`${day}T12:00:00Z`), upper = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

/** The real meal on the plate. A tap on a dish shows what it is, and it can be swapped or logged there, or in the list beside it. */
export function PlatedPage() {
  const { say, language } = useWords(), { say: more } = useMore(table), field = useField(), light = useLight(), taal = useTaal(), cards = useCards(), food = useFood(), now = useMinute(), { dishes, failed } = usePlates(), column = useRef<HTMLElement>(null), rows = useRef<HTMLUListElement>(null);
  const held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]), begun = Boolean(taal.profile?.ready_at), kept = taal.store?.meals();
  const week = useMemo(() => (held && begun && dishes && kept ? mealsNow(held, kept, dishes) : null), [held, begun, dishes, kept]), w = week?.is === "week" ? week : null;
  const today = held ? dayOf(held.now, held.zone) : "", [picked, setPicked] = useState<string | null>(null), [open, setOpen] = useState<number | null>(null), [no, setNo] = useState<string | null>(null);
  // the meal it opened with stays, also when its hour passes while somebody reads
  if (w && held && picked === null) setPicked(key(nextMeal(w.meals, today, clockIn(held.now, held.zone), w.times, (m) => wholeOf(taal.entries, m))!));
  const meal = w ? (w.meals.find((m) => key(m) === picked) ?? w.meals[0]) : null;
  const { taps, missing, choose } = usePlate(meal?.parts ?? null, column);
  useClear(useRef(null), column);
  const plain = Boolean(week?.is === "none" || taal.failed || (failed && !dishes) || (taal.ready && !begun));
  useEffect(() => { if (field && plain) void field.go("thali"); }, [field, plain]);
  useEffect(() => choose(open), [open, taps, choose]);

  const { told, tell, run, hush, undo } = useChange(), dayName = shortDays(language), slot = (s: MealSlot) => upper(say(`day.meal.${s}`));
  const o = { counted: Boolean(w?.counted), names: food.dishes, dishes: dishes ?? [] }, logged = meal ? loggedOf(taal.entries, meal) : NONE, all = Boolean(meal?.parts.every((p) => logged.has(p.dish)));
  const whole = useMemo(() => new Set(w ? w.meals.filter((m) => wholeOf(taal.entries, m)).map(key) : []), [w, taal]);
  const make = () => { const r = newMeals(held!, dishes!); if (r.ok) { setNo(null); void openTaal().then((s) => s.saveMeals(r.meals)).catch(() => tell({ is: "failed" })); } else setNo(r.rule); };
  const show = (m: PlannedMeal) => { setPicked(key(m)); setOpen(null); hush(); };
  /** One dish for another, or the whole meal, with the old beside the new. A swap can also make another meal of that day bigger or smaller, and then that one is shown too. */
  const other = (part: number | null) => void run(async () => {
    const s = await openTaal(), was = s.meals(), next = part === null ? swapPlanned(held!, w!.meals, meal!, dishes!) : swapDish(held!, w!.meals, meal!, meal!.parts[part].dish, dishes!); if (!next) return { is: "no", words: say("week.no_swap") };
    if (part === null) setOpen(null);
    await s.saveMeals(next); const after = s.meals();
    const changed = rowsOf(MEALS, w!.meals, after).map((r) => { if (!r.was || !r.now) return r; const [a, b] = apart(r.was.parts, r.now.parts); return { ...r, was: { ...r.was, parts: a }, now: { ...r.now, parts: b } }; });
    return { is: "changed", pairs: mealPairs(changed, (parts) => mealLine({ parts }, o, say), (m) => `${dayName.format(noon(m.day))}, ${say(`day.meal.${m.slot}`)}`), way: mealsWay(s, was, after) };
  });
  const eat = (which: string[], yes: boolean) => { hush(); void openTaal().then((s) => eatDishes(s, held!, w!.meals, meal!, which, yes, dishes!)).then(() => tell((t) => (t?.is === "changed" && !t.way.can() ? null : t))).catch(() => tell({ is: "failed" })); };
  /** From the plate. The same dish once more closes it. */
  const tap = (part: number, y: number) => {
    if (y > (column.current?.lastElementChild?.getBoundingClientRect().top ?? 0) && field?.tall) return; // the words have moved over it
    setOpen(open === part ? null : part); if (open !== part) requestAnimationFrame(() => rows.current?.children[part]?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  };

  // rounded outwards, the way the log rounds
  const numbers = (parts: PlannedMeal["parts"]) => { const n = mealNumbers([{ ...meal!, parts }], personOf(held!), dishes!); return n && { low: Math.floor(n.kcal[0] / 10) * 10, high: Math.ceil(n.kcal[1] / 10) * 10, least: Math.floor(n.protein_g[0]), most: Math.ceil(n.protein_g[1]) }; };
  const picture = (dish: string) => { const d = drawingOf(dish); return <i className={css.small} aria-hidden="true" style={{ backgroundImage: `url(${pictureOf(d.pic, light)})`, backgroundSize: `${100 / d.reach}%` }} />; };

  const plate = (m: PlannedMeal) => {
    const mine = w!.meals.filter((x) => x.day === m.day), sum = mealNumbers(mine, personOf(held!), dishes!), canEat = m.day <= today, canSwap = m.day >= today && !m.entry_id;
    return <>
      <div className={css.days} role="group" aria-label={say("meals.title")}>{daysOf(w!.meals).map((day) => {
        const its = w!.meals.filter((x) => x.day === day), done = its.every((x) => whole.has(key(x))), at = its.find((x) => x.slot === m.slot) ?? its[0];
        return <button key={day} type="button" aria-pressed={day === m.day} data-today={day === today || undefined} onClick={() => show(at)}><span>{dayName.format(noon(day))}</span><i data-done={done || undefined} aria-hidden="true" /></button>;
      })}</div>
      <div className={css.slots} role="group" aria-label={dayName.format(noon(m.day))}>{mine.map((x) => <button key={x.slot} type="button" aria-pressed={x.slot === m.slot} data-done={whole.has(key(x)) || undefined} onClick={() => show(x)}>{picture(x.parts[0].dish)}<span>{slot(x.slot)}</span></button>)}</div>
      <h1>{slot(m.slot)} <small>{homeClock(w!.times[m.slot])}{w!.why[m.slot] && `, ${say("meals.medicine")}`}</small></h1>
      {w!.ask.map((a) => <p key={a} className={css.asks}>{say(a === "two_meal_times" ? "medicine.clash" : "meals.no_time")}</p>)}
      {!missing && taps.length > 0 && <p className={css.hint}>{more("dish.hint")}</p>}
      <ul ref={rows} className={css.dishes}>{m.parts.map((p, part) => {
        const is = open === part, n = is ? numbers([p]) : null, has = logged.has(p.dish);
        return <li key={p.dish} data-open={is || undefined} data-logged={has || undefined}>
          <button type="button" aria-expanded={is} onClick={() => setOpen(is ? null : part)}>{picture(p.dish)}<span>{mealLine({ parts: [p] }, o, say)}{has && <span className="unseen">, {say("meals.eaten")}</span>}</span><b aria-hidden="true" /></button>
          {is && <div className={css.about}>
            {n && <p>{more("dish.about", n)}</p>}
            {canSwap && part === 0 && m.parts.length > 1 && <p>{more("dish.main")}</p>}
            {m.day >= today && m.entry_id && !all && <p>{more("dish.logged")}</p>}
            <div>{canSwap && <Button small onClick={() => other(part)}>{say("week.swap")}</Button>}{canEat && <Button small aria-pressed={has} onClick={() => eat([p.dish], !has)}>{say(has ? "meals.eaten" : "meals.eat")}</Button>}</div>
          </div>}
        </li>;
      })}</ul>
      <div className={css.do}>
        {canEat && <Button main={!all} aria-pressed={all} onClick={() => eat(m.parts.map((p) => p.dish), !all)}>{all ? say("meals.eaten") : more("meal.eat")}</Button>}
        {canSwap && <Button onClick={() => other(null)}>{more("meal.other")}</Button>}
      </div>
      {sum && <p className={css.sum}><b>{dayName.format(noon(m.day))}:</b> {say("meals.day", { low: tens(sum.kcal[0]), high: tens(sum.kcal[1]), least: Math.round(sum.protein_g[0]), most: Math.round(sum.protein_g[1]) })}</p>}
      <p className={css.list}><ButtonLink small href="/meals/list">{more("list.title")}</ButtonLink></p>
    </>;
  };

  const rule = no ?? (week?.is === "none" ? week.rule : null);
  return (
    <div className={css.page}>
      {/* The list says and does the same, so a keyboard and a screen reader have one way through the page and not two. */}
      <div className={css.taps} aria-hidden="true" data-still>{taps.map((t) => <button key={t.part} type="button" tabIndex={-1} style={{ left: t.x, top: t.y, width: t.r * 2, height: t.r * 2 }} onClick={(e) => tap(t.part, e.clientY)} />)}</div>
      <main id="words" ref={column} className={css.column}>
        <Header className={css.header} to="/home" back="/week" />
        <section className={css.all}>
          {taal.ready && !begun ? <><h1>{say("move.setup")}</h1><p>{say("move.setup.text")}</p><div className={css.do}><ButtonLink main href="/setup">{say("home.setup")}</ButtonLink></div></>
            : !week ? <Unopened failed={taal.failed || (failed && "moves")} scene={false} />
            : meal ? plate(meal)
            : <><h1>{say("meals.title")}</h1><p role="status">{say(rule ? noMeals(rule) : "meals.ask")}</p><div className={css.do}>{rule ? <ButtonLink href={rule === "see_someone:screen_2" ? "/you#health" : "/home"}>{say(rule === "see_someone:screen_2" ? "you.health" : "home.go.say")}</ButtonLink> : <Button main onClick={make}>{say("meals.make")}</Button>}</div></>}
          {begun && <Changed told={told} onUndo={undo} />}
        </section>
      </main>
    </div>
  );
}
