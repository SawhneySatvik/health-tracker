"use client";
import { useEffect, useRef } from "react";
import { useField } from "@/field";
import { useLight } from "../shell/light";

/** How bright the square at x, y is at a time in seconds, 0 to 1, and whether it is lit. */
export type Cell = (x: number, y: number, seconds: number) => readonly [number, boolean];

interface Props { columns: number; rows: number; size: number; gap: number; cell: Cell; moving: boolean; label?: string; onFrame?: (seconds: number) => void }

/** A small drawing made of squares: a voice, a breath, a week of sleep. It moves only while `moving`, in the field's own loop. */
export function Cells({ columns, rows, size, gap, cell, moving, label, onFrame }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null), field = useField(), light = useLight();
  const w = columns * (size + gap) - gap, h = rows * (size + gap) - gap;

  useEffect(() => {
    const el = canvas.current, pen = el?.getContext("2d");
    if (!el || !pen) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    el.width = w * ratio; el.height = h * ratio;
    pen.scale(ratio, ratio);
    const style = getComputedStyle(document.documentElement), ink = style.getPropertyValue("--ink"), lit = style.getPropertyValue("--lit");
    const draw = (seconds: number) => {
      pen.clearRect(0, 0, w, h);
      for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
        const [bright, on] = cell(x, y, seconds);
        if (bright <= 0.01) continue;
        pen.globalAlpha = Math.min(1, bright);
        pen.fillStyle = on ? lit : ink;
        pen.fillRect(x * (size + gap), y * (size + gap), size, size);
      }
    };
    let time = 2;
    draw(time);
    if (!moving || !field || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    time = 0;
    return field.follow((dt) => { time += dt; draw(time); onFrame?.(time); });
  }, [cell, columns, field, gap, h, light, moving, onFrame, rows, size, w]);

  return <canvas ref={canvas} style={{ width: w, height: h, display: "block", flex: "none" }} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}
