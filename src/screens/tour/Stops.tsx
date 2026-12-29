"use client";
// What there is on each stop. Every one is the app's own part, given Asha's data. Nothing here asks our server for anything that costs, and nothing is kept.
import type { Card } from "@taal/cards";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import camera from "../../../content/words/new/camera.json";
import front from "../../../content/words/new/front.json";
import table from "../../../content/words/new/tour.json";
import watch from "../../../content/words/new/watch.json";
import { useField } from "@/field";
import type { LiveStage } from "@/stage";
import first from "../first/first.module.css";
import { useTyped } from "../first/demos";
import { useHear } from "../first/hear";
import { realDay } from "../home/real";
import { Today } from "../home/Today";
import { ButtonLink } from "../parts";
import { useMore } from "../shell/more";
import { show } from "../shell/useStage";
import { useWords } from "../shell/words";
import { Changed, type Told } from "../week/Changed";
import { LINES, rowsOf } from "../week/changes";
import { linePairs } from "../week/pairs";
import { reasons } from "../week/words";
import { lighter, type Asha } from "./asha";
import { Knees } from "./Knees";
import { Counting, DOTS, FILM } from "./recording";
import css from "./tour.module.css";

export interface Moves { stage: RefObject<LiveStage | null>; /** The body is there. */ ready: boolean; still: () => boolean }
const nothing = () => {};

function Hear({ words, on }: { words: string; on: boolean }) {
  const { say, language } = useMore(front), { playing, hear, hush } = useHear(on);
  return <button type="button" className={first.hear} aria-pressed={playing !== null} onClick={() => (playing ? hush() : void hear(language, words))}><i aria-hidden="true" />{say("front.hear")}</button>;
}

/** While somebody is still finding their data. After a while it says so, and Next works all along. */
export function Wait() {
  const { say } = useMore(table), { say: more } = useMore(front), [late, setLate] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLate(true), 8_000); return () => clearTimeout(t); }, []);
  return <p className={css.wait} role="status">{late ? say("tour.lost") : more("example.wait")}</p>;
}

/** The same movement, with nothing of the body lit but this. */
const only = (card: Card, lit: string[]): Card => ({ ...card, moments: card.moments.map((m) => ({ ...m, muscles: { main: lit, help: [] } })) });
/** The question is a button. The body stops, turns to the front, whole, and lights its knees and nothing else, and the coach's own recording says it. */
export function Ask({ stage, ready, still, squat, answer }: Moves & { squat: Card; answer: string }) {
  const { say, language } = useMore(table), [asked, setAsked] = useState(false), { playing, hear, hush } = useHear(true);
  useEffect(() => {
    const s = ready ? stage.current : null; if (!s?.player) return;
    // `light` in an order would come so close that the head is cut off, so the knees are what this movement lights
    show(s, only(squat, asked ? ["knees"] : [])); let again: ReturnType<typeof setInterval> | undefined;
    if (asked) { const down = () => s.obey({ do: "show", moment: "go_down", view: "front", speed: "slow" }); down(); if (!still()) again = setInterval(down, 9_000); }
    else { s.player.look("three_quarter"); if (still()) s.obey({ do: "hold" }); }
    return () => { clearInterval(again); show(s, squat); };
  }, [stage, ready, asked, still, squat]);
  return (
    <div className={css.demo}>
      <button type="button" className={css.ask} data-lit={!asked || undefined} aria-pressed={asked} onClick={() => { setAsked(true); if (playing) hush(); else void hear(language, answer); }}><i data-playing={playing !== null || undefined} aria-hidden="true" />{say("tour.ask.you")}</button>
      {asked && ready && <Knees stage={stage} />}
      <div role="status">{asked && <p className={css.answer}>{answer}<span className="unseen"> {say("tour.ask.shown")}</span></p>}</div>
    </div>
  );
}

/** One wrong way for three seconds, and then the right one. */
export function Wrong({ stage, ready, still }: Moves) {
  const { say } = useMore(table), { say: said } = useMore(camera), field = useField(), [wrong, setWrong] = useState(true), cue = said("camera.cue.chest");
  const show = useCallback((bad: boolean) => { const s = stage.current; setWrong(bad); if (bad) s?.obey({ do: "show_mistake", id: "only_bending_forward" }); else s?.obey({ do: "show", moment: "go_down", view: "side", speed: "slow", loop: "whole" }); }, [stage]);
  useEffect(() => {
    if (!ready || !field) return; const s = stage.current; if (!s) return;
    s.obey({ do: "show_mistake", id: "only_bending_forward" }); let bad = true;
    const stop = [field.follow(() => { const is = Boolean(s.player?.frame.mistake); if (is !== bad) setWrong((bad = is)); }), s.onTick((t) => { if (t.tick === "shown" && !still()) s.obey({ do: "show", moment: "go_down", view: "side", loop: "whole" }); })];
    return () => stop.forEach((x) => x());
  }, [stage, ready, field, still]);
  return (
    <div className={css.demo}>
      <div className={css.two} role="group" aria-label={say("tour.wrong.title")}>{([true, false] as const).map((bad) => <button key={String(bad)} type="button" aria-pressed={wrong === bad} data-lit={wrong === bad || undefined} onClick={() => show(bad)}>{say(bad ? "tour.wrong.no" : "tour.wrong.yes")}</button>)}</div>
      <p className={css.answer}>{cue}</p><Hear words={cue} on />
    </div>
  );
}

