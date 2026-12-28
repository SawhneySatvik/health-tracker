"use client";
// The seven scenes of the first page, and what moves beside the words of each. Every one shows the real thing: the body, the camera's own words, the plan's own sums.
import { createContext, useCallback, useContext, useEffect, useState, type ComponentType } from "react";
import type { PlaceId } from "@/field";
import type { PlaceName } from "@/stage";
import { SWITCHES } from "@/switches";
import amma from "../../../../content/words/new/amma.json";
import buddy from "../../../../content/words/new/buddy.json";
import camera from "../../../../content/words/new/camera.json";
import mark from "../../../../content/words/new/example.json";
import front from "../../../../content/words/new/front.json";
import nudges from "../../../../content/words/new/nudges.json";
import story from "../../../../content/words/new/story.json";
import { Cells, type Cell } from "../../parts";
import { LANGUAGES, taught, webName } from "../../shell/languages";
import { sayIn, useMore } from "../../shell/more";
import { useWords, type WordKey } from "../../shell/words";
import { useTyped } from "../demos";
import { Safety, Squat } from "../demos.new";
import first from "../first.module.css";
import { useHear } from "../hear";
import type { Line } from "../scene";
import type { Body } from "./body";
import { breathAt } from "./path";
import css from "./story.module.css";

/** What a scene can do with the body behind it. Null on a device that keeps the pictures. */
export const Behind = createContext<{ /** Undefined while it may still come. */ body: Body | null | undefined; /** Where the breath is, in seconds. */ breath: () => number }>({ body: null, breath: () => 5 });
export type CardName = "squat" | "lunge" | "breath" | "stand";
export interface Shown { on: boolean; scene: number }
export interface StoryScene {
  id: string; /** The film or the still, wherever there is no live body. */ place: PlaceId; title: Line; text: Line; Demo?: ComponentType<Shown>;
  live?: { card: CardName; place: PlaceName; view?: "front" | "side" | "three_quarter"; speed?: number; keeps?: number; beside?: boolean };
}
const own = (key: keyof typeof story) => (language: string) => sayIn(story, language)(key), said = (key: keyof typeof front) => (language: string) => sayIn(front, language)(key);

/** A part that is switched off isn't spoken of. */
export const STORY: readonly StoryScene[] = [
  { id: "hello", place: "lake", title: "first.squat.title", text: own("story.hello.text"), live: { card: "squat", place: "lake", speed: 0.75 } },
  { id: "ask", place: "lunge", title: own("story.ask.title"), text: own("story.ask.text"), Demo: Ask, live: { card: "lunge", place: "gym" } },
  ...(SWITCHES.camera ? [{ id: "sees", place: "gym", title: said("front.camera.title"), text: said("front.camera.text"), Demo: Sees, live: { card: "squat", place: "gym", view: "side", beside: true } } as const] : []),
  { id: "day", place: "thali", title: own("story.day.title"), text: own("story.day.text"), Demo: Day },
  { id: "mind", place: "bank", title: own("story.mind.title"), text: own("story.mind.text"), Demo: Breathe, live: { card: "breath", place: "lake", keeps: 0.35 } },
  SWITCHES.buddy ? { id: "people", place: "temple", title: (l) => sayIn(buddy, l)("buddy.title"), text: (l) => sayIn(buddy, l)("buddy.text"), Demo: People }
    : { id: "people", place: "temple", title: said("front.safety.title"), text: said("front.safety.text"), Demo: Safety },
  { id: "language", place: "reeds", title: own("story.language.title"), text: own("story.language.text"), Demo: Tongues, live: { card: "stand", place: "lake", view: "front" } },
];
export const MIND = STORY.findIndex((s) => s.id === "mind");

