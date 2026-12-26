"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { lineOf, taught, type LineKey, type Taught } from "@/coach/lines";
import { pieces } from "@/coach/pieces";
import { heldBy, openTaal, useCards, useMinute, useTaal, zoneHere } from "@/device/taal";
import { useField } from "@/field";
import { still } from "@/stage/looks";
import type { Mouth } from "@/voice/mouth";
import { Button, ButtonLink, LightSwitch, Mark } from "../parts";
import { FIRST_LOOK } from "../setup/PersonStep";
import { borrowNight } from "../shell/light";
import { useAwake } from "../shell/useAwake";
import { show, useClear, useStage } from "../shell/useStage";
import { useWords } from "../shell/words";
import css from "./calm.module.css";
import { breathAt, cueAt, cued, darkAt, DONE, doneOf, LINES, mayLie, minutesOf, postureCard, spentOf, type Posture } from "./calm";

const LOOK = 200;
/** From here on the whole screen is the one button, because the button itself can hardly be seen. */
const ALL_BUTTON = 0.5;
interface Now { line: string | null; breath: "in" | "out" | null; dark: number }
const BRIGHT: Now = { line: null, breath: null, dark: 0 };

/** Eight minutes before sleep: a few lines, slow breaths, silence, and then the screen is black. No model, no microphone, and it works with no signal. */
export function CalmPage() {
  const field = useField(), { say, language } = useWords(), taal = useTaal(), cards = useCards(), minute = useMinute(), words = useRef<HTMLElement>(null);
  const lies = useMemo(() => mayLie(heldBy(taal, cards, minute)), [taal, cards, minute]);
  const [picked, setPicked] = useState<Posture | null>(null), how: Posture = lies ? picked ?? "lie" : "sit";
  const [run, setRun] = useState<{ voice: boolean; how: Posture } | null>(null), [now, setNow] = useState<Now>(BRIGHT), [after, setAfter] = useState<{ minutes: number | null } | null>(null);
  const shape = run?.how ?? how, card = useMemo(() => postureCard(cards, shape), [cards, shape]);
  const { stage, body } = useStage({ person: taal.profile ? taal.profile.look ?? FIRST_LOOK.woman : null, first: taal.ready ? card : null, place: "lake" });
  useClear(stage, words);
  useEffect(() => { if (body === "ready" && stage.current && card) show(stage.current, card); }, [stage, body, card]);
  useEffect(() => { if (field && body === "missing") void field.go("bank"); }, [field, body]);
  // The night that was borrowed stays until this page is left: a bright page in a dark room would undo it all.
  const night = useRef<(() => void) | null>(null);
  useEffect(() => () => { night.current?.(); night.current = null; }, []);

  const mouth = useRef<Mouth | null>(null), began = useRef(0), spent = useRef(0), kept = useRef(false), going = useRef(false), black = now.dark >= 1;
  useAwake(run !== null && !black);
  useEffect(() => () => mouth.current?.close(), []);
  const keep = useCallback(async () => {
    if (kept.current || !minutesOf(spent.current)) return;
    kept.current = true;
    const store = await openTaal(), done = doneOf(began.current, spent.current, store.week(), zoneHere());
    if (!done) return;
    const log = await store.add(done.log);
    if (done.item) await store.setPlanItem(done.item, "done", log.id);
  }, []);
  const end = useCallback(() => {
    going.current = false; mouth.current?.close(); mouth.current = null;
    setAfter({ minutes: minutesOf(spent.current) }); setRun(null); setNow(BRIGHT);
    void keep().catch(() => {});
  }, [keep]);

  const l: Taught = taught(language) ? language : "en", where = useRef<((w: string, l: Taught) => string | null) | null>(null);
  const begin = async (voice: boolean) => {
    night.current ??= borrowNight(); const mine = Date.now(); began.current = mine; spent.current = 0; kept.current = false; going.current = true;
    setAfter(null); setNow(BRIGHT); setRun({ voice, how });
    if (!voice) return;
    // The sound has to be opened by the tap itself, so the code for it is here already.
    const got = await pieces().catch(() => null);
    // no signal, and it was never here: the words are on the screen. Or it was ended before the sound came.
    if (!got || !going.current || began.current !== mine) return;
    const m = new got.Mouth(); m.open(); m.louder(false); mouth.current = m;
  };
  // Fetched while the page is still being read: the first line comes a second after the tap, and there may be no signal by then.
  useEffect(() => {
    void pieces().catch(() => {}); void import("@/coach/live").then((live) => live.sounds()).then((u) => { where.current = u; }).catch(() => {});
    new Image().src = still("lake", "night");
  }, []);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (after) title.current?.focus({ preventScroll: true }); }, [after]);

  useEffect(() => {
    if (!run) return;
    let was = 0, breath: Now["breath"] = null, body: Now["breath"] = null, line: string | null = null, asked = false;
    const text = (k: LineKey) => lineOf(k, l), speak = (k: LineKey, onBeat = false) => { const at = run.voice && where.current?.(text(k), l); if (at) void mouth.current?.line(at, text(k), onBeat); };
    const ask = () => { asked = true; for (const k of [...Object.values(LINES), "breathe_in", "breathe_out"] as const) if (k !== LINES[run.how === "lie" ? "sit" : "lie"]) { const at = where.current!(text(k), l); if (at) void mouth.current?.ready(at); } };
    const look = () => {
      const s = (Date.now() - began.current) / 1000, cue = cueAt(was, s), moment = stage.current?.now().moment, at = moment === "breathe_in" ? "in" : moment === "breathe_out" ? "out" : breathAt(s), next = cued(s, breath, body, at);
      spent.current = spentOf(spent.current, was, s); was = s;
      if (!asked && mouth.current && where.current) ask();
      if (cue) { const k = LINES[cue === "settle" ? run.how : cue]; line = text(k); speak(k); } else if (next) line = null;
      if (next && next !== breath) speak(next === "in" ? "breathe_in" : "breathe_out", true);
      breath = next; body = at;
      setNow({ line, breath, dark: Math.round(darkAt(s) * 500) / 500 });
      if (s >= DONE) { clearInterval(timer); mouth.current?.close(); mouth.current = null; void keep().catch(() => {}); }
    };
    const timer = setInterval(look, LOOK); look();
    return () => clearInterval(timer);
  }, [run, l, stage, keep]);
  useEffect(() => {
    if (!run) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") end(); };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  }, [run, end]);

  const loading = !taal.ready && !taal.failed;
  return (
    <div className={css.page} data-running={run ? "" : undefined}>
      <main id="words" ref={words} className={css.column}>
        <header className={css.header} inert={run !== null}><Mark href="/home" /><LightSwitch /></header>
        <section className={css.ask} key={run ? "run" : after ? "after" : "ask"}>
          {run ? <p className={css.line} aria-live={run.voice ? "off" : "polite"}><span key={now.breath ?? now.line ?? ""}>{now.breath ? say(`calm.${now.breath}`) : now.line}</span></p>
            : after ? (
              <>
                <h1 ref={title} tabIndex={-1} role="status">{say("calm.after")}</h1>
                <p>{!after.minutes ? say("calm.after.none") : after.minutes === 1 ? say("calm.after.one") : say("calm.after.kept", { n: after.minutes })}</p>
                <div className={css.do}><ButtonLink href="/home">{say("move.after.home")}</ButtonLink><Button onClick={() => setAfter(null)}>{say("calm.again")}</Button></div>
              </>
            ) : (
              <>
                <h1>{say("calm.title")}</h1>
                <p>{say("calm.text")}</p>
                {loading ? <p role="status">{say("home.loading")}</p> : lies ? (
                  <div className={css.how} role="group" aria-label={say("calm.how")}>{(["lie", "sit"] as const).map((h) => <button key={h} type="button" aria-pressed={how === h} onClick={() => setPicked(h)}><i aria-hidden="true" />{say(`calm.${h}`)}</button>)}</div>
                ) : <p>{say("calm.seated")}</p>}
                <div className={css.do}><Button main disabled={loading} onClick={() => void begin(true)}>{say("calm.start")}</Button><Button disabled={loading} onClick={() => void begin(false)}>{say("calm.silent")}</Button></div>
                <small>{say("calm.small")}</small>
              </>
            )}
        </section>
      </main>
      {run && <>
        <div className={css.dark} style={{ opacity: now.dark }} aria-hidden="true" />
        <button type="button" autoFocus className={css.end} data-all={now.dark >= ALL_BUTTON || undefined} style={{ "--dark": now.dark } as React.CSSProperties} onClick={end}><span>{say("calm.end")}</span></button>
      </>}
    </div>
  );
}
