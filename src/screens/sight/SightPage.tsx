"use client";
import NumberFlow from "@number-flow/react";
import { allowed } from "@taal/rules";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { overToday, personOf } from "@/device/person";
import { heldBy, useCards, useMinute, useTaal } from "@/device/taal";
import { useField } from "@/field";
import { beginsAs, DEEPEST, PARTS, partOf, planFor, watch, WATCHED, type Fact, type Pace, type WatchState } from "@/sight";
import marks from "../../../content/sight/mark.json";
import { Button, ButtonLink, Header } from "../parts";
import { useAwake } from "../shell/useAwake";
import { show, useStage, WHO } from "../shell/useStage";
import { useWords } from "../shell/words";
import { noWords } from "../week/words";
import { useSaid } from "./said";
import { Drawn, Stand } from "./Stand";
import css from "./sight.module.css";

const NOTHING: Fact = { reps: 0, sees: true, ready: false }, SQUAT = "squat";

/** A page only for trying the camera: it counts, says one thing to change, and says when it can't see. Nothing is written down. */
export function SightPage() {
  const said = useSaid(), { say, more } = said, { say: usual, language } = useWords(), field = useField(), cards = useCards(), several = WATCHED.length > 1;
  const [move, setMove] = useState(SQUAT), card = cards.find((c) => c.id === move), plan = planFor(move), nameOf = (id: string) => { const c = cards.find((x) => x.id === id); return c?.names[language as keyof typeof c.names] ?? c?.names.en ?? ""; };
  // Someone who has set up is asked nothing their own plan wouldn't ask of them, and nothing at all on a day that is over.
  const taal = useTaal(), now = useMinute(), held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]), dayDone = several && overToday(taal.profile, now), may = several && held?.profile.ready_at && card ? allowed(card, personOf(held)) : null, no = may && !may.ok ? noWords(may.rule, usual) : null;
  const [state, setState] = useState<WatchState | "before">("before"), [fact, setFact] = useState(NOTHING), [film, setFilm] = useState(false), [deeper, setDeeper] = useState(false), [pace, setPace] = useState<Pace | null>(null), [shape, setShape] = useState(4 / 3);
  const words = useRef<HTMLElement>(null), video = useRef<HTMLVideoElement>(null), title = useRef<HTMLHeadingElement>(null), halt = useRef<HTMLDivElement>(null), watching = useRef<{ stop(): void } | null>(null), told = useRef(0);
  const on = state === "asking" || state === "loading" || state === "watching", was = useRef(on), over = state === "ended" || state === "stopped", wrong = !on && !over && state !== "before";

  useAwake(on);
  // Beside the list the body shows the movement that is chosen, from where the camera has to stand.
  const { stage, body } = useStage({ person: several && taal.ready ? (taal.profile?.look ?? WHO) : null, first: card, place: "gym", own: { away: on }, still: dayDone }), live = body === "ready", view = plan?.view ?? "side";
  useEffect(() => { const s = stage.current; if (!live || !s || !card) return; if (s.plays !== card.id || dayDone) show(s, card, dayDone); s.face(view); }, [live, card, view, dayDone, stage]);
  useEffect(() => () => watching.current?.stop(), []);
  // Behind the camera's own picture there is nothing: the drawing would only take strength from the counting.
  useLayoutEffect(() => {
    if (!field) return;
    void field.go(on ? null : live ? "live" : "gym");
    if (!on) field.keep(() => { const box = words.current!.getBoundingClientRect(); if (!field.tall) { stage.current?.room(1); return box.right + 12; }
      const edge = title.current!.getBoundingClientRect().top - 14; stage.current?.room(Math.min(edge - innerHeight * 0.06, innerHeight * 0.4) / Math.max(innerWidth, innerHeight / 2)); return edge; });
    return () => field.keep(null);
  }, [field, on, live, stage]);
  // The button that was pressed is gone now, so the keyboard goes on with what took its place.
  useEffect(() => { if (was.current === on) return; was.current = on; (on ? halt.current?.querySelector("button") : title.current)?.focus({ preventScroll: true }); if (!on) scrollTo({ top: 0 }); }, [on]);

  const begin = (source: "camera" | Blob) => {
    watching.current?.stop();
    setFact(NOTHING); setPace(null); setFilm(source !== "camera");
    watching.current = watch({
      source, video: video.current!, plan, depthAllowed: deeper ? DEEPEST : undefined, onFact: setFact, onState: setState,
      onPace: (p) => { const now = performance.now(); if (now - told.current > 500) { told.current = now; setPace({ ...p, refused: [...p.refused] }); } },
    });
  };
  const choice = (id: string) => { setMove(id); if (over) setState("before"); };
  const choose = <label className={css.choose}><input type="file" accept="video/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) begin(f); e.target.value = ""; }} />{say("camera.film")}</label>;
  const line = state === "asking" || state === "loading" ? say(`camera.${state}`) : said.line({ ...fact, blind: fact.sees === true ? null : fact.sees }, move, card, !film);
  const blind = state === "watching" && fact.sees !== true, counted = said.counted(move, fact.reps);

  return (
    <div className={css.page} data-on={on || undefined}>
      <main id="words" ref={words} className={css.column}>
        <Header className={css.header} back="/" />
        <div className={css.view} hidden={!on} style={{ "--shape": shape } as CSSProperties}>
          <video ref={video} data-mirror={!film || undefined} muted playsInline aria-hidden="true" onLoadedMetadata={(e) => setShape(e.currentTarget.videoWidth / e.currentTarget.videoHeight || 4 / 3)} />
          {!film && state !== "asking" && (blind || !fact.ready) && <><Stand move={move} className={css.stand} /><p className={css.here}>{said.here(move)}</p></>}
        </div>
        {on ? (
          <section className={css.live}>
            <p className={css.sign}><i aria-hidden="true" />{say(film ? "camera.playing" : "camera.on")}</p>
            <p className={css.count} aria-hidden="true"><NumberFlow value={fact.reps} /></p>
            <div className={css.line} role="status">
              <span className="unseen">{fact.reps > 0 && counted}</span>
              {blind && <b>{say("camera.blind")}</b>}
              <p data-cue={fact.cue && !blind ? "" : undefined}>{line}</p>
            </div>
            <div ref={halt} className={css.do}><Button main onClick={() => watching.current?.stop()}>{say("camera.stop")}</Button></div>
          </section>
        ) : dayDone ? (
          <section className={css.ask}><h1 ref={title} tabIndex={-1}>{usual("try.rest.title")}</h1><p>{usual("why.today_over")}</p><div className={css.do}><ButtonLink main href="/home">{usual("try.done.home")}</ButtonLink></div></section>
        ) : (
          <section className={css.ask}>
            <h1 ref={title} tabIndex={-1}>{over ? counted : several ? more("watch.title") : say("camera.title")}</h1>
            <p role={wrong ? "alert" : undefined}>{wrong ? say(`camera.${state}`) : !over ? (several ? more("watch.text") : say("camera.text")) : film ? "" : say("camera.off")}</p>
            {several && state !== "unsupported" && (
              <fieldset className={css.moves}>
                <legend className="unseen">{more("watch.title")}</legend>
                <div className={css.parts} role="group" aria-label={usual("move.group")}>{(Object.keys(PARTS) as (keyof typeof PARTS)[]).map((p) => <button key={p} type="button" aria-pressed={partOf(move) === p} onClick={() => partOf(move) !== p && choice(WATCHED.find((id) => partOf(id) === p)!)}>{PARTS[p].map((g) => usual(`move.group.${g}`)).join(" · ")}</button>)}</div>
                <div key={partOf(move)} className={css.tiles}>
                  {WATCHED.filter((id) => partOf(id) === partOf(move)).map((id) => (
                    <label key={id}>
                      <input type="radio" name="move" value={id} aria-label={nameOf(id)} checked={id === move} onChange={() => choice(id)} />
                      <Drawn rows={marks[id as keyof typeof marks]} /><span>{/* a name isn't broken at its hyphen */ nameOf(id).replaceAll("-", "-\u2060")}</span>
                    </label>
                  ))}
                </div>
                <p role="status">{no ? <b>{no}</b> : <><b>{more({ side: "watch.side", front: "watch.front", sit: "watch.sideways", floor: "watch.floor" }[beginsAs(move)] as "watch.side")}</b>{" "}{more(plan && !plan.fault ? "watch.counts" : "watch.corrects")}</>}</p>
              </fieldset>
            )}
            <div className={css.do}>{state !== "unsupported" && !no && <><Button main onClick={() => begin("camera")}>{say(over ? "camera.again" : "camera.start")}</Button>{choose}</>}{(over || state === "unsupported") && <ButtonLink href="/">{usual("app.back_home")}</ButtonLink>}</div>
            {move === SQUAT && <p className={css.deeper}><button type="button" aria-pressed={deeper} onClick={() => setDeeper(!deeper)}><i aria-hidden="true" />{say("camera.deeper")}</button></p>}
            <ul className={css.small}><li>{say("camera.private")}</li><li>{say("camera.care")}</li><li>{move === SQUAT ? say("camera.untested") : more("watch.new")}</li></ul>
          </section>
        )}
        {(on || over) && (
          <details className={css.testing}>
            <summary>{say("camera.testing")}</summary>
            <dl>
              <div><dt>{say("camera.testing.pace")}</dt><dd>{pace ? pace.perSecond.toFixed(0) : "0"}</dd></div>
              <div><dt>{say("camera.testing.ms")}</dt><dd>{pace ? pace.ms.toFixed(0) : "0"} ms</dd></div>
              <div><dt>{say("camera.testing.refused")}</dt><dd>{pace?.refused.length ?? 0}</dd></div>
            </dl>
          </details>
        )}
      </main>
    </div>
  );
}
