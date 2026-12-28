"use client";
// What a person needs while they move, the same in every lesson: one number, one line, one large button.
import NumberFlow from "@number-flow/react";
import type { Card } from "@taal/cards";
import type { Shown } from "@/coach/session";
import { fixed, help } from "@taal/rules";
import flows from "../../../content/words/new/flows.json";
import { useCalls } from "../amma/Calls";
import { Icon } from "../parts/Icon";
import { orEnglish } from "../shell/languages";
import { sayIn, useMore } from "../shell/more";
import { cardName } from "../shell/cardName";
import type { Say, WordKey } from "../shell/words";
import type { CoachTry } from "./types";
import css from "./coach.module.css";

/** `one`: a single movement, so there is nothing to skip. `talk`: somebody is there to answer. */
export interface Lesson { one?: boolean; talk?: boolean }
/** The thing most wanted now, and what else can be asked. The way out only shows once the body stands still, so nobody ends a workout by accident. */
export function buttonsFor(shown: Pick<Shown, "state" | "step" | "waiting">, { one, talk = true }: Lesson = {}): { main: string | null; few: string[] } {
  const { step, waiting, state } = shown, lost = talk ? ["lost"] : [], skip = one ? [] : ["skip"];
  if (state === "danger" || step === "felt") return { main: null, few: [] };
  if (step === "done") return one ? { main: "again", few: ["end"] } : { main: null, few: [] };
  if (waiting) return { main: "carry_on", few: [...(talk ? lost : ["again"]), ...skip, "end"] };
  if (step === "rest") return { main: "ready", few: [...skip, "end"] };
  if (step === "set") return { main: "stop", few: ["slower", "done"] };
  if (step === "free") return { main: "stop", few: ["slower", ...lost] };
  return { main: "next", few: ["stop", ...lost, ...skip] };
}
/** While the body stands still there are two clear ways, side by side: on, or out. The way out stays there with the camera on as well. */
export const wayOut = (shown: Pick<Shown, "waiting">, few: readonly string[]) => shown.waiting && few.includes("end");
const NAMES: Record<string, WordKey> = { ready: "move.go.ready", next: "move.go.next", done: "move.go.done", skip: "move.go.skip" };
export const tryOf = (id: string, say: Say, end: string): CoachTry => ({ id, name: id === "end" ? end : say(NAMES[id] ?? (`try.go.${id}` as WordKey)) });
/** While the signs are out: the ambulance is there at once, and the person's own one below it. Naming the sign is only for what to do meanwhile. */
export function Urgent() {
  const { say, language } = useMore(flows), calls = useCalls(help("emergency", orEnglish(language), false).call);
  return <div className={css.urgent}><h2>{fixed("wrong", orEnglish(language))}</h2>{calls.map((c) => <a key={c.number} href={`tel:${c.number}`} data-own={c.own || undefined}><Icon name="call" size={20} />{c.own ? <em>{c.name}</em> : <><b>{c.number}</b><span>{c.name}</span></>}</a>)}<p>{say("flows.signs")}</p></div>;
}
/** What the button does, in the lesson's own words: "I'm ready" is said to a rest. */
export const commandOf = (id: string) => (id === "ready" ? "carry_on" : id);

/** A number that changes every second would be rolling most of the time, and could hardly be read. */
const QUICK = { transformTiming: { duration: 260, easing: "ease-out" }, opacityTiming: { duration: 160, easing: "ease-out" } } as const;
/** The number that matters now: which one this is, the seconds of a hold, or what is left of the rest. A breath has a word in its place. */
export function bigOf(shown: Shown, say: Say, language: string, next?: Card) {
  const { step, card, hold } = shown, rest = step === "rest", breath = card.group === "breath" && step === "set" && !hold;
  if (shown.mistake || !(rest || step === "set")) return null;
  // Someone who stopped, or asked something, still knows where they were. The body is what they look at now, so it takes one line.
  if (shown.waiting) { const n = rest ? shown.rest : hold ? hold.left : shown.rep, [before, after] = sayIn(flows, language)(rest || hold ? "flows.paused.left" : "flows.paused", { of: shown.reps, n: "\n" }).split("\n"); return <p className={css.big} data-paused="">{before}<b>{n}</b>{after}</p>; }
  return (
    <div className={css.big} data-breath={breath || undefined} aria-hidden="true">
      {breath ? <><b key={shown.breath}>{say(`try.breath.${shown.breath}`)}</b><span>{say("move.round", { n: shown.rep, of: shown.reps })}</span></>
        : <><b><NumberFlow value={rest ? shown.rest : hold ? hold.left : shown.rep} {...QUICK} /></b><span>{rest ? say("move.rest") : hold ? say("move.hold") : say("try.of", { n: shown.reps })}{rest && shown.set >= shown.sets && next && <em>{say("move.then", { name: cardName(next, language) })}</em>}</span></>}
    </div>
  );
}
/** The coach's count goes by the clock, with the camera on as well. Until the camera has found them that has to be said, or the number looks like a lie. */
export const byClock = (shown: Shown) => Boolean(shown.eyes && shown.step === "set" && !shown.waiting && !shown.danger && (!shown.eyes.ready || shown.eyes.blind === "no_one"));
/** Down, hold, up, and the breath that goes with it. Only while they move and the coach has nothing new to say. */
export function cueOf(shown: Shown, say: Say) {
  if (shown.step !== "set" || shown.waiting || shown.mistake || shown.state !== "listening" || shown.card.group === "breath") return null;
  const breath = say(`try.breath.${shown.breath}`);
  return shown.word && !shown.hold ? <><b>{shown.word}</b><span>{breath}</span></> : <b data-only="">{breath}</b>;
}