const wave = (i: number, t: number) => Math.abs(Math.sin(i * 1.7 + t * 5.1) * Math.sin(i * 0.63 - t * 3.3) * Math.sin(i * 0.21 + t * 1.4 + 1));
const VOICE = 24;
/** The question is asked over the movement. The body stops, turns, and shows the leg it means, the way it does in a lesson. */
function Ask({ on, scene }: Shown) {
  const { say, language } = useMore(story), { body } = useContext(Behind), line = say("story.ask.you"), n = useTyped(line.length, on, 1.4), talking = n < line.length, answer = say("story.ask.coach"), { playing, hear, hush } = useHear(on);
  const voice = useCallback<Cell>((x, y, t) => {
    const swell = Math.sin((Math.PI * (x + 0.5)) / VOICE), up = swell * (0.18 + 0.95 * wave(x, t)) * 4.6 * (talking ? 1 : 0.42);
    return [Math.abs(y - 4) <= up ? 1 : y === 4 ? 0.32 : 0, true];
  }, [talking]);
  // it moves while the question is asked, from the start again if they come back
  useEffect(() => { const s = on ? body?.in(scene) : null; if (!body || !s) return; body.glow(null); s.obey({ do: "carry_on" }); s.player!.look("three_quarter"); }, [on, body, scene]);
  useEffect(() => {
    if (!on || talking || !body) return;
    const later = setTimeout(() => { const s = body.in(scene); if (!s) return; body.glow(s.now().side === "left" ? "right_leg" : "left_leg"); s.obey({ do: "show", moment: "go_down", view: "side", speed: "slow" }); }, 350);
    return () => clearTimeout(later);
  }, [on, talking, body, scene]);
  const recorded = language === "en" || language === "hi";
  return (
    <div className={`${first.demo} ${first.ask}`} data-on={on || undefined}>
      <Cells columns={VOICE} rows={9} size={3} gap={2} cell={voice} moving={on} />
      {/* The whole line holds its room, so nothing shifts while it is typed. */}
      <span className={first.you}><span className="unseen">{line}</span><span aria-hidden="true">{line.slice(0, n)}<span className={first.wait}>{line.slice(n)}</span></span></span>
      <div className={first.answer} data-late={talking || undefined}><p>{answer}</p>{recorded && <Hear playing={playing !== null} tap={() => (playing ? hush() : void hear(language, answer))} />}</div>
    </div>
  );
}
function Hear({ playing, tap }: { playing: boolean; tap: () => void }) {
  const { say } = useMore(front);
  return <button type="button" className={first.hear} aria-pressed={playing} onClick={tap}><i aria-hidden="true" />{say("front.hear")}</button>;
}

/** Whatever on this page didn't happen to anybody says so. */
function Made() { const { language } = useWords(); return <small className={css.made}>{sayIn(mark, language)("example.mark")}</small>; }

/** Of three squats one lets the chest drop. That is the one thing said, and the next one is better. */
const TURNS = 3, COUNTED = 2;
function Sees({ on, scene }: Shown) {
  const { body } = useContext(Behind), { say } = useMore(camera), [rep, setRep] = useState(0), [told, setTold] = useState(true), drops = rep % TURNS === 0;
  useEffect(() => {
    const s = on ? body?.in(scene) : null; if (!s) return;
    const start = setTimeout(() => { setRep(0); setTold(false); }, 0), stop = [s.on("rep", () => setRep((r) => r + 1)), s.on("moment", (m) => { if (m.moment === "bottom") setRep((r) => { setTold(r % TURNS === 0); return r; }); })];
    return () => { clearTimeout(start); stop.forEach((x) => x()); };
  }, [on, body, scene]);
  useEffect(() => { const s = on ? body?.in(scene) : null; if (s) body!.company(drops); }, [on, body, scene, drops]);
  if (body === null) return <Squat on={on} mark={<Made />} />;
  return (
    <div className={`${first.demo} ${css.sees}`} data-on={on || undefined}>
      <b>{say("camera.counted", { n: COUNTED + (rep % 12) })}<Made /></b><span className={first.cue} data-in={told || undefined}>{say("camera.cue.chest")}</span><small>{say("camera.untested")}</small>
    </div>
  );
}

