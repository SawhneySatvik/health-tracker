"use client";
import NumberFlow from "@number-flow/react";
import Link from "next/link";
import type { Card, Command, Language } from "@taal/cards";
import { rowOf, type Gate, type Sign } from "@taal/rules";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { linesFor, toRecord } from "@/coach/lines";
import type { Asks } from "@/coach/ask";
import type { Part } from "@/coach/parts";
import { pieces } from "@/coach/pieces";
import type { Session, Shown } from "@/coach/session";
import { useField } from "@/field";
import type { LiveStage } from "@/stage";
import { SWITCHES } from "@/switches";
import flows from "../../../content/words/new/flows.json";
import { bigOf, buttonsFor, byClock, Coach, commandOf, cueOf, signTries, tryOf, Urgent, wayOut, type CoachTry } from "../coach";
import { didOf } from "../coach/did";
import { CallLinks } from "../amma/Calls";
import { Hands, Turner, mayLook, useSignName } from "../body";
import { Listen, mayListen } from "../move/Listen";
import { Button, ButtonLink, Header } from "../parts";
import { orEnglish, type Taught } from "../shell/languages";
import { useLight } from "../shell/light";
import { cardName } from "../shell/cardName";
import { useMore } from "../shell/more";
import { PREVIEW, TALK } from "../shell/preview";
import { inLanguage } from "../shell/useLesson";
import { finest, putUp, show, takeDown } from "../shell/useStage";
import { usePieces } from "../shell/usePieces";
import { useWords, type Say } from "../shell/words";
import { useEyes } from "../sight/useEyes";
import css from "./try.module.css";

type Who = "woman" | "man";
const REPS = 5, QUESTIONS = ["heart", "pregnant", "injury", "doctor"] as const;
const nothing = () => () => {};
/** While these last, the body moves and somebody may be moving with it. */
const MOVING: readonly Shown["step"][] = ["hello", "demo", "your_turn", "set", "free"];
/** One short set. A pose is held instead. */
const partOf = (move: string): Part => { const long = rowOf(move)?.seconds?.[0]; return { move, sets: 1, rest: 0, talk: "full", ...(long ? { seconds: long } : { reps: REPS }) }; };
/** The recorded lines one lesson may use, the first ones first. */
const linesIn = (card: Card, l: Taught): string[] => [...new Set([...toRecord([card], l, REPS), ...linesFor(card, partOf(card.id), l)])];
type Files = Partial<Record<Language, Record<string, string>>>;
/** Which lines are recorded in one language, once. */
const listed = async (into: Files, l: Taught) => { into[l] ??= await fetch(`/lines/${l}/index.json`).then((r) => (r.ok ? r.json() as Promise<Record<string, string>> : undefined)).catch(() => undefined); };
/** The body's code. A piece that is lost is asked for again at once by itself. On a weak line that is too soon, so it is all asked for once more a moment later. */
const bodies = () => import("@/stage").catch(() => new Promise((ok) => setTimeout(ok, 1_500)).then(() => import("@/stage")));
/** Whether somebody has a plan of their own on this device, or is signed in. Someone who only began the questions is led back to them. */
const planned = async () => { const { somebodyHere } = await import("@/device/here"); if (!(await somebodyHere())) return false; const s = await (await import("@/device/taal")).openTaal(); return Boolean(s.account() || s.profile().ready_at); };
/** Tells when a danger sign ends the day somewhere else. */
const whenOver = async (tell: () => void): Promise<() => void> => { const { somebodyHere } = await import("@/device/here"); if (!(await somebodyHere())) return () => {}; const [{ openTaal }, { overToday }] = await Promise.all([import("@/device/taal"), import("@/device/person")]), s = await openTaal(); return s.watch(() => { if (overToday(s.profile(), new Date())) tell(); }); };
/** Where nobody can talk to the coach yet, a question gets the same honest answer each time. Danger words and commands never come this far. */
const notYet = (words: string): Asks => async function* () { yield { is: "lost", why: "unclear", words }; };

