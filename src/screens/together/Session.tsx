"use client";
import NumberFlow from "@number-flow/react";
import type { Card, Language } from "@taal/cards";
import type { Person } from "@taal/body";
import { help, type Before, type Sign } from "@taal/rules";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { lineOf, nameOf, numberOf, repLine, type Taught } from "@/coach/lines";
import { Mouth } from "@/voice/mouth";
import buddy from "../../../content/words/new/buddy.json";
import table from "../../../content/words/new/together.json";
import { CallLinks } from "../amma/Calls";
import { signTries } from "../coach";
import { Hands } from "../body";
import { Button, ButtonLink, Header } from "../parts";
import { FIRST_LOOK } from "../setup/PersonStep";
import { cardName } from "../shell/cardName";
import { orEnglish } from "../shell/languages";
import { useMore } from "../shell/more";
import { useAwake } from "../shell/useAwake";
import { show, useClear, useStage } from "../shell/useStage";
import { useWords } from "../shell/words";
import { useRoom, type AskRoom } from "./room";
import { filled, fits, slotAt, slotsOf, squaresOf, USUAL, wholeOf, type Slot } from "./run";
import css from "./together.module.css";

const QUESTIONS = ["heart", "pregnant", "injury", "doctor"] as const, SOON = 6;
interface Props {
  cards: Record<string, Card>; name: string; ask: AskRoom; home: string;
  /** What this person's own rules allow, or "ask" when nobody knows yet: then the warning signs come first. */
  may: ((card: Card) => boolean) | "ask"; bar?: string; before?: readonly Before[]; look?: Person;
  /** `bar` is there because of a danger sign: its words say to call, so the number stands under them. */
  resting?: boolean;
  /** Whether they take something that can lower their sugar. Then the help for low sugar is another one. */
  lowersSugar: boolean;
  onDone?: (card: Card, reps: number, seconds: number) => void; onDanger?: (sign: Sign) => void;
  /** What stands at the end: a word to the other one. */
  after: ReactNode;
}

/**
 * Three minutes, side by side. Both tap ready, both get the same start, and from then on each device goes by its own clock.
 * There is no microphone and no place to type here, on either side. "Something's wrong" is a tap, and it needs no signal.
 */