/** Three sets, of which the last one falls away. */
const sets: Cell = (x, y, t) => {
  if (x % 6 === 5) return [0, false];
  const which = Math.floor(x / 6), gone = which === 2 ? Math.min(1, Math.max(0, (t - 0.7 - 0.09 * (4 - y) - 0.02 * (x % 6)) / 0.35)) : 0;
  return [which === 2 ? 1 - 0.86 * gone : 1, which < 2 && t > 0.7];
};
const BOWL = [".........", "..00000..", "111111111", "111111111", ".1111111.", ".1111111.", "..11111.."];
/** One bowl of dal, and then the second. */
const bowls: Cell = (x, y, t) => {
  if (x === 9 || !BOWL[y]) return [0, false];
  const second = x > 9, c = BOWL[y][second ? x - 10 : x], come = second ? Math.min(1, Math.max(0, (t - 1.15 - 0.07 * (6 - y)) / 0.3)) : 1;
  return c === "." ? [0, false] : [c === "1" ? Math.max(second ? 0.14 : 0, come) : 0.5 * come, second && c === "1" && come > 0.4];
};
/** What the plan does with a short night and a lunch that was short of protein. The sums are the ones the plan really makes. */
function Day({ on }: Shown) {
  const { say } = useMore(story), [late, setLate] = useState(2);
  useEffect(() => {
    if (!on || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const all = [0, 900, 1500].map((ms, i) => setTimeout(() => setLate(i), ms));
    return () => { all.forEach(clearTimeout); setLate(2); };
  }, [on]);
  return (
    <ul className={`${first.demo} ${css.day}`} data-on={on || undefined}>
      <li><Cells columns={17} rows={5} size={5} gap={2} cell={sets} moving={on} /><div><b><Less n={late > 0 ? 2 : 3} words={(n) => say("story.day.sets", { n })} last={2} /></b><span>{say("story.day.sleep")}</span></div></li>
      <li><Cells columns={19} rows={7} size={4} gap={2} cell={bowls} moving={on} /><div><b><Less n={late > 1 ? 2 : 1} words={(n) => say("story.day.dal", { n })} last={2} /></b><span>{say("story.day.lunch")}</span></div></li>
    </ul>
  );
}
/** The line as it ends is what a screen reader reads. What changes is only seen. */
const Less = ({ n, last, words }: { n: number; last: number; words: (n: number) => string }) => <><span className="unseen">{words(last)}</span><span aria-hidden="true" data-n={n}>{words(n)}</span></>;

const PHASES: readonly WordKey[] = ["first.mind.in", "first.mind.hold", "first.mind.out", "first.mind.rest"];
const WIDE = 23, MID = (WIDE - 1) / 2;
/** A circle of squares that fills and empties with the page's own breath, which the hand moves while it scrolls. With less movement it only fades, slowly. */
function Breathe({ on }: Shown) {
  const { say } = useWords(), { breath } = useContext(Behind), [part, setPart] = useState(0);
  const circle = useCallback<Cell>((x, y) => {
    const { full } = breathAt(breath()), from = Math.hypot(x - MID, y - MID), edge = 2.6 + (MID - 2.4) * full;
    return [from < edge ? 1 - 0.72 * (from / (edge + 0.01)) ** 2 : from < edge + 1 ? 0.2 : from < MID + 0.6 ? 0.08 : 0, from < edge];
  }, [breath]);
  const tell = useCallback(() => setPart(breathAt(breath()).part), [breath]);
  useEffect(() => {
    if (!on || !matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const from = performance.now(), clock = setInterval(() => setPart(breathAt((performance.now() - from) / 1000).part), 200);
    return () => clearInterval(clock);
  }, [on]);
  return (
    <div className={`${first.demo} ${first.breathe} ${css.breathe}`} data-on={on || undefined}>
      <span className={css.circle} data-part={part}><Cells columns={WIDE} rows={WIDE} size={6} gap={3} cell={circle} moving={on} onFrame={tell} /></span>
      <b>{say(PHASES[part])}</b>
    </div>
  );
}

/** A nudge from someone, and who stands ready below it. The number is no link here: nobody should ring it by looking around. */
function People({ on }: Shown) {
  const { say, language } = useMore(front), nudge = sayIn(nudges, language)("nudge.go"), { playing, hear, hush } = useHear(on), mine = sayIn(story, language);
  return (
    <div className={`${first.demo} ${css.people}`} data-on={on || undefined}>
      <div className={css.nudge}><span className={css.from}>{say("front.buddy")}<Made /></span><p>{nudge}</p><Hear playing={playing !== null} tap={() => (playing ? hush() : void hear(language, nudge))} /></div>
      <dl><div><dt>112</dt><dd>{mine("story.people.help")}</dd></div>{SWITCHES.amma && <div><dt>{sayIn(amma, language)("amma.example")}</dt><dd>{mine("story.people.own")}</dd></div>}</dl>
      <p className={css.stops}>{mine("story.people.stops")}</p>
    </div>
  );
}

/** Tamil's line is the longest, so it stands beside the shortest. Then ten lines take five rows on the smallest phone, and not six. */
const LINES = [...LANGUAGES].sort((a, b) => rowOf(a.id) - rowOf(b.id));
function rowOf(id: string) { return id === "en" ? 0 : id === "ta" ? 1 : 2; }
/** One line in every language the app speaks, all at once. A tap says it. */
function Tongues({ on }: Shown) {
  const { playing, hear, hush } = useHear(on);
  return (
    <ul className={css.tongues} data-on={on || undefined}>
      {LINES.map(({ id, name }) => taught(id) && (
        <li key={id}><button type="button" lang={webName(id)} data-playing={playing === id || undefined} aria-pressed={playing === id} aria-label={`${name}: ${sayIn(nudges, id)("nudge.here")}`}
          onClick={() => { if (playing === id) hush(); else void hear(id, sayIn(nudges, id)("nudge.here")); }}>{sayIn(nudges, id)("nudge.here")}</button></li>
      ))}
    </ul>
  );
}
