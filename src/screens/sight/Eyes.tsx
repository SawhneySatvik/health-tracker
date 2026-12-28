"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Eyes as Seen, Session } from "@/coach/session";
import { DEEPEST, watchSquat, type WatchState } from "@/sight";
import table from "../../../content/words/new/camera.json";
import { useMore } from "../shell/more";
import { useAwake } from "../shell/useAwake";
import { Stand } from "./Stand";
import css from "./eyes.module.css";

const FAILED = ["refused", "no_camera", "unsupported", "no_signal"] as const, READ = 9_000;
type Failed = (typeof FAILED)[number];
const failed = (s: WatchState | null): s is Failed => FAILED.includes(s as Failed);

/** What the camera sees, beside the body: large until they stand where it can see them, small from then on. The lesson never waits for it. */
export function Eyes({ session, seen, on, deep, onTurn, onName }: { session: Session; seen: Seen | null; on: boolean; deep: boolean; onTurn: (on: boolean) => void; onName: (name: string) => void }) {
  const { say } = useMore(table), video = useRef<HTMLVideoElement>(null), [state, setState] = useState<WatchState | null>(null), [found, setFound] = useState(false), [shape, setShape] = useState(4 / 3);
  useAwake(on);
  useEffect(() => onName(say(on ? "camera.stop" : "camera.start")), [on, say, onName]);
  useEffect(() => {
    if (!on) return;
    let left = false;
    const watching = watchSquat({
      source: "camera", video: video.current!, depthAllowed: deep ? DEEPEST : undefined,
      onFact: (f) => { session.saw(f); if (f.ready) setFound(true); },
      onState: (s) => { if (left) return; setState(s); if (s === "asking") setFound(false); session.sees(s === "loading" || s === "watching"); if (s !== "asking" && s !== "loading" && s !== "watching") onTurn(false); },
    });
    return () => { left = true; watching.stop(); session.sees(false); };
  }, [on, session, deep, onTurn]);
  const why = !on && failed(state) ? state : null;
  // On a phone the words stand at the upper edge of the coach's panel, wherever that is, and the panel leaves as much room there as they take.
  const there = on || why !== null, words = useRef<HTMLDivElement>(null), [from, setFrom] = useState<number | null>(null);
  useEffect(() => {
    const coach = document.querySelector<HTMLElement>("section[role=dialog]"), said = words.current; if (!there || !coach || !said) return;
    const look = () => { coach.dataset.seen = ""; coach.style.setProperty("--seen", `${said.offsetHeight}px`); setFrom(Math.round(coach.getBoundingClientRect().top)); }, o = new ResizeObserver(look);
    o.observe(coach); o.observe(said); addEventListener("resize", look); return () => { delete coach.dataset.seen; coach.style.removeProperty("--seen"); o.disconnect(); removeEventListener("resize", look); };
  }, [there]);
  useEffect(() => { if (!why) return; const t = setTimeout(() => setState(null), READ); return () => clearTimeout(t); }, [why]);

  const line = why || state === "asking" || state === "loading" ? say(`camera.${why ?? (state as "asking")}`) : !seen ? "" : seen.blind ? say(`camera.unseen.${seen.blind}`) : !seen.ready ? say("camera.still") : seen.cue ? say(`camera.cue.${seen.cue}`) : seen.anew ? say("camera.anew") : seen.reps ? say("camera.counted", { n: seen.reps }) : say("camera.go");
  return (
    <aside className={css.eyes} hidden={!there} data-large={(on && !found) || undefined} data-why={why ? "" : undefined} style={{ "--shape": shape, ...(from !== null && { "--from": `${from}px` }) } as CSSProperties}>
      <div className={css.view} hidden={!on || state === "asking"}>
        <video ref={video} muted playsInline aria-hidden="true" onLoadedMetadata={(e) => setShape(e.currentTarget.videoWidth / e.currentTarget.videoHeight || 4 / 3)} />
        {on && !found && <Stand className={css.stand} />}
      </div>
      <div ref={words} className={css.words}>
        {on && state !== "asking" && <p className={css.sign}><i aria-hidden="true" />{say("camera.on")}</p>}
        <p role="status" data-cue={seen?.cue && !seen.blind ? "" : undefined}>{line}</p>
        {on && !found && <small>{say("camera.private")}</small>}
      </div>
    </aside>
  );
}
