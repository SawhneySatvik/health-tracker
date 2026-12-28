"use client";
import { help, type Sign } from "@taal/rules";
import type { Language } from "@taal/cards";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { markDanger } from "@/device/danger";
import { deleteLent, lookLent, newNumber, sendReading, useLent, voiceIn } from "@/device/lent";
import { useTaal } from "@/device/taal";
import { useField } from "@/field";
import { goodName, LENT_LINES, lentWords, type LendNo, type LendNumber } from "@/lend-turn";
import account from "../account/account.module.css";
import { Button, ButtonLink, Header } from "../parts";
import { dayWords } from "../progress/dates";
import { useWords, type WordKey } from "../shell/words";
import soon from "../soon/soon.module.css";
import css from "./lend.module.css";
import { Reading } from "./Reading";
import { usePlay } from "./usePlay";

type Step = { is: "names" } | { is: "read"; number: LendNumber } | { is: "checking" } | { is: "no"; why: LendNo } | { is: "failed"; resting: boolean } | { is: "danger"; sign: Sign } | { is: "sure" };
/** A number lasts ten minutes. One that is about to run out is changed for a new one. */
const EARLY = 60_000;

/** The date on the calendar where the person is, as 2026-12-27. Not the coach's day, which ends at 4 am: this is when a yes was given. */
const dateHere = (when: string) => new Intl.DateTimeFormat("sv-SE").format(new Date(when));

