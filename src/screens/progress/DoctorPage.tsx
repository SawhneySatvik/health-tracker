"use client";
import { dayOf } from "@taal/store";
import { useMemo } from "react";
import { heldBy, useCards, useMinute, useTaal, zoneHere } from "@/device/taal";
import { hours } from "../home/real";
import { Button, LightSwitch, Mark } from "../parts";
import { Unopened } from "../shell/Unopened";
import { useWords, type Say } from "../shell/words";
import { needsDoctor, screenOf } from "../setup/steps";
import { bodyName } from "../week/words";
import { spotName } from "../pain/name";
import { dayWords } from "./dates";
import { cycles, doses, ladder, MEASURED, nights, pains, readings, told as toldOf, weightOff, type Reading } from "./past";
import { Squares, toldWords } from "./Readings";
import css from "./doctor.module.css";

const DRAWN_DAYS = 14;
const readingWords = (r: Reading["words"], say: Say) => (r.kind === "weight" ? say("day.log.weight", { n: r.kg }) : r.kind === "pressure" ? say("day.log.pressure", { high: r.high, low: r.low }) : say("day.log.sugar", { n: toldWords({ low: r.mg_dl, high: r.mg_dl, when: r.when as "other" }, "sugar", say) }));

/** One plain page to print, or to show on the phone. It holds what the person told, in their order of use to a doctor, and no conclusions. */
export function DoctorPage() {
  const { say, language } = useWords(), taal = useTaal(), cards = useCards(), now = useMinute(), held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]), p = taal.profile;
  if (!held || !p) return <div className={css.page}><header className={css.header}><Mark href="/home" /><LightSwitch /></header><main id="words"><Unopened failed={taal.failed} /></main></div>;
  const date = (d: string) => dayWords(d, language);
  const told = [...new Set([...screenOf(p).slice(0, 6).flatMap((a, n) => (a === true && [0, 2, 3, 5].includes(n) ? [say(`setup.health.${(n + 1) as 1}`)] : [])), ...p.concerns.filter((c) => c.state !== "gone").map((c) => bodyName(c.what, say))])];
  const taken = doses(held), all = readings(held, 40), slept = nights(held).filter((n) => n.hours !== null), hurt = pains(held), sets = cycles(held, taal.plan, 4).reduce((n, w) => n + w.sets, 0);
  // A doctor is shown only what the person has said yes to. What is still a guess is counted, not hidden.
  const measured = MEASURED.map((kind) => ({ kind, all: toldOf(held, kind) })), drawn = measured.flatMap(({ kind, all }) => { const l = ladder(all.filter((r) => !r.guess), dayOf(now, zoneHere()), DRAWN_DAYS, kind); return l ? [{ kind, l }] : []; });
  const waiting = measured.reduce((n, m) => n + m.all.filter((r) => r.guess).length, 0), keptWeight = weightOff(held) === "kept" && held.entries.some((e) => e.kind === "weight" && !e.gone);
  const meds = p.medicines.filter((m) => m.active);
  return (
    <div className={css.page}>
      <header className={css.header}><Mark href="/home" /><LightSwitch /><Button small main onClick={() => print()}>{say("doctor.print")}</Button></header>
      <main id="words" className={css.sheet}>
        <h1>{p.name ? `${p.name}${p.birth_year ? `, ${p.birth_year}` : ""}` : say("doctor.title")}</h1>
        <p>{say("doctor.made", { day: dayWords(dayOf(now, zoneHere()), language, { day: "numeric", month: "long", year: "numeric" }), name: p.name ?? say("doctor.me") })}</p>
        <section><h2>{say("doctor.told")}</h2>{told.length ? <ul>{told.map((t) => <li key={t}>{t}</li>)}{needsDoctor(p) && p.setup.doctor_agreed && <li>{say("setup.more.agreed")}</li>}</ul> : <p>{say("doctor.nothing")}</p>}</section>
        <section><h2>{say("doctor.medicines")}</h2>{meds.length ? <ul>{meds.map((m) => { const d = taken.find((t) => t.name === m.name); return <li key={m.id}><b>{m.name}</b> {[m.times.join(", "), m.food !== "any" && say(`setup.medicines.food.${m.food}`)].filter(Boolean).join(", ")}{d && d.taken + d.missed > 0 && <small>{say("doctor.doses", { taken: d.taken, missed: d.missed })}</small>}</li>; })}</ul> : <p>{say("doctor.nothing")}</p>}</section>
        <section><h2>{say("doctor.readings")}</h2>
          {drawn.length > 0 && <><p>{say("doctor.drawn")}</p><div className={css.drawn} aria-hidden="true">{drawn.map(({ kind, l }) => <div key={kind}><h3>{say(`progress.${kind}`)}</h3><Squares of={l} language={language} /></div>)}</div></>}
          {all.length ? <table><tbody>{all.map((r, k) => <tr key={k}><th scope="row">{date(r.day)}</th><td>{readingWords(r.words, say)}</td></tr>)}</tbody></table> : <p>{say("doctor.nothing")}</p>}
          {waiting > 0 && <p>{say("doctor.waiting", { n: waiting })}</p>}{keptWeight && <p>{say("progress.weight.kept")}</p>}
        </section>
        {slept.length > 0 && <section><h2>{say("doctor.sleep")}</h2><p>{say("doctor.sleep.text", { n: slept.length, time: hours(slept.reduce((n, s) => n + s.hours!, 0) / slept.length, say) })}</p></section>}
        {hurt.length > 0 && <section><h2>{say("doctor.pain")}</h2><ul>{hurt.map((h, k) => <li key={k}>{date(h.day)}: {spotName(h, say)}</li>)}</ul></section>}
        <section><h2>{say("doctor.moves")}</h2><p>{say("doctor.moves.text", { n: sets })}</p></section>
      </main>
    </div>
  );
}
