"use client";
import NumberFlow from "@number-flow/react";
import type { Card, Command, Language } from "@taal/cards";
import { allowed, help, timeOf, writeDose, type Sign } from "@taal/rules";
import { dayOf, type Entry, type PlanItem } from "@taal/store";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Live } from "@/coach/live";
import type { Felt, Part } from "@/coach/parts";
import type { Shown } from "@/coach/session";
import { moving } from "@/device/buddy";
import { markDanger } from "@/device/danger";
import { useExample } from "@/device/example";
import { forLesson, overToday, personOf } from "@/device/person";
import type { Held } from "@/device/person";
import { heldBy, openTaal, useCards, useMinute, usePlan, useTaal } from "@/device/taal";
import { useField } from "@/field";
import { SWITCHES } from "@/switches";
import flows from "../../../content/words/new/flows.json";
import { bigOf, buttonsFor, byClock, Coach, commandOf, cueOf, signTries, tryOf, Urgent, wayOut, type CoachTry } from "../coach";
import { didOf } from "../coach/did";
import { Machine } from "../lend/Machine";
import { CallLinks } from "../amma/Calls";
import { Hands, Turner, mayLook, useSignName } from "../body";
import { Button, ButtonLink, Header, WhyThis } from "../parts";
import { dayWords } from "../progress/dates";
import { FIRST_LOOK } from "../setup/PersonStep";
import { orEnglish } from "../shell/languages";
import { sayIn, useMore } from "../shell/more";
import { useAwake } from "../shell/useAwake";
import { usePieces } from "../shell/usePieces";
import { show, useClear, useStage } from "../shell/useStage";
import { Unopened } from "../shell/Unopened";
import { useWords, type Say, type WordKey } from "../shell/words";
import { cardName, dayMinutes, reasons, wordsOf } from "../week/words";
import { useEyes } from "../sight/useEyes";
import { canWatch } from "@/sight/plans";
import seen from "../../../content/words/new/watch.json";
import css from "./move.module.css";
import { WatchOnly } from "../example/WatchOnly";
import { DoAgain, EasyTitle } from "./Again";
import { goodOf, nextOf } from "./after";
import { Listen, mayListen } from "./Listen";
import { askedIn, kilosFor, placeFor, swappedItem, workoutOf, type Workout } from "./workout";

const FELT: readonly Felt[] = ["easy", "right", "hard"];
const nothing = () => () => {};
/** `much` has nothing in it for a set that was only said to be done: nobody counted it. */
interface Done { move: string; sets: number; much: (string | null)[]; felt: Felt | null }