export function Session({ cards, name, ask, home, may, bar, resting, before = [], look, lowersSugar, onDone, onDanger, after }: Props) {
  const { say, language } = useMore(table), { say: word } = useWords(), { say: other } = useMore(buddy), l = orEnglish(language) as Taught;
  const [step, setStep] = useState<"meet" | "ask" | "ready">("meet"), [only, setOnly] = useState(false), [ticked, setTicked] = useState<Before[]>([]), [begun, setBegun] = useState<{ at: number; alone: boolean; slots: Slot[] } | null>(null);
  const [t, setT] = useState(-SOON), [frame, setFrame] = useState({ rep: 1, moment: "" }), [theirs, setTheirs] = useState<boolean[]>([]), [stopped, setStopped] = useState(false), [signs, setSigns] = useState(false), [sign, setSign] = useState<Sign | null>(null);
  // What they will do is settled when it begins. Writing the first part down would otherwise change what the rules say about the second.
  const planned = (breathOnly: boolean) => slotsOf(cards, (card) => (may === "ask" ? !breathOnly || card.group === "breath" : may(card))), slots = begun?.slots ?? planned(only), whole = wholeOf(slots);
  const { stage, body } = useStage({ person: look ?? FIRST_LOOK.woman, first: cards[USUAL[0]], place: "lake" }), words = useRef<HTMLElement>(null), section = useRef<HTMLElement>(null);
  useClear(stage, words);
  const over = stopped || sign !== null || (begun !== null && t >= whole), going = begun !== null && !over;
  const { room, start, why, quiet, step: tell, leave } = useRoom(ask, over || bar !== undefined ? "over" : going ? "move" : "wait");
  useAwake(going || step === "ready");

  // ---- the voice: only lines that are recorded already
  const mouth = useRef<Mouth | null>(null), files = useRef<Record<string, string>>({});
  const speak = useCallback((line: string, beat = false) => { const f = files.current[line]; if (f && mouth.current) void mouth.current.line(`/lines/${l}/${f}`, line, beat); }, [l]);
  useEffect(() => { let on = true; void fetch(`/lines/${l}/index.json`).then((r) => (r.ok ? (r.json() as Promise<Record<string, string>>) : {})).then((x) => { if (on) files.current = x; }, () => {}); return () => { on = false; }; }, [l]);
  useEffect(() => () => { mouth.current?.close(); mouth.current = null; }, []);
  /** Called from a tap, or a phone stays silent. */
  const open = (slots: Slot[]) => {
    mouth.current ??= new Mouth(); mouth.current.open();
    const all = [...intro(slots, 0, l), ...intro(slots, 1, l), ...[1, 2, 3, 4, 5].map((n) => repLine(n, 5, l)), ...(["breathe_in", "breathe_out"] as const).map((k) => lineOf(k, l)), ...intro(slots, 2, l), lineOf("workout_done", l)];
    void (async () => { for (const x of new Set(all)) { const f = files.current[x]; if (f) await mouth.current?.ready(`/lines/${l}/${f}`).catch(() => null); } })();
  };

  // ---- coming together
  const ready = async (breathOnly = only) => {
    setOnly(breathOnly); open(planned(breathOnly));
    // They went on without us, after this page was closed in the middle: we join them where they are.
    if (start !== null && Date.now() < start + (whole - 10) * 1000 && Date.now() > start) return setBegun({ at: start, alone: false, slots: planned(breathOnly) });
    await tell("ready"); setStep("ready");
  };
  const waiting = step === "ready" && Boolean(room?.me.ready);
  // The same start for both. It lies ahead, so nothing is missed.
  if (!begun && step === "ready" && start !== null && start > 0 && room?.start && !room.me.ready) setBegun({ at: start, alone: false, slots });
  const alone = () => { void tell("wait"); setTheirs([]); setBegun({ at: Date.now() + SOON * 1000, alone: true, slots }); };

  // ---- the clock
  const them = begun?.alone ? null : room?.them.here ?? false, here = useRef(them);
  useEffect(() => { here.current = them; }, [them]);
  useEffect(() => {
    if (!begun || !going) return;
    const tick = () => {
      const now = (Date.now() - begun.at) / 1000, f = stage.current?.player?.frame, count = filled(slots, now); setT(now);
      if (f) setFrame((x) => (x.rep === f.rep && x.moment === f.clock.moment ? x : { rep: f.rep, moment: f.clock.moment }));
      // Their squares are kept as they were: a part they weren't there for stays open.
      if (here.current !== null) setTheirs((x) => (x.length >= count ? x : [...x, ...Array.from({ length: count - x.length }, () => here.current === true)]));
    };
    tick(); const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [begun, going, slots, stage]);
  const now = going ? slotAt(slots, t) : null, n = now?.n ?? -1, doing = now?.doing ?? false, slot: Slot | null = now?.slot ?? null, last = useRef<{ slot: Slot; reps: number } | null>(null);

  // While somebody looks for their warning sign, the clock goes on and everything else is still.
  const looking = useRef(false); useEffect(() => { looking.current = signs; }, [signs]);
  // Writes down what was really done of one part, once.
  const done = useRef(onDone); useEffect(() => { done.current = onDone; }, [onDone]);
  const close = useCallback(() => { const x = last.current; last.current = null; if (x && x.reps > 0) done.current?.(x.slot.card, x.reps, (x.slot.to - x.slot.go) * (x.reps / x.slot.reps)); }, []);
  useEffect(() => {
    const s = stage.current; if (!s || !slot) return;
    if (!doing) { show(s, slot.card); if (!looking.current) for (const x of intro(slots, n, l)) speak(x); return; }
    const left = fits(slot.card, slot.to - (Date.now() - begun!.at) / 1000), reps = Math.min(slot.reps, Math.max(1, left)), breath = slot.card.group === "breath";
    s.play(slot.card, { reps }); s.player!.start(); if (looking.current) s.player!.hold();
    last.current = { slot, reps: 0 };
    const off = s.onTick((x) => {
      if (x.tick === "rep" && last.current) { last.current.reps = x.rep; if (!breath && s.player!.frame.reps === reps) speak(repLine(x.rep, reps, l), true); }
      const m = x.tick === "moment" && breath ? slot.card.moments.find((y) => y.id === x.moment)?.breath : null;
      if (m === "in" || m === "out") speak(lineOf(m === "in" ? "breathe_in" : "breathe_out", l), true);
    });
    return () => { off(); close(); };
    // a new part, or its beginning, is the only thing that starts anything
  }, [n, doing]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- the end
  const finished = begun !== null && t >= whole && !sign && !signs && !stopped;
  useEffect(() => { if (!finished) return; speak(lineOf("workout_done", l)); }, [finished, speak, l]);
  useEffect(() => { if (over) { leave(); if (sign) stage.current?.player?.finish(); } }, [over, sign, leave, stage]);
  const stop = () => { mouth.current?.stop(); setSigns(false); setStopped(true); };
  const wrong = (s: Sign) => { mouth.current?.stop(); setSigns(false); setSign(s); speak(help(s, l as Language, lowersSugar).words); onDanger?.(s); };
  useEffect(() => { const s = stage.current?.player; if (!s || !going) return; if (signs) { mouth.current?.stop(); s.hold(); } else s.resume(); }, [signs, going, stage]);

  const screen = sign ? "danger" : bar !== undefined ? "bar" : signs ? "signs" : over ? "after" : !begun ? (step === "ask" ? "ask" : waiting ? "waiting" : "meet") : t < 0 ? "soon" : "go", was = useRef(screen);
  useEffect(() => { if (was.current === screen) return; was.current = screen; section.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true }); scrollTo({ top: 0 }); }, [screen]);
  const tick = (b: Before) => setTicked(ticked.includes(b) ? ticked.filter((x) => x !== b) : [...ticked, b]), asks = may === "ask" || before.length > 0;
  const h = sign ? help(sign, l as Language, lowersSugar) : null, both = squaresOf(slots), count = filled(slots, t), seen = room?.them, state = !seen?.here ? "away" : seen.ready ? "ready" : "here";
  return (
    <div className={css.page}>
      <Hands stage={stage} className={css.turn} only={going && "turn"} quiet={signs || Boolean(sign)} />
      <main id="words" ref={words} className={css.column} data-screen={screen}>
        <Header className={css.header} to={home === "/with" ? "/" : "/home"} back={home} />
        <section key={screen === "soon" || screen === "meet" || screen === "waiting" ? "meet" : screen} ref={section} className={css.ask}>
          {screen === "bar" ? <><h1 tabIndex={-1}>{word("try.rest.title")}</h1><p>{bar}</p>{resting && <div className={css.do}><CallLinks calls={help("emergency", l as Language, false).call} className={css.call} /></div>}<div className={css.do}><ButtonLink main href={home}>{other("buddy.title")}</ButtonLink></div></>

          : screen === "danger" && h ? <><h1 tabIndex={-1}>{word("try.rest.title")}</h1><p className={css.help} role="alert">{h.words}</p>{h.call.length > 0 && <div className={css.do}><CallLinks calls={h.call} className={css.call} /></div>}<div className={css.do}><ButtonLink href={home}>{word("try.go.back")}</ButtonLink></div></>

          : screen === "signs" ? <><h1 tabIndex={-1}>{word("try.go.sign")}</h1><ul className={css.signs}>{signTries(language, word("try.go.back")).map((x) => <li key={x.id}><button type="button" data-back={x.id === "back" || undefined} onClick={() => (x.id === "back" ? setSigns(false) : wrong(x.id.slice(5) as Sign))}>{x.name}</button></li>)}</ul></>

          : screen === "after" ? <><h1 tabIndex={-1}>{finished ? say("together.done") : word("try.early.title")}</h1><Rows both={both} mine={count} theirs={begun?.alone ? null : theirs} name={name} you={say("together.you")} />{after}<div className={css.do}><ButtonLink main href={home}>{other("buddy.title")}</ButtonLink></div></>

          : screen === "ask" ? <>
            <h1 tabIndex={-1}>{may === "ask" ? word("try.title") : word("move.before")}</h1>
            {may === "ask" && <><p>{word("try.text")}</p><ul className={css.questions}>{QUESTIONS.map((q) => <li key={q}><i aria-hidden="true" />{word(`try.q.${q}`)}</li>)}</ul></>}
            {before.length > 0 && <div className={css.before}>{before.map((b) => <button key={b} type="button" role="checkbox" aria-checked={ticked.includes(b)} onClick={() => tick(b)}><i aria-hidden="true" />{word(`move.before.${b}`)}</button>)}</div>}
            <div className={css.do}>{may === "ask" ? <><Button main onClick={() => void ready(false)}>{word("try.no")}</Button><Button onClick={() => void ready(true)}>{word("try.yes")}</Button></> : <Button main disabled={!before.every((b) => ticked.includes(b))} onClick={() => void ready()}>{say("together.ready")}</Button>}</div>
          </>

          : screen === "go" && slot ? <>
            <h1 tabIndex={-1}>{cardName(slot.card, language)}</h1>
            <Rows both={both} mine={count} theirs={begun?.alone ? null : theirs} name={name} you={say("together.you")} here={them === true} />
            <p className={css.with} role="status">{!begun?.alone && !quiet && say(them ? "together.with" : "together.left", { name })}</p>
            <div className={css.do}><Button onClick={stop}>{word("try.go.stop")}</Button><Button onClick={() => setSigns(true)}>{word("try.go.sign")}</Button></div>
          </>

          : <>
            <h1 tabIndex={-1}>{say("together.title")}</h1>
            {screen === "meet" && <p>{say("together.text", { name })}</p>}
            <div className={css.twin} data-together={screen === "soon" || undefined} role="status">
              <span><i data-is={waiting || screen === "soon" ? "ready" : "here"} aria-hidden="true" /><b>{say("together.you")}</b>{screen !== "soon" && <small>{say(waiting ? "together.is.ready" : "together.is.here")}</small>}</span>
              {!begun?.alone && <span><i data-is={screen === "soon" ? "ready" : state} aria-hidden="true" /><b>{name}</b>{screen !== "soon" && <small>{say(`together.is.${state}`)}</small>}</span>}
              {screen === "soon" && <strong><em>{begun?.alone ? "" : say("together.soon")}</em><NumberFlow value={Math.max(1, Math.ceil(-t))} /></strong>}
            </div>
            {why && why !== "often" && <p className={css.note} role="status">{other("buddy.old")}</p>}
            {screen === "waiting" && only && <p>{word("try.done.watched")}</p>}
            {screen !== "soon" && (body === "missing" ? <p role="alert">{word("try.missing")}</p> : <div className={css.do}>
              {screen === "waiting" ? <Button onClick={() => { setStep("meet"); void tell("wait"); }}>{say("together.unready")}</Button> : <Button main disabled={body !== "ready"} onClick={() => (asks ? setStep("ask") : void ready())}>{say("together.ready")}</Button>}
              {state === "away" && <Call name={name} text={say("together.message")} label={say("together.send", { name })} />}
              {screen === "waiting" && state !== "ready" && <Button onClick={alone}>{say("together.alone")}</Button>}
            </div>)}
            {body === "loading" && <small role="status">{word("try.loading")}</small>}
          </>}
        </section>
      </main>
      {screen === "go" && slot && doing && (
        <div className={css.count} data-breath={slot.card.group === "breath" || undefined} aria-hidden="true">
          {slot.card.group === "breath" ? <b key={frame.moment}>{word(`try.breath.${slot.card.moments.find((m) => m.id === frame.moment)?.breath ?? "easy"}`)}</b> : <><b><NumberFlow value={Math.min(frame.rep, slot.reps)} /></b><span>{word("try.of", { n: slot.reps })}</span></>}
        </div>
      )}
    </div>
  );
}

