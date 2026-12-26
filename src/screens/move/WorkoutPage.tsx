"use client";
import NumberFlow from "@number-flow/react";
import type { Card, Command, Language } from "@taal/cards";
import { allowed, timeOf, writeDose, type Sign } from "@taal/rules";
import type { Entry } from "@taal/store";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Live } from "@/coach/live";
import type { Felt, Part } from "@/coach/parts";
import type { Shown } from "@/coach/session";
import { markDanger } from "@/device/danger";
import { forLesson, personOf } from "@/device/person";
import { heldBy, openTaal, useCards, useMinute, usePlan, useTaal } from "@/device/taal";
import { useField } from "@/field";
import { Coach, signTries, type CoachTry } from "../coach";
import { didOf } from "../coach/did";
import { Machine } from "../lend/Machine";
import { Button, ButtonLink, LightSwitch, Mark, WhyThis } from "../parts";
import { FIRST_LOOK } from "../setup/PersonStep";
import { orEnglish } from "../shell/languages";
import { useAwake } from "../shell/useAwake";
import { usePieces } from "../shell/usePieces";
import { show, useClear, useStage } from "../shell/useStage";
import { Unopened } from "../shell/Unopened";
import { useWords, type Say, type WordKey } from "../shell/words";
import { cardName, dayMinutes, reasons, wordsOf } from "../week/words";
import css from "./move.module.css";
import { kilosFor, placeFor, swappedItem, workoutOf, type Workout } from "./workout";

const FELT: readonly Felt[] = ["easy", "right", "hard"];
const nothing = () => () => {};
interface Done { move: string; sets: number; much: string[]; felt: Felt | null }

