"use client";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useField } from "@/field";
import { ButtonLink, LightSwitch, Mark } from "../parts";
import { useWords } from "../shell/words";
import soon from "../soon/soon.module.css";
import css from "./film.module.css";

const TALL = "(max-width: 34em), (max-aspect-ratio: 9/10)";
const listen = (tell: () => void) => { const m = matchMedia(TALL); m.addEventListener("change", tell); return () => m.removeEventListener("change", tell); };

/** The film of one question, on a page of its own so that it can be sent as a link. Wide on a laptop, tall on a phone. */
export function Film() {
  const field = useField(), { say } = useWords(), film = useRef<HTMLVideoElement>(null), [begun, setBegun] = useState(false);
  const tall = useSyncExternalStore(listen, () => matchMedia(TALL).matches, () => false), name = tall ? "clock-tall" : "clock";
  useLayoutEffect(() => { void field?.go(null); }, [field]);
  return (
    <div className={`${soon.page} ${css.page}`}>
      <header><Mark /><LightSwitch /></header>
      <main id="words">
        <div className={css.frame} data-tall={tall || undefined}>
          <video key={name} ref={film} src={`/film/${name}.mp4`} poster={`/film/${name}.jpg`} preload="metadata" playsInline controls={begun} onPlay={() => setBegun(true)} />
          {!begun && (
            <button type="button" aria-label={say("preview.film.play")} onClick={() => void film.current?.play()}>
              {/* A play mark made of squares */}
              <svg viewBox="0 0 41 62" width="62" height="94" aria-hidden="true">{Array.from({ length: 6 }, (_, x) => Array.from({ length: 11 - 2 * x }, (_, y) => <rect key={`${x}-${y}`} x={x * 7} y={(x + y) * 5.7} width="5.4" height="4.4" />))}</svg>
            </button>
          )}
        </div>
        <div className={css.about}>
          <h1>{say("preview.film.name")}</h1>
          <p>{say("preview.film.text")}</p>
          <div className={soon.do}><ButtonLink main href="/try">{say("first.try")}</ButtonLink><ButtonLink href="/move">{say("preview.moves")}</ButtonLink></div>
        </div>
      </main>
    </div>
  );
}