/** What is said as a part is shown: to rest first, what comes, and how often. A name with no recording is only on the screen. */
function intro(slots: readonly Slot[], n: number, l: Taught): string[] {
  const s = slots[n]; if (!s) return [];
  const breath = s.card.group === "breath", name = nameOf(s.card, l);
  return [...(n ? [lineOf("rest", l)] : []), lineOf(n ? "next_move" : "name_only", l, { name }), breath ? lineOf("your_turn_breath_tap", l) : lineOf("your_turn_tap", l, { n: numberOf(s.reps, l) })];
}

/** Two rows that fill at the same time, a square for about every six seconds: mine, and right under it theirs. */
function Rows({ both, mine, theirs, name, you, here }: { both: number[]; mine: number; theirs: boolean[] | null; name: string; you: string; here?: boolean }) {
  const row = (is: (i: number) => boolean) => both.map((count, part) => { const from = both.slice(0, part).reduce((a, b) => a + b, 0); return <u key={part} style={{ flex: count }}>{Array.from({ length: count }, (_, i) => <i key={i} data-on={is(from + i) || undefined} />)}</u>; });
  return <div className={css.rows} aria-hidden="true"><b>{you}</b><span>{row((i) => i < mine)}</span>{theirs && <><b data-gone={here === false || undefined}>{name}</b><span data-theirs>{row((i) => theirs[i] === true)}</span></>}</div>;
}

/** The phone's own way to send, or a message in WhatsApp. The address holds nothing of theirs. */
function Call({ name, text, label }: { name: string; text: string; label: string }) {
  const url = `${location.origin}/together`;
  if ("share" in navigator) return <Button onClick={() => void navigator.share({ text, url }).catch(() => { /* they closed the sheet */ })}>{label}</Button>;
  return <a className={css.way} href={`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`} target="_blank" rel="noopener noreferrer" title={name}>{label}</a>;
}
