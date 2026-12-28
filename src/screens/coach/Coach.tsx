"use client";
import type { Language } from "@taal/cards";
import { help } from "@taal/rules";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { SWITCHES } from "@/switches";
import { useField, type Mood } from "@/field";
import { useCalls } from "../amma/Calls";
import { Button, IconButton } from "../parts";
import { Icon } from "../parts/Icon";
import { TALK } from "../shell/preview";
import { useWords, type WordKey } from "../shell/words";
import css from "./coach.module.css";
import type { CoachMic, CoachProps, CoachState } from "./types";

const MOOD: Record<CoachState, Mood> = { away: "still", arriving: "still", listening: "listening", thinking: "thinking", speaking: "speaking", showing: "showing", danger: "danger", leaving: "still" };
/** Two taps in one place within this many ms are one. */
const TWICE = 450;
const HERE: readonly CoachState[] = ["arriving", "listening", "thinking", "speaking", "showing", "danger"];
/** The panel's own words come in when the orb is nearly formed, after the page's words have gone into it. */
const FORMED = 0.78;

/** With no microphone it can't be listening, so it says what to do instead. */
function label(state: CoachState, mic: CoachMic): WordKey {
  if (state !== "listening" || mic === "on") return `coach.${state === "away" ? "leaving" : state}`;
  return mic === "off" ? "coach.mic.off" : "coach.type.only";
}

/** Why it isn't hearing anyone. Where talking hasn't opened yet, that is the reason, not their microphone. */
const why = (mic: CoachMic): WordKey => (TALK || mic === "on" ? `coach.mic.${mic}` : "preview.tap");

