"use client";
import { onSugarMedicine } from "@taal/rules";
import { dayOf } from "@taal/store";
import { useEffect, useMemo, useRef, useState } from "react";
import needsFile from "../../../content/food/needs.json";
import shelfFile from "../../../content/food/shelf.json";
import table from "../../../content/words/new/meals.json";
import { useField } from "@/field";
import { loggedOf, mealsNow, usePlates, wholeOf } from "@/device/meals";
import { AISLES, gotOf, hasIt, shopping, shopUntil, tick, type Needs, type Over, type Shelf, type Thing } from "@/device/shop";
import { heldBy, useCards, useMinute, useTaal } from "@/device/taal";
import { clockIn } from "../home/real";
import { Button, ButtonLink, Header } from "../parts";
import { dateName } from "../shell/languages";
import { useMore } from "../shell/more";
import { Unopened } from "../shell/Unopened";
import { useClear } from "../shell/useStage";
import { useWords } from "../shell/words";
import css from "./plated.module.css";
import { usePlate } from "./usePlate";
import { isPast, nextMeal } from "./which";
import { noMeals } from "./words";

const SUGAR = new Set(["type_1_diabetes", "type_2_diabetes"]), SWEET = new Set(["sugar", "jaggery"]);
const NEEDS = needsFile.needs as unknown as Needs, SHELF = shelfFile as unknown as Shelf;

/** What the meals still to come need, as it is bought. Made here from the week on this device, and it goes only where somebody shares it. */
export function ShopPage() {
  const { say, language } = useWords(), { say: more } = useMore(table), field = useField(), taal = useTaal(), cards = useCards(), now = useMinute(), { dishes, failed } = usePlates(), column = useRef<HTMLElement>(null);
  const held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]), begun = Boolean(taal.profile?.ready_at), kept = taal.store?.meals();
  const week = useMemo(() => (held && begun && dishes && kept ? mealsNow(held, kept, dishes) : null), [held, begun, dishes, kept]), w = week?.is === "week" ? week : null, today = held ? dayOf(held.now, held.zone) : "";
  const clock = held ? clockIn(held.now, held.zone) : "", over = useMemo<Over>(() => ({ eaten: (m) => loggedOf(taal.entries, m), past: (m) => Boolean(w && isPast(m, today, clock, w.times)) }), [taal, w, today, clock]);
  // A spoon of sugar in the porridge is ours to say to most people, and not to somebody whose sugar a doctor looks after.
  const noSugar = Boolean(held && (onSugarMedicine(held.profile.medicines) || held.profile.concerns.some((c) => c.state !== "gone" && SUGAR.has(c.what))));
  const things = useMemo(() => (w ? shopping(w.meals, today, NEEDS, SHELF, over).filter((t) => !noSugar || !SWEET.has(t.id)) : []), [w, today, over, noSugar]), until = w && shopUntil(w.meals, today, over), id = w ? w.meals[0].day : "", [got, setGot] = useState<ReturnType<typeof gotOf> | null>(null), [note, setNote] = useState<"list.copied" | "list.not" | null>(null);
  const [parts, setParts] = useState<{ dish: string; n: number }[] | null>(null); if (w && held && !parts) setParts(nextMeal(w.meals, today, clockIn(held.now, held.zone), w.times, (m) => wholeOf(taal.entries, m))!.parts);
  usePlate(parts, column); useClear(useRef(null), column);
  const plain = Boolean(week?.is === "none" || taal.failed || (failed && !dishes) || (taal.ready && !begun));
  useEffect(() => { if (field && plain) void field.go("thali"); }, [field, plain]);

  const have = got ?? gotOf(id), name = (t: Thing) => SHELF.items[t.id].names[language] ?? SHELF.items[t.id].names.en;
  const much = ({ much }: Thing) => (!much || !w?.counted ? "" : much.unit === "piece" ? String(much.n) : much.unit === "slice" ? more("list.slices", { n: much.n }) : `${much.n} ${say(`unit.${much.unit === "l" ? "litre" : much.unit}`)}`);
  const day = until && new Intl.DateTimeFormat(dateName(language), { weekday: "long", timeZone: "UTC" }).format(new Date(`${until}T12:00:00Z`));
  /** What isn't ticked yet, or all of it when everything is. */
  const text = () => { const left = things.filter((t) => !hasIt(have, t)), all = left.length ? left : things; return [more("list.title"), ...AISLES.flatMap((a) => { const mine = all.filter((t) => t.aisle === a); return mine.length ? ["", more(`aisle.${a}`), ...mine.map((t) => [name(t), much(t)].filter(Boolean).join(": "))] : []; })].join("\n"); };
  const share = async () => {
    setNote(null); const words = text();
    if ("share" in navigator) try { return await navigator.share({ text: words }); } catch (e) { if ((e as Error).name === "AbortError") return; /* no sheet here after all */ }
    // some browsers have neither, and then it says so
    await (navigator.clipboard?.writeText(words) ?? Promise.reject(new Error("no clipboard"))).then(() => setNote("list.copied"), () => setNote("list.not"));
  };

  return (
    <div className={css.page}>
      <main id="words" ref={column} className={css.column}>
        <Header className={css.header} to="/home" back="/meals" />
        <section className={css.all}>
          {taal.ready && !begun ? <><h1>{say("move.setup")}</h1><p>{say("move.setup.text")}</p><div className={css.do}><ButtonLink main href="/setup">{say("home.setup")}</ButtonLink></div></>
            : !week ? <Unopened failed={taal.failed || (failed && "moves")} scene={false} />
            : !w ? <><h1>{more("list.title")}</h1><p>{say(week.is === "none" && week.rule ? noMeals(week.rule) : "meals.ask")}</p><div className={css.do}><ButtonLink main href="/meals">{say("meals.title")}</ButtonLink></div></>
            : !things.length ? <><h1>{more("list.title")}</h1><p>{more("list.none")}</p><div className={css.do}><ButtonLink main href="/meals">{more("list.back")}</ButtonLink></div></>
            : <>
              <h1>{more("list.title")}</h1>
              <p className={css.asks}>{more("list.text", { day: day ?? "" })}</p>
              <p>{w.counted && `${more("list.about")} `}{more("list.mine")} {more("list.spices")}</p>
              <div className={css.do}><Button main onClick={() => void share()}>{more("list.share")}</Button></div>
              <p role="status" className={css.note}>{note && more(note)}</p>
              {AISLES.map((a) => { const mine = things.filter((t) => t.aisle === a); return mine.length > 0 && (
                <div key={a} className={css.aisle} role="group" aria-labelledby={`aisle-${a}`}>
                  <h2 id={`aisle-${a}`}>{more(`aisle.${a}`)}</h2>
                  <ul>{mine.map((t) => <li key={t.id}><label><input type="checkbox" checked={hasIt(have, t)} onChange={(e) => setGot(tick(id, t, e.target.checked))} /><i aria-hidden="true" /><span>{name(t)}</span><b>{much(t)}</b></label></li>)}</ul>
                </div>
              ); })}
              <p className={css.list}><ButtonLink small href="/meals">{more("list.back")}</ButtonLink></p>
            </>}
        </section>
      </main>
    </div>
  );
}
