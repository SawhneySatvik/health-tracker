"use client";
import type { Language } from "@taal/cards";
import { fixed, help } from "@taal/rules";
import type { Profile } from "@taal/store";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { markDanger } from "@/device/danger";
import type { Held } from "@/device/person";
import { heldBy, openTaal, useCards, useMinute, usePlan, useTaal, type Taal } from "@/device/taal";
import { onPicture, useField } from "@/field";
import { SWITCHES } from "@/switches";
import flows from "../../../content/words/new/flows.json";
import { CallLinks } from "../amma/Calls";
import { Button, ButtonLink, Header } from "../parts";
import { FIRST_LOOK } from "../setup/PersonStep";
import { dayWords } from "../progress/dates";
import { useMore } from "../shell/more";
import { quiet } from "../shell/quiet";
import { show, useClear, useStage } from "../shell/useStage";
import { useWords, type Say } from "../shell/words";
import { bodyName, reasons, wordsOf } from "../week/words";
import { changed } from "./changed";
import { spotName } from "./name";
import css from "./pain.module.css";
import { dangerOf, GROUPS, lightOf, PLACES, placeAt, toLog, withoutDanger, type HowBad, type PlaceId, type Side } from "./pain";

type Spot = { part: PlaceId; side?: Side };
/** What was tapped, once it is written down. `before` is the person as they were, for a wrong tap. */
interface Kept extends Spot { how?: HowBad; before: Profile | null; id: string | null }
const STAY = "stay", SIDES = ["left", "right", "both"] as const, WORST = ["little", "lot", "stuck"] as const;
/** A finger that moves further than this, in px, turned the body and didn't point at it. */
const STILL = 8, FINGER = 18;

