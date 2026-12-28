"use client";
// A hand on the first body: a drag turns it, a tap says the name of the part under the finger.
import { useEffect, useRef, useState } from "react";
import { onPicture, useField } from "@/field";
import { useWords, type WordKey } from "../../shell/words";
import type { Body } from "./body";
import css from "./story.module.css";

/** How far a finger may slip and still be a tap, how wide a finger is, how far the body turns for each pixel, and how long a name stays. */
const STILL = 8, FINGER = 18, TURN = 0.011, STAYS = 4200;
/** The body gathers for its first second or two, and has no parts yet. A tap in that time is kept, tried so many times at this pace, in ms, and answered as soon as it can be. */
const YOUNG = 4000, TRIES = 20, PACE = 120;
/** From the finger to the name, in px. */
const LINE = 72;
interface Named { word: WordKey; x: number; y: number; left: boolean }

export function Touch({ body, on, name, used }: { body: Body; on: boolean; /** What the figure is, for whoever cannot see it. */ name: string; /** Somebody has found out what a hand does. */ used: () => void }) {
  const field = useField(), { say } = useWords(), [named, setNamed] = useState<Named | null>(null), [way, setWay] = useState(0), young = useRef(true), kept = useRef<ReturnType<typeof setTimeout>>(undefined);
  const down = useRef({ x: 0, y: 0, last: 0, far: 0, speed: 0, at: 0, held: false });
  useEffect(() => { young.current = true; const grown = setTimeout(() => { young.current = false; }, YOUNG); return () => { clearTimeout(grown); clearTimeout(kept.current); }; }, [body]);
  // the name goes, and the body goes on, after a while or as soon as the page moves
  useEffect(() => {
    if (!named) return;
    const over = () => setNamed(null), later = setTimeout(over, STAYS); addEventListener("scroll", over, { passive: true }); addEventListener("resize", over);
    return () => { clearTimeout(later); removeEventListener("scroll", over); removeEventListener("resize", over); body.name(null); };
  }, [named, body]);

  const point = (x: number, y: number, again = 0) => {
    clearTimeout(kept.current);
    const at = field && onPicture(x, y, { width: innerWidth, height: innerHeight, tall: field.tall }); if (!at) return;
    const hit = body.touch(at[0], at[1], FINGER / Math.max(innerWidth * (field.tall ? 1 : 0.6), innerHeight * (field.tall ? 0.5 : 1)));
    setNamed(null); if (!hit) { if (again ? again < TRIES : young.current) kept.current = setTimeout(() => point(x, y, again + 1), PACE); return; }
    used(); requestAnimationFrame(() => { body.name(hit); setNamed({ word: `body.${hit.part}` as WordKey, x, y, left: x + LINE + 130 > innerWidth }); });
  };
  const turn = (by: number) => { clearTimeout(kept.current); setNamed(null); used(); body.glide(by); setWay(body.way); };
  return (
    <>
      <div className={css.touch} data-on={on || undefined} data-still="" role="slider" tabIndex={on ? 0 : -1} aria-label={`${name}. ${say("try.turn")}`} aria-valuemin={-180} aria-valuemax={180} aria-valuenow={way}
        onKeyDown={(e) => { const by = e.key === "ArrowRight" ? 0.4 : e.key === "ArrowLeft" ? -0.4 : 0; if (by) { e.preventDefault(); turn(by); } }}
        onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY, last: e.clientX, far: 0, speed: 0, at: e.timeStamp, held: true }; if (e.pointerType === "mouse") e.currentTarget.setPointerCapture(e.pointerId); body.grab(); }}
        onPointerMove={(e) => {
          const d = down.current; if (!d.held) return;
          d.far = Math.max(d.far, Math.hypot(e.clientX - d.x, e.clientY - d.y)); if (d.far <= STILL) return;
          const by = (e.clientX - d.last) * TURN; d.speed = d.speed * 0.5 + (by / Math.max(4, e.timeStamp - d.at)) * 0.5; d.last = e.clientX; d.at = e.timeStamp;
          if (named) setNamed(null);
          body.by(by);
        }}
        onPointerUp={(e) => { const d = down.current; if (!d.held) return; d.held = false; if (d.far <= STILL) return point(e.clientX, e.clientY); turn(e.timeStamp - d.at < 70 ? Math.max(-0.8, Math.min(0.8, d.speed * 120)) : 0); }}
        onPointerCancel={() => { down.current.held = false; body.by(0); }} />
      <p className={css.name} role="status" data-left={named?.left || undefined} style={named ? { left: named.x, top: named.y } : undefined}>{named && <><i aria-hidden="true" style={{ width: LINE }} /><b>{say(named.word)}</b></>}</p>
    </>
  );
}
