"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Card } from "@taal/cards";
import type { Eyes as Seen, Session } from "@/coach/session";
import { beginsAs, DEEPEST, planFor, watch, type WatchState } from "@/sight";
import { useAwake } from "../shell/useAwake";
import { useSaid } from "./said";
import { Stand } from "./Stand";
import css from "./eyes.module.css";

const FAILED = ["refused", "no_camera", "unsupported", "no_signal"] as const, READ = 9_000;
type Failed = (typeof FAILED)[number];
const failed = (s: WatchState | null): s is Failed => FAILED.includes(s as Failed);

/** What the camera sees, beside the body: large until they stand where it can see them, small from then on. The lesson never waits for it. */
export function Eyes({ session, card, seen, on, deep, onTurn, onName }: { session: Session; card: Card; seen: Seen | null; on: boolean; deep: boolean; onTurn: (on: boolean) => void; onName: (name: string) => void }) {
  const said = useSaid(), { say } = said, video = useRef<HTMLVideoElement>(null), [state, setState] = useState<WatchState | null>(null), [found, setFound] = useState<string | null>(null), [shape, setShape] = useState(4 / 3);
  const move = card.id, watching = useRef<ReturnType<typeof watch> | null>(null), counting = useRef(move), placed = found === move;
  useAwake(on);
  useEffect(() => onName(say(on ? "camera.stop" : "camera.start")), [on, say, onName]);
  useEffect(() => {
    if (!on) return;
    let left = false; const what = counting.current;
    const mine = (watching.current = watch({
      source: "camera", video: video.current!, plan: planFor(what), depthAllowed: deep ? DEEPEST : undefined,
      onFact: (f) => { session.saw(f); if (f.ready) setFound(counting.current); },
      onState: (s) => { if (left) return; setState(s); if (s === "asking") setFound(null); session.sees(s === "loading" || s === "watching"); if (s !== "asking" && s !== "loading" && s !== "watching") onTurn(false); },
    }));
    return () => { left = true; watching.current = null; mine.stop(); session.sees(false); };
  }, [on, session, deep, onTurn]);
  // The next movement, and the camera can watch that one too: it stays on, and counts from nothing.
  useEffect(() => { if (counting.current === move) return; counting.current = move; watching.current?.count({ plan: planFor(move), depthAllowed: deep ? DEEPEST : undefined }); }, [move, deep]);
  const why = !on && failed(state) ? state : null;
  // On a phone the words stand at the upper edge of the coach's panel, wherever that is, and the panel leaves as much room there as they take.
  const there = on || why !== null, words = useRef<HTMLDivElement>(null), [from, setFrom] = useState<number | null>(null);
  useEffect(() => {
    const coach = document.querySelector<HTMLElement>("section[role=dialog]"), box = words.current; if (!there || !coach || !box) return;
    const look = () => { coach.dataset.seen = ""; coach.style.setProperty("--seen", `${box.offsetHeight}px`); setFrom(Math.round(coach.getBoundingClientRect().top)); }, o = new ResizeObserver(look);
    o.observe(coach); o.observe(box); addEventListener("resize", look); return () => { delete coach.dataset.seen; coach.style.removeProperty("--seen"); o.disconnect(); removeEventListener("resize", look); };
  }, [there]);
  useEffect(() => { if (!why) return; const t = setTimeout(() => setState(null), READ); return () => clearTimeout(t); }, [why]);

  const line = why || state === "asking" || state === "loading" ? say(`camera.${why ?? (state as "asking")}`) : seen ? said.line(seen, move, card) || said.counted(move, seen.reps) : "";
  return (
    <aside className={css.eyes} hidden={!there} data-large={(on && !placed) || undefined} data-floor={beginsAs(move) === "floor" || undefined} data-why={why ? "" : undefined} style={{ "--shape": shape, ...(from !== null && { "--from": `${from}px` }) } as CSSProperties}>
      <div className={css.view} hidden={!on || state === "asking"}>
        <video ref={video} muted playsInline aria-hidden="true" onLoadedMetadata={(e) => setShape(e.currentTarget.videoWidth / e.currentTarget.videoHeight || 4 / 3)} />
        {on && !placed && <Stand move={move} className={css.stand} />}
      </div>
      <div ref={words} className={css.words}>
        {on && state !== "asking" && <p className={css.sign}><i aria-hidden="true" />{say("camera.on")}</p>}
        <p role="status" data-cue={seen?.cue && !seen.blind ? "" : undefined}>{line}</p>
        {on && !placed && <small>{say("camera.private")}{move !== "squat" && <> {said.more("watch.new")}</>}</small>}
      </div>
    </aside>
  );
}