/** One minute with the coach: one health question, then a squat by voice, or another movement. Nothing is saved, but for one thing: where somebody already has their days on this device, a danger sign counts here as everywhere. */
export function TryPage({ cards, move = "squat" }: { cards: Partial<Record<Language, Record<string, Card>>>; move?: string }) {
  const field = useField(), light = useLight(), { say, language } = useWords();
  const [who, setWho] = useState<Who>("woman"), [body, setBody] = useState<"loading" | "ready" | "missing" | "lost">("loading"), [session, setSession] = useState<Session | null>(null), [signs, setSigns] = useState(false), [typing, setTyping] = useState(false), [gate, setGate] = useState<Gate>("go");
  const { stuck, begin: run } = usePieces();
  const stage = useRef<LiveStage | null>(null), words = useRef<HTMLElement>(null), over = useRef<HTMLDivElement>(null), current = useRef<Session | null>(null), lines = useRef<Files>({});
  const shown = useSyncExternalStore<Shown | null>(session?.watch ?? nothing, () => session?.shown ?? null, () => null);
  const talking = shown !== null && shown.state !== "away", ended = shown !== null && !talking;
  const first = useRef({ who, light, language }), main = cards.en![move], place = move === "squat" || main.group === "yoga" ? "lake" as const : "gym" as const;

  // Where somebody has their days on this device, a danger sign from before counts here too: no question, no minute. Until that is known nothing can begin.
  const [dayDone, setDayDone] = useState<boolean | null>(null), rests = dayDone === true;
  useEffect(() => { let on = true; void import("@/device/danger").then((d) => d.dayOver()).catch(() => false).then((is) => { if (on) setDayDone(is); }); return () => { on = false; }; }, []);
  // A sign in another tab stops this minute as well. Where nobody has their days here there is nothing that could tell, and nothing is opened for it.
  useEffect(() => { let on = true, off = () => {}; void whenOver(() => { if (!on) return; setDayDone(true); const s = current.current; if (s && !s.shown.danger && !["away", "leaving"].includes(s.shown.state)) { setSigns(false); s.leave(); } }).then((stop) => { if (on) off = stop; else stop(); }, () => {}); return () => { on = false; off(); }; }, []);
  // Until it is known, the way on is the one that was always there.
  const [own, setOwn] = useState(true), [asking, setAsking] = useState(false);
  useEffect(() => { let on = true; if (SWITCHES.flows) void planned().then((is) => { if (on) setOwn(is); }, () => {}); return () => { on = false; }; }, []);
  useEffect(() => { const s = stage.current; if (rests && body === "ready" && s) show(s, main, true); }, [rests, body, main]);

  // the body, on the lake, moving before anything is asked
  useEffect(() => {
    if (!field) return;
    let on = true;
    const index = Promise.all([...new Set<Taught>(["en", "hi", orEnglish(first.current.language)])].map((l) => listed(lines.current, l)));
    void (async () => {
      const code = await bodies().catch(() => null);
      if (!on) return;
      // The line was at fault, not this device.
      if (!code) return setBody("lost");
      const { FIRST, LiveStage } = code;
      const made = LiveStage.make(finest(field));
      stage.current = made;
      await made.open({ person: FIRST[first.current.who], place, light: first.current.light });
      if (!on) return;
      made.play(main, { reps: 999 }); made.player!.start(); made.rise();
      putUp(field, made);
      made.onLost((lost) => { if (!on) return; if (lost) { void field.go(place, { at_once: true }); field.live(null); setBody("missing"); } else { putUp(field, made); void field.go("live"); setBody("ready"); } });
      // Someone who answers fast needn't wait until the last grain has landed.
      void field.go("live"); setBody("ready");
      // The first thing the coach says is fetched while the question is being read, one line after the other.
      const l = orEnglish(first.current.language);
      void index.then(async () => { const own = (await inLanguage(cards, l))[l]?.[move] ?? main; for (const w of linesIn(own, l)) { const f = lines.current[l]?.[w]; if (!on) return; if (f) await fetch(`/lines/${l}/${f}`).then((r) => r.blob()).catch(() => {}); } }).catch((e: unknown) => console.warn("The coach's lines weren't fetched early", e));
    })().catch(() => { if (on) setBody("missing"); });
    return () => {
      on = false; current.current?.close(); current.current = null;
      const old = stage.current; stage.current = null;
      takeDown(field, old);
    };
  }, [field, cards, main, move, place]);
  useEffect(() => { stage.current?.lighting(place, light); first.current.light = light; }, [light, place]);
  useEffect(() => { first.current.language = language; }, [language]);
  const pick = (to: Who) => { setWho(to); first.current.who = to; void import("@/stage").then(({ FIRST }) => stage.current?.wear(FIRST[to])); };

  // the picture keeps clear of the words, or of the coach
  useEffect(() => {
    if (!field) return;
    field.over(0.35); let last = 0;
    field.keep(() => {
      // on the way to another page the picture is drawn once more, when the words are already gone
      if (!over.current || !words.current) return last;
      const panel = over.current.querySelector("[role=dialog]")!.getBoundingClientRect(), column = words.current.getBoundingClientRect(), { here } = field.orb;
      if (field.tall) {
        const top = words.current.lastElementChild!.getBoundingClientRect().top - 6, edge = top + (panel.top + 16 - top) * here;
        // the picture is as wide as the page, or half as high, and is whole for about this much of it
        stage.current?.room((Math.min(edge - innerHeight * 0.06, innerHeight * 0.4)) / Math.max(innerWidth, innerHeight / 2));
        return (last = edge);
      }
      stage.current?.room(1);
      return last = column.right + 12 + Math.max(0, panel.right + 4 - column.right) * here;
    });
    return () => field.keep(null);
  }, [field]);
  useEffect(() => { if (session) return field?.follow(() => session.look()); }, [field, session]);

  const begin = useCallback(async (gate: Gate, listen: boolean) => {
    const [{ Session, Mouth, Ears, askCoach }, all] = await Promise.all([pieces(), inLanguage(cards, language), listed(lines.current, orEnglish(language))]);
    if (!stage.current) return;
    current.current?.close();
    const l = all[language as Language] ? orEnglish(language) : "en"; let mouth: InstanceType<typeof Mouth> | null = null;
    const made = new Session({
      body: stage.current, cards: all, ask: TALK ? askCoach : notYet(say("preview.ask")), reps: REPS, gate, language: l,
      voice: (done) => (mouth = new Mouth(done)), ears: (on) => new Ears(on), recorded: (w, l) => { const f = lines.current[l]?.[w]; return f ? `/lines/${l}/${f}` : null; },
    }, partOf(move));
    current.current = made; setSession(made); setGate(gate); setSigns(false);
    made.begin(listen && TALK);
    for (const w of linesIn(all[l]?.[move] ?? cards.en![move], l)) { const f = lines.current[l]?.[w]; if (f) void mouth!.ready(`/lines/${l}/${f}`); }
  }, [cards, language, move, say]);

  const eyes = useEyes(session, shown, { may: gate === "go", deep: gate === "go" });
  const lesson = SWITCHES.flows && shown ? buttonsFor(shown, { one: true, talk: TALK }) : null, { say: more } = useMore(flows);
  const out = lesson && shown && !signs && wayOut(shown, lesson.few) ? tryOf("end", say, more("flows.end")) : null;
  const tries = ((): CoachTry[] => {
    if (!shown || shown.state === "danger") return [];
    if (signs) return signTries(language, say("try.go.back"));
    if (lesson) return [...eyes.near(lesson.few as Command[]).filter((id) => !(out && (id as string) === "end")).map((id) => tryOf(id, say, say("coach.done"))), ...eyes.tries, { id: "sign", name: say("try.go.sign") }];
    const still = shown.waiting || shown.step === "done", ids = still ? (["carry_on", "again", "lost"] as const) : (["stop", "slower", "from_the_side", TALK ? "lost" : "again"] as const);
    return [...eyes.near(ids).filter((id) => !(shown.step === "done" && id === "carry_on") && (TALK || id !== "lost")).map((id) => ({ id, name: say(`try.go.${id}`) })), ...eyes.tries, { id: "sign", name: say("try.go.sign") }];
  })();
  const tap = (id: string) => {
    if (!session) return;
    if (id === "watch") return eyes.turn();
    if (id === "sign") { eyes.turn(false); session.tap("stop"); return setSigns(true); }
    setSigns(false);
    if (id.startsWith("sign:")) return session.danger(id.slice(5) as Sign);
    if (id === "lost") return SWITCHES.flows ? session.lost(say("try.go.lost")) : session.type(say("try.go.lost"));
    if (id === "end") return session.leave();
    // whoever knows the movement goes straight to the count
    if (id === "next" && SWITCHES.flows && shown?.step === "hello") { session.tap("next"); if (["demo", "your_turn"].includes(session.shown.step)) session.tap("next"); return; }
    if (id !== "back") session.tap(commandOf(id) as Command);
  };
  // Nobody is listened to before they were asked. The movement waits while they read what the microphone is for.
  const start = (gate: Gate) => run(() => SWITCHES.flows ? mayListen().then((may) => begin(gate, may === true)) : begin(gate, !typing));
  const mic = async () => {
    if (!SWITCHES.flows || shown?.mic !== "off" || (await mayListen()) !== null) return session?.toggleMic();
    if (MOVING.includes(shown.step) && !shown.waiting) session?.tap("stop");
    setAsking(true);
  };

  // Spoken, typed or tapped, it is the same sign. The piece that keeps it comes when the minute begins, or it might not come at all with no signal.
  const danger = shown?.danger ?? null;
  useEffect(() => { if (session) void import("@/device/danger").catch(() => {}); }, [session]);
  useEffect(() => { if (danger) void import("@/device/danger").then((d) => d.markIfHere(danger)).catch(() => { /* the help is on the screen all the same */ }); }, [danger]);

  // Afterwards the body goes back to showing the movement by itself. After a danger sign it rests.
  useEffect(() => { const s = stage.current; if (ended && s && !current.current?.shown.danger) { s.play(main, { reps: 999 }); s.player!.start(); } }, [ended, main]);

  // The set is over and nobody is asking anything: the coach goes, and the page says how it went.
  const finished = shown?.step === "done" && shown.state === "listening" && !shown.danger && !signs && !shown.heard;
  useEffect(() => { if (!finished) return; const t = setTimeout(() => session?.leave(), 5_000); return () => clearTimeout(t); }, [finished, session]);

  const counting = talking && shown.step === "set" && !shown.waiting, looking = talking && mayLook(shown) && !shown.danger && !signs, /* while the camera watches, its own words stand where this note would be */ named = useSignName(stage, talking && !shown.eyes);
  const inSet = !lesson && shown && (shown.step === "set" || shown.step === "done") && talking && !shown.danger && !shown.mistake;
  return (
    <div className={css.page} data-talking={talking || undefined}>
      <Hands stage={stage} className={css.turn} title={say("try.turn")} only={counting && "turn"} quiet={signs || rests || Boolean(shown?.danger)} />
      <main id="words" ref={words} className={css.column} inert={talking}>
        <Header className={css.header} back="/" />
        {ended && (!rests || shown.danger) ? <After shown={shown} squat={move === "squat"} gentle={gate !== "go"} say={say} own={own} onAgain={() => run(() => begin(gate, shown.mic === "on"))} /> : rests ? (
          <section className={css.ask}><h1>{say("try.rest.title")}</h1><p>{say("why.today_over")}</p><div className={css.do}><ButtonLink main href="/home">{say("try.done.home")}</ButtonLink></div></section>
        ) : (
          <section className={css.ask}>
            {move !== "squat" && <p className={css.which}>{cardName(cards[language as Language]?.[move] ?? main, language)}</p>}
            <h1>{say("try.title")}</h1>
            <p>{say("try.text")}</p>
            <ul data-read={SWITCHES.flows || undefined}>{QUESTIONS.map((q) => <li key={q}><i aria-hidden="true" />{say(`try.q.${q}`)}</li>)}</ul>
            {body === "missing" ? <p role="alert">{say("try.missing")}</p> : body === "lost" ? <><p role="alert">{say("state.stuck")}</p><div className={css.do}><Button main onClick={() => location.reload()}>{say("state.try_again")}</Button></div></> : (
              <div className={css.do}>
                <Button main disabled={body !== "ready" || dayDone === null} onClick={() => start("go")}>{say("try.no")}</Button>
                <Button disabled={body !== "ready" || dayDone === null} onClick={() => start("gentle")}>{say("try.yes")}</Button>
              </div>
            )}
            <p className={css.who} data-two={SWITCHES.flows || undefined} role="group" aria-label={say("try.who")}>{say("try.who")}
              {(["woman", "man"] as const).map((w) => <button key={w} type="button" aria-pressed={who === w} onClick={() => pick(w)}>{say(`try.${w}`)}</button>)}
              {/* Only how to talk. The question above still wants its answer. */}{TALK && !SWITCHES.flows && <button type="button" aria-pressed={typing} onClick={() => setTyping(!typing)}>{say("try.type")}</button>}
            </p>
            <small role={body === "loading" || stuck ? "status" : undefined}>{say(body === "loading" ? "try.loading" : stuck ? "state.stuck" : TALK ? "try.small" : "preview.talk")}</small>
          </section>
        )}
      </main>
      {inSet && (
        <div className={css.count} aria-hidden="true">
          <b><NumberFlow value={shown.hold ? shown.hold.left : shown.rep} /></b><span>{shown.hold ? say("move.hold") : say("try.of", { n: shown.reps })}</span><em key={shown.breath}>{shown.step === "done" ? "" : shown.waiting ? say("try.did.held") : say(`try.breath.${shown.breath}`)}</em>
        </div>
      )}
      {talking && shown.mistake && <p className={css.wrong} role="status"><i aria-hidden="true" /><b>{say("try.wrong")}</b><span>{shown.card.mistakes.find((m) => m.id === shown.mistake)?.looks}</span></p>}
      {eyes.view}
      {/* The coach listens for Escape and Tab as well, and they are the question's own while it is open. */}
      {asking && <div onKeyDown={(e) => e.stopPropagation()}><Listen onClose={() => setAsking(false)} onAnswer={(yes) => { setAsking(false); if (yes) session?.toggleMic(); }} /></div>}
      <div ref={over}>
        <Coach
          state={shown?.state ?? "away"} heard={shown?.heard} reply={shown?.reply.replace(/'/g, "’")} did={shown ? (byClock(shown) ? more("flows.clock") : didOf(shown, say)) : ""} sign={named} tools={looking && <Turner stage={stage} card={shown.card} panel />} calls={shown?.calls} mic={TALK ? shown?.mic ?? "off" : "none"} level={session?.level} tries={tries} allTries={signs}
          from={() => [...words.current!.querySelectorAll<HTMLElement>("h1, li")]}
          body={() => (field?.tall ? { x: innerWidth * 0.36, y: innerHeight * 0.1, w: innerWidth * 0.3, h: innerHeight * 0.22 } : { x: innerWidth * 0.7, y: innerHeight * 0.25, w: innerWidth * 0.18, h: innerHeight * 0.5 })}
          {...(lesson && !signs && { main: lesson.main ? tryOf(lesson.main, say, "") : null, side: out, big: bigOf(shown!, say, language), cue: cueOf(shown!, say) })}
          {...(lesson && signs && { main: null, urgent: <Urgent /> })}
          onArrived={() => session?.arrived()} onLeft={() => session?.left()} onMic={() => void mic()}
          onClose={(by) => { setSigns(false); /* the key closes the list, and nothing more */ if (signs && by === "key" && !shown?.danger) return; /* Escape stops first. Only then does it end anything. */ if (lesson && shown && !shown.danger && !shown.waiting && MOVING.includes(shown.step)) return session?.tap("stop"); session?.leave(); }} onSend={(t) => { setSigns(false); session?.type(t); }} onTry={tap}
        />
      </div>
    </div>
  );
}

function After({ shown, squat, gentle, say, own, onAgain }: { shown: Shown; squat: boolean; gentle: boolean; say: Say; /** They have a plan here already. */ own: boolean; onAgain: () => void }) {
  const all = !SWITCHES.flows || shown.rep >= shown.reps, /* "Set done" can be tapped after the first one */ how = shown.step === "done" && all && !gentle ? "done" : "early", other = how === "done" && !squat, { say: more } = useMore(flows), plan = SWITCHES.flows && !PREVIEW && !own && !shown.danger;
  return (
    <section className={css.ask}>
      <h1>{say(shown.danger ? "try.rest.title" : other ? "preview.done.title" : `try.${how}.title`)}</h1>
      <p>{shown.danger ? say("try.rest.text") : gentle ? say("try.done.watched") : other ? say("preview.done.text") : say(`try.${how}.text`, { n: shown.rep })}</p>
      {shown.danger && shown.calls.length > 0 && <div className={css.do}><CallLinks calls={shown.calls} /></div>}
      {plan ? <>
        <div className={css.do}><ButtonLink main href="/setup">{more("flows.home.own")}</ButtonLink><Button onClick={onAgain}>{say("try.done.again")}</Button></div>
        <p className={css.on}>{say("move.setup.text")}</p>
        <Link className={css.around} href="/home" prefetch={false}>{say("try.done.home")}</Link>
      </> : <div className={css.do}><ButtonLink main={!shown.danger} href={PREVIEW ? "/move" : "/home"}>{say(PREVIEW ? "preview.more" : "try.done.home")}</ButtonLink>{!shown.danger && <Button onClick={onAgain}>{say("try.done.again")}</Button>}</div>}
    </section>
  );
}