/** Where it hurts, by a tap on the person's own body or from a list. The day's plan changes by the rules, and the page says how. */
export function PainPage() {
  const field = useField(), { say, language } = useWords(), taal = useTaal(), cards = useCards(), now = useMinute(), words = useRef<HTMLElement>(null), title = useRef<HTMLHeadingElement>(null);
  const held = useMemo(() => heldBy(taal, cards, now), [taal, cards, now]), ready = Boolean(taal.profile?.ready_at);
  usePlan(ready ? held : null, taal);
  const [spot, setSpot] = useState<Spot | null>(null), [kept, setKept] = useState<Kept | null>(null), [from, setFrom] = useState<"front" | "back">("front"), [failed, setFailed] = useState(false);
  const stands = useMemo(() => { const c = cards.find((c) => c.id === "mountain"); return c && quiet(c, STAY); }, [cards]), sits = useMemo(() => { const c = cards.find((c) => c.id === "easy_seat"); return c && quiet(c); }, [cards]);
  const { stage, body } = useStage({ person: taal.profile ? taal.profile.look ?? FIRST_LOOK.woman : null, first: stands, place: "lake" });
  useClear(stage, words);
  // with no body there is still the lake, and the list
  useEffect(() => { if (field && (body === "missing" || (taal.failed && body !== "ready"))) void field.go("reeds"); }, [field, body, taal.failed]);

  const danger = kept ? dangerOf(kept.part, kept.how) : null, lit = spot && !danger ? lightOf(spot.part, spot.side) : undefined;
  // The glow shows the place, and goes out for danger. Pain in the chest: the body sits down, as the words say.
  const seen = useRef<typeof from | null>(null);
  useEffect(() => {
    const s = stage.current;
    if (body !== "ready" || !s) return;
    if (danger === "emergency") { seen.current = null; if (sits) show(s, sits); return; }
    if (s.now().move !== "mountain" && stands) show(s, stands);
    // naming a view turns the body back from wherever a finger left it, so it is named only when it changes
    s.obey({ do: "show", moment: STAY, ...(seen.current !== from && { view: from }), ...(lit && { light: lit }) }); seen.current = from;
  }, [stage, body, lit, danger, sits, stands, from]);
  const step = kept ? "kept" : spot ? "how" : "where", was = useRef(step);
  useEffect(() => { if (was.current !== step) { was.current = step; title.current?.focus({ preventScroll: true }); scrollTo({ top: 0 }); } }, [step]);

  const writing = useRef<Promise<string | null | undefined>>(Promise.resolve(null));
  const choose = (next: Spot, tapped = false) => {
    setFailed(false); setKept(null);
    if (!tapped) setFrom(PLACES[next.part].from);
    setSpot(next);
    if (dangerOf(next.part)) void keep(next);
  };
  const keep = async (at: Spot, how?: HowBad) => {
    const sign = dangerOf(at.part, how), before = taal.profile;
    // The words for danger never wait for the device to write something down.
    if (sign) setKept({ ...at, how, id: null, before });
    const write = async () => { if (sign) await markDanger(sign); const log = how && toLog(at.part, at.side, how); return log ? (await (await openTaal()).add(log)).id : null; };
    writing.current = write().catch(() => { if (!sign) setFailed(true); return undefined; });
    const id = await writing.current;
    if (id !== undefined) setKept((k) => (sign ? k && { ...k, id } : { ...at, how, id, before }));
  };
  const undo = async () => {
    if (!kept) return;
    // a quick finger may be ahead of the device
    const id = await writing.current, store = await openTaal();
    if (id) await store.remove(id);
    if (danger && kept.before) await store.saveProfile(withoutDanger(store.profile(), kept.before));
    again();
  };
  const again = () => { setKept(null); setSpot(null); };

  const down = useRef({ x: 0, y: 0, far: 0 });
  const point = (x: number, y: number) => {
    const at = field && onPicture(x, y, { width: innerWidth, height: innerHeight, tall: field.tall }), hit = at && !kept && stage.current?.touch(at[0], at[1], FINGER / Math.max(innerWidth * (field.tall ? 1 : 0.6), innerHeight * (field.tall ? 0.5 : 1)));
    if (hit) choose(placeAt(hit), true);
  };
  return (
    <div className={css.page}>
      <div className={css.body} aria-hidden="true" data-taps={(body === "ready" && !kept) || undefined}
        onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY, far: 0 }; stage.current?.grab(); }} onPointerUp={() => stage.current?.letGo()} onPointerCancel={() => stage.current?.letGo(true)}
        onPointerMove={(e) => { if (!e.buttons && e.pointerType !== "touch") return; down.current.far = Math.max(down.current.far, Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y)); if (down.current.far > STILL) stage.current?.turn(e.movementX * 0.011); }}
        onClick={(e) => { if (down.current.far <= STILL) point(e.clientX, e.clientY); }} />
      <main id="words" ref={words} className={css.column}>
        <Header className={css.header} to="/home" back="/home" />
        <section className={css.ask} key={step}>
          {kept ? <After title={title} kept={kept} danger={danger} held={ready ? held : null} taal={taal} say={say} language={language as Language} onAgain={again} onUndo={() => void undo()} />
            : spot ? (
              <>
                <h1 ref={title} tabIndex={-1}>{spotName(spot, say)}</h1>
                {PLACES[spot.part].sided && <div className={css.sides} role="group" aria-label={say("pain.side")}>{SIDES.map((s) => <button key={s} type="button" aria-pressed={spot.side === s} onClick={() => setSpot({ part: spot.part, side: s })}><i aria-hidden="true" />{say(`pain.side.${s}`)}</button>)}</div>}
                <h2>{say("pain.how")}</h2>
                <div className={css.do}>{WORST.map((h) => <Button key={h} onClick={() => void keep(spot, h)}>{say(`pain.how.${h}`)}</Button>)}</div>
                <div className={css.do}><Button onClick={() => void keep(spot, "sharp")}>{fixed("l_sharp_pain", language as Language)}</Button></div>
                {failed && <p role="alert">{say("state.stuck")}</p>}
                <button type="button" className={css.quiet} onClick={again}>{say("pain.elsewhere")}</button>
              </>
            ) : (
              <>
                <h1 ref={title} tabIndex={-1}>{say("pain.title")}</h1>
                <p>{say(body === "missing" ? "pain.text.list" : "pain.text")}</p>
                {body !== "missing" && !(taal.failed && body !== "ready") && <button type="button" className={css.quiet} disabled={body !== "ready"} onClick={() => setFrom(from === "front" ? "back" : "front")}>{body === "ready" ? say(from === "front" ? "pain.from.back" : "pain.from.front") : <span role="status">{say("try.loading")}</span>}</button>}
                {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((g) => (
                  <div key={g} className={css.group} role="group" aria-labelledby={`group-${g}`}>
                    <h2 id={`group-${g}`}>{say(`pain.group.${g}`)}</h2>
                    <div>{GROUPS[g].map((id) => <button key={id} type="button" onClick={() => choose({ part: id })}>{bodyName(id, say)}</button>)}</div>
                  </div>
                ))}
              </>
            )}
        </section>
      </main>
    </div>
  );
}

