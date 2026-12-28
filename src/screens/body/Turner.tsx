"use client";
import type { Card } from "@taal/cards";
import { useEffect, useRef, useState, type PointerEvent as Point, type RefObject } from "react";
import type { Shown } from "@/coach/session";
import type { LiveStage } from "@/stage";
import { SWITCHES } from "@/switches";
import body from "../../../content/words/new/body.json";
import { useMore } from "../shell/more";
import css from "./body.module.css";
import { useSignName } from "./useSignName";

type Props = { stage: RefObject<LiveStage | null>; /** The movement that is shown, in the language on the page. */ card?: Card | null; /** In the coach's panel, which names the signs itself and has little room on a short phone. */ panel?: boolean; /** The talk covers this one: it keeps its room on the page, so that nothing jumps, and does nothing. */ idle?: boolean };
const SIDES = ["front", "side", "back"] as const, FINE = 1000;
/** A finger has to go this far sideways, in pixels, before it moves the body. Half the width of the hand on the line. */
const ASIDE = 7, HALF = 9;

/** The lesson waits for the person, with a movement to look at. Between sets and after the last one there is none. */
export const mayLook = (s: Pick<Shown, "step" | "waiting">) => s.waiting && !["new", "rest", "felt", "done"].includes(s.step);

/** From which side, and one repetition by hand. For wherever someone looks at a movement, never while a set is counted. */
export const Turner = SWITCHES.body ? Bar : () => null;

function Bar({ stage, card, panel, idle = false }: Props) {
  const { say } = useMore(body), slider = useRef<HTMLInputElement>(null), [now, setNow] = useState({ facing: null as (typeof SIDES)[number] | null, rolls: true, free: false, moment: "" }), name = useSignName(stage, !panel && !idle && now.free);
  // The body moves by itself, so the page asks it where it is. Only a change makes React draw.
  useEffect(() => {
    if (idle) return;
    let raf = 0;
    const look = () => {
      raf = requestAnimationFrame(look); const s = stage.current, el = slider.current; if (!s || !el) return;
      const at = Math.round(s.along * FINE); if (+el.value !== at) el.value = String(at); el.style.setProperty("--at", `${at / (FINE / 100)}%`);
      const next = { facing: s.facing, rolls: s.rolls, free: s.free, moment: s.now().moment };
      setNow((was) => ((Object.keys(next) as (keyof typeof next)[]).every((k) => was[k] === next[k]) ? was : next));
    };
    raf = requestAnimationFrame(look); return () => cancelAnimationFrame(raf);
  }, [stage, idle]);
  // Whoever takes this away takes the hand off the body too.
  useEffect(() => { if (idle) return; const s = stage; return () => { s.current?.scrub(null); }; }, [stage, idle]);
  // A finger that begins on the line and goes up or down is only scrolling. So the line itself hears no finger: this box does, and waits until it knows. A tap goes to its spot, and a mouse is never waited for.
  const finger = useRef<{ x: number; id: number; on: boolean } | null>(null);
  const to = (x: number) => { const r = slider.current!.getBoundingClientRect(); stage.current?.scrub(Math.max(0, Math.min(1, (x - r.left - HALF) / Math.max(1, r.width - 2 * HALF)))); };
  const down = (e: Point) => { if (!now.free || !e.isPrimary || e.button > 0) return; const mouse = e.pointerType === "mouse"; finger.current = { x: e.clientX, id: e.pointerId, on: mouse }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* it has already gone */ } if (mouse) { e.preventDefault(); slider.current?.focus({ preventScroll: true }); to(e.clientX); } };
  const move = (e: Point) => { const f = finger.current; if (!f || f.id !== e.pointerId) return; if (!f.on && Math.abs(e.clientX - f.x) < ASIDE) return; f.on = true; to(e.clientX); };
  const up = (e: Point) => { const f = finger.current; finger.current = null; if (f && f.id === e.pointerId && !f.on) to(e.clientX); };
  const words = now.free && !now.rolls ? card?.say[now.moment]?.action : undefined;
  return (
    <div style={idle ? { visibility: "hidden" } : undefined} className={panel ? `${css.bar} ${css.panel}` : css.bar}>
      <div className={css.from} role="group" aria-label={say("body.from")}>{SIDES.map((v) => <button key={v} type="button" aria-pressed={now.facing === v} onClick={() => stage.current?.face(v)}><i aria-hidden="true" />{say(`body.${v}`)}</button>)}</div>
      <div className={css.through}>
        <button type="button" disabled={!now.free} onClick={() => { const s = stage.current; if (s?.rolls) s.scrub(s.along); else s?.roll(); }}>{say(now.rolls ? "body.pause" : "body.play")}</button>
        <span className={css.slide} data-off={!now.free || undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { finger.current = null; }}>
          <input ref={slider} type="range" min={0} max={FINE} step={10} defaultValue={0} disabled={!now.free} aria-label={say("body.through")} aria-valuetext={words} onChange={(e) => stage.current?.scrub(+e.target.value / FINE)} />
        </span>
      </div>
      <p className={css.line} role={name ? "status" : undefined}>{name || words}</p>
    </div>
  );
}
