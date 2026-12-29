"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { enterExample, inExample, leaveExample, useExample } from "@/device/example";
import { heldBy, openedStore, openTaal, useCards, useFood, useMinute, useTaal, zoneHere } from "@/device/taal";
import { useField } from "@/field";
import { SWITCHES } from "@/switches";
import front from "../../../content/words/new/front.json";
import tourWords from "../../../content/words/new/tour.json";
import { beatsOf } from "../home/real";
import { Button, Header, Week } from "../parts";
import { orEnglish } from "../shell/languages";
import { useMore } from "../shell/more";
import { useStage, useClear } from "../shell/useStage";
import { useWords } from "../shell/words";
import { FIRST_LOOK } from "../setup/PersonStep";
import { exampleDays } from "./days";
import css from "./example.module.css";

/** Fills the example's own store, once. Going out and in again begins it anew. */
let filling: Promise<void> | null = null;
const fill = (make: () => ReturnType<typeof exampleDays>) => (filling ??= (async () => {
  const store = await openTaal(); if (store.profile().ready_at || !inExample()) return;
  const { profile, plan, logs } = make();
  for (const l of logs) await store.add({ kind: l.kind, data: l.data, happened_at: l.at, source: "tap", sure: "said" });
  await store.savePlan(plan); await store.saveProfile(profile);
})().catch((e: unknown) => { filling = null; throw e; }));

/** One tap from the first page: a made-up person's days, with no sign-in and no questions. Everything that is linked here is the app itself. */
export function ExamplePage() {
  const { say, language } = useWords(), { say: more } = useMore(front), { say: tour } = useMore(tourWords), taal = useTaal(), cards = useCards(), food = useFood(), now = useMinute(), mine = useExample(), [no, setNo] = useState(false);
  const field = useField(), words = useRef<HTMLElement>(null), squat = cards.find((c) => c.id === "goblet_squat") ?? cards.find((c) => c.id === "squat");
  const { stage } = useStage({ person: FIRST_LOOK.woman, first: squat, place: "gym" }); useClear(stage, words);
  useEffect(() => {
    if (!enterExample()) return queueMicrotask(() => setNo(true));
    // What is open now is the person's own. It is closed by opening the page anew.
    if (openedStore() === "own") location.reload();
  }, []);
  const name = more("example.name");
  useEffect(() => { if (openedStore() !== "example" || !cards.length) return; void fill(() => exampleDays({ name, now: new Date(), zone: zoneHere(), cards, small: food.small })).catch(() => setNo(true)); }, [cards, food, name, mine]);
  const ready = mine && Boolean(taal.profile?.ready_at), held = useMemo(() => (ready ? heldBy(taal, cards, now) : null), [ready, taal, cards, now]);
  const rows = [
    { id: "lesson", href: "/move/now" }, { id: "day", href: "/home" }, { id: "week", href: "/week" }, ...(SWITCHES.buddy ? [{ id: "buddy", href: "/buddy" }] : []),
  ] as { id: "lesson" | "day" | "week" | "buddy"; href: string }[];
  return (
    <div className={css.page} data-flat={field?.kind === "flat" || undefined} lang={orEnglish(language) === "od" ? "or" : undefined}>
      <main id="words" ref={words} className={css.column}>
        <Header className={css.header} back="/" />
        <section className={css.ask}>
          <h1>{more("example.title")}</h1>
          <p>{more("example.text")}</p>
          {no ? <p role="alert">{say("state.stuck")}</p> : (
            <ul className={css.rows} aria-busy={!held || undefined}>
              {rows.map((r, i) => (
                <li key={r.id} style={{ animationDelay: `${i * 0.07}s` }}>
                  <Link href={r.href} prefetch={false} aria-disabled={!held || undefined} tabIndex={held ? undefined : -1} onClick={(e) => { if (!held) e.preventDefault(); }}>
                    <b>{more(`example.${r.id}`)}</b><span>{r.id === "buddy" && SWITCHES.close ? tour("tour.example.buddy") : more(`example.${r.id}.text`)}</span>
                    {r.id === "week" && held && <Week beats={beatsOf({ held, plan: taal.plan })} size={12} />}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className={css.do}><Button onClick={() => leaveExample("/setup")}>{more("example.yours")}</Button><button type="button" className={css.leave} onClick={() => leaveExample()}>{more("example.leave")}</button></div>
          {!held && !no && <small role="status">{more("example.wait")}</small>}
        </section>
      </main>
    </div>
  );
}