/** What was written down, and what it changes. For danger, the fixed words come first and nothing else is asked. */
function After({ title, kept, danger, held, taal, say, language, onAgain, onUndo }: { title: React.RefObject<HTMLHeadingElement | null>; kept: Kept; danger: ReturnType<typeof dangerOf>; held: Held | null; taal: Taal; say: Say; language: Language; onAgain: () => void; onUndo: () => void }) {
  if (danger) {
    const h = help(danger, language, false), calls = h.call.length ? h.call : help("emergency", language, false).call;
    return (
      <>
        <h1 ref={title} tabIndex={-1} className={css.fixed}><span role="alert">{h.words}</span></h1>
        {danger === "sharp_pain" && <p>{say("pain.sudden")}</p>}
        <div className={css.do}><CallLinks calls={calls} className={css.call} /></div>
        <p>{say(danger === "emergency" ? "why.doctor_first" : "pain.over")}</p>
        <div className={css.do}><ButtonLink href="/home#today">{say("pain.today")}</ButtonLink><Button onClick={onUndo}>{say("pain.wrong")}</Button></div>
      </>
    );
  }
  return (
    <>
      <h1 ref={title} tabIndex={-1}>{say("pain.kept")}</h1>
      <p className={css.what}>{[spotName(kept, say), kept.how && kept.how !== "sharp" && say(`pain.how.${kept.how}`).toLowerCase()].filter(Boolean).join(", ")}</p>
      {held && <Changed held={held} taal={taal} kept={kept} say={say} />}
      {kept.how === "lot" && <p>{say("pain.stays")}</p>}
      <div className={css.do}><ButtonLink main href="/home#today">{say("pain.today")}</ButtonLink><Button onClick={onAgain}>{say("pain.elsewhere")}</Button><Button onClick={onUndo}>{say("pain.undo")}</Button></div>
    </>
  );
}

/** Today's plan with this pain and without it, side by side. The rules made the change; this only reads it out. */
function Changed({ held, taal, kept, say }: { held: Held; taal: Taal; kept: Kept; say: Say }): ReactNode {
  const { language } = useWords(), { say: more } = useMore(flows);
  const { c, why, day } = useMemo(() => changed(held, taal.plan, kept.id, SWITCHES.flows), [held, taal.plan, kept.id]);
  const name = (i: Parameters<typeof wordsOf>[0]) => wordsOf(i, held.cards, say).name;
  if (!c) return <p>{say("pain.same")}{SWITCHES.flows && ` ${more("flows.pain.again")}`}</p>;
  return (
    <>
      <p>{day ? `${say("pain.same")} ${more("flows.pain.later", { day: dayWords(day, language, { weekday: "long" }) })}` : say("pain.kept.days")}</p>
      <ul className={css.changes}>
        {c.instead.map(([a, b]) => <li key={a.id}><i aria-hidden="true" />{say("pain.instead", { from: name(a), to: name(b) })}</li>)}
        {c.out.length > 0 && <li><i aria-hidden="true" />{say("pain.out", { what: c.out.map(name).join(", ") })}</li>}
        {c.less.length > 0 && <li><i aria-hidden="true" />{say("pain.less", { what: c.less.map(name).join(", ") })}</li>}
      </ul>
      {reasons(why, say).length > 0 && <p>{reasons(why, say).join(" ")}</p>}
    </>
  );
}
