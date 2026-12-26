"use client";
import type { Language } from "@taal/cards";
import { dayOf } from "@taal/store";
import { useEffect, useMemo, useRef, useState } from "react";
import { heldBy, useCards, useMinute, useTaal } from "@/device/taal";
import { Button, LightSwitch, Mark } from "../parts";
import { LANGUAGES, webName } from "../shell/languages";
import { Unopened } from "../shell/Unopened";
import { useWords, type WordKey } from "../shell/words";
import { needsDoctor, screenOf } from "../setup/steps";
import { dayWords } from "./dates";
import { DoctorPaper, known, ownLines, type Paper } from "./DoctorPaper";
import { askOwn, paperWords, sayIn, type Own } from "./DoctorWords";
import { cycles, doses, ladder, MEASURED, nights, pains, readings, told as toldOf, weightOff } from "./past";
import css from "./doctor.module.css";

const DRAWN_DAYS = 14, LISTED = 40;

/** One plain page to print, or to show on the phone, in the person's language or in their doctor's. */
export function DoctorPage() {
  const { say, language } = useWords(), taal = useTaal(), cards = useCards(), now = useMinute(), held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]), p = taal.profile;
  const [to, setTo] = useState<Language | null>(null), [first, setFirst] = useState(false), [got, setGot] = useState<Partial<Record<Language, Own | "busy">>>({}), asked = useRef<AbortController | null>(null);
  useEffect(() => () => asked.current?.abort(), []);
  const paper = useMemo<Paper | null>(() => {
    if (!held || !p) return null;
    const all = readings(held, LISTED), taken = doses(held), slept = nights(held).flatMap((n) => (n.hours === null ? [] : [n.hours])), today = dayOf(held.now, held.zone);
    // A doctor is shown only what the person has said yes to. What is still a guess is counted, not hidden.
    const measured = MEASURED.map((kind) => ({ kind, told: toldOf(held, kind) }));
    const told: Paper["told"] = [...screenOf(p).slice(0, 6).flatMap((a, n) => (a === true && [0, 2, 3, 5].includes(n) ? [{ key: `setup.health.${n + 1}` as WordKey }] : [])), ...p.concerns.filter((c) => c.state !== "gone").map((c) => ({ is: c.what, ...(c.kind === "allergy" ? { as: "allergy" as const } : (c.kind === "pain" || c.kind === "injury") && known(c.what)?.startsWith("body.") && { as: "care" as const, ...(c.side && { side: c.side }) }) }))];
    return {
      name: p.name ?? undefined, born: p.birth_year ?? undefined, made: today, agreed: needsDoctor(p) && Boolean(p.setup.doctor_agreed), waiting: measured.reduce((n, m) => n + m.told.filter((r) => r.guess).length, 0),
      keptWeight: weightOff(held) === "kept" && held.entries.some((e) => e.kind === "weight" && !e.gone), sets: cycles(held, taal.plan, 4).reduce((n, w) => n + w.sets, 0),
      told: told.filter((t, n) => told.findIndex((x) => JSON.stringify(x) === JSON.stringify(t)) === n),
      medicines: p.medicines.filter((m) => m.active).map((m) => { const d = taken.find((t) => t.name === m.name); return { id: m.id, name: m.name, times: m.times, food: m.food, taken: d?.taken ?? 0, missed: d?.missed ?? 0 }; }),
      readings: measured.flatMap(({ kind, told }) => {
        const mine = all.flatMap(({ day, words: w }) => (w.kind !== kind ? [] : [{ day, value: w.kind === "pressure" ? `${w.high}/${w.low}` : String(w.kind === "weight" ? w.kg : w.mg_dl), ...(w.kind === "sugar" && w.when && w.when !== "other" && { when: w.when as "fasting" }) }]));
        return mine.length ? [{ kind, all: mine, drawn: ladder(told.filter((r) => !r.guess), today, DRAWN_DAYS, kind) }] : [];
      }),
      slept: slept.length ? { nights: slept.length, hours: slept.reduce((a, b) => a + b, 0) / slept.length } : null, pain: pains(held),
    };
  }, [held, p, taal.plan]);
  if (!p || !paper) return <div className={css.page}><header className={css.header}><Mark href="/home" /><LightSwitch /></header><main id="words"><Unopened failed={taal.failed} /></main></div>;

  const own = ownLines(paper), names = [...(p.name ? [p.name, ...p.name.split(/\s+/)] : []), ...p.medicines.flatMap((m) => [m.name, m.name.split(/\s+/)[0], m.ingredient])].filter((n): n is string => Boolean(n) && n!.length > 2);
  const ask = async (l: Language) => {
    asked.current?.abort(); const mine = new AbortController(); asked.current = mine;
    setGot((g) => ({ ...g, [l]: "busy" })); const back = await askOwn(own, l, names, mine.signal);
    setGot((g) => ({ ...g, [l]: mine.signal.aborted ? undefined : back }));
  };
  const choose = (l: Language) => { setFirst(false); if (l === language) { asked.current?.abort(); setTo(null); return; } setTo(l); const g = got[l]; if (own.length && (!g || g === "busy" || g.is !== "done")) void ask(l); };
  const shown = to && to !== language && !first ? to : null, words = shown && sayIn(paperWords(shown), say), mine = to ? got[to] : undefined, came = mine && mine !== "busy" && mine.is === "done" ? mine : undefined, left = mine && mine !== "busy" && (mine.is !== "done" ? mine.is : mine.left > 0 ? "some" : null);
  // On a translated page every date is written one way, the English one, so that no date can come out differently.
  const date = (d: string, long?: boolean) => dayWords(d, shown ? "en" : language, long ? { day: "numeric", month: "long", year: "numeric" } : undefined);
  return (
    <div className={css.page}>
      <header className={css.header}><Mark href="/home" /><LightSwitch /><Button small main disabled={mine === "busy" && Boolean(shown)} onClick={() => void document.fonts.ready.then(() => print())}>{say("doctor.print")}</Button></header>
      <main id="words">
        <section className={css.reads}>
          <h2 id="reads">{say("doctor.reads")}</h2>
          <div className={css.languages} role="group" aria-labelledby="reads">{LANGUAGES.map((l) => <button key={l.id} type="button" lang={webName(l.id)} aria-pressed={(to ?? language) === l.id} onClick={() => choose(l.id)}>{l.name}</button>)}</div>
          {own.length > 0 && <p>{say("doctor.sending")}</p>}
          <div role="status">{to && shown && mine === "busy" && <p className={css.now} data-busy="">{say("doctor.busy")}</p>}{to && shown && left && <p className={css.now}>{say(`doctor.left.${left}`)} {left !== "some" && <button type="button" onClick={() => void ask(to)}>{say("doctor.again")}</button>}</p>}</div>
        </section>
        <article className={css.sheet} lang={webName(shown ?? language)}>
          {to && to !== language && <div className={css.machine}>
            {shown && words && <p><b>{words("doctor.machine")}</b>{shown !== "en" && <> <span lang="en">{paperWords("en")["doctor.machine"]}</span></>}</p>}
            <button type="button" lang={webName(language)} onClick={() => setFirst(!first)}>{say(first ? "doctor.translation" : "doctor.original")}</button>
          </div>}
          <DoctorPaper of={paper} say={words ?? say} date={date} language={shown ? "en" : language} own={shown ? came?.words : undefined} />
        </article>
      </main>
    </div>
  );
}
