"use client";
import { useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { useField } from "@/field";
import { dayOf } from "@taal/store";
import { emptyDays } from "@/device/catchup";
import { arrived, heldBy, useCards, useMinute, useTaal } from "@/device/taal";
import { hours } from "../home/real";
import { ButtonLink, Header, Week } from "../parts";
import { CardLink } from "../card/CardLink";
import { Finished } from "../move/Again";
import { FIRST_LOOK } from "../setup/PersonStep";
import { useClear, useStage } from "../shell/useStage";
import { Unopened } from "../shell/Unopened";
import { useWords } from "../shell/words";
import { dayWords } from "./dates";
import { cycles, ladder, MEASURED, moods, nights, told, weightOff } from "./past";
import { Squares, toldRows } from "./Readings";
import css from "./progress.module.css";

/** How far back the readings are drawn. The list behind goes further. */
const DRAWN_DAYS = 28, LISTED = 40;

/** The weeks, sets, sleep and days gone by, in squares. Behind each drawing is the same thing as a list. */
export function ProgressPage() {
  const { say, language } = useWords(), field = useField(), taal = useTaal(), cards = useCards(), now = useMinute(), column = useRef<HTMLElement>(null);
  const held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]), begun = Boolean(taal.profile?.ready_at);
  const past = useMemo(() => (held && begun ? { weeks: cycles(held, taal.plan), nights: nights(held), moods: moods(held), measured: MEASURED.map((kind) => ({ kind, all: told(held, kind) })).filter((m) => m.all.length > 0), weight: weightOff(held) === "kept" && held.entries.some((e) => e.kind === "weight" && !e.gone), today: dayOf(held.now, held.zone) } : null), [held, begun, taal.plan]);
  // the person's own body stands beside it. Someone new, or a site with no movements yet, sees the film
  const stands = cards.find((c) => c.id === "mountain") ?? cards.find((c) => c.id === "easy_seat");
  const { stage, body } = useStage({ person: begun ? taal.profile!.look ?? FIRST_LOOK.woman : null, first: stands, place: "lake" }), filmed = taal.ready && (!begun || body === "missing" || (arrived(cards) && !stands));
  useClear(stage, column);
  useLayoutEffect(() => { if (field && filmed) void field.go("reeds"); }, [field, filmed]);

  const date = (d: string) => dayWords(d, language), most = Math.max(12, ...(past?.weeks.map((w) => w.sets) ?? [])), some = past && (past.weeks.some((w) => w.count > 0) || past.measured.length > 0 || past.weight);
  const missed = held && begun ? emptyDays(held.entries, dayOf(taal.profile!.ready_at!, held.zone), dayOf(held.now, held.zone)) : [];
  const slept = past?.nights.some((n) => n.hours !== null), felt = past?.moods.some((m) => m.is), worked = past?.weeks.some((w) => w.sets > 0);
  return (
    <div className={css.page}>
      <main id="words" ref={column} className={css.column}>
        <Header className={css.header} to="/home" back="/home" />
        <section className={css.all}>
          {!past ? (taal.ready && !begun ? <h1>{say("move.setup")}</h1> : <Unopened failed={taal.failed} />) : <h1>{say("progress.title")}</h1>}
          {taal.ready && !begun && <><p>{say("move.setup.text")}</p><div className={css.do}><ButtonLink main href="/setup">{say("home.setup")}</ButtonLink></div></>}
          {past && <p>{say(some ? "progress.text" : "progress.empty")}</p>}
          {past && some && <>
            <ol className={css.weeks}>{past.weeks.map((w) => <li key={w.start} data-now={w.now || undefined}><span>{w.now ? say("progress.now") : say("progress.week", { day: date(w.start) })}</span><Week beats={w.beats} size={w.now ? 22 : 15} /><small data-complete={w.complete || undefined}>{say("progress.count", { n: w.count })}{w.complete && <span>, {say("progress.complete")}</span>}</small></li>)}</ol>

            {worked && <Drawing title={say("progress.sets")} text={say("progress.sets.text")} list={past.weeks.map((w) => [say("progress.week", { day: date(w.start) }), say("progress.sets.n", { n: w.sets })])}>
              <div className={css.bricks}>{past.weeks.toReversed().map((w) => <div key={w.start} data-now={w.now || undefined}><span style={{ "--rows": Math.ceil(most / 5) } as React.CSSProperties}>{Array.from({ length: w.sets }, (_, k) => <i key={k} />)}</span><small>{date(w.start)}</small></div>)}</div>
            </Drawing>}

            {slept && <Drawing title={say("progress.sleep")} text={say("progress.sleep.text")} list={past.nights.toReversed().map((n) => [date(n.day), n.hours === null ? say("progress.none") : hours(n.hours, say)])}>
              <div className={css.nights}>{past.nights.map((n) => <span key={n.day}>{Array.from({ length: Math.min(12, Math.ceil(n.hours ?? 0)) }, (_, k) => <i key={k} data-part={n.hours! - k < 0.75 || undefined} />)}{n.hours === null && <i data-none="" />}</span>)}</div>
            </Drawing>}

            {felt && <Drawing title={say("progress.mood")} text={say("progress.mood.text")} list={past.moods.filter((m) => m.is).toReversed().map((m) => [date(m.day), say(`day.log.mood.${m.is!}`)])}>
              <div className={css.moods}>{past.moods.map((m) => <i key={m.day} data-is={m.is ?? undefined} />)}</div>
              <p className={css.key}>{(["low", "okay", "good"] as const).map((m) => <span key={m}><i data-is={m} />{say(`day.log.mood.${m}`)}</span>)}</p>
            </Drawing>}

            {(past.measured.length > 0 || past.weight) && <section className={css.drawing}>
              <h2>{say("progress.readings")}</h2><p>{say("progress.readings.text")}</p>
              {past.measured.map(({ kind, all }) => {
                const l = ladder(all, past.today, DRAWN_DAYS, kind);
                return <Drawing key={kind} under title={say(`progress.${kind}`)} text={l ? say(`progress.${kind}.text`, { n: l.step }) : say("progress.older")} list={toldRows(all.slice(-LISTED), kind, say, language)} note={all.some((r) => r.guess) ? say("progress.guess") : undefined}>{l && <Squares of={l} language={language} />}</Drawing>;
              })}
              {past.weight && <p>{say("progress.weight.kept")}</p>}
            </section>}
          </>}
          {past && held && <Finished held={held} plan={taal.plan} />}
          {past && <div className={css.do}>{missed.length > 0 && <ButtonLink href="/home?catchup">{say("catch.open")}</ButtonLink>}<ButtonLink href="/doctor">{say("progress.doctor")}</ButtonLink><CardLink /></div>}
        </section>
      </main>
    </div>
  );
}

/** `under` is for one of several drawings with one heading above them all. */
function Drawing({ title, text, list, note, under, children }: { title: string; text: string; list: (readonly [string, ReactNode] | string[])[]; note?: string; under?: boolean; children: ReactNode }) {
  const { say } = useWords(), Title = under ? "h3" : "h2";
  return (
    <section className={under ? css.under : css.drawing}>
      <Title>{title}</Title><p>{text}</p>
      <div aria-hidden="true">{children}</div>
      {note && <p className={css.note}>{note}</p>}
      <details><summary>{say("progress.list")}</summary><table><thead><tr><th scope="col">{say("progress.day")}</th><th scope="col">{title}</th></tr></thead><tbody>{list.map(([a, b], n) => <tr key={n}><th scope="row">{a}</th><td>{b}</td></tr>)}</tbody></table></details>
    </section>
  );
}