/** Tab goes round inside the panel, because the page behind it is asleep. */
function keepInside(e: KeyboardEvent, panel: HTMLElement) {
  const stops = [...panel.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input")], at = document.activeElement;
  const edge = e.shiftKey ? stops[0] : stops.at(-1), other = e.shiftKey ? stops.at(-1) : stops[0];
  if (at !== edge && at !== panel && panel.contains(at)) return;
  e.preventDefault();
  other?.focus();
}

/** The orb and the coach's half of the screen. It knows nothing of the network or the microphone: the page tells it what to show. */
export function Coach(props: CoachProps) {
  const { state, level, heard, reply = "", did, tries = [], mic = "off", note } = props, { say, language } = useWords();
  // A sign with no number of its own still gets the one for an emergency, and the person's own.
  const calls = useCalls(props.calls?.length || state !== "danger" || !SWITCHES.flows ? props.calls ?? [] : help("emergency", language as Language, false).call);
  const field = useField();
  const panel = useRef<HTMLElement>(null), spot = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  const before = useRef<HTMLElement | null>(null);
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });
  const [formed, setFormed] = useState(false), [text, setText] = useState("");
  const { main, side, big, cue } = props, urgent = props.state === "danger" ? null : props.urgent;
  const own = state === "danger" ? undefined : props.own, here = HERE.includes(state), danger = state === "danger", canTalk = mic === "on" || mic === "off";

  // where the orb is drawn. It lets go of the panel at the moment the panel leaves the page, before the next frame asks
  useLayoutEffect(() => {
    if (!field) return;
    field.orb.place({
      // the light runs round the whole screen, so nothing stands between the words and the body
      panel: () => ({ x: 0, y: 0, w: innerWidth, h: innerHeight, deep: field.tall ? 0.72 : 1.4 }),
      spot: () => { const r = spot.current!.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height * 0.53, r: Math.min(r.width, r.height) * 0.275 }; },
      body: () => latest.current.body?.() ?? null,
    });
    const stop = field.orb.onMove((n) => setFormed(n > FORMED));
    return () => { stop(); field.orb.place(null); };
  }, [field]);

  // It comes, and it goes. It may be sent away before it has moved at all, when a talk ends at once: `called` remembers that it was on its way.
  const called = useRef(false);
  useEffect(() => {
    if (!field) return;
    let on = true; const coming = called.current; called.current = here;
    const { orb } = field;
    if (here && orb.here === 0) { const words = latest.current.from?.() ?? []; if (words.length) orb.gather(field.pixels(words)); }
    if (here || coming || orb.here > 0) void orb.show(here).then(() => { if (on) (here ? latest.current.onArrived : latest.current.onLeft)?.(); });
    return () => { on = false; };
  }, [field, here]);
  useEffect(() => () => { void field?.orb.show(false); }, [field]);

  useEffect(() => { field?.orb.mood(state === "listening" && mic !== "on" ? "still" : MOOD[state]); }, [field, state, mic]);
  useEffect(() => { field?.orb.level(level === undefined ? null : typeof level === "function" ? level : () => level); }, [field, level]);

  // Focus goes into the panel once it is there, and back to where it was once the page can take it again.
  useEffect(() => {
    if (here) before.current ??= document.activeElement as HTMLElement | null;
    if (state !== "away" || !before.current) return;
    if (document.activeElement === document.body || panel.current?.contains(document.activeElement)) before.current.focus({ preventScroll: true });
    before.current = null;
  }, [here, state]);
  useEffect(() => {
    if (!here || !formed) return;
    // on a phone this would bring the keyboard up over the coach
    const typing = !canTalk && matchMedia("(pointer: fine)").matches;
    (typing ? input.current : panel.current)?.focus({ preventScroll: true });
  }, [here, formed, canTalk]);
  useEffect(() => {
    if (!here) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.repeat) latest.current.onClose("key");
      if (e.key === "Tab" && panel.current && !panel.current.inert) keepInside(e, panel.current);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [here]);

  // a phone's keyboard covers the page instead of making it smaller, so the panel moves up by as much
  useEffect(() => {
    const view = window.visualViewport;
    if (!here || !view) return;
    const move = () => panel.current?.style.setProperty("--keyboard", `${Math.max(0, innerHeight - view.height - view.offsetTop)}px`);
    move();
    view.addEventListener("resize", move);
    view.addEventListener("scroll", move);
    return () => { view.removeEventListener("resize", move); view.removeEventListener("scroll", move); };
  }, [here]);

  // Where the panel scrolls, a new list begins at its top: the number to call stands there.
  const listing = Boolean(urgent) || Boolean(props.allTries);
  useEffect(() => { if (panel.current) panel.current.scrollTop = 0; }, [listing, danger]);
  // Two quick taps in one place are one tap. The second would land on whatever has just taken the first one's place, and that may be a warning sign. Stop always counts.
  const buttons = [...tries.map((t) => t.id), main?.id, side?.id, danger].join(), tapped = useRef({ at: -9999, x: 0, y: 0, buttons: "" });
  const once = (e: MouseEvent) => {
    const l = tapped.current; if (!e.detail || !SWITCHES.flows || (e.target as Element).closest("[data-stop]")) return;
    if (e.timeStamp - l.at < TWICE && l.buttons !== buttons && Math.hypot(e.clientX - l.x, e.clientY - l.y) < 40) { e.stopPropagation(); e.preventDefault(); return; }
    tapped.current = { at: e.timeStamp, x: e.clientX, y: e.clientY, buttons };
  };
  const send = (e: FormEvent) => { e.preventDefault(); const line = text.trim(); if (line) { setText(""); props.onSend?.(line); } };
  const words = reply ? reply.split(/(?<=\s)/) : [], open = here && formed;

  const few = !danger && (tries.length > 0 || props.aside) && <div key={props.allTries ? tries.map((t) => t.id).join() : "few"} className={css.tries} data-all={props.allTries ? (props.allTries === "list" ? "list" : "signs") : undefined}>{tries.flatMap((t) => [t.id === "sign" && props.aside && <small key="aside">{props.aside}</small>, <button key={t.id} type="button" data-sign={t.id === "sign" || undefined} data-stop={t.id === "stop" || undefined} onClick={(e) => { if (e.detail) e.currentTarget.parentElement!.scrollLeft = 0; /* a finger may have moved the row on a phone held sideways, and Stop is at its start */ props.onTry?.(t.id); }}>{main !== undefined && t.id === "sign" && <Icon name="help" size={13} />}{t.name}</button>])}</div>;
  return (
    <section ref={panel} className={css.coach} role="dialog" aria-modal={open || undefined} aria-label={say("coach.name")} tabIndex={-1} inert={!open} data-in={open || undefined} data-flow={Boolean(main) || undefined} data-state={state} data-danger={danger || undefined} onClickCapture={once}>
      <div className={css.beat} data-big={Boolean(big && !danger) || undefined} data-gone={Boolean(urgent) || undefined}>{!danger && big}<div ref={spot} className={css.spot} /></div>
      {urgent}
      <div className={css.words} hidden={Boolean(urgent)}>
        <p className={css.state}>{danger && <i aria-hidden="true" />}{own?.label ?? say(label(state, mic))}{note && !danger && <small>{note}</small>}</p>
        {!danger && <p className={css.heard}>{heard || (canTalk || reply ? "" : say(why(mic)))}</p>}
        {cue && !danger && <p className={css.cue} aria-hidden="true">{cue}</p>}
        <p className={css.reply} hidden={Boolean(cue) && !danger} data-long={reply.length > 150 || undefined}>{words.map((word, i) => <span key={`${i}${words[0]}`}>{word}</span>)}</p>
        {did && !danger && <p className={css.did}><i aria-hidden="true" />{did}</p>}
      </div>
      {props.sign && !did && !danger && <p className={css.did} data-sign><i aria-hidden="true" />{props.sign}</p>}
      {/* Said once, when the coach has finished, so a screen reader doesn't read it word by word. */}
      <p className="unseen" role={danger ? "alert" : "status"}>{open && (danger || state === "listening") ? reply : ""}</p>
      {danger && calls.length > 0 && (
        <div className={css.calls}>
          {calls.map(({ name, number, own }, i) => <a key={number} href={`tel:${number.replace(/[^\d+]/g, "")}`} data-main={i === 0 || undefined} data-own={own || undefined}><Icon name="call" size={18} />{own ? <em>{name}</em> : <><b>{number}</b> <span>{name}</span></>}</a>)}
        </div>
      )}
      {!danger && props.tools}
      {few}
      {main && !danger && <div className={css.ways}><Button main data-stop={main.id === "stop" || undefined} className={css.main} onClick={() => props.onTry?.(main.id)}>{main.name}</Button>{side && <Button className={css.main} onClick={() => props.onTry?.(side.id)}>{side.name}</Button>}</div>}
      {own?.more}
      {own ? <div className={css.bar} data-own="">{own.bar}</div> : <form className={css.bar} onSubmit={send}>
        <IconButton icon="mic" round live={mic === "on"} disabled={!canTalk} name={say(why(mic))} onClick={props.onMic} />
        <span className={css.type}>
          <input ref={input} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} aria-label={say("coach.type.label")} placeholder={say(canTalk ? "coach.type" : "coach.type.only")} enterKeyHint="send" autoComplete="off" />
          {text.trim() && <button type="submit" aria-label={say("coach.send")}><Icon name="send" size={18} /></button>}
        </span>
        {((!main && !urgent) || danger) && <Button onClick={() => props.onClose()}>{say("coach.done")}</Button>}
      </form>}
    </section>
  );
}
