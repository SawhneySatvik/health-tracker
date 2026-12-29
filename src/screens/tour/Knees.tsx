"use client";
import { useEffect, useRef, type RefObject } from "react";
import { pictureOn, useField } from "@/field";
import type { LiveStage } from "@/stage";
import css from "./tour.module.css";

/** The stage keeps its body to itself. This is the one place that looks at it from outside, and without any of it there are simply no marks. */
interface Inside { shown?: Record<string, { at: readonly number[] }> | null; yaw?: number; U?: { uView?: { value: { elements: ArrayLike<number> } } } }
/** Where a joint is seen now, on the whole picture from 0 to 1, and how long 10 cm are there. */
function seen(stage: LiveStage, bone: string): { x: number; y: number; unit: number } | null {
  const { shown, yaw = 0, U } = stage as unknown as Inside, at = shown?.[bone]?.at, m = U?.uView?.value.elements; if (!at || !m) return null;
  const x = Math.cos(yaw) * at[0] + Math.sin(yaw) * at[2], z = Math.cos(yaw) * at[2] - Math.sin(yaw) * at[0];
  const on = (y: number) => { const w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w / 2 + 0.5, 0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w / 2]; }, /* the kneecap lies a little below the joint */ [u, v] = on(at[1] - 0.03), [, higher] = on(at[1] + 0.06);
  return { x: u, y: v, unit: Math.abs(v - higher) };
}
/** The four corners of a frame, three squares each. */
const CORNERS = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [[x, y], [x * 0.62, y], [x, y * 0.62]] as const));

/** A small frame round each knee, that goes with it. */
export function Knees({ stage }: { stage: RefObject<LiveStage | null> }) {
  const field = useField(), marks = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!field) return;
    return field.follow(() => {
      const s = stage.current, page = pictureOn({ width: innerWidth, height: document.querySelector<HTMLElement>(".field")?.clientHeight || innerHeight, tall: field.tall, plain: field.kind === "flat" });
      (["calf_l", "calf_r"] as const).forEach((bone, i) => { const g = marks.current?.children[i], at = s && seen(s, bone); if (at) g?.setAttribute("transform", `translate(${(page.left + at.x * page.side).toFixed(1)} ${(page.top + at.y * page.side).toFixed(1)}) scale(${(at.unit * page.side).toFixed(2)})`); });
    });
  }, [field, stage]);
  return <svg ref={marks} className={css.marks} data-still="" aria-hidden="true">{[0, 1].map((i) => <g key={i} transform="scale(0)">{CORNERS.map(([x, y]) => <rect key={`${x} ${y}`} x={x - 0.14} y={y - 0.14} width=".28" height=".28" />)}</g>)}</svg>;
}
