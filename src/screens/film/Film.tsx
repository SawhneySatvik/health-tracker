"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { useField } from "@/field";
import { ButtonLink, Header } from "../parts";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import soon from "../soon/soon.module.css";
import words from "../../../content/words/new/film.json";
import css from "./film.module.css";

/** Three stories and one beat, on a page of its own so that it can be sent as a link. The English words are in the picture, and in a track for whoever needs them read out. */
export function Film() {
  const field = useField(), { say } = useWords(), { say: more } = useMore(words), film = useRef<HTMLVideoElement>(null), [begun, setBegun] = useState(false);
  useLayoutEffect(() => { void field?.go(null); }, [field]);
  return (
    <div className={`${soon.page} ${css.page}`}>
      <Header back="/" />
      <main id="words">
        <div className={css.frame}>
          <video ref={film} src="/film/same-beat.mp4" poster="/film/same-beat.jpg" preload="metadata" playsInline controls={begun} onPlay={() => setBegun(true)}>
            <track default kind="captions" srcLang="en" label="English" src="/film/same-beat.vtt" />
          </video>
          {!begun && (
            <button type="button" aria-label={say("preview.film.play")} onClick={() => void film.current?.play()}>
              {/* A play mark made of squares */}
              <svg viewBox="0 0 41 62" width="62" height="94" aria-hidden="true">{Array.from({ length: 6 }, (_, x) => Array.from({ length: 11 - 2 * x }, (_, y) => <rect key={`${x}-${y}`} x={x * 7} y={(x + y) * 5.7} width="5.4" height="4.4" />))}</svg>
            </button>
          )}
        </div>
        <div className={css.about}>
          <h1>{more("film.name")}</h1>
          <p>{more("film.text")}</p>
          <small>{more("film.true")}</small>
          <div className={soon.do}><ButtonLink main href="/try">{say("first.try")}</ButtonLink><ButtonLink href="/">{say("app.back_home")}</ButtonLink></div>
        </div>
      </main>
    </div>
  );
}
