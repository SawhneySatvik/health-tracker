"use client";
import { help, type Sign } from "@taal/rules";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTaal, usePlan } from "@/device/taal";
import { useField } from "@/field";
import type { LogLine } from "@/home-turn";
import { Coach } from "../coach";
import { homeClock } from "../home/real";
import { useTalk } from "../home/useTalk";
import { Button, ButtonLink, Icon, LightSwitch, Mark } from "../parts";
import { orEnglish } from "../shell/languages";
import { useOnline } from "../shell/state";
import { Unopened } from "../shell/Unopened";
import { useAwake } from "../shell/useAwake";
import { useClear } from "../shell/useStage";
import { useWords, type WordKey } from "../shell/words";
import css from "./evening.module.css";
import { useEvening, type Draft } from "./useEvening";

const ASKS = ["evening.ask.move", "evening.ask.eat", "evening.ask.sleep", "evening.ask.feel"] as const satisfies readonly WordKey[];
const SLOTS = ["breakfast", "lunch", "snack", "dinner"] as const;
/** Why it ended, when that needs a word. */
const WHY = ["time", "silent", "unheard", "unchecked", "lost", "mic", "ear", "resting", "failed"] as const;
/** The panel needs 1.25 seconds to leave. */
const GONE = 2_500;
const left = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/**
 * The evening talk: a machine asks four short things, and the answers become a draft that waits for a yes, line by line.
 * It never starts by itself. Links into this page and out of it load the page anew, because only this one may reach Sarvam directly.
 */
