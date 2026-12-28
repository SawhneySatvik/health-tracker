"use client";
// The small things that happen beside each scene. Each plays when its scene comes to rest.
import NumberFlow from "@number-flow/react";
import { useCallback, useEffect, useState } from "react";
import { Cells, Guess, Week, type Beats, type Cell } from "../parts";
import { useWords, type WordKey } from "../shell/words";
import css from "./first.module.css";

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Counts from 0 to `length` once `on`, then stays there, even if the line changes to another language. */
export function useTyped(length: number, on: boolean, seconds: number) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    if (!on || calm()) return;
    const from = performance.now();
    let raf = requestAnimationFrame(function step(now) {
      const u = Math.min(1, (now - from) / (seconds * 1000));
      setN(u < 1 ? Math.round(u * length) : null);
      if (u < 1) raf = requestAnimationFrame(step);
    });
    return () => { cancelAnimationFrame(raf); setN(null); };
  }, [length, on, seconds]);
  return n ?? length;
}

const wave = (i: number, t: number) => Math.abs(Math.sin(i * 1.7 + t * 5.1) * Math.sin(i * 0.63 - t * 3.3) * Math.sin(i * 0.21 + t * 1.4 + 1));
const VOICE = 24;

export function Ask({ on }: { on: boolean }) {
  const { say } = useWords(), line = say("first.ask.you"), n = useTyped(line.length, on, 0.9), talking = n < line.length;
  const voice = useCallback<Cell>((x, y, t) => {
    const swell = Math.sin((Math.PI * (x + 0.5)) / VOICE), up = swell * (0.18 + 0.95 * wave(x, t)) * 4.6 * (talking ? 1 : 0.42);
    return [Math.abs(y - 4) <= up ? 1 : y === 4 ? 0.32 : 0, true];
  }, [talking]);
  return (
    <div className={`${css.demo} ${css.ask}`} data-on={on || undefined}>
      <Cells columns={VOICE} rows={9} size={3} gap={2} cell={voice} moving={on} />
      {/* The whole line holds its room, so nothing shifts while it is typed. */}
      <span className={css.you}><span className="unseen">{line}</span><span aria-hidden="true">{line.slice(0, n)}<span className={css.wait}>{line.slice(n)}</span></span></span>
      <p className={css.answer} data-late={talking || undefined}>{say("first.ask.coach")}</p>
    </div>
  );
}

export function Lunch({ on }: { on: boolean }) {
  const { say } = useWords(), before = 21, after = 28, [grams, setGrams] = useState(after);
  useEffect(() => {
    if (!on || calm()) return;
    const start = setTimeout(() => setGrams(before), 0), end = setTimeout(() => setGrams(after), 900);
    return () => { clearTimeout(start); clearTimeout(end); };
  }, [on]);
  return (
    <div className={css.demo} data-on={on || undefined}>
      <ul className={css.plate}>
        <li>{say("first.lunch.rotis")}<span className={css.right}>{say("part.said")}</span></li>
        <li>{say("first.lunch.dal")}<span className={css.right}><Guess thing={say("first.lunch.dal")} /></span></li>
        <li>{say("first.lunch.rice")}<span className={css.right}><Guess thing={say("first.lunch.rice")} /></span></li>
        <li className={css.sum}>{say("first.lunch.curd")} <b><NumberFlow value={grams} suffix={` ${say("first.lunch.grams")}`} /></b></li>
      </ul>
    </div>
  );
}

const PHASES: readonly WordKey[] = ["first.mind.in", "first.mind.hold", "first.mind.out", "first.mind.rest"];
/** Box breathing: in, hold, out, rest, four counts each. */
const breath: Cell = (x, y, t) => {
  const c = t % 16, phase = Math.floor(c / 4), u = (c % 4) / 4, ease = u * u * (3 - 2 * u), full = [ease, 1, 1 - ease, 0][phase];
  const from = Math.hypot(x - 10, y - 10), edge = 2.6 + 7.4 * full;
  return [from < edge ? 1 - 0.72 * (from / (edge + 0.01)) ** 2 : from < edge + 1 ? 0.2 : from < 10.6 ? 0.07 : 0, from < edge];
};

export function Mind({ on }: { on: boolean }) {
  const { say } = useWords(), [phase, setPhase] = useState(0);
  const tell = useCallback((t: number) => setPhase(Math.floor((t % 16) / 4)), []);
  return (
    <div className={`${css.demo} ${css.breathe}`} data-on={on || undefined}>
      <Cells columns={21} rows={21} size={5} gap={3} cell={breath} moving={on} onFrame={tell} />
      <div><b>{say(PHASES[phase])}</b><span className={css.soft}>{say("first.mind.count")}</span></div>
    </div>
  );
}

const HOURS = [7, 6.5, 7.5, 6, 7, 6.5, 5];
/** Seven nights, one square for each half hour. Last night is the lit one. */
const nights: Cell = (x, y) => {
  if (x % 4 === 3) return [0, false];
  const day = x >> 2, full = 16 - y < HOURS[day] * 2, last = day === 6;
  return [full ? (last ? 1 : 0.42) : y > 0 ? 0.07 : 0, full && last];
};

export function Sleep({ on }: { on: boolean }) {
  const { say } = useWords(), [less, setLess] = useState(true);
  useEffect(() => {
    if (!on || calm()) return;
    const start = setTimeout(() => setLess(false), 0), end = setTimeout(() => setLess(true), 700);
    return () => { clearTimeout(start); clearTimeout(end); };
  }, [on]);
  return (
    <div className={`${css.demo} ${css.sleep}`} data-on={on || undefined}>
      <Cells columns={27} rows={17} size={5} gap={2} cell={nights} moving={false} label={say("first.sleep.nights")} />
      <dl>
        <dt className={css.soft}>{say("first.sleep.last_night")}</dt><dd><NumberFlow value={less ? 5 : 7} suffix={` ${say("first.sleep.hours")}`} /></dd>
        <dt className={css.soft}>{say("first.sleep.today")}</dt><dd><NumberFlow value={less ? 2 : 3} suffix={` ${say("first.sleep.sets")}`} /></dd>
      </dl>
    </div>
  );
}

export const WEEK: Beats = ["done", "done", "rest", "open", "done", "done", "open"];
export function Rhythm({ on }: { on: boolean }) {
  return <div className={`${css.demo} ${css.rhythm}`} data-on={on || undefined}><Week beats={WEEK} size={30} /></div>;
}