/** Today's workout with the coach, or the one movement in the address. Every set is written down on this device as it is done. */
export function WorkoutPage() {
  const field = useField(), { say, language } = useWords(), taal = useTaal(), cards = useCards(), now = useMinute();
  const search = useSyncExternalStore(nothing, () => location.search, () => ""), example = useExample(), asked = useMemo(() => askedIn(search), [search]), only = asked && "move" in asked ? asked.move : null, easy = Boolean(asked && "easy" in asked);
  const held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]), ready = Boolean(taal.profile?.ready_at);
  usePlan(ready ? held : null, taal);
  const fresh = useMemo(() => (held && ready ? workoutOf(held, taal.plan, asked) : null), [held, ready, taal.plan, asked]);
  // Once it has begun, what is written down no longer changes what is still to come.
  const [begun, setBegun] = useState<Workout | null>(null), [live, setLive] = useState<Live | null>(null), [signs, setSigns] = useState(false), [kilos, setKilos] = useState<Record<string, number>>({}), [yes, setYes] = useState<string[]>([]), [picked, setPicked] = useState<string | null>(null), [done, setDone] = useState<Done[]>([]), [loose, setLoose] = useState<ReadonlySet<string>>(new Set());
  const w = begun ?? fresh, find = useCallback((id?: string | null) => cards.find((c) => c.id === id), [cards]);
  const session = live?.session, shown = useSyncExternalStore<Shown | null>(session?.watch ?? nothing, () => session?.shown ?? null, () => null);
  const talking = shown !== null && shown.state !== "away", ended = shown !== null && !talking;

  const first = find(w?.parts[0]?.move) ?? (w ? find("squat") : undefined), here = talking ? shown.card : find(picked) ?? first;
  const dayDone = overToday(taal.profile, now);
  const { stage, body } = useStage({ person: taal.profile ? (taal.profile.look ?? FIRST_LOOK.woman) : null, first, place: placeFor(here), still: dayDone });
  const words = useRef<HTMLElement>(null), over = useRef<HTMLDivElement>(null), closing = useRef<Live | null>(null), passed = useRef<(n: number) => void>(() => {});
  useClear(stage, words, over);
  useEffect(() => { if (session) return field?.follow(() => session.look()); }, [field, session]);
  useEffect(() => () => { closing.current?.session.close(); }, []);
  useAwake(talking);

  const { stuck, begin: run } = usePieces();
  const begin = async (listen: boolean) => {
    if (!w || !held || !stage.current) return;
    const parts = w.parts.map((p) => ({ ...p, ...(kilos[p.move] && { kg: kilos[p.move] }) })), who = personOf(held), store = await openTaal(), l = orEnglish(language) as Language, both = await bothLanguages(cards, l);
    const { live } = await import("@/coach/live"), saves: Promise<Entry>[][] = parts.map(() => []), item = [...w.items];
    const at = () => made.session.shown.part - 1, tick = async (n: number) => { const id = item[n], log = await saves[n].at(-1); if (id) { item[n] = null; await store.setPlanItem(id, "done", log?.id ?? null); } };
    closing.current?.session.close(); setBegun({ ...w, parts }); setDone([]); setLoose(new Set()); setSigns(false); setElsewhere(false);
    const made: Live = await live({
      body: stage.current!, cards: both, gate: example ? "gentle" : who.facts.gate, language: l, who: forLesson(held), may: (card) => !example && allowed(card, who).ok,
      onSet(d, counted) {
        const n = at(), card = find(d.move)!, minutes = (d.seconds ?? 0) / 60;
        saves[n].push(card.group === "breath" ? store.add({ kind: "breath", data: { which: d.move, minutes: Math.round(minutes * 10) / 10 }, source: "coach", sure: "said" }) : store.add({ kind: "set", data: d, source: "coach", sure: "said" }));
        if (!counted) void saves[n].at(-1)!.then((e) => setLoose((all) => new Set([...all, e.id])));
        const much = !counted ? null : d.seconds !== undefined ? (d.seconds >= 60 ? say("plan.minutes", { n: Math.round(minutes) }) : say("move.seconds", { n: d.seconds })) : String(d.reps);
        setDone((all) => { const i = all.findIndex((x) => x.move === d.move); return i < 0 ? [...all, { move: d.move, sets: 1, much: [much], felt: null }] : all.map((x, k) => (k === i ? { ...x, sets: x.sets + 1, much: [...x.much, much] } : x)); });
        if (saves[n].length >= parts[n].sets) void tick(n);
      },
      onFelt(move, felt) {
        const n = at(); setDone((all) => all.map((x) => (x.move === move ? { ...x, felt } : x)));
        void Promise.all(saves[n]).then(async (logs) => { for (const e of logs) if (e.kind === "set") await store.fix(e.id, { felt }); });
        void tick(n);
      },
      onSwap() { const n = at(), id = item[n]; if (!id) return; void store.savePlan(store.week().map((i) => (i.id === id ? swappedItem(i, made.session.partAt(n) ?? parts[n]) : i))); },
    }, parts);
    // Skipped, so it isn't waiting on home afterwards. What was done of it counts.
    passed.current = (n) => { const id = item[n]; if (saves[n].length) void tick(n); else if (id) { item[n] = null; void store.setPlanItem(id, "let_go", null); } };
    closing.current = made; setLive(made); made.session.begin(listen);
    parts.slice(0, 2).forEach((p) => made.ahead(p));
  };
  // The next movement's lines are fetched while this one is being done.
  const part = shown?.part ?? 1;
  useEffect(() => { const next = begun?.parts[part]; if (live && next && part > 1) live.ahead(next); }, [live, begun, part]);
  // After a danger sign there is no more moving today.
  const danger = shown?.danger ?? null;
  useEffect(() => { if (danger) void markDanger(danger); }, [danger]);
  // In another tab, or on another of their devices, there was one: this set stops at once as well. The words and the voice for it are where it was said, and here is who to call.
  const [elsewhere, setElsewhere] = useState(false), wasOver = useRef(dayDone);
  useEffect(() => { const turned = dayDone && !wasOver.current; wasOver.current = dayDone; if (turned && talking && !danger) { setSigns(false); setElsewhere(true); session?.leave(); } }, [dayDone, talking, danger, session]);
  const finished = shown?.step === "done" && shown.state === "listening" && !danger && !signs;
  // A buddy who was let that close sees that it is going on. When it isn't any more, nothing says why.
  const onNow = SWITCHES.close && talking && !danger && shown?.step !== "done";
  useEffect(() => { moving(onNow); return () => moving(false); }, [onNow]);
  useEffect(() => { if (!finished) return; const t = setTimeout(() => session?.leave(), 2_500); return () => clearTimeout(t); }, [finished, session]);
  useEffect(() => { const s = stage.current, card = (SWITCHES.flows && find(done.at(-1)?.move)) || first; if (ended && s && card && !danger) show(s, card); }, [ended, stage, first, danger, done, find]);

  const who = useMemo(() => (held && ready ? forLesson(held) : null), [held, ready]), go = who?.gate === "go" && !example;
  const eyes = useEyes(session, shown, { may: go, deep: go && !who.careful.length && !who.conditions.length });
  const lesson = SWITCHES.flows && shown ? buttonsFor(shown) : null, { say: more } = useMore(flows);
  /** On, and out for today, stand side by side while it waits. */
  const out = lesson && shown && !signs && wayOut(shown, lesson.few) ? tryOf("end", say, more("flows.end")) : null;
  // Where the button for the camera would stand, said once: with the greeting, before a movement is shown. On a small phone it would lift the panel over the body.
  const aside = SWITCHES.flows && SWITCHES.camera && go && !signs && shown?.part === 1 && shown.step === "hello" && begun?.parts.every((p) => !canWatch(p.move)) && begun.parts.some((p) => find(p.move)?.group !== "breath") ? (SWITCHES.watch ? sayIn(seen, language)("watch.none") : more("flows.watch.only")) : undefined;
  const tries = ((): CoachTry[] => {
    if (!shown || shown.state === "danger" || shown.step === "done") return [];
    if (signs) return signTries(language, say("try.go.back"));
    if (shown.step === "felt" && SWITCHES.flows && done.some((d) => d.move === shown.card.id && d.felt)) return [];
    if (shown.step === "felt") return [...FELT.map((f) => ({ id: `felt:${f}`, name: say(`move.felt.${f}`) })), ...eyes.tries, ...(SWITCHES.flows ? [{ id: "sign", name: say("try.go.sign") }] : [])];
    if (SWITCHES.flows) return [...eyes.near(lesson!.few as Command[]).filter((id) => !(out && (id as string) === "end")).map((id) => tryOf(id, say, more("flows.end"))), ...(shown.step === "set" && shown.set > 1 && !shown.waiting && !shown.eyes ? [] : eyes.tries), { id: "sign", name: say("try.go.sign") }];
    const ids = shown.step === "rest" ? ["carry_on", "again", "skip"] : shown.waiting ? ["carry_on", "again", "lost", "skip"] : shown.step === "set" ? ["stop", "done", "slower", "lost", "skip"] : ["next", "stop", "from_the_side", "lost", "skip"];
    const name = (id: string): WordKey => (id === "carry_on" && shown.step === "rest" && !shown.waiting ? "move.go.ready" : id === "done" || id === "skip" || id === "next" ? `move.go.${id}` : `try.go.${id as "stop"}`);
    return [...eyes.near(ids).map((id) => ({ id, name: say(name(id)) })), ...eyes.tries, { id: "sign", name: say("try.go.sign") }];
  })();
  const tap = (id: string) => {
    if (!session) return;
    if (id === "watch") return eyes.turn();
    if (id === "sign") { eyes.turn(false); session.tap("stop"); return setSigns(true); }
    setSigns(false);
    if (id.startsWith("sign:")) return session.danger(id.slice(5) as Sign);
    if (id.startsWith("felt:")) return session.feel(id.slice(5) as Felt);
    if (id === "lost") return SWITCHES.flows ? session.lost(say("try.go.lost")) : session.type(say("try.go.lost"));
    if (id === "end") return session.end();
    // "Let me start" means now: past the hello, and past the showing.
    if (id === "next" && SWITCHES.flows && shown?.step === "hello") { session.tap("next"); if (["demo", "your_turn"].includes(session.shown.step)) session.tap("next"); return; }
    const n = session.shown.part - 1; if (id !== "back") session.tap(commandOf(id) as Command);
    if (id === "skip" && SWITCHES.flows) passed.current(n);
  };

  // One tap on home is enough. The first time the microphone is explained before the browser asks for it.
  const [asking, setAsking] = useState(false), [going, setGoing] = useState(false), sent = SWITCHES.flows && new URLSearchParams(search).has("begin"), gone = useRef(false);
  const start = async () => { const may = await mayListen(); if (may === null) setAsking(true); else run(() => begin(may)); };
  const w0 = w && !w.bar && w.before.every((a) => yes.includes(a));
  useEffect(() => {
    if (!sent || gone.current || body !== "ready" || !w0 || shown) return;
    gone.current = true; history.replaceState(history.state, "", location.pathname + location.search.replace(/[?&]begin\b/, "").replace(/^&/, "?"));
    // A page that was loaded by itself, without a tap, may make no sound yet. Then Start is there.
    if (navigator.userActivation?.hasBeenActive !== false) queueMicrotask(() => { setGoing(true); void start(); });
  });

  const moves = w?.parts.filter((p) => !p.warm).length ?? 0;
  const loading = !w && !(taal.ready && !ready) && !taal.failed, asks = w?.before ?? [], open = Boolean(w && !w.bar && asks.every((a) => yes.includes(a)));
  // Started from home, the list would be there for a second and then dissolve under their eyes. It only stands here when there is something left to tap.
  const soon = !ended && !asking && !stuck && body !== "missing" && !taal.failed && (going || (sent && (loading || Boolean(w0))));
  const counting = talking && shown.step === "set" && !shown.waiting, looking = talking && mayLook(shown) && !danger && !signs, /* while the camera watches, its own words stand where this note would be */ named = useSignName(stage, talking && !shown.eyes);
  const after = shown && begun?.parts[shown.part] ? find(begun.parts[shown.part].move) : undefined;
  const what = (p: Part) => writeDose(p.move, p), alone = Boolean(only && first && w?.parts.length);
  const minutes = !w ? 0 : alone ? Math.max(1, Math.round(timeOf(first!, w.parts[0]) / 60)) : dayMinutes(w.parts.filter((p) => !p.warm).map((p) => ({ day: "", slot: "", kind: "move", what: what(p), why: [] })), cards);
  return (
    <div className={css.page} data-talking={talking || undefined} data-signs={(talking && signs) || undefined}>
      <Hands stage={stage} className={css.turn} title={say("try.turn")} only={counting && "turn"} quiet={signs || Boolean(danger) || dayDone} />
      <main id="words" ref={words} className={css.column} inert={talking}>
        <Header className={css.header} to="/home" back="/home">{SWITCHES.flows ? undefined : <Link href="/move" prefetch={false}>{say("move.all")}</Link>}</Header>
        {soon ? <section className={css.ask}><Unopened failed={false} /></section> : ended && shown ? <After shown={shown} elsewhere={elsewhere} done={done} find={find} say={say} more={SWITCHES.flows && held && !shown.danger && !elsewhere ? <Afterwards held={held} plan={taal.plan} find={find} all={shown.part >= shown.parts && !shown.early} loose={loose} /> : null} onAgain={SWITCHES.flows ? () => void start() : undefined} again={!shown.danger && !elsewhere && done.length > 0 && held ? <DoAgain held={held} plan={taal.plan} day={dayOf(held.now, held.zone)} /> : null} /> : loading || (!w && taal.failed) ? <section className={css.ask}><Unopened failed={taal.failed} /></section> : !w ? (
          <section className={css.ask}><h1>{say("move.setup")}</h1><p>{say("move.setup.text")}</p><div className={css.do}><ButtonLink main href="/setup">{say("home.setup")}</ButtonLink><ButtonLink href="/try">{say("move.setup.try")}</ButtonLink></div></section>
        ) : w.bar ? (
          <section className={css.ask}>
            <h1>{say(w.bar === "nothing" ? "move.nothing" : "move.barred")}</h1>
            <p>{w.bar === "nothing" ? [...reasons(w.why, say), say("move.nothing.text")].join(" ") : w.bar === "adults" ? say("setup.about.adult") : reasons([w.bar], say)[0] ?? say("why.no")}</p>
            <div className={css.do}>{w.bar === "doctor_first" ? <ButtonLink main href="/you#health">{say("you.health")}</ButtonLink> : <ButtonLink main href="/move">{say("move.all")}</ButtonLink>}<ButtonLink whole href="/move/now?do=belly_breath">{say("move.breathe")}</ButtonLink></div>
          </section>
        ) : (
          <section className={css.ask}>
            <h1>{easy ? <EasyTitle /> : alone ? cardName(first!, language) : SWITCHES.flows && w.parts.some((p) => p.warm) ? (moves === 1 ? more("flows.warm.one") : more("flows.warm", { n: moves })) : say("move.title", { n: moves })}</h1>
            <p className={css.sub}>{say("plan.minutes", { n: easy ? 3 : minutes })}{alone ? `. ${first!.goal}` : ""}</p>
            <ol className={css.parts}>{w.parts.map((p, n) => { const card = find(p.move); return card && <Line key={p.move} card={card} part={p} on={here?.id === p.move} cards={cards} kg={kilos[p.move] ?? p.kg} say={say} onShow={() => { setPicked(p.move); if (stage.current && body === "ready") show(stage.current, card); }} onKg={(kg) => setKilos({ ...kilos, [p.move]: kg })} n={n} />; })}</ol>
            {body === "ready" && here && <Turner stage={stage} card={here} idle={talking} />}
            {w.why.length > 0 && reasons(w.why, say).length > 0 && <WhyThis reasons={reasons(w.why, say).slice(0, 4)} />}
            {asks.length > 0 && <div className={css.before} role="group" aria-label={say("move.before")}><h2>{say("move.before")}</h2>{asks.map((a) => <button key={a} type="button" role="checkbox" aria-checked={yes.includes(a)} onClick={() => setYes(yes.includes(a) ? yes.filter((x) => x !== a) : [...yes, a])}><i aria-hidden="true" />{say(`move.before.${a}`)}</button>)}{!open && <small>{say("move.before.not")}</small>}</div>}
            {body === "missing" ? <p role="alert">{say("try.missing")}</p> : (
              <div className={css.do} data-stay={SWITCHES.flows || undefined}>
                <Button main disabled={!open || body !== "ready"} onClick={() => (SWITCHES.flows ? void start() : run(() => begin(true)))}>{say("move.start")}</Button>
                {!SWITCHES.flows && <Button disabled={!open || body !== "ready"} onClick={() => run(() => begin(false))}>{say("try.type")}</Button>}
              </div>
            )}
            {example && <WatchOnly />}
            {SWITCHES.flows && <Link className={css.all} href="/move" prefetch={false}>{say("move.all")}</Link>}
            <small role={body === "loading" || stuck ? "status" : undefined}>{say(body === "loading" ? "try.loading" : stuck ? "state.stuck" : "move.small")}</small>
          </section>
        )}
      </main>
      {talking && shown && !danger && <Beside shown={signs ? { ...shown, home: null } : shown} say={say} language={language} next={after} bare={SWITCHES.flows} onHome={() => session?.toggleHome()} />}
      {talking && shown?.mistake && <p className={css.wrong} role="status"><i aria-hidden="true" /><b>{say("try.wrong")}</b><span>{shown.card.mistakes.find((m) => m.id === shown.mistake)?.looks}</span></p>}
      {eyes.view}
      {asking && <Listen onClose={() => setAsking(false)} onAnswer={(yes) => { setAsking(false); run(() => begin(yes)); }} />}
      <div ref={over}>
        <Coach
          state={shown?.state ?? "away"} heard={shown?.heard} reply={shown?.reply.replace(/'/g, "’")} did={shown ? (byClock(shown) ? more("flows.clock") : didOf(shown, say)) : ""} aside={aside} sign={named} tools={looking && <Turner stage={stage} card={shown.card} panel />} calls={shown?.calls} mic={shown?.mic ?? "off"} level={session?.level} tries={tries} allTries={signs || shown?.step === "felt"}
          from={() => [...words.current!.querySelectorAll<HTMLElement>("h1, li")]}
          body={() => (field?.tall ? { x: innerWidth * 0.36, y: innerHeight * 0.1, w: innerWidth * 0.3, h: innerHeight * 0.22 } : { x: innerWidth * 0.7, y: innerHeight * 0.25, w: innerWidth * 0.18, h: innerHeight * 0.5 })}
          {...(lesson && !signs && { main: lesson.main ? tryOf(lesson.main, say, "") : null, side: out, big: bigOf(shown!, say, language, after), cue: cueOf(shown!, say) })}
          {...(SWITCHES.flows && signs && { main: null, urgent: <Urgent /> })}
          onArrived={() => session?.arrived()} onLeft={() => session?.left()} onClose={(by) => { setSigns(false); /* the key closes the list, and nothing more */ if (signs && by === "key" && !danger) return; if (danger) return session?.leave(); /* Escape stops first. Only then does it end anything. */ if (lesson && shown && !shown.waiting && ["hello", "demo", "your_turn", "set", "free"].includes(shown.step)) return session?.tap("stop"); session?.end(); }} onMic={() => session?.toggleMic()} onSend={(t) => { setSigns(false); session?.type(t); }} onTry={tap}
        />
      </div>
    </div>
  );
}

/** One movement of the list. A tap shows it on the body. */
function Line({ card, part, on, cards, kg, say, onShow, onKg, n }: { card: Card; part: Part; on: boolean; cards: readonly Card[]; kg?: number; say: Say; onShow: () => void; onKg: (kg: number) => void; n: number }) {
  const { language } = useWords(), all = kilosFor(card), i = kg ? all.findIndex((k) => k >= kg) : -1, much = wordsOf({ kind: "move", what: writeDose(part.move, { ...part, kg: undefined }) }, cards, say).much;
  return (
    <li data-on={on || undefined}>
      <button type="button" className={css.name} aria-pressed={on} onClick={onShow}><i aria-hidden="true" style={{ animationDelay: `${n * 0.05}s` }} /><span>{cardName(card, language)}</span></button>
      {all.length > 0 && <span className={css.kg} role="group" aria-label={say("move.kg", { name: cardName(card, language) })}><button type="button" aria-label={say("move.kg.less")} disabled={i <= 0} onClick={() => onKg(all[i - 1])}>−</button><b>{kg ? say("plan.kg", { n: kg }) : say("move.kg.none")}</b><button type="button" aria-label={say("move.kg.more")} onClick={() => onKg(all[Math.min(all.length - 1, i + 1)])}>+</button></span>}
      <small>{part.warm ? say("move.warm") : much}</small>
    </li>
  );
}

/** What stands beside the body: which movement, which set, and the one number that matters now. */
function Beside({ shown, say, language, next, bare, onHome }: { shown: Shown; say: Say; language: string; next?: Card; /** The number stands with the coach's words. */ bare?: boolean; onHome: () => void }) {
  const { step, card, hold } = shown, breath = card.group === "breath", counting = step === "set" && !shown.mistake, rest = step === "rest";
  return (
    <>
      <div className={css.top}>
        <b>{cardName(card, language)}</b>
        <span>{[shown.sets > 1 && say("move.set", { n: shown.set, of: shown.sets }), shown.side !== "both" && step === "set" && say(`move.side.${shown.side}`)].filter(Boolean).join(", ")}</span>
        <i className={css.squares} role="img" aria-label={say("move.part", { n: shown.part, of: shown.parts })}>{Array.from({ length: shown.parts }, (_, i) => <u key={i} data-on={i + 1 < shown.part ? "done" : i + 1 === shown.part ? "now" : undefined} />)}</i>
        {shown.home && <Machine home={shown.home} say={say} onTap={onHome} />}
      </div>
      {!bare && (counting || rest) && (
        <div className={css.count} data-breath={(breath && counting) || undefined} aria-hidden="true">
          {breath && counting && !hold ? <><b key={shown.breath}>{say(`try.breath.${shown.breath}`)}</b><span>{say("move.round", { n: shown.rep, of: shown.reps })}</span></>
            : <><b><NumberFlow value={rest ? shown.rest : hold ? hold.left : shown.rep} /></b><span>{rest ? say("move.rest") : hold ? say("move.hold") : say("try.of", { n: shown.reps })}</span>{!rest && !hold && <em key={shown.breath}>{shown.waiting ? say("try.did.held") : say(`try.breath.${shown.breath}`)}</em>}</>}
          {rest && shown.set >= shown.sets && next && <em>{say("move.then", { name: cardName(next, language) })}</em>}
        </div>
      )}
    </>
  );
}

/** One good thing, out of what was really written down, and what comes next. */
function Afterwards({ held, plan, find, all, loose }: { held: Held; plan: readonly PlanItem[]; find: (id: string) => Card | undefined; all: boolean; loose: ReadonlySet<string> }) {
  const { say: more } = useMore(flows), { language } = useWords(), good = goodOf(held.entries, dayOf(held.now, held.zone), all, loose);
  const name = (id: string) => { const c = find(id); return c ? cardName(c, language) : id.replaceAll("_", " "); }, idOf = (i: PlanItem) => i.what.split(" ")[0];
  // The next workout, by the name of its day. A breath that is still open today stands below it, with a word on what it is.
  const next = nextOf(plan.filter((i) => i.kind !== "breath"), held.now, held.zone), today = nextOf(plan, held.now, held.zone), breath = today?.is === "breath" ? idOf(today.item) : null;
  const moves = next ? [...new Set(plan.filter((i) => i.kind === "move" && i.state === "to_do" && i.day === next.item.day).map(idOf))] : [];
  return (
    <div className={css.better}>
      {good && <p className={css.good}><i aria-hidden="true" />{more(`flows.good.${good.is}`, { ...("move" in good && { name: name(good.move) }), ...("n" in good && { n: good.n }) })}</p>}
      {next && <p className={css.next}><small>{more("flows.next")}</small><span>{[next.day === "tomorrow" && more("flows.next.tomorrow"), dayWords(next.item.day, language, { weekday: "long" })].filter(Boolean).join(", ")}</span><small>{moves.map(name).join(", ")}</small></p>}
      {/* loaded anew: this page is the one that is open, and wouldn't notice another address */}
      {breath && <p className={css.next}><a href={`/move/now?do=${breath}`}>{more("flows.next.breath", { name: name(breath) })}</a></p>}
    </div>
  );
}

function After({ shown, elsewhere, done, find, say, more, onAgain, again }: { shown: Shown; /** The danger sign was in another tab. */ elsewhere: boolean; done: Done[]; find: (id: string) => Card | undefined; say: Say; more?: React.ReactNode; /** Where nothing was written down yet. */ onAgain?: () => void; again: React.ReactNode }) {
  const { language } = useWords(), { say: extra } = useMore(flows), all = shown.part >= shown.parts && shown.step === "done" && !shown.early, rests = Boolean(shown.danger) || elsewhere, none = !done.length && !rests && onAgain;
  /** What was counted, and how many sets were only said to be done. */
  const much = (d: Done) => { const n = d.much.filter((m) => m !== null), said = d.much.length - n.length; return [n.length > 0 && (onAgain && n.every((m) => /^\d+$/.test(m)) ? (n.join() === "1" ? extra("flows.once") : extra("flows.much", { n: n.join(" + ") })) : n.join(", ")), said > 0 && (said === 1 ? say("move.go.done") : extra("flows.sets", { n: said }))].filter(Boolean).join(", "); };
  return (
    <section className={css.ask}>
      <h1>{say(rests ? "try.rest.title" : !done.length ? "move.after.none" : all ? "move.after.title" : "move.after.early")}</h1>
      {done.length > 0 && more}
      {!more && <p>{none ? extra("flows.none.text") : say(rests ? "try.rest.text" : done.length ? "move.after.text" : "move.after.none.text")}</p>}
      {rests && (shown.calls.length > 0 || onAgain || elsewhere) && <div className={css.do}><CallLinks calls={shown.calls.length ? shown.calls : help("emergency", language as Language, false).call} className={css.call} /></div>}
      {done.length > 0 && <ul className={css.done}>{done.map((d) => { const card = find(d.move); return <li key={d.move}><i aria-hidden="true" /><span>{card ? cardName(card, language) : d.move}</span><small>{much(d)}{d.felt ? `. ${say(`move.was.${d.felt}`)}` : ""}</small></li>; })}</ul>}
      <div className={css.do}>{none && <Button main onClick={onAgain}>{extra("flows.again")}</Button>}<ButtonLink main={!none} href="/home#today">{say("move.after.home")}</ButtonLink>{!rests && !more && !none && <ButtonLink href="/move">{say("move.all")}</ButtonLink>}{again}</div>
    </section>
  );
}

/** The coach can follow someone into English or Hindi, so those cards go along with the ones in the language on screen. */
async function bothLanguages(cards: readonly Card[], l: Language): Promise<Partial<Record<Language, Record<string, Card>>>> {
  const map = (all: readonly Card[]) => Object.fromEntries(all.map((c) => [c.id, c]));
  const rest = await Promise.all((["en", "hi"] as const).filter((x) => x !== l).map((x) => fetch(`/api/cards/${x}`).then(async (r) => (r.ok ? [[x, map(await r.json() as Card[])] as const] : [])).catch(() => [])));
  return { en: map(cards), ...Object.fromEntries(rest.flat()), [l]: map(cards) };
}