export function EveningPage() {
  const { say, language } = useWords(), field = useField(), online = useOnline(), begun = Boolean(useTaal().profile?.ready_at), column = useRef<HTMLElement>(null), page = useRef<HTMLDivElement>(null), title = useRef<HTMLHeadingElement>(null);
  const [danger, setDanger] = useState<{ sign: Sign; over: boolean } | null>(null), start = useRef<(sign: Sign) => void>(() => {});
  const it = useEvening((sign) => { setDanger({ sign, over: false }); start.current(sign); }), { shown, day, held, taal } = it;
  // The danger screen is the one from home, with its voice and its marks. Until that code is here, the same words stand there already.
  const real = useTalk({ held, plan: taal.plan, dish: (id) => id.replaceAll("_", " "), online }), alone = danger && help(danger.sign, orEnglish(language), it.lowersSugar, shown?.heard ?? "");
  usePlan(held, taal);
  useEffect(() => { start.current = (sign) => void real.begin("health", false, { sign }).catch(() => {}); });
  const [closed, setClosed] = useState(false), rest = Boolean(danger && (danger.over || real.shown?.state === "away"));

  useClear(useRef(null), column, page);
  useLayoutEffect(() => { if (field) void field.go("bank"); }, [field]);
  const talking = Boolean(shown && !danger && shown.step !== "away" && shown.step !== "ended"), leaving = Boolean(shown && !danger && shown.step === "ended" && !closed), panel = talking || leaving || Boolean(danger && !rest);
  useAwake(talking);
  // The panel says when it has gone. If it never does, the page comes back all the same.
  useEffect(() => { if (!leaving) return; const t = setTimeout(() => setClosed(true), GONE); return () => clearTimeout(t); }, [leaving]);
  const here = rest ? "rest" : day?.is ?? (shown?.step === "ended" ? "ended" : it.is ?? "wait"), was = useRef(here);
  useEffect(() => { if (panel || was.current === here) return; was.current = here; title.current?.focus({ preventScroll: true }); scrollTo({ top: 0 }); }, [here, panel]);

  /** The heading takes the focus when the page changes, and so it is read aloud. */
  const head = (words: string) => <h1 ref={title} tabIndex={-1}>{words}</h1>;
  const home = (main = false, words: WordKey = "evening.home") => <ButtonLink whole main={main} href="/home">{say(words)}</ButtonLink>;
  const plain = (key: "closed" | "out" | "done" | "away", more?: React.ReactNode) => <>{head(say(`evening.${key}`))}<p>{say(`evening.${key}.text`)}</p><div className={css.do}>{more}{home(!more)}</div></>;
  const begin = () => { setClosed(false); void it.begin(); };
  const why = shown?.ended && (WHY as readonly string[]).includes(shown.ended) ? say(`evening.why.${shown.ended as (typeof WHY)[number]}`) : null;
  // Nothing was given out, so today's talk is still there.
  const retry = shown?.ended === "mic" || shown?.ended === "ear" || shown?.ended === "failed";

  const inside = () => {
    if (taal.failed === "store") return <Unopened failed="store" scene={false} />;
    if (taal.ready && !begun) return <>{head(say("move.setup"))}<p>{say("move.setup.text")}</p><div className={css.do}><ButtonLink whole main href="/setup">{say("home.setup")}</ButtonLink></div></>;
    if (rest && danger) return <>{head(say("try.rest.title"))}<p>{say("try.rest.text")}</p><div className={css.calls}>{alone!.call.map((c) => <a key={c.number} href={`tel:${c.number}`}><b>{c.number}</b> {c.name}</a>)}</div><div className={css.do}>{home(false, "evening.today")}</div></>;
    if (day?.is === "reading") return head(say("evening.reading"));
    if (day?.is === "unread") return <>{head(say("evening.unread"))}{why && <p>{why}</p>}<p>{say("evening.unread.text")}</p><div className={css.do}><Button main onClick={it.readAgain}>{say("state.try_again")}</Button>{home()}</div>{heard()}</>;
    if (day?.is === "lines") return <>
      {head(say(day.drafts.length || day.ask ? "evening.draft" : "evening.none"))}{why && <p>{why}</p>}
      <p>{say(day.drafts.length || day.ask ? "evening.draft.text" : "evening.none.text")}</p>
      {day.drafts.length > 0 && <ul className={css.drafts}>{day.drafts.map((d) => <Row key={d.id} draft={d} what={it.words(d.line)} when={when(d.line)} onYes={() => void it.yes(d)} onNo={() => it.no(d)} onBack={() => void it.back(d)} />)}</ul>}
      {day.ask?.choices?.length ? <div className={css.ask}><p>{day.ask.words}</p><div role="group" aria-label={day.ask.words}>{day.ask.choices.map((c) => <Button small key={c.words} onClick={() => it.pick(c.lines)}>{c.words}</Button>)}</div></div> : null}
      {unsure.length > 0 && <p className={css.unsure}>{say("evening.unsure", { words: unsure.map((w) => `“${w}”`).join(", ") })}</p>}
      {heard()}
      <div className={css.do}>{home(!day.drafts.some((d) => d.is === "open"), "evening.today")}</div>
    </>;
    if (shown?.step === "ended" && it.is !== "done" && it.is !== "out" && it.is !== "closed") return <>{head(say(why ? "evening.stopped" : "evening.none"))}<p>{why ?? say("evening.none.text")}</p><div className={css.do}>{retry && <Button main onClick={begin}>{say("state.try_again")}</Button>}{home(!retry)}</div></>;
    if (it.is === "closed" || it.is === "done" || it.is === "away") return plain(it.is);
    if (it.is === "out") return plain("out", <ButtonLink whole main href="/account">{say("evening.out.go")}</ButtonLink>);
    if (!it.is || !held) return head(say("home.loading"));
    return <>
      {head(say("evening.title"))}<p>{say("evening.text")}</p>
      <ul className={css.asks}>{ASKS.map((k) => <li key={k}><i aria-hidden="true" />{say(k)}</li>)}</ul>
      {!online && <p role="status">{say("evening.offline")}</p>}{it.stuck && <p role="alert">{say("state.stuck")}</p>}
      <div className={css.do}><Button main disabled={!online} onClick={begin}>{say("evening.start")}</Button>{!online && home()}</div>
      <p className={css.note}>{say("evening.note")}</p><p className={css.note}>{say("evening.sarvam")}</p>
    </>;
  };
  const unsure = day?.is === "lines" ? [...(day.ask && !day.ask.choices?.length ? [day.ask.piece] : []), ...day.left] : [];
  const heard = () => (it.talk?.told.length ? <details className={css.heard}><summary>{say("evening.heard")}</summary>{it.talk.told.map((t, n) => <p key={n}>{t}</p>)}</details> : null);
  const when = (l: LogLine) => {
    const slot = l.kind === "meal" && SLOTS.find((s) => s === l.data.slot), at = l.time === "said" && held ? homeClock(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: held.zone }).format(new Date(l.happened_at))) : "";
    return [slot && say(`day.meal.${slot}`), at].filter(Boolean).join(", ");
  };

  const step = shown?.step ?? "away", help_ = real.shown && real.shown.state !== "away" ? real.shown : null;
  return (
    <div ref={page} className={css.page} data-talking={panel || undefined}>
      <main id="words" ref={column} className={css.column} inert={panel}>
        <header className={css.header}><Mark whole href="/home" /><LightSwitch /></header>
        <section key={here} className={css.all}>{inside()}</section>
      </main>
      {danger ? (
        <Coach
          state={rest ? "away" : help_?.state ?? "danger"} level={real.it?.level} heard={help_?.heard} reply={help_?.reply ?? alone!.words} calls={help_?.calls ?? alone!.call} mic={help_?.mic ?? "none"} tries={[]}
          onArrived={() => real.it?.arrived()} onLeft={() => real.it?.left()} onClose={() => (help_ ? real.it?.leave() : setDanger({ ...danger, over: true }))} onMic={() => real.it?.toggleMic()} onSend={(t) => real.it?.type(t)}
        />
      ) : (
        <Coach
          state={leaving ? "leaving" : step === "starting" ? "arriving" : step === "checking" ? "thinking" : step === "listening" || step === "speaking" ? step : "away"} level={it.talk?.level} heard={shown?.heard && `“${shown.heard}”`} mic={shown?.muted ? "off" : "on"}
          note={talking && step !== "starting" ? say("evening.left", { time: left(shown!.left) }) : undefined} from={() => (title.current ? [title.current] : [])} onLeft={() => setClosed(true)} onClose={() => it.talk?.end()}
          own={{
            label: say(shown?.muted ? "evening.muted" : step === "speaking" ? "evening.speaking" : step === "listening" ? "coach.listening" : leaving ? "coach.leaving" : "evening.wait"),
            more: <ul className={css.asked}>{ASKS.map((k) => <li key={k}>{say(k)}</li>)}</ul>,
            bar: <><Button className={`${css.mute} ${css.wide}`} aria-pressed={Boolean(shown?.muted)} disabled={!talking} onClick={() => it.talk?.mute(!shown?.muted)}><Icon name="mic" size={20} />{say(shown?.muted ? "evening.unmute" : "evening.mute")}</Button><Button main className={css.wide} disabled={!talking} onClick={() => it.talk?.end()}>{say("evening.end")}</Button></>,
          }}
        />
      )}
    </div>
  );
}

function Row({ draft: d, what, when, onYes, onNo, onBack }: { draft: Draft; what: string; when: string; onYes: () => void; onNo: () => void; onBack: () => void }) {
  const { say } = useWords(), of = <span className="unseen">: {what}</span>;
  return (
    <li data-is={d.is}>
      <p><b>{what}</b>{when && <span>{when}</span>}</p>
      <div>{d.is === "open" ? <><Button small main onClick={onYes}>{say("evening.yes")}{of}</Button><Button small onClick={onNo}>{say("evening.no")}{of}</Button></>
        : <><span role="status">{d.is === "yes" && <i aria-hidden="true" />}{say(d.is === "yes" ? "evening.kept" : "evening.not")}</span><button type="button" onClick={onBack}>{say("talk.undo")}{of}</button></>}</div>
    </li>
  );
}