/** A voice from home: lending it, hearing it, and deleting it. One thing at a time. */
export function LendPage() {
  const field = useField(), { say, language } = useWords(), { profile, store } = useTaal(), lent = useLent(true), voice = voiceIn(lent), l = lentWords(language) ? language : "en", lines = lentWords(l)!.lines;
  const [step, setStep] = useState<Step | null>(null), [typed, setTyped] = useState<{ speaker?: string; person?: string }>({}), [busy, setBusy] = useState(false), [note, setNote] = useState<WordKey | null>(null);
  const words = useRef<HTMLElement>(null), title = useRef<HTMLHeadingElement>(null), { on, missing, play, stop } = usePlay(voice, l);
  const names = { speaker: (typed.speaker ?? "").trim(), person: (typed.person ?? profile?.name ?? "").trim() };
  useLayoutEffect(() => {
    if (!field) return;
    void field.go("lake");
    field.keep(() => { const box = words.current!.getBoundingClientRect(); return field.tall ? box.top - 6 : box.right + 12; });
    return () => field.keep(null);
  }, [field]);
  // Danger is quiet: nothing behind the words moves.
  const danger = step?.is === "danger";
  useEffect(() => { field?.calm(danger); return () => field?.calm(false); }, [field, danger]);
  const go = (s: Step | null, n: WordKey | null = null) => { stop(); setStep(s); setNote(n); scrollTo({ top: 0, behavior: "instant" }); setTimeout(() => title.current?.focus({ preventScroll: true })); };

  const getNumber = async () => {
    setBusy(true); const n = await newNumber(names.speaker, names.person, l); setBusy(false);
    if (!n) await lookLent(); go(!n || n === "resting" ? { is: "failed", resting: n === "resting" } : { is: "read", number: n });
  };
  const toSentence = (e: FormEvent) => { e.preventDefault(); if (goodName(names.speaker) && goodName(names.person)) void getNumber(); else setNote("lend.names.bad"); };
  const number = step?.is === "read" ? step.number : null;
  useEffect(() => { if (!number) return; const t = setTimeout(() => void newNumber(names.speaker, names.person, l).then((n) => { if (n && n !== "resting") setStep((s) => (s?.is === "read" && s.number === number ? { is: "read", number: n } : s)); }), Math.max(0, number.until - Date.now() - EARLY)); return () => clearTimeout(t); }, [number, names.speaker, names.person, l]);
  const read = async (ticket: string, samples: Float32Array) => {
    go({ is: "checking" });
    const back = await sendReading(ticket, samples);
    if (!back || back === "resting") return go({ is: "failed", resting: back === "resting" });
    if ("danger" in back) { void markDanger(back.danger); return go({ is: "danger", sign: back.danger }); }
    go("no" in back ? { is: "no", why: back.no } : null);
  };
  const remove = async () => { setBusy(true); const back = await deleteLent(); setBusy(false); go(null, !back ? "lend.stuck" : back.leaving ? null : "lend.gone"); };

  const page = (h: string, inside: ReactNode, look?: "small" | "stop") => (
    <div className={`${soon.page} ${css.page}`}>
      <Header to="/home" back="/home" />
      <main id="words" ref={words} className={`${account.main} ${css.main}`} key={step?.is ?? (voice ? "ready" : lent ? "none" : "wait")} aria-busy={busy || step?.is === "checking" || !lent}>
        <h1 ref={title} tabIndex={-1} data-look={look}>{h}</h1>
        {inside}
      </main>
    </div>
  );
  const said = note && <p className={account.note} role="status">{say(note)}</p>, back = <ButtonLink key="back" href="/account">{say("lend.back")}</ButtonLink>, list = <ul className={css.lines}>{LENT_LINES.map((x) => <li key={x} lang={l}>{lines[x]}</li>)}</ul>;

  if (step?.is === "danger") {
    const h = help(step.sign, language as Language, false);
    return page(h.words, <div className={css.calls}>{h.call.map((c) => <a key={c.number} href={`tel:${c.number}`}><b>{c.number}</b> {c.name}</a>)}<ButtonLink href="/home">{say("move.after.home")}</ButtonLink></div>, "stop");
  }
  if (!lent) return page(say("lend.title"), <p role="status">{say("lend.wait")}</p>);
  if ("away" in lent) return page(say("lend.title"), <><p role="status">{say("lend.away")}</p><div className={soon.do}><Button main disabled={busy} onClick={() => { setBusy(true); void lookLent().finally(() => setBusy(false)); }}>{say("state.try_again")}</Button>{back}</div></>);
  if (!lent.open) return page(say("lend.title"), <><p>{say("lend.off")}</p><div className={soon.do}><ButtonLink main href="/account">{say("lend.back")}</ButtonLink></div></>);
  if (!lent.in) return page(say("lend.title"), <><p>{say("lend.out")}</p><div className={soon.do}><ButtonLink main href="/account">{say("lend.out.go")}</ButtonLink></div></>);

  if (step?.is === "read") return page(say("lend.title"), <Reading key={step.number.ticket} number={step.number} speaker={names.speaker} say={say} onRead={(s) => void read(step.number.ticket, s)} onNames={() => go({ is: "names" })} />, "small");
  if (step?.is === "checking") return page(say("lend.checking"), <><p role="status">{say("lend.checking.text")}</p><span className={css.busy} aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ animationDelay: `${i * 0.14}s` }} />)}</span></>);
  if (step?.is === "no") return page(say("lend.no"), <><p role="status">{say(`lend.no.${step.why}`)} {say("lend.no.gone")}</p><div className={soon.do}><Button main disabled={busy} onClick={() => void getNumber()}>{say("lend.no.again")}</Button><Button disabled={busy} onClick={() => go({ is: "names" })}>{say("lend.names")}</Button></div></>);
  if (step?.is === "failed") return page(say("lend.failed"), <><p role="status">{say(step.resting ? "lend.resting.text" : "lend.failed.text")}</p><div className={soon.do}>{!step.resting && <Button main disabled={busy} onClick={() => void getNumber()}>{say("lend.no.again")}</Button>}{back}</div></>);
  if (step?.is === "sure" && voice) return page(say("lend.sure", { speaker: voice.speaker }), <div role="alert"><p>{say("lend.sure.text", { speaker: voice.speaker })}</p><div className={soon.do}><Button main disabled={busy} onClick={() => go(null)}>{say("lend.sure.no")}</Button><Button disabled={busy} onClick={() => void remove()}>{say("lend.sure.yes")}</Button></div></div>);

  // The app can speak more languages than this voice has words in.
  const only = !lentWords(language) && <p className={css.only}>{say("lend.two")}</p>;
  if (voice && step?.is !== "names") return page(say("lend.ready", { speaker: voice.speaker }), <>
    <p>{say("lend.ready.text", { person: voice.person })}</p>{only}
    <ul className={css.plays}>{LENT_LINES.map((x) => <li key={x}><button type="button" aria-label={say("lend.play", { line: lines[x] })} aria-pressed={on === x} onClick={() => (on === x ? stop() : void play(x))}><i aria-hidden="true" data-on={on === x || undefined} /><span lang={l}>{lines[x]}</span></button></li>)}</ul>
    {missing ? <p className={account.note} role="alert">{say("lend.silent")}</p> : <p className={account.note}>{say("lend.since", { day: dayWords(dateHere(voice.since), language, { day: "numeric", month: "long" }) })}</p>}
    {said}{lent.leaving && <p className={account.note} role="status">{say("lend.leaving")}</p>}
    <div className={`${soon.do} ${css.last}`}><Button onClick={() => go({ is: "sure" })}>{say("lend.delete")}</Button>{!lent.rests && <Button onClick={() => { setTyped({ person: voice.person }); go({ is: "names" }); }}>{say("lend.new")}</Button>}</div>
  </>);

  return page(say("lend.title"), <>
    {note !== "lend.names.bad" && said}{lent.leaving && <p className={account.note} role="status">{say("lend.leaving")}</p>}
    <p>{say("lend.text")}</p>{only}
    {lent.rests ? <p className={css.rests} role="status">{say("lend.rests")}</p> : <form className={css.form} onSubmit={toSentence} noValidate key={store ? "here" : "wait"}>
      {([["speaker", "lend.speaker"], ["person", "lend.person"]] as const).map(([which, label]) => <label key={which}>{say(label)}<input value={typed[which] ?? (which === "person" ? profile?.name ?? "" : "")} placeholder={say("lend.name")} maxLength={40} autoComplete="off" autoCapitalize="words" spellCheck={false} onChange={(e) => { setNote(null); setTyped({ ...typed, [which]: e.target.value }); }} /></label>)}
      {note === "lend.names.bad" && <p className={css.small} role="alert">{say(note)}</p>}
      {voice && <p className={css.small}>{say("lend.replace", { speaker: voice.speaker })}</p>}
      <div className={soon.do}><Button main type="submit" disabled={busy || !names.speaker || !names.person}>{say("lend.go")}</Button>{voice && <Button onClick={() => go(null)}>{say("lend.sure.no")}</Button>}</div>
    </form>}
    <h2 className={css.says}>{say("lend.says")}</h2>{list}
    <p className={css.small}>{say("lend.keep")}</p>
    {!voice && <div className={css.more}><Link href="/account" prefetch={false}>{say("lend.back")}</Link></div>}
  </>);
}
