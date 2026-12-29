"use client";
import { useEffect, useMemo, useState, type RefObject } from "react";
import needsFile from "../../../content/food/needs.json";
import shelfFile from "../../../content/food/shelf.json";
import mealsTable from "../../../content/words/new/meals.json";
import { usePlates } from "@/device/meals";
import { shopping, type Needs, type Shelf, type Thing } from "@/device/shop";
import { useField } from "@/field";
import { drawingOf, pictureOf } from "@/plate";
import meals from "../meals/plated.module.css";
import { usePlate } from "../meals/usePlate";
import { mealLine } from "../meals/words";
import { useLight } from "../shell/light";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import { dinner, type Asha } from "./asha";
import { Wait } from "./Stops";
import css from "./tour.module.css";

const NEEDS = needsFile.needs as unknown as Needs, SHELF = shelfFile as unknown as Shelf, NONE: ReadonlySet<string> = new Set();
/** The whole list is a page of its own. Here it is what this one meal needs, and of that what each dish is made of before anything else. */
const MOST = 6;
const mostOf = (dish: string) => Object.entries(NEEDS[dish] ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0];

/** Tonight's dinner on the app's own plate, dish by dish, and what to buy for it. What is ticked here is kept nowhere. */
export function Plated({ asha, names, column }: { asha: Asha | null; names: Readonly<Record<string, string>>; column: RefObject<HTMLElement | null> }) {
  const { say, language } = useWords(), { say: more } = useMore(mealsTable), field = useField(), light = useLight(), { dishes, failed } = usePlates(), [got, setGot] = useState<ReadonlySet<string>>(NONE), [open, setOpen] = useState<number | null>(null);
  const food = useMemo(() => (asha && dishes ? dinner(asha, dishes) : null), [asha, dishes]), { taps, choose } = usePlate(food?.meal.parts ?? null, column);
  const things = useMemo(() => (food && asha ? shopping([food.meal], asha.today, NEEDS, SHELF, { eaten: () => NONE, past: () => false }).filter((t) => t.aisle !== "home") : []), [food, asha]), main = food?.meal.parts.map((p) => mostOf(p.dish)) ?? [], few = new Set([...things.filter((t) => main.includes(t.id)), ...things.filter((t) => !main.includes(t.id))].slice(0, MOST));
  const none = Boolean(asha && dishes && !food) || failed;
  useEffect(() => { if (field && none) void field.go("thali"); }, [field, none]);
  useEffect(() => choose(open), [open, taps, choose]);
  if (!food) return <div className={css.demo}><Wait /></div>;
  const o = { counted: food.counted, names, dishes: dishes ?? [] }, much = ({ much: m }: Thing) => (!m || !food.counted ? "" : m.unit === "piece" ? String(m.n) : m.unit === "slice" ? more("list.slices", { n: m.n }) : `${m.n} ${say(`unit.${m.unit === "l" ? "litre" : m.unit}`)}`);
  const picture = (dish: string) => { const d = drawingOf(dish); return <i className={meals.small} aria-hidden="true" style={{ backgroundImage: `url(${pictureOf(d.pic, light)})`, backgroundSize: `${100 / d.reach}%` }} />; };
  return (
    <div className={`${css.demo} ${css.plate}`}>
      <div className={css.taps} aria-hidden="true" data-still="">{taps.map((t) => <button key={t.part} type="button" tabIndex={-1} style={{ left: t.x, top: t.y, width: t.r * 2, height: t.r * 2 }} onClick={() => setOpen(open === t.part ? null : t.part)} />)}</div>
      <ul className={css.dishes} data-lit="">{food.meal.parts.map((p, i) => <li key={p.dish}><button type="button" aria-pressed={open === i} onClick={() => setOpen(open === i ? null : i)}>{picture(p.dish)}<span>{mealLine({ parts: [p] }, o, say)}</span></button></li>)}</ul>
      <div className={`${meals.aisle} ${css.buy}`} role="group" aria-labelledby="buy">
        <h2 id="buy">{more("list.title")}</h2>
        <ul>{things.filter((t) => few.has(t)).map((t) => <li key={t.id}><label><input type="checkbox" checked={got.has(t.id)} onChange={(e) => { const on = e.target.checked; setGot((was) => { const now = new Set(was); if (on) now.add(t.id); else now.delete(t.id); return now; }); }} /><i aria-hidden="true" /><span>{SHELF.items[t.id].names[language] ?? SHELF.items[t.id].names.en}</span><b>{much(t)}</b></label></li>)}</ul>
      </div>
    </div>
  );
}
