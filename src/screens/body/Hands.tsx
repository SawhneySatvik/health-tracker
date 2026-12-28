"use client";
import { useEffect, useRef, type PointerEvent as Point, type RefObject } from "react";
import { onPicture, useField } from "@/field";
import type { LiveStage } from "@/stage";
import { SWITCHES } from "@/switches";
import body from "../../../content/words/new/body.json";
import { useMore } from "../shell/more";
import css from "./body.module.css";

type Props = {
  stage: RefObject<LiveStage | null>;
  /** The page's own layer over the body. */
  className: string; title?: string;
  /** A list that the wheel moves while the mouse is over the body. */
  scrolls?: RefObject<HTMLElement | null>;
  /** While a set is counted the body only turns. */
  only?: "turn" | false;
  /** Danger or a list of warning signs is on the screen. */
  quiet?: boolean;
};
/** How far one pixel turns the body, how much one press of a key does, and how much closer each step of a wheel comes. */
const TURN = 0.011, KEY = 0.3, CLOSER = 1.28, WHEEL = 0.011;
/** A tap: this short, this still, and the second one this soon after the first. */
const SHORT = 280, STILL = 9, SOON = 340, NEAR = 34;

/** The invisible layer over the body. A finger or a mouse turns it, and with the switch on it also comes closer and goes back. */
export const Hands = SWITCHES.body ? Whole : TurnOnly;

function TurnOnly({ stage, className, title, scrolls }: Props) {
  return <div className={className} onWheel={scrolls && ((e) => scrolls.current?.scrollBy({ top: e.deltaY }))} onPointerMove={(e) => { if (e.buttons || e.pointerType === "touch") stage.current?.turn(e.movementX * TURN); }} title={title} aria-hidden="true" />;
}

const scrollable = (box: HTMLElement | null | undefined) => Boolean(box && box.scrollHeight > box.clientHeight + 2);

function Whole({ stage, className, title, scrolls, only, quiet = false }: Props) {
  const { say } = useMore(body), field = useField(), layer = useRef<HTMLDivElement>(null), far = only === "turn" || quiet;
  const fingers = useRef(new Map<number, { x: number; y: number }>()), tap = useRef({ x: 0, y: 0, at: 0, far: 0, last: -Infinity, lx: 0, ly: 0 });
  const now = useRef({ far, field }); useEffect(() => { now.current = { far, field }; });
  // The body may still be on its way when the warning signs open, so it is told as soon as it is there, and again whenever the page changes.
  useEffect(() => { let raf = 0; const tell = () => { if (stage.current) stage.current.hush(quiet); else if (quiet) raf = requestAnimationFrame(tell); }; tell(); return () => cancelAnimationFrame(raf); });
  useEffect(() => { if (far) stage.current?.stepBack(); }, [stage, far]);

  /** Where a spot of the page is on the picture. The layer begins a little before the picture does. */
  const spot = (x: number, y: number) => { const tall = now.current.field?.tall ?? false; return onPicture(Math.min(innerWidth, Math.max(tall ? 0 : innerWidth / 2, x)), Math.min(tall ? innerHeight / 2 : innerHeight, Math.max(0, y)), { width: innerWidth, height: innerHeight, tall }); };
  const spotOf = useRef(spot); useEffect(() => { spotOf.current = spot; });

  // These have to be able to say no to the browser, or it makes the whole page larger instead.
  useEffect(() => {
    const el = layer.current!, stop = new AbortController(), listen = { passive: false, signal: stop.signal };
    const come = (times: number, x: number, y: number) => { const at = spotOf.current(x, y); if (at) stage.current?.come(times, ...at); };
    el.addEventListener("wheel", (e) => {
      const by = Math.max(-30, Math.min(30, e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY));
      if (!e.ctrlKey) {
        if (scrollable(scrolls?.current)) return scrolls!.current!.scrollBy({ top: e.deltaY });
        if (now.current.far || scrollable(document.scrollingElement as HTMLElement)) return;
      } else if (now.current.far) return;
      e.preventDefault(); come(Math.exp(-by * WHEEL), e.clientX, e.clientY);
    }, listen);
    el.addEventListener("touchmove", (e) => { if (e.touches.length > 1) e.preventDefault(); }, listen);
    // Safari has a way of its own to say that two fingers move apart on a trackpad
    let scale = 1; type Gesture = Event & { scale: number; clientX: number; clientY: number };
    el.addEventListener("gesturestart", (e) => { e.preventDefault(); scale = 1; }, listen);
    el.addEventListener("gesturechange", (e) => { const g = e as Gesture; e.preventDefault(); if (!fingers.current.size && !now.current.far) come(g.scale / scale, g.clientX, g.clientY); scale = g.scale; }, listen);
    return () => stop.abort();
  }, [stage, scrolls]);

  const down = (e: Point) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    try { layer.current!.setPointerCapture(e.pointerId); } catch { /* the finger has already gone */ }
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); Object.assign(tap.current, { x: e.clientX, y: e.clientY, at: e.timeStamp, far: fingers.current.size > 1 ? Infinity : 0 });
    stage.current?.grab();
  };
  const move = (e: Point) => {
    const all = fingers.current, was = all.get(e.pointerId), s = stage.current; if (!was || !s) return;
    const to = { x: e.clientX, y: e.clientY }; tap.current.far = Math.max(tap.current.far, Math.hypot(to.x - tap.current.x, to.y - tap.current.y));
    if (all.size === 1) { all.set(e.pointerId, to); if (to.x !== was.x) s.turn((to.x - was.x) * TURN); return; }
    const other = [...all].find(([id]) => id !== e.pointerId)![1], wide = Math.hypot(was.x - other.x, was.y - other.y), next = Math.hypot(to.x - other.x, to.y - other.y); all.set(e.pointerId, to);
    const from = spot((was.x + other.x) / 2, (was.y + other.y) / 2), at = spot((to.x + other.x) / 2, (to.y + other.y) / 2);
    if (from && at && wide > 12 && !now.current.far) s.come(next / wide, at[0], at[1], from);
  };
  const up = (e: Point, gone = false) => {
    const all = fingers.current; if (!all.delete(e.pointerId)) return; const s = stage.current, t = tap.current; if (all.size) return s?.grab();
    s?.letGo(gone || matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (gone || t.far > STILL || e.timeStamp - t.at > SHORT) { t.last = -Infinity; return; }
    if (e.timeStamp - t.last < SOON && Math.hypot(e.clientX - t.lx, e.clientY - t.ly) < NEAR) { t.last = -Infinity; s?.home(); } else Object.assign(t, { last: e.timeStamp, lx: e.clientX, ly: e.clientY });
  };
  const key = (e: React.KeyboardEvent) => {
    const s = stage.current; if (!s || e.ctrlKey || e.metaKey || e.altKey) return;
    const does: Record<string, (() => void) | undefined> = { ArrowLeft: () => s.step(-KEY), ArrowRight: () => s.step(KEY), 0: () => s.home(), ...(!far && { "+": () => s.come(CLOSER), "=": () => s.come(CLOSER), "-": () => s.come(1 / CLOSER), _: () => s.come(1 / CLOSER) }) }, act = does[e.key];
    if (act) { e.preventDefault(); act(); }
  };
  return <div ref={layer} className={`${className} ${css.hands}`} role="application" tabIndex={0} aria-label={say("body.hands")} title={title} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={(e) => up(e, true)} onKeyDown={key} />;
}
