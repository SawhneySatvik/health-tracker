"use client";
import NumberFlow from "@number-flow/react";
import type { Card, Command, Language } from "@taal/cards";
import { fixed, type Gate, type Sign } from "@taal/rules";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Session, Shown } from "@/coach/session";
import { useField } from "@/field";
import type { LiveStage } from "@/stage";
import { Coach, type CoachTry } from "../coach";
import { Button, ButtonLink, LightSwitch, Mark } from "../parts";
import { useLight } from "../shell/light";
import { useWords, type Say } from "../shell/words";
import css from "./try.module.css";

type Who = "woman" | "man";
const REPS = 5, QUESTIONS = ["heart", "pregnant", "injury", "doctor"] as const;
const SIGNS: readonly Sign[] = ["emergency", "dizzy", "sharp_pain", "low_sugar", "despair", "starving"];
const nothing = () => () => {};

/** One minute with the coach: one health question, then a squat by voice. Nothing is saved. */
export function TryPage({ cards }: { cards: Partial<Record<Language, Record<string, Card>>> }) {
  const field = useField(), light = useLight(), { say, language } = useWords();
  const [who, setWho] = useState<Who>("woman"), [body, setBody] = useState<"loading" | "ready" | "missing">("loading"), [session, setSession] = useState<Session | null>(null), [signs, setSigns] = useState(false), [gate, setGate] = useState<Gate>("go");
  const stage = useRef<LiveStage | null>(null), words = useRef<HTMLElement>(null), over = useRef<HTMLDivElement>(null), current = useRef<Session | null>(null), lines = useRef<Partial<Record<Language, Record<string, string>>>>({});
  const shown = useSyncExternalStore<Shown | null>(session?.watch ?? nothing, () => session?.shown ?? null, () => null);
  const talking = shown !== null && shown.state !== "away", ended = shown !== null && !talking;
  const first = useRef({ who, light });

  // the body, on the lake, moving before anything is asked
  useEffect(() => {
    if (!field) return;
    let on = true;
    void (async () => {
      const { FIRST, LiveStage } = await import("@/stage");
      if (!on) return;
      const made = LiveStage.make(field.tall || field.kind !== "full" ? "light" : "full");
      stage.current = made;
      await made.open({ person: FIRST[first.current.who], place: "lake", light: first.current.light });
      if (!on) return;
      made.play(cards.en!.squat, { reps: 999 }); made.player!.start(); made.rise();
      field.live(made.live);
      await field.go("live");
      if (on) setBody("ready");
    })().catch(() => { if (on) setBody("missing"); });
    for (const l of ["en", "hi"] as const) void fetch(`/lines/${l}/index.json`).then((r) => r.json()).then((all) => { lines.current[l] = all; }).catch(() => {});
    return () => {
      on = false; current.current?.close(); current.current = null;
      const old = stage.current; stage.current = null;
      // the next page takes the picture over first, then the body goes
      setTimeout(() => { field.live(null); old?.close(); }, 1_600);
    };
  }, [field, cards]);
  useEffect(() => { stage.current?.lighting("lake", light); first.current.light = light; }, [light]);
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
    const [{ Session }, { Mouth }, { Ears }, { askCoach }] = await Promise.all([import("@/coach/session"), import("@/voice/mouth"), import("@/voice/ears"), import("@/coach/ask")]);
    if (!stage.current) return;
    current.current?.close();
    const l = cards[language as Language] ? (language as Language) : "en"; let mouth: InstanceType<typeof Mouth> | null = null;
    const made = new Session({
      body: stage.current, cards, ask: askCoach, reps: REPS, gate, language: l,
      voice: (done) => (mouth = new Mouth(done)), ears: (on) => new Ears(on), recorded: (w, l) => { const f = lines.current[l]?.[w]; return f ? `/lines/${l}/${f}` : null; },
    }, "squat");
    current.current = made; setSession(made); setGate(gate); setSigns(false);
    made.begin(listen);
    for (const f of Object.values(lines.current[l] ?? {})) void mouth!.ready(`/lines/${l}/${f}`);
  }, [cards, language]);

  const tries = useMemo<CoachTry[]>(() => {
    if (!shown || shown.state === "danger") return [];
    if (signs) return [...SIGNS.map((s) => ({ id: `sign:${s}`, name: fixed(`l_${s}` as "l_dizzy", language as Language) })), { id: "back", name: say("try.go.back") }];
    const still = shown.waiting || shown.step === "done", ids = still ? (["carry_on", "again", "lost"] as const) : (["stop", "slower", "from_the_side", "lost"] as const);
    return [...ids.filter((id) => !(shown.step === "done" && id === "carry_on")).map((id) => ({ id, name: say(`try.go.${id}`) })), { id: "sign", name: say("try.go.sign") }];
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
  useEffect(() => { const s = stage.current; if (ended && s && !current.current?.shown.danger) { s.play(cards.en!.squat, { reps: 999 }); s.player!.start(); } }, [ended, cards]);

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
        {ended ? <After shown={shown} gentle={gate !== "go"} say={say} onAgain={() => void begin(gate, shown.mic === "on")} /> : (
          <section className={css.ask}>
            <h1>{say("try.title")}</h1>
            <p>{say("try.text")}</p>
            <ul>{QUESTIONS.map((q) => <li key={q}><i aria-hidden="true" />{say(`try.q.${q}`)}</li>)}</ul>
            {body === "missing" ? <p role="alert">{say("try.missing")}</p> : (
              <div className={css.do}>
                <Button main disabled={body !== "ready"} onClick={() => void begin("go", true)}>{say("try.no")}</Button>
                <Button disabled={body !== "ready"} onClick={() => void begin("gentle", true)}>{say("try.yes")}</Button>
              </div>
            )}
            <p className={css.who} role="group" aria-label={say("try.who")}>{say("try.who")}
              {(["woman", "man"] as const).map((w) => <button key={w} type="button" aria-pressed={who === w} onClick={() => pick(w)}>{say(`try.${w}`)}</button>)}
              <button type="button" disabled={body !== "ready"} onClick={() => void begin("go", false)}>{say("try.type")}</button>
            </p>
            <small role={body === "loading" ? "status" : undefined}>{body === "loading" ? say("try.loading") : say("try.small")}</small>
          </section>
        )}
      </main>
      {inSet && (
        <div className={css.count} aria-hidden="true">
          <b><NumberFlow value={shown.rep} /></b><span>{say("try.of", { n: shown.reps })}</span><em key={shown.breath}>{shown.step === "done" ? "" : shown.waiting ? say("try.did.held") : say(`try.breath.${shown.breath}`)}</em>
        </div>
      )}
      {talking && shown.mistake && <p className={css.wrong} role="status"><i aria-hidden="true" /><b>{say("try.wrong")}</b><span>{shown.card.mistakes.find((m) => m.id === shown.mistake)?.looks}</span></p>}
      <div ref={over}>
        <Coach
          state={shown?.state ?? "away"} heard={shown?.heard} reply={shown?.reply.replace(/'/g, "’")} did={shown ? didOf(shown, say) : ""} calls={shown?.calls} mic={shown?.mic ?? "off"} level={session?.level} tries={tries} allTries={signs}
          from={() => [...words.current!.querySelectorAll<HTMLElement>("h1, li")]}
          body={() => (field?.tall ? { x: innerWidth * 0.36, y: innerHeight * 0.1, w: innerWidth * 0.3, h: innerHeight * 0.22 } : { x: innerWidth * 0.62, y: innerHeight * 0.25, w: innerWidth * 0.18, h: innerHeight * 0.5 })}
          onArrived={() => session?.arrived()} onLeft={() => session?.left()} onClose={() => { setSigns(false); session?.leave(); }} onMic={() => session?.toggleMic()} onSend={(t) => { setSigns(false); session?.type(t); }} onTry={tap}
        />
      </div>
    </div>
  );
}

/** What just changed on the body, in a few words. */
function didOf(s: Shown, say: Say): string {
  if (s.note && !s.did) return say(s.note === "noisy" ? "try.noisy" : "try.resting");
  if (!s.did) return "";
  if ("command" in s.did) {
    const c = s.did.command;
    return c === "slower" || c === "faster" ? say(`try.did.${c}`) : c === "from_the_side" ? say("try.did.side") : c === "from_the_front" ? say("try.did.front") : c === "stop" || c === "wait" ? say("try.did.held") : "";
  }
  const o = s.did.order;
  switch (o.do) {
    case "show": return say(`try.did.${o.view ?? s.card.views.default}`);
    case "show_mistake": return say("try.did.mistake");
    case "pace": return say(`try.did.${o.to}`);
    case "nudge": return say(`try.did.${o.what}`);
    case "change": return say("try.did.change", { name: s.card.names[document.documentElement.lang as "hi"] ?? s.card.names.en });
    case "hold": case "ask": return say("try.did.held");
    default: return "";
  }
}

function After({ shown, gentle, say, onAgain }: { shown: Shown; gentle: boolean; say: Say; onAgain: () => void }) {
  const how = shown.step === "done" && !gentle ? "done" : "early";
  return (
    <section className={css.ask}>
      <h1>{say(shown.danger ? "try.rest.title" : `try.${how}.title`)}</h1>
      <p>{shown.danger ? say("try.rest.text") : gentle ? say("try.done.watched") : say(`try.${how}.text`, { n: shown.rep })}</p>
      {shown.danger && shown.calls.length > 0 && <div className={css.do}>{shown.calls.map((c) => <a key={c.number} href={`tel:${c.number}`}><b>{c.number}</b> {c.name}</a>)}</div>}
      <div className={css.do}><ButtonLink main={!shown.danger} href="/home">{say("try.done.home")}</ButtonLink>{!shown.danger && <Button onClick={onAgain}>{say("try.done.again")}</Button>}</div>
    </section>
  );
}
