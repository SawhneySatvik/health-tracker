"use client";
import NumberFlow from "@number-flow/react";
import type { Card, Command, Language } from "@taal/cards";
import { rowOf, type Gate, type Sign } from "@taal/rules";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { linesFor, toRecord } from "@/coach/lines";
import type { Asks } from "@/coach/ask";
import type { Part } from "@/coach/parts";
import { pieces } from "@/coach/pieces";
import type { Session, Shown } from "@/coach/session";
import { useField } from "@/field";
import type { LiveStage } from "@/stage";
import { Coach, signTries, type CoachTry } from "../coach";
import { didOf } from "../coach/did";
import { Button, ButtonLink, LightSwitch, Mark } from "../parts";
import { orEnglish, type Taught } from "../shell/languages";
import { useLight } from "../shell/light";
import { cardName } from "../shell/cardName";
import { PREVIEW, TALK } from "../shell/preview";
import { inLanguage } from "../shell/useLesson";
import { finest, putUp, takeDown } from "../shell/useStage";
import { usePieces } from "../shell/usePieces";
import { useWords, type Say } from "../shell/words";
import css from "./try.module.css";

type Who = "woman" | "man";
const REPS = 5, QUESTIONS = ["heart", "pregnant", "injury", "doctor"] as const;
const nothing = () => () => {};
/** One short set. A pose is held instead. */
const partOf = (move: string): Part => { const long = rowOf(move)?.seconds?.[0]; return { move, sets: 1, rest: 0, talk: "full", ...(long ? { seconds: long } : { reps: REPS }) }; };
/** The recorded lines one lesson may use, the first ones first. */
const linesIn = (card: Card, l: Taught): string[] => [...new Set([...toRecord([card], l, REPS), ...linesFor(card, partOf(card.id), l)])];
type Files = Partial<Record<Language, Record<string, string>>>;
/** Which lines are recorded in one language, once. */
const listed = async (into: Files, l: Taught) => { into[l] ??= await fetch(`/lines/${l}/index.json`).then((r) => (r.ok ? r.json() as Promise<Record<string, string>> : undefined)).catch(() => undefined); };
/** Where nobody can talk to the coach yet, a question gets the same honest answer each time. Danger words and commands never come this far. */
const notYet = (words: string): Asks => async function* () { yield { is: "lost", why: "unclear", words }; };

