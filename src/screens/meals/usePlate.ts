"use client";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { pictureOn, useField, type Field } from "@/field";
import { FLAT, Plate, readyFor, type Part, type Place } from "@/plate";
import { useLight } from "../shell/light";
import { changeTo, takeDown } from "../shell/useStage";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** The picture's square on the page. The canvas is as tall as the screen gets, which on a phone is more than what is seen now. */
const square = (field: Field) => pictureOn({ width: innerWidth, height: document.querySelector<HTMLElement>(".field")?.clientHeight || innerHeight, tall: field.tall, plain: field.kind === "flat" });
/** As sharp as this screen shows it, in steps, so that a window being pulled doesn't draw it anew each time. */
const fine = (field: Field) => Math.min(field.kind === "full" && !field.tall ? 1408 : 1024, Math.ceil((square(field).side * Math.min(devicePixelRatio || 1, 2)) / 128) * 128);

/** Where the words leave room for the plate: beside them, or above them on a tall screen as the page opens. */
function room(field: Field, column: HTMLElement): Place {
  const s = square(field), words = column.getBoundingClientRect(), tall = field.tall;
  const from = tall ? column.firstElementChild!.getBoundingClientRect().bottom + scrollY : 0, to = tall ? column.lastElementChild!.getBoundingClientRect().top + scrollY : innerHeight;
  const left = tall ? 0 : words.right + 12 + innerWidth * 0.06, wide = innerWidth - left;
  // on a tall screen the picture breaks up towards the words: the rim may, and the dishes may not
  const whole = to - innerHeight * 0.085, r = Math.max(40, tall ? Math.min(wide * 0.44, (whole - from) / (1 + FLAT)) : Math.min(wide * 0.46, (to - from) * 0.44));
  return { x: ((tall ? wide / 2 : innerWidth - r * 1.05) - s.left) / s.side, y: ((tall ? from + r : (from + to) / 2) - s.top) / s.side, r: r / s.side };
}

export interface Tap { part: number; dish: string; /** Px from the page's top left corner. */ x: number; y: number; r: number }
/**
 * The real meal behind a page, as a picture that breaks up into the next one. `taps` is where its dishes are, for a finger, and empty while there is nothing to tap.
 * Where the pictures can't be had, a plate that isn't this meal stands there as before, and the page says the same in words.
 */
export function usePlate(parts: readonly Part[] | null, column: RefObject<HTMLElement | null>): { taps: Tap[]; missing: boolean; choose: (part: number | null) => void } {
  const field = useField(), light = useLight(), plate = useRef<Plate | null>(null), shown = useRef<{ live: Plate; close(): void } | null>(null), now = useRef({ parts, light }), [taps, setTaps] = useState<Tap[]>([]), [missing, setMissing] = useState(false);
  useEffect(() => { now.current = { parts, light }; });
  const read = useCallback(() => {
    const p = plate.current; if (!p || !field) return; const s = square(field);
    setTaps(p.where.map((w) => ({ part: w.part, dish: w.dish, x: s.left + w.x * s.side, y: s.top + w.y * s.side, r: w.r * s.side })));
  }, [field]);

  useEffect(() => { if (!field) return; return () => { takeDown(field, shown.current); plate.current = shown.current = null; }; }, [field]);
  const name = parts?.map((p) => `${p.n} ${p.dish}`).join() ?? "";
  useEffect(() => {
    const { parts } = now.current; if (!field || !name || !parts) return;
    let on = true;
    void readyFor(parts, now.current.light).then((ok) => {
      if (!on || !column.current) return;
      setMissing(!ok); if (!ok) { setTaps([]); return void field.go("thali"); }
      const put = (p: Plate) => { p.size(fine(field)); p.stand(room(field, column.current ?? document.body)); p.set(parts, now.current.light); read(); };
      const p = plate.current;
      if (p) return void field.go("live", { turn: () => { if (plate.current === p) put(p); } });
      const made = plate.current = new Plate(now.current.light, fine(field), still); shown.current = { live: made, close() {} }; put(made); void changeTo(field, shown.current);
    });
    return () => { on = false; };
  }, [field, name, column, read]);
  useEffect(() => { void plate.current?.lighting(light); }, [light]);

  // the window, the letters or the words above it changed: the plate goes where there is room now
  useEffect(() => {
    if (!field || !column.current) return;
    const fit = () => { const p = plate.current; if (!p || !column.current) return; p.size(fine(field)); p.stand(room(field, column.current)); read(); };
    const watch = new ResizeObserver(fit); watch.observe(column.current); addEventListener("resize", fit);
    return () => { watch.disconnect(); removeEventListener("resize", fit); };
  }, [field, column, read]);

  const choose = useCallback((part: number | null) => plate.current?.choose(part, getComputedStyle(document.documentElement).getPropertyValue("--lit").trim() || "#e6b68b"), []);
  return { taps, missing, choose };
}