/** A correction stands at least this long after its last moment, so that it can be read. */
const READ = 4_000;
/** A recording of our own drawn body, and what the body finder saw in it. The app's own counter counts it here, picture by picture, as it would count a person. */
export function Sees() {
  const { say } = useMore(table), { say: seen } = useMore(watch), { say: said } = useMore(camera), video = useRef<HTMLVideoElement>(null), dots = useRef<SVGGElement>(null), [counted, setCounted] = useState<{ reps: number; cue: boolean }>({ reps: 0, cue: false }), [on, setOn] = useState(false), [lost, setLost] = useState(false);
  useEffect(() => {
    const v = video.current; if (!v) return; let frame = 0, gone = false, counting: Counting | null = null;
    void Counting.open().then((c) => { if (!gone) counting = c; }).catch(() => setLost(true));
    let since = -Infinity;
    const look = () => {
      frame = requestAnimationFrame(look); if (!counting) return;
      const { reps, cue: now, joints } = counting.until(v.currentTime * 1000), t = performance.now(); if (now) since = t;
      const cue = now || t - since < READ; setCounted((was) => (was.reps === reps && was.cue === cue ? was : { reps, cue }));
      [...(dots.current?.children ?? [])].forEach((dot, i) => { const p = joints[i]; if (p) { dot.setAttribute("x", String(p.x - 0.007)); dot.setAttribute("y", String(p.y - 0.007)); } });
    };
    frame = requestAnimationFrame(look);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) void v.play().catch(nothing); // a phone that saves its battery waits for the button
    return () => { gone = true; cancelAnimationFrame(frame); };
  }, []);
  const toggle = () => { const v = video.current; if (!v) return; if (v.paused) void v.play().catch(() => setLost(true)); else v.pause(); };
  return (
    <div className={css.demo}>
      <div className={css.film} data-still="">
        <video ref={video} src={FILM} muted playsInline preload="auto" aria-hidden="true" onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => setOn(false)} onError={() => setLost(true)} />
        <svg viewBox="0 0 1 1" aria-hidden="true"><g ref={dots}>{Array.from({ length: DOTS }, (_, i) => <rect key={i} x="-1" y="-1" width=".014" height=".014" />)}</g></svg>
        <span className={css.sign}><i aria-hidden="true" />{say("tour.sees.mark")}</span>
      </div>
      {lost ? <p className={css.wait} role="status">{say("tour.lost")}</p> : <><b className={css.count} data-lit="">{seen("watch.counted", { n: counted.reps })}</b><p className={css.cue} role="status" data-in={counted.cue || undefined}>{counted.cue ? seen("watch.cue.arms_half") : ""}</p></>}
      <div className={css.do}><button type="button" className={css.quiet} onClick={toggle}>{say(on ? "tour.sees.pause" : "tour.sees.play")}</button><ButtonLink small href="/sight">{say("tour.sees.yours")}</ButtonLink></div>
      <small className={css.small}>{said("camera.private")}</small>
    </div>
  );
}

/** Her sentence, and the lines of her day that come of it, in the app's own list. */
export function Say({ stage, ready, still, asha, dishes }: Moves & { asha: Asha | null; dishes: Readonly<Record<string, string>> }) {
  const { say: word } = useWords(), { say } = useMore(table), line = say("tour.say.you"), n = useTyped(line.length, true, 2.2), typing = n < line.length;
  const day = useMemo(() => {
    if (!asha) return null; const all = realDay({ held: asha.after, plan: asha.plan, dish: (id) => dishes[id] ?? id.replaceAll("_", " ") }, word);
    // only to look at: what a tap would change is Asha's, and she isn't there
    return { ...all, why: null, today: all.today.filter((e) => e.done).map(({ go: _go, href: _href, tick: _tick, logs: _logs, ...e }) => e) };
  }, [asha, dishes, word]);
  useEffect(() => { if (ready && still()) stage.current?.obey({ do: "hold" }); }, [stage, ready, still]);
  return (
    <div className={css.demo}>
      <p className={css.you} data-lit=""><span className="unseen">{line}</span><span aria-hidden="true">{line.slice(0, n)}<span className={css.yet}>{line.slice(n)}</span></span></p>
      {day ? <div className={css.day} data-late={typing || undefined}><Today day={day} state="normal" onTalk={nothing} onTick={nothing} /></div> : <Wait />}
    </div>
  );
}

/** Her workout as it stood and as it stands now, side by side, by our own rules. The body does the first movement of it. */
export function Lighter({ stage, ready, still, asha, cards }: Moves & { asha: Asha | null; cards: readonly Card[] }) {
  const { say } = useWords(), told = useMemo<Told | null>(() => {
    if (!asha) return null; const { was, now, why } = lighter(asha);
    return { is: "changed", title: reasons(why, say).join(" "), pairs: linePairs(rowsOf(LINES, was, now), { cards, say, dayName: () => "" }), way: { can: () => false, back: async () => false } };
  }, [asha, cards, say]);
  useEffect(() => { const s = ready ? stage.current : null; if (!s?.player) return; s.obey({ do: "carry_on" }); s.player.look("three_quarter"); if (still()) s.obey({ do: "hold" }); }, [stage, ready, still]);
  return <div className={css.demo}>{told ? <div className={css.lighter} data-lit=""><Changed told={told} onUndo={nothing} here /></div> : <Wait />}</div>;
}
