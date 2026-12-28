"use client";
import { dayOf } from "@taal/store";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import table from "../../../content/words/new/sleep.json";
import { planToday } from "@/device/person";
import { askNight, isEarly, isLastNight, keepNight, minutesIn, own, sayNight, takeBack, written, type Kept } from "@/device/sleep";
import { heldBy, openTaal, useCards, useMinute, usePlan, useTaal, zoneHere } from "@/device/taal";
import { useField } from "@/field";
import account from "../account/account.module.css";
import { homeClock } from "../home/real";
import { Button, ButtonLink, Header } from "../parts";
import { dayWords } from "../progress/dates";
import { useMore } from "../shell/more";
import { useOnline } from "../shell/state";
import { useWords } from "../shell/words";
import soon from "../soon/soon.module.css";
import type { Answer, Night, Why } from "./answer";
import { Length } from "./Length";
import css from "./sleep.module.css";

/** `older`: Google has a night, but not last night. `early`: it has this one, and it isn't morning yet. `closed`: this server has no way to ask Google. */
type No = Why | "older" | "early" | "closed";
type Step = "start" | "reading" | "found" | "length" | "kept" | "refused" | "undone" | No;
const GOOGLE = "/api/sleep/google", ACCESS = "https://myaccount.google.com/connections";
const POLICY = "https://developers.google.com/health/policies/health-api-developer-user-data-policy";
const TOLD = ["read", "for", "who", "where", "after"] as const;
/** After these a second try could only end the same way, so the person's own word comes first. */
const DONE: readonly No[] = ["said_no", "kept_back", "closed"];
/** Someone may have been led here without having read what this is, so these go back to the notice and not to Google. */
const AFRESH: readonly No[] = ["old", "wrong"];

// Our server says it once. A page that is drawn twice still asks only once.
let asked: Promise<Answer> | null = null;

