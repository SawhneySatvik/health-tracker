"use client";
// What the app does today, each in a few squares and a line. The words are the app's own: tests hold the borrowed ones to where they come from.
import { useCallback, useState, type ReactNode } from "react";
import camera from "../../../content/words/new/camera.json";
import mark from "../../../content/words/new/example.json";
import front from "../../../content/words/new/front.json";
import nudges from "../../../content/words/new/nudges.json";
import { Cells, Guess, Week, type Cell } from "../parts";
import { LANGUAGES, orEnglish, taught, webName, type Taught } from "../shell/languages";
import { sayIn, useMore } from "../shell/more";
import { useWords } from "../shell/words";
import { useTyped, WEEK } from "./demos";
import css from "./first.module.css";
import { useHear } from "./hear";

type P = readonly [number, number];
const go = ([x, y]: P, lean: number, long: number): P => [x + Math.sin(lean) * long, y - Math.cos(lean) * long];
/** How far a square is from a line between two joints. */
function off(x: number, y: number, [ax, ay]: P, [bx, by]: P) {
  const dx = bx - ax, dy = by - ay, u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - u * dx, y - ay - u * dy);
}
const REP = 3, REPS = 4, SHIFT = 0.55;
/** The second squat lets the chest drop. That is the one thing said, and the next one is better. */
const DROPS = 1;
/** Somebody squatting, seen from the side, as the camera is asked to see them. */
const figure: Cell = (x, y, t) => {
  const turn = Math.floor(t / REP) % REPS, down = (1 - Math.cos((2 * Math.PI * (t % REP)) / REP)) / 2;
  const ankle: P = [9, 20], knee = go(ankle, 0.5 * down, 5), hip = go(knee, -1.62 * down, 5), lean = (turn === DROPS ? 1.15 : 0.62) * down;
  const shoulder = go(hip, lean, 6), head = go(hip, lean, 8.4), hand = go(shoulder, Math.PI - 1.5 * down - 0.1, 4.6), toe: P = [11.6, 20.4];
  const limb = Math.min(off(x, y, ankle, knee), off(x, y, knee, hip), off(x, y, hip, shoulder), off(x, y, ankle, toe)), arm = off(x, y, shoulder, hand);
  const joint = Math.min(...[ankle, knee, hip, shoulder].map(([a, b]) => Math.hypot(x - a, y - b)));
  if (joint < 0.8) return [1, true];
  const body = Math.max(1 - Math.max(0, limb - 0.35) / SHIFT, 0.6 * (1 - Math.max(0, arm - 0.3) / SHIFT), Math.hypot(x - head[0], y - head[1]) < 1.75 ? 0.9 : 0);
  return [Math.max(body > 0.25 ? body : 0, y === 21 ? 0.22 : 0), false];
};
/** `mark` stands beside the count, where a page says that nobody did these squats. */
export function Squat({ on, mark }: { on: boolean; mark?: ReactNode }) {
  const { say } = useMore(camera), { say: own } = useMore(front), [at, setAt] = useState(2);
  // One is counted when they are up again.
  const tell = useCallback((t: number) => setAt(Math.floor(t / REP) % REPS), []);
  return (
    <div className={`${css.demo} ${css.squat}`} data-on={on || undefined}>
      <Cells columns={20} rows={22} size={6} gap={2} cell={figure} moving={on} onFrame={tell} label={own("front.figure")} />
      <div><b>{say("camera.counted", { n: at })}{mark}</b><span className={css.cue} data-in={at === DROPS + 1 || undefined}>{say("camera.cue.chest")}</span><small>{say("camera.untested")}</small></div>
    </div>
  );
}

export function Day({ on }: { on: boolean }) {
  const { say } = useWords(), { say: more } = useMore(front), line = more("front.day.you"), n = useTyped(line.length, on, 1.5), late = n < line.length;
  return (
    <div className={css.demo} data-on={on || undefined}>
      <Typed line={line} n={n} />
      <ul className={`${css.plate} ${css.day}`} data-late={late || undefined}>
        <li>{more("front.day.sleep")}<span className={`${css.right} ${css.lit}`}>{more("front.day.lighter")}</span></li>
        <li>{say("first.lunch.rotis")}<span className={css.right}>{say("part.said")}</span></li>
        <li>{say("first.lunch.dal")}<span className={css.right}><Guess thing={say("first.lunch.dal")} /></span></li>
        <li>{more("front.day.walk")}<span className={css.right}>{say("part.said")}</span></li>
      </ul>
    </div>
  );
}
/** The whole line holds its room, so nothing shifts while it is typed. */
const Typed = ({ line, n }: { line: string; n: number }) => <p className={css.you}><span className="unseen">{line}</span><span aria-hidden="true">{line.slice(0, n)}<span className={css.wait}>{line.slice(n)}</span></span></p>;

/** What a buddy sees, and what comes back. Both are made up, so it says that it is an example. */
export function Beside({ on }: { on: boolean }) {
  const { say, language } = useMore(front), nudge = sayIn(nudges, language)("nudge.here"), { playing, hear, hush } = useHear(on);
  return (
    <div className={`${css.demo} ${css.beside}`} data-on={on || undefined}>
      <small>{sayIn(mark, language)("example.mark")}</small>
      <dl>
        <dt>{say("front.you")}</dt><dd className={css.beats}><Week beats={WEEK} size={18} /></dd>
        <dt>{say("front.buddy")}</dt><dd className={css.you}>{nudge}</dd>
      </dl>
      <button type="button" className={css.hear} aria-pressed={playing !== null} onClick={() => (playing ? hush() : void hear(language, nudge))}><i aria-hidden="true" />{say("front.hear")}</button>
    </div>
  );
}

/** The fixed words of the danger screen, as they are said and shown there. The number isn't a link here: nobody should ring it by looking around. */
export function Safety({ on }: { on: boolean }) {
  const { say } = useMore(front), line = say("front.safety.you"), n = useTyped(line.length, on, 0.8), late = n < line.length;
  return (
    <div className={`${css.demo} ${css.safety}`} data-on={on || undefined}>
      <Typed line={line} n={n} />
      <div data-late={late || undefined}><b>112</b><p>{say("front.safety.words")}</p></div>
    </div>
  );
}

/** Each language by its own name. A tap says one line in it. */
export function Tongues({ on }: { on: boolean }) {
  const { language } = useWords(), [chosen, setChosen] = useState<Taught | null>(null), { playing, hear, hush } = useHear(on), at = chosen ?? orEnglish(language), words = sayIn(front, at)("front.languages.line");
  return (
    <div className={`${css.demo} ${css.tongues}`} data-on={on || undefined}>
      <div>
        {LANGUAGES.map(({ id, name }) => taught(id) && (
          <button key={id} type="button" lang={webName(id)} aria-pressed={id === at} data-playing={playing === id || undefined}
            onClick={() => { setChosen(id); if (playing === id) hush(); else void hear(id, sayIn(front, id)("front.languages.line")); }}><i aria-hidden="true" />{name}</button>
        ))}
      </div>
      <p lang={webName(at)} aria-live="polite">{words}</p>
    </div>
  );
}