/** One minute with the coach: one health question, then a squat by voice, or another movement. Nothing is saved. */
export function TryPage({ cards, move = "squat" }: { cards: Partial<Record<Language, Record<string, Card>>>; move?: string }) {
  const field = useField(), light = useLight(), { say, language } = useWords();
  const [who, setWho] = useState<Who>("woman"), [body, setBody] = useState<"loading" | "ready" | "missing">("loading"), [session, setSession] = useState<Session | null>(null), [signs, setSigns] = useState(false), [typing, setTyping] = useState(false), [gate, setGate] = useState<Gate>("go");
  const { stuck, begin: run } = usePieces();
  const stage = useRef<LiveStage | null>(null), words = useRef<HTMLElement>(null), over = useRef<HTMLDivElement>(null), current = useRef<Session | null>(null), lines = useRef<Files>({});
  const shown = useSyncExternalStore<Shown | null>(session?.watch ?? nothing, () => session?.shown ?? null, () => null);
  const talking = shown !== null && shown.state !== "away", ended = shown !== null && !talking;
  const first = useRef({ who, light, language }), main = cards.en![move], place = move === "squat" || main.group === "yoga" ? "lake" as const : "gym" as const;

  // the body, on the lake, moving before anything is asked
  useEffect(() => {
    if (!field) return;
    let on = true;
    const index = Promise.all([...new Set<Taught>(["en", "hi", orEnglish(first.current.language)])].map((l) => listed(lines.current, l)));
    void (async () => {
      const { FIRST, LiveStage } = await import("@/stage");
      if (!on) return;
      const made = LiveStage.make(finest(field));
      stage.current = made;
      await made.open({ person: FIRST[first.current.who], place, light: first.current.light });
      if (!on) return;
      made.play(main, { reps: 999 }); made.player!.start(); made.rise();
      putUp(field, made);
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
    field.over(0.35);
    field.keep(() => {
      const panel = over.current!.querySelector("[role=dialog]")!.getBoundingClientRect(), column = words.current!.getBoundingClientRect(), { here } = field.orb;
      if (field.tall) {
        const top = words.current!.lastElementChild!.getBoundingClientRect().top - 6, edge = top + (panel.top + 16 - top) * here;
        // the picture is as wide as the page, or half as high, and is whole for about this much of it
        stage.current?.room((Math.min(edge - innerHeight * 0.075, innerHeight * 0.36)) / Math.max(innerWidth, innerHeight / 2));
        return edge;
      }
      stage.current?.room(1);
      return column.right + 12 + Math.max(0, panel.right + 4 - column.right) * here;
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

  const tries = useMemo<CoachTry[]>(() => {
    if (!shown || shown.state === "danger") return [];
    if (signs) return signTries(language, say("try.go.back"));
    const still = shown.waiting || shown.step === "done", ids = still ? (["carry_on", "again", "lost"] as const) : (["stop", "slower", "from_the_side", TALK ? "lost" : "again"] as const);
    return [...ids.filter((id) => !(shown.step === "done" && id === "carry_on") && (TALK || id !== "lost")).map((id) => ({ id, name: say(`try.go.${id}`) })), { id: "sign", name: say("try.go.sign") }];
  }, [shown, signs, say, language]);
  const tap = (id: string) => {
    if (!session) return;
    if (id === "sign") { session.tap("stop"); return setSigns(true); }
    setSigns(false);
    if (id.startsWith("sign:")) return session.danger(id.slice(5) as Sign);
    if (id === "lost") return session.type(say("try.go.lost"));
    if (id !== "back") session.tap(id as Command);
  };

  // Afterwards the body goes back to showing the movement by itself. After a danger sign it rests.
  useEffect(() => { const s = stage.current; if (ended && s && !current.current?.shown.danger) { s.play(main, { reps: 999 }); s.player!.start(); } }, [ended, main]);

  // The set is over and nobody is asking anything: the coach goes, and the page says how it went.
  const finished = shown?.step === "done" && shown.state === "listening" && !shown.danger && !signs && !shown.heard;
  useEffect(() => { if (!finished) return; const t = setTimeout(() => session?.leave(), 5_000); return () => clearTimeout(t); }, [finished, session]);

  const drag = (e: React.PointerEvent) => { if (e.buttons || e.pointerType === "touch") stage.current?.turn(e.movementX * 0.011); };
  const inSet = shown && (shown.step === "set" || shown.step === "done") && talking && !shown.danger && !shown.mistake;
  return (
    <div className={css.page} data-talking={talking || undefined}>
      <div className={css.turn} onPointerMove={drag} title={say("try.turn")} aria-hidden="true" />
      <main id="words" ref={words} className={css.column} inert={talking}>
        <header className={css.header}><Mark /><LightSwitch /></header>
        {ended ? <After shown={shown} squat={move === "squat"} gentle={gate !== "go"} say={say} onAgain={() => run(begin(gate, shown.mic === "on"))} /> : (
          <section className={css.ask}>
            {move !== "squat" && <p className={css.which}>{cardName(cards[language as Language]?.[move] ?? main, language)}</p>}
            <h1>{say("try.title")}</h1>
            <p>{say("try.text")}</p>
            <ul>{QUESTIONS.map((q) => <li key={q}><i aria-hidden="true" />{say(`try.q.${q}`)}</li>)}</ul>
            {body === "missing" ? <p role="alert">{say("try.missing")}</p> : (
              <div className={css.do}>
                <Button main disabled={body !== "ready"} onClick={() => run(begin("go", !typing))}>{say("try.no")}</Button>
                <Button disabled={body !== "ready"} onClick={() => run(begin("gentle", !typing))}>{say("try.yes")}</Button>
              </div>
            )}
            <p className={css.who} role="group" aria-label={say("try.who")}>{say("try.who")}
              {(["woman", "man"] as const).map((w) => <button key={w} type="button" aria-pressed={who === w} onClick={() => pick(w)}>{say(`try.${w}`)}</button>)}
              {/* Only how to talk. The question above still wants its answer. */}{TALK && <button type="button" aria-pressed={typing} onClick={() => setTyping(!typing)}>{say("try.type")}</button>}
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
      <div ref={over}>
        <Coach
          state={shown?.state ?? "away"} heard={shown?.heard} reply={shown?.reply.replace(/'/g, "’")} did={shown ? didOf(shown, say) : ""} calls={shown?.calls} mic={TALK ? shown?.mic ?? "off" : "none"} level={session?.level} tries={tries} allTries={signs}
          from={() => [...words.current!.querySelectorAll<HTMLElement>("h1, li")]}
          body={() => (field?.tall ? { x: innerWidth * 0.36, y: innerHeight * 0.1, w: innerWidth * 0.3, h: innerHeight * 0.22 } : { x: innerWidth * 0.62, y: innerHeight * 0.25, w: innerWidth * 0.18, h: innerHeight * 0.5 })}
          onArrived={() => session?.arrived()} onLeft={() => session?.left()} onClose={() => { setSigns(false); session?.leave(); }} onMic={() => session?.toggleMic()} onSend={(t) => { setSigns(false); session?.type(t); }} onTry={tap}
        />
      </div>
    </div>
  );
}

function After({ shown, squat, gentle, say, onAgain }: { shown: Shown; squat: boolean; gentle: boolean; say: Say; onAgain: () => void }) {
  const how = shown.step === "done" && !gentle ? "done" : "early", other = how === "done" && !squat;
  return (
    <section className={css.ask}>
      <h1>{say(shown.danger ? "try.rest.title" : other ? "preview.done.title" : `try.${how}.title`)}</h1>
      <p>{shown.danger ? say("try.rest.text") : gentle ? say("try.done.watched") : other ? say("preview.done.text") : say(`try.${how}.text`, { n: shown.rep })}</p>
      {shown.danger && shown.calls.length > 0 && <div className={css.do}>{shown.calls.map((c) => <a key={c.number} href={`tel:${c.number}`}><b>{c.number}</b> {c.name}</a>)}</div>}
      <div className={css.do}><ButtonLink main={!shown.danger} href={PREVIEW ? "/move" : "/home"}>{say(PREVIEW ? "preview.more" : "try.done.home")}</ButtonLink>{!shown.danger && <Button onClick={onAgain}>{say("try.done.again")}</Button>}</div>
    </section>
  );
}