/** Last night from Google Health, read once on a tap. What it is for comes first, then Google's page, and nothing is written down without a yes. */
export function SleepPage({ open }: { open: boolean }) {
  const field = useField(), { say: usual, language } = useWords(), { say } = useMore(table), online = useOnline(), words = useRef<HTMLElement>(null), title = useRef<HTMLHeadingElement>(null);
  const taal = useTaal(), cards = useCards(), now = useMinute(), held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]), ready = Boolean(taal.profile?.ready_at);
  usePlan(ready ? held : null, taal);
  // Until the page knows whether someone comes from Google or is new here, only its name is shown.
  const [step, setStep] = useState<Step | null>(null), [from, setFrom] = useState<Step>("start"), [night, setNight] = useState<Night | null>(null), [older, setOlder] = useState(""), [left, setLeft] = useState(false);
  const [kept, setKept] = useState<Kept | null>(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    if (!field) return;
    void field.go("reeds");
    field.keep(() => { const box = words.current!.getBoundingClientRect(); return field.tall ? box.top - 6 : box.right + 12; });
    return () => field.keep(null);
  }, [field]);

  useLayoutEffect(() => {
    if (new URLSearchParams(location.search).has("back")) { history.replaceState(history.state, "", "/sleep"); asked = askNight(); }
    if (!asked) { setStep(open ? "start" : "closed"); return; } // eslint-disable-line react-hooks/set-state-in-effect
    let here = true; setStep("reading");
    // What they said themselves has to be there first, or Google's number would stand alone for a moment.
    void Promise.all([asked, openTaal().catch(() => null)]).then(([a]) => {
      if (!here) return;
      asked = null; setLeft(a.left === true);
      const look = { now: new Date(), zone: zoneHere() };
      if (a.is !== "night") setStep(a.is);
      else if (isEarly(a, look)) setStep("early");
      else if (isLastNight(a, look)) { setNight(a); setStep("found"); }
      else { setOlder(dayOf(a.to, look.zone)); setStep("older"); }
    });
    return () => { here = false; };
  }, [open]);
  const was = useRef<Step | null>(null);
  useEffect(() => { if (was.current && was.current !== step) { title.current?.focus({ preventScroll: true }); scrollTo({ top: 0 }); } was.current = step; }, [step]);

  // A number never stands at the end of a line without its word.
  const time = (m: number) => { const h = Math.floor(m / 60), rest = m % 60; return (!rest ? usual("day.hours.whole", { h }) : h ? say("sleep.time", { h, m: rest }) : say("sleep.time.minutes", { m: rest })).replace(/(\d) /g, "$1\u00a0"); };
  const clock = (at: string) => homeClock(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(at)));
  const look = { now, zone: zoneHere() }, there = written(taal.entries, look, night?.to), theirs = own(there);
  /** Does this night change today? The rules decide; this only compares the day with it and without it. */
  const lighter = useMemo(() => {
    if (!kept || !held || !ready) return null;
    return JSON.stringify(planToday(held, taal.plan).items) !== JSON.stringify(planToday({ ...held, entries: held.entries.filter((e) => e.id !== kept.entry.id) }, taal.plan).items);
  }, [kept, held, ready, taal.plan]);

  const act = async (what: () => Promise<void>) => { setBusy(true); setFailed(false); await what().catch(() => setFailed(true)); setBusy(false); };
  const keep = (m: number) => act(async () => { const store = await openTaal(), look = { now: new Date(), zone: zoneHere() }; setKept(night ? await keepNight(store, night, m, look) : await sayNight(store, m, look)); setStep("kept"); });
  const undo = () => act(async () => { await takeBack(await openTaal(), kept!); setKept(null); setNight(null); setStep("undone"); });
  const ask = () => { setFailed(false); setFrom(step!); setStep("length"); };

  const myself = (main = false) => <Button main={main} onClick={ask}>{say("sleep.myself")}</Button>, today = (main = false) => <ButtonLink main={main} href="/home#today">{usual("pain.today")}</ButtonLink>;
  const page = (h: string, inside?: ReactNode) => (
    <div className={soon.page}>
      <Header to="/home" back="/home" />
      <main id="words" ref={words} className={`${account.main} ${css.main}`} key={step} aria-busy={busy || step === "reading" || !step}>
        <h1 ref={title} tabIndex={-1}>{h}</h1>
        {inside}
        {failed && <p className={account.note} role="alert">{usual("you.failed")}</p>}
        {left && <p className={account.note}>{say("sleep.left")} <a href={ACCESS} rel="noreferrer">{say("sleep.left.go")}</a></p>}
      </main>
    </div>
  );

  switch (step) {
    case null: return page(say("sleep.title"));
    case "start": return page(say("sleep.title"), <>
      <p>{say("sleep.text")}</p>
      <dl className={account.what}>{TOLD.map((t) => <div key={t}><dt>{say(`sleep.${t}`)}</dt><dd>{say(`sleep.${t}.text`)}</dd></div>)}</dl>
      {!online && <p className={account.note} role="status">{say("sleep.offline")}</p>}
      <div className={soon.do}>{online ? <ButtonLink whole main href={GOOGLE}>{say("sleep.go")}</ButtonLink> : <Button main disabled>{say("sleep.go")}</Button>}{myself()}<ButtonLink href="/home">{usual("account.not_now")}</ButtonLink></div>
      <p className={account.note}><Policy text={say("sleep.policy", { policy: "\u0001", limits: "\u0002" })} /></p>
    </>);
    case "reading": return page(say("sleep.reading"));
    case "found": return theirs ? page(say("sleep.both", { yours: time(minutesIn(theirs)), google: time(night!.minutes) }), <>
      <p>{say("sleep.from", { from: clock(night!.from), to: clock(night!.to) })} {say("sleep.both.text")}</p>
      <div className={soon.do}><Button main disabled={busy} onClick={() => { setNight(null); setStep("refused"); }}>{say("sleep.keep", { yours: time(minutesIn(theirs)) })}</Button><Button disabled={busy} onClick={() => void keep(night!.minutes)}>{say("sleep.take", { google: time(night!.minutes) })}</Button><Button disabled={busy} onClick={ask}>{say("sleep.change")}</Button></div>
    </>) : page(usual("day.sleep.had", { time: time(night!.minutes) }), <>
      <p>{say("sleep.from", { from: clock(night!.from), to: clock(night!.to) })} {say("sleep.sure")}</p>
      <div className={soon.do}><Button main disabled={busy} onClick={() => void keep(night!.minutes)}>{say("sleep.yes")}</Button><Button disabled={busy} onClick={ask}>{say("sleep.change")}</Button><Button disabled={busy} onClick={() => { setNight(null); setStep("refused"); }}>{say("sleep.no")}</Button></div>
    </>);
    case "length": return page(say("sleep.how"), <Length first={night?.minutes ?? (there ? minutesIn(there) : null)} busy={busy} onKeep={(m) => void keep(m)} onBack={() => { setFailed(false); setStep(from); }} />);
    case "kept": return page(usual("pain.kept"), <>
      <p>{usual("day.sleep.had", { time: time(minutesIn(kept!.entry as Parameters<typeof minutesIn>[0])) })} {lighter !== null && say(lighter ? "sleep.lighter" : "sleep.same")}</p>
      <div className={soon.do}>{today(true)}<Button disabled={busy} onClick={() => void undo()}>{usual("pain.undo")}</Button></div>
    </>);
    case "refused": case "undone": return page(!there ? say("sleep.none") : theirs ? say("sleep.yours", { yours: time(minutesIn(theirs)) }) : usual("day.sleep.had", { time: time(minutesIn(there)) }), <>
      {step === "refused" && <p>{say(theirs ? "sleep.yours.text" : "sleep.none.text")}</p>}
      <div className={`${soon.do} ${css.do}`}>{today(true)}{myself()}</div>
    </>);
    default: return page(say(`sleep.why.${step}`), <>
      <p>{say(`sleep.why.${step}.text`, { day: older && dayWords(older, language, { weekday: "long", day: "numeric", month: "long" }) })}</p>
      <div className={soon.do}>{step === "early" ? today(true) : DONE.includes(step) ? <>{myself(true)}{today()}</> : <>{AFRESH.includes(step) ? <Button main onClick={() => setStep("start")}>{usual("state.try_again")}</Button> : <ButtonLink whole main href={GOOGLE}>{usual("state.try_again")}</ButtonLink>}{myself()}{today()}</>}</div>
    </>);
  }
}

/** Google asks for this sentence in the app itself, with both links. The two names stay as Google writes them. */
function Policy({ text }: { text: string }) {
  return text.split(/([\u0001\u0002])/).map((t, n) => (t === "\u0001" ? <a key={n} lang="en" href={POLICY} rel="noreferrer">Google Health API Developer and User Data Policy</a> : t === "\u0002" ? <a key={n} lang="en" href={`${POLICY}#limited_uses_of_user_data`} rel="noreferrer">Limited Use requirements</a> : t));
}