/** Today's workout with the coach, or the one movement in the address. Every set is written down on this device as it is done. */
export function WorkoutPage() {
  const field = useField(), { say, language } = useWords(), taal = useTaal(), cards = useCards(), now = useMinute();
  const only = useSyncExternalStore(nothing, () => new URLSearchParams(location.search).get("do"), () => null);
  const held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]), ready = Boolean(taal.profile?.ready_at);
  usePlan(ready ? held : null, taal);
  const fresh = useMemo(() => (held && ready ? workoutOf(held, taal.plan, only) : null), [held, ready, taal.plan, only]);
  // Once it has begun, what is written down no longer changes what is still to come.
  const [begun, setBegun] = useState<Workout | null>(null), [live, setLive] = useState<Live | null>(null), [signs, setSigns] = useState(false), [kilos, setKilos] = useState<Record<string, number>>({}), [yes, setYes] = useState<string[]>([]), [picked, setPicked] = useState<string | null>(null), [done, setDone] = useState<Done[]>([]);
  const w = begun ?? fresh, find = useCallback((id?: string | null) => cards.find((c) => c.id === id), [cards]);
  const session = live?.session, shown = useSyncExternalStore<Shown | null>(session?.watch ?? nothing, () => session?.shown ?? null, () => null);
  const talking = shown !== null && shown.state !== "away", ended = shown !== null && !talking;

  const first = find(w?.parts[0]?.move) ?? (w ? find("squat") : undefined), here = talking ? shown.card : find(picked) ?? first;
  const { stage, body } = useStage({ person: taal.profile ? (taal.profile.look ?? FIRST_LOOK.woman) : null, first, place: placeFor(here) });
  const words = useRef<HTMLElement>(null), over = useRef<HTMLDivElement>(null), closing = useRef<Live | null>(null);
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
    closing.current?.session.close(); setBegun({ ...w, parts }); setDone([]); setSigns(false);
    const made: Live = await live({
      body: stage.current!, cards: both, gate: who.facts.gate, language: l, who: forLesson(held), may: (card) => allowed(card, who).ok,
      onSet(d) {
        const n = at(), card = find(d.move)!, minutes = (d.seconds ?? 0) / 60;
        saves[n].push(card.group === "breath" ? store.add({ kind: "breath", data: { which: d.move, minutes: Math.round(minutes * 10) / 10 }, source: "coach", sure: "said" }) : store.add({ kind: "set", data: d, source: "coach", sure: "said" }));
        const much = d.seconds !== undefined ? (d.seconds >= 60 ? say("plan.minutes", { n: Math.round(minutes) }) : say("move.seconds", { n: d.seconds })) : String(d.reps);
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
    closing.current = made; setLive(made); made.session.begin(listen);
    parts.slice(0, 2).forEach((p) => made.ahead(p));
  };
  // The next movement's lines are fetched while this one is being done.
  const part = shown?.part ?? 1;
  useEffect(() => { const next = begun?.parts[part]; if (live && next && part > 1) live.ahead(next); }, [live, begun, part]);
  // After a danger sign there is no more moving today.
  const danger = shown?.danger ?? null;
  useEffect(() => { if (danger) void markDanger(danger); }, [danger]);
  const finished = shown?.step === "done" && shown.state === "listening" && !danger && !signs;
  useEffect(() => { if (!finished) return; const t = setTimeout(() => session?.leave(), 2_500); return () => clearTimeout(t); }, [finished, session]);
  useEffect(() => { const s = stage.current, card = first; if (ended && s && card && !danger) show(s, card); }, [ended, stage, first, danger]);

  const tries = useMemo<CoachTry[]>(() => {
    if (!shown || shown.state === "danger" || shown.step === "done") return [];
    if (signs) return signTries(language, say("try.go.back"));
    if (shown.step === "felt") return FELT.map((f) => ({ id: `felt:${f}`, name: say(`move.felt.${f}`) }));
    const ids = shown.step === "rest" ? ["carry_on", "again", "skip"] : shown.waiting ? ["carry_on", "again", "lost", "skip"] : shown.step === "set" ? ["stop", "done", "slower", "lost", "skip"] : ["next", "stop", "from_the_side", "lost", "skip"];
    const name = (id: string): WordKey => (id === "carry_on" && shown.step === "rest" && !shown.waiting ? "move.go.ready" : id === "done" || id === "skip" || id === "next" ? `move.go.${id}` : `try.go.${id as "stop"}`);
    return [...ids.map((id) => ({ id, name: say(name(id)) })), { id: "sign", name: say("try.go.sign") }];
  }, [shown, signs, say, language]);
  const tap = (id: string) => {
    if (!session) return;
    if (id === "sign") { session.tap("stop"); return setSigns(true); }
    setSigns(false);
    if (id.startsWith("sign:")) return session.danger(id.slice(5) as Sign);
    if (id.startsWith("felt:")) return session.feel(id.slice(5) as Felt);
    if (id === "lost") return session.type(say("try.go.lost"));
    if (id !== "back") session.tap(id as Command);
  };

  const loading = !w && !(taal.ready && !ready) && !taal.failed, asks = w?.before ?? [], open = Boolean(w && !w.bar && asks.every((a) => yes.includes(a)));
  const what = (p: Part) => writeDose(p.move, p), alone = Boolean(only && first);
  const minutes = !w ? 0 : alone ? Math.max(1, Math.round(timeOf(first!, w.parts[0]) / 60)) : dayMinutes(w.parts.filter((p) => !p.warm).map((p) => ({ day: "", slot: "", kind: "move", what: what(p), why: [] })), cards);
  return (
    <div className={css.page} data-talking={talking || undefined}>
      <div className={css.turn} onPointerMove={(e) => { if (e.buttons || e.pointerType === "touch") stage.current?.turn(e.movementX * 0.011); }} title={say("try.turn")} aria-hidden="true" />
      <main id="words" ref={words} className={css.column} inert={talking}>
        <header className={css.header}><Mark href="/home" /><Link href="/move" prefetch={false}>{say("move.all")}</Link><LightSwitch /></header>
        {ended && shown ? <After shown={shown} done={done} find={find} say={say} /> : loading || (!w && taal.failed) ? <section className={css.ask}><Unopened failed={taal.failed} /></section> : !w ? (
          <section className={css.ask}><h1>{say("move.setup")}</h1><p>{say("move.setup.text")}</p><div className={css.do}><ButtonLink main href="/setup">{say("home.setup")}</ButtonLink><ButtonLink href="/try">{say("move.setup.try")}</ButtonLink></div></section>
        ) : w.bar ? (
          <section className={css.ask}>
            <h1>{say(w.bar === "nothing" ? "move.nothing" : "move.barred")}</h1>
            <p>{w.bar === "nothing" ? [...reasons(w.why, say), say("move.nothing.text")].join(" ") : reasons([w.bar], say)[0] ?? say("why.no")}</p>
            <div className={css.do}>{w.bar === "doctor_first" ? <ButtonLink main href="/you#health">{say("you.health")}</ButtonLink> : <ButtonLink main href="/move">{say("move.all")}</ButtonLink>}<ButtonLink href="/move/now?do=belly_breath">{say("move.breathe")}</ButtonLink></div>
          </section>
        ) : (
          <section className={css.ask}>
            <h1>{alone ? cardName(first!, language) : say("move.title", { n: w.parts.filter((p) => !p.warm).length })}</h1>
            <p className={css.sub}>{say("plan.minutes", { n: minutes })}{alone ? `. ${first!.goal}` : ""}</p>
            <ol className={css.parts}>{w.parts.map((p, n) => { const card = find(p.move); return card && <Line key={p.move} card={card} part={p} on={here?.id === p.move} cards={cards} kg={kilos[p.move] ?? p.kg} say={say} onShow={() => { setPicked(p.move); if (stage.current && body === "ready") show(stage.current, card); }} onKg={(kg) => setKilos({ ...kilos, [p.move]: kg })} n={n} />; })}</ol>
            {w.why.length > 0 && reasons(w.why, say).length > 0 && <WhyThis reasons={reasons(w.why, say).slice(0, 4)} />}
            {asks.length > 0 && <div className={css.before} role="group" aria-label={say("move.before")}><h2>{say("move.before")}</h2>{asks.map((a) => <button key={a} type="button" role="checkbox" aria-checked={yes.includes(a)} onClick={() => setYes(yes.includes(a) ? yes.filter((x) => x !== a) : [...yes, a])}><i aria-hidden="true" />{say(`move.before.${a}`)}</button>)}{!open && <small>{say("move.before.not")}</small>}</div>}
            {body === "missing" ? <p role="alert">{say("try.missing")}</p> : (
              <div className={css.do}>
                <Button main disabled={!open || body !== "ready"} onClick={() => run(begin(true))}>{say("move.start")}</Button>
                <Button disabled={!open || body !== "ready"} onClick={() => run(begin(false))}>{say("try.type")}</Button>
              </div>
            )}
            <small role={body === "loading" || stuck ? "status" : undefined}>{say(body === "loading" ? "try.loading" : stuck ? "state.stuck" : "move.small")}</small>
          </section>
        )}
      </main>
      {talking && shown && !danger && <Beside shown={signs ? { ...shown, home: null } : shown} say={say} language={language} next={begun?.parts[shown.part] ? find(begun.parts[shown.part].move) : undefined} onHome={() => session?.toggleHome()} />}
      {talking && shown?.mistake && <p className={css.wrong} role="status"><i aria-hidden="true" /><b>{say("try.wrong")}</b><span>{shown.card.mistakes.find((m) => m.id === shown.mistake)?.looks}</span></p>}
      <div ref={over}>
        <Coach
          state={shown?.state ?? "away"} heard={shown?.heard} reply={shown?.reply.replace(/'/g, "’")} did={shown ? didOf(shown, say) : ""} calls={shown?.calls} mic={shown?.mic ?? "off"} level={session?.level} tries={tries} allTries={signs || shown?.step === "felt"}
          from={() => [...words.current!.querySelectorAll<HTMLElement>("h1, li")]}
          body={() => (field?.tall ? { x: innerWidth * 0.36, y: innerHeight * 0.1, w: innerWidth * 0.3, h: innerHeight * 0.22 } : { x: innerWidth * 0.62, y: innerHeight * 0.25, w: innerWidth * 0.18, h: innerHeight * 0.5 })}
          onArrived={() => session?.arrived()} onLeft={() => session?.left()} onClose={() => { setSigns(false); if (danger) session?.leave(); else session?.end(); }} onMic={() => session?.toggleMic()} onSend={(t) => { setSigns(false); session?.type(t); }} onTry={tap}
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
function Beside({ shown, say, language, next, onHome }: { shown: Shown; say: Say; language: string; next?: Card; onHome: () => void }) {
  const { step, card, hold } = shown, breath = card.group === "breath", counting = step === "set" && !shown.mistake, rest = step === "rest";
  return (
    <>
      <div className={css.top}>
        <b>{cardName(card, language)}</b>
        <span>{[shown.sets > 1 && say("move.set", { n: shown.set, of: shown.sets }), shown.side !== "both" && step === "set" && say(`move.side.${shown.side}`)].filter(Boolean).join(", ")}</span>
        <i className={css.squares} role="img" aria-label={say("move.part", { n: shown.part, of: shown.parts })}>{Array.from({ length: shown.parts }, (_, i) => <u key={i} data-on={i + 1 < shown.part ? "done" : i + 1 === shown.part ? "now" : undefined} />)}</i>
        {shown.home && <Machine home={shown.home} say={say} onTap={onHome} />}
      </div>
      {(counting || rest) && (
        <div className={css.count} data-breath={(breath && counting) || undefined} aria-hidden="true">
          {breath && counting && !hold ? <><b key={shown.breath}>{say(`try.breath.${shown.breath}`)}</b><span>{say("move.round", { n: shown.rep, of: shown.reps })}</span></>
            : <><b><NumberFlow value={rest ? shown.rest : hold ? hold.left : shown.rep} /></b><span>{rest ? say("move.rest") : hold ? say("move.hold") : say("try.of", { n: shown.reps })}</span>{!rest && !hold && <em key={shown.breath}>{shown.waiting ? say("try.did.held") : say(`try.breath.${shown.breath}`)}</em>}</>}
          {rest && shown.set >= shown.sets && next && <em>{say("move.then", { name: cardName(next, language) })}</em>}
        </div>
      )}
    </>
  );
}

function After({ shown, done, find, say }: { shown: Shown; done: Done[]; find: (id: string) => Card | undefined; say: Say }) {
  const { language } = useWords(), all = shown.part >= shown.parts && shown.step === "done";
  return (
    <section className={css.ask}>
      <h1>{say(shown.danger ? "try.rest.title" : !done.length ? "move.after.none" : all ? "move.after.title" : "move.after.early")}</h1>
      <p>{say(shown.danger ? "try.rest.text" : done.length ? "move.after.text" : "move.after.none.text")}</p>
      {shown.danger && shown.calls.length > 0 && <div className={css.do}>{shown.calls.map((c) => <a key={c.number} className={css.call} href={`tel:${c.number}`}><b>{c.number}</b> {c.name}</a>)}</div>}
      {done.length > 0 && <ul className={css.done}>{done.map((d) => { const card = find(d.move); return <li key={d.move}><i aria-hidden="true" /><span>{card ? cardName(card, language) : d.move}</span><small>{d.much.join(", ")}{d.felt ? `. ${say(`move.was.${d.felt}`)}` : ""}</small></li>; })}</ul>}
      <div className={css.do}><ButtonLink main href="/home#today">{say("move.after.home")}</ButtonLink>{!shown.danger && <ButtonLink href="/move">{say("move.all")}</ButtonLink>}</div>
    </section>
  );
}

/** The coach can follow someone into English or Hindi, so those cards go along with the ones in the language on screen. */
async function bothLanguages(cards: readonly Card[], l: Language): Promise<Partial<Record<Language, Record<string, Card>>>> {
  const map = (all: readonly Card[]) => Object.fromEntries(all.map((c) => [c.id, c]));
  const rest = await Promise.all((["en", "hi"] as const).filter((x) => x !== l).map((x) => fetch(`/api/cards/${x}`).then(async (r) => (r.ok ? [[x, map(await r.json() as Card[])] as const] : [])).catch(() => [])));
  return { en: map(cards), ...Object.fromEntries(rest.flat()), [l]: map(cards) };
}
