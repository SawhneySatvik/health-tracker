"use client";
import NumberFlow from "@number-flow/react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useField } from "@/field";
import { DEEPEST, watchSquat, type Fact, type Pace, type WatchState } from "@/sight";
import table from "../../../content/words/new/camera.json";
import { Button, ButtonLink, Header } from "../parts";
import { useMore } from "../shell/more";
import { useAwake } from "../shell/useAwake";
import { useWords } from "../shell/words";
import { Stand } from "./Stand";
import css from "./sight.module.css";

const NOTHING: Fact = { reps: 0, sees: true, ready: false };

/** A page only for trying the camera: it counts squats, says one thing to change, and says when it can't see. Nothing is written down. */
export function SightPage() {
  const { say } = useMore(table), { say: usual } = useWords(), field = useField();
  const [state, setState] = useState<WatchState | "before">("before"), [fact, setFact] = useState(NOTHING), [film, setFilm] = useState(false), [deeper, setDeeper] = useState(false), [pace, setPace] = useState<Pace | null>(null), [shape, setShape] = useState(4 / 3);
  const words = useRef<HTMLElement>(null), video = useRef<HTMLVideoElement>(null), title = useRef<HTMLHeadingElement>(null), halt = useRef<HTMLDivElement>(null), watching = useRef<{ stop(): void } | null>(null), told = useRef(0);
  const on = state === "asking" || state === "loading" || state === "watching", was = useRef(on), over = state === "ended" || state === "stopped", wrong = !on && !over && state !== "before";

  useAwake(on);
  useEffect(() => () => watching.current?.stop(), []);
  // Behind the camera's own picture there is nothing: the drawing would only take strength from the counting.
  useLayoutEffect(() => {
    if (!field) return;
    void field.go(on ? null : "gym");
    if (!on) field.keep(() => { const box = words.current!.getBoundingClientRect(); return field.tall ? title.current!.getBoundingClientRect().top - 14 : box.right + 12; });
    return () => field.keep(null);
  }, [field, on]);
  // The button that was pressed is gone now, so the keyboard goes on with what took its place.
  useEffect(() => { if (was.current === on) return; was.current = on; (on ? halt.current?.querySelector("button") : title.current)?.focus({ preventScroll: true }); if (!on) scrollTo({ top: 0 }); }, [on]);

  const begin = (source: "camera" | Blob) => {
    watching.current?.stop();
    setFact(NOTHING); setPace(null); setFilm(source !== "camera");
    watching.current = watchSquat({
      source, video: video.current!, depthAllowed: deeper ? DEEPEST : undefined, onFact: setFact, onState: setState,
      onPace: (p) => { const now = performance.now(); if (now - told.current > 500) { told.current = now; setPace({ ...p, refused: [...p.refused] }); } },
    });
  };
  const choose = <label className={css.choose}><input type="file" accept="video/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) begin(f); e.target.value = ""; }} />{say("camera.film")}</label>;
  const line = state === "asking" || state === "loading" ? say(`camera.${state}`) : fact.sees !== true ? say(`camera.unseen.${fact.sees}`) : !fact.ready ? say("camera.still") : fact.cue ? say(`camera.cue.${fact.cue}`) : fact.anew ? say("camera.anew") : fact.reps ? "" : say("camera.go");
  const blind = state === "watching" && fact.sees !== true;

  return (
    <div className={css.page} data-on={on || undefined}>
      <main id="words" ref={words} className={css.column}>
        <Header className={css.header} back="/" />
        <div className={css.view} hidden={!on} style={{ "--shape": shape } as CSSProperties}>
          <video ref={video} data-mirror={!film || undefined} muted playsInline aria-hidden="true" onLoadedMetadata={(e) => setShape(e.currentTarget.videoWidth / e.currentTarget.videoHeight || 4 / 3)} />
          {!film && state !== "asking" && (blind || !fact.ready) && <><Stand className={css.stand} /><p className={css.here}>{say("camera.here")}</p></>}
        </div>
        {on ? (
          <section className={css.live}>
            <p className={css.sign}><i aria-hidden="true" />{say(film ? "camera.playing" : "camera.on")}</p>
            <p className={css.count} aria-hidden="true"><NumberFlow value={fact.reps} /></p>
            <div className={css.line} role="status">
              <span className="unseen">{fact.reps > 0 && say("camera.counted", { n: fact.reps })}</span>
              {blind && <b>{say("camera.blind")}</b>}
              <p data-cue={fact.cue && !blind ? "" : undefined}>{line}</p>
            </div>
            <div ref={halt} className={css.do}><Button main onClick={() => watching.current?.stop()}>{say("camera.stop")}</Button></div>
          </section>
        ) : (
          <section className={css.ask}>
            <h1 ref={title} tabIndex={-1}>{over ? say("camera.counted", { n: fact.reps }) : say("camera.title")}</h1>
            <p role={wrong ? "alert" : undefined}>{wrong ? say(`camera.${state}`) : !over ? say("camera.text") : film ? "" : say("camera.off")}</p>
            <div className={css.do}>{state !== "unsupported" && <><Button main onClick={() => begin("camera")}>{say(over ? "camera.again" : "camera.start")}</Button>{choose}</>}{(over || state === "unsupported") && <ButtonLink href="/">{usual("app.back_home")}</ButtonLink>}</div>
            <p className={css.deeper}><button type="button" aria-pressed={deeper} onClick={() => setDeeper(!deeper)}><i aria-hidden="true" />{say("camera.deeper")}</button></p>
            <ul className={css.small}><li>{say("camera.private")}</li><li>{say("camera.care")}</li><li>{say("camera.untested")}</li></ul>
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
