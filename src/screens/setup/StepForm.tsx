"use client";
import { cautions, placeMeals } from "@taal/rules";
import type { Medicine, Profile } from "@taal/store";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode, type Ref } from "react";
import table from "../../../content/words/new/setup.json";
import { useMore } from "../shell/more";
import { useWords, type WordKey } from "../shell/words";
import { bodyName } from "../week/words";
import { Icon } from "../parts";
import { PaperPhoto } from "../paper/PaperPhoto";
import { Allergies, isKnown, Weight } from "./Extra";
import { Medicines, type Draft } from "./Medicines";
import { FIRST_LOOK, PersonStep } from "./PersonStep";
import { SWITCHES } from "@/switches";
import css from "./setup.module.css";
import { answerActive, answerAllergies, answerMedicines, hasConcern, partsOf, screenOf, tickHealth, tickPart, toggle, tooYoung, WHERE, WHICH, yesOf, type Step } from "./steps";
import type { Hear } from "./useDanger";
import { Year } from "./Year";

const GOALS = ["move", "stronger", "lose", "calm", "manage"] as const, PLACES = ["home", "gym", "outside"] as const, FOODS = ["veg", "egg", "all", "jain", "vegan"] as const;
const KIT = [["dumbbells", ["dumbbell", "dumbbells"]], ["step", ["step"]], ["bench", ["bench"]]] as const, MINUTES = [10, 15, 20, 30, 45, 60];

/** Where most people hurt. The other places are asked for on the next page. */
const OFTEN = ["knee", "lower_back", "shoulder", "neck"];

type Setup = Profile["setup"];
/** What only setup does, where one question comes after the other. */
export interface Flow { /** This one tap has answered all of the page. */ onWhole: () => void; onTyping: (is: boolean) => void }
interface Props { step: Exclude<Step, "week">; profile: Profile; /** One change after another. Each is worked out from what is on the device by then, so two quick taps never undo each other. */ save: (change: (now: Profile) => Partial<Profile>) => void; /** Asked about everything that is typed, before it is kept. */ hear: Hear; /** The year that stands in its box can't be one. */ onWrong?: (is: boolean) => void; draft?: Ref<Draft>; /** Lights a part of the body on the stage. */ light?: (part: string) => void; flow?: Flow }
/** What is asked at one step. Setup shows them one by one, and the page about you opens any of them again. */
export function StepForm({ step, profile, save, hear, onWrong, draft, light, flow }: Props) {
  const { say } = useWords(), { say: ask } = useMore(table), [tapped, setTapped] = useState(false), [typed, setTyped] = useState(false), [where, setWhere] = useState(false), parts = partsOf(profile), young = tooYoung(profile.birth_year), set = (change: Partial<Setup> | ((now: Setup) => Partial<Setup>)) => save((now) => ({ setup: { ...now.setup, ...(typeof change === "function" ? change(now.setup) : change) } }));
  const pick = <T extends string>(all: readonly T[], chosen: T | undefined, word: (t: T) => string, on: (t: T) => void, /** One tap is all this page asks for, and it goes on by itself. An arrow says so, where the other pages have a square to tick and wait for "Next". */ goes = false) => <div className={css.picks} role="group">{all.map((t) => <button key={t} type="button" aria-pressed={chosen === t} data-goes={(flow && goes) || undefined} onClick={(e) => { on(t); setTapped(true); if (goes && byHand(e)) flow?.onWhole(); }}><i aria-hidden="true" />{flow && goes && <Icon name="back" size={16} />}{word(t)}</button>)}</div>;
  const chips = <T extends string | number>(all: readonly T[], on: (t: T) => boolean, word: (t: T) => string, tap: (t: T) => void, label?: string) => <div className={css.chips} role="group" aria-label={label}>{all.map((t) => <button key={t} type="button" aria-pressed={on(t)} onClick={() => tap(t)}>{word(t)}</button>)}</div>;

  const typedOnes = profile.concerns.filter((c) => c.kind === "allergy" && !isKnown(c.what)).map((c) => c.what).join(", ");
  const keepTyped = (t: string) => save((now) => answerAllergies(now, [...now.concerns.filter((c) => c.kind === "allergy" && isKnown(c.what)).map((c) => c.what), t].join(", ")));
  // A part that is named is a yes to the fifth health question. Where it is named beside the goal, taking the last one off takes that yes back.
  const name = (w: string) => { if (!parts.includes(w)) light?.(w); save((now) => (step === "goal" && partsOf(now).join() === w ? tickHealth(now, 4) : tickPart(now, w))); };
  const sore = <div className={css.chips} role="group" aria-labelledby="sore">{[...OFTEN, ...parts.filter((w) => !OFTEN.includes(w))].map((w) => <button key={w} type="button" aria-pressed={parts.includes(w)} onClick={() => name(w)}>{bodyName(w, say)}</button>)}</div>;
  // What a photo of a paper brings is typed over in the same way.
  const heard = (change: (now: Profile) => Partial<Profile>) => save((now) => { const next = change(now), fresh = next.medicines?.filter((m) => !now.medicines.includes(m)) ?? []; return fresh.some((m) => hear(`${m.name} ${m.strength ?? ""}`, now.medicines)) ? {} : next; });

  return (
    <>
      {step === "goal" && pick(GOALS, profile.setup.goal, (g) => say(`setup.goal.${g}`), (goal) => set({ goal }), true)}
      {step === "goal" && flow && (where || parts.length > 0 ? <Next follow={where}><div className={css.part}><small id="sore">{ask("ask.sore")}</small>{sore}</div></Next> : <button type="button" className={css.quiet} data-line="" aria-expanded={false} onClick={() => setWhere(true)}>{ask("ask.part")}</button>)}

      {step === "time" && <>
        <h2>{say("setup.time.days")}</h2>
        <div className={css.days} role="group" aria-label={say("setup.time.days")}>{[1, 2, 3, 4, 5, 6, 7].map((d) => <button key={d} type="button" aria-label={String(d)} aria-pressed={profile.setup.days === d} data-on={d <= (profile.setup.days ?? 0) || undefined} onClick={() => set({ days: d })}>{d}</button>)}</div>
        <h2>{say("setup.time.minutes")}</h2>
        {chips(MINUTES, (m) => profile.setup.minutes === m, String, (minutes) => set({ minutes }), say("setup.time.minutes"))}
        <small>{say("setup.time.small")}</small>
      </>}

      {step === "place" && <>
        {pick(PLACES, profile.setup.place, (p) => say(`setup.place.${p}`), (place) => set({ place }))}
        {profile.setup.place && profile.setup.place !== "gym" && <Next plain={!flow} follow={tapped}>
          <h2>{say("setup.place.kit")}</h2>
          {chips(KIT.map(([id]) => id), (id) => KIT.find(([k]) => k === id)![1].every((k) => profile.setup.kit?.includes(k as "step")), (id) => say(`setup.kit.${id}`), (id) => {
            const mine = KIT.find(([k]) => k === id)![1] as readonly ("dumbbell" | "dumbbells" | "step" | "bench")[];
            set(({ kit = [] }) => ({ kit: mine.every((k) => kit.includes(k)) ? kit.filter((k) => !mine.includes(k as "step")) : [...new Set([...kit, ...mine])] }));
          }, say("setup.place.kit"))}
          <small>{say("setup.place.small")} {say("setup.kit.none")}</small>
        </Next>}
      </>}

      {step === "food" && <>
        {pick(FOODS, profile.setup.food_type, (f) => say(`setup.food.${f}`), (food_type) => set({ food_type }))}
        {flow && SWITCHES.replan ? (profile.setup.food_type || typedOnes) && <Next follow={tapped}>
          <h2>{say("setup.food.allergy")}</h2>
          <Allergies profile={profile} save={save} label={say("setup.food.allergy")}>{!typed && !typedOnes && <button type="button" aria-expanded={false} onClick={() => setTyped(true)}>{ask("ask.else")}</button>}</Allergies>
          {(typed || typedOnes) && <Field label={ask("ask.food")} value={typedOnes} here={typed} hear={hear} onSave={keepTyped} />}
        </Next> : <>
        {SWITCHES.replan && <><h2>{say("setup.food.allergy")}</h2><Allergies profile={profile} save={save} label={say("setup.food.allergy")} /></>}
        <Field label={say("setup.food.allergy")} hint={say("setup.food.allergy.hint")} value={typedOnes} hear={hear} onSave={keepTyped} />
        </>}
      </>}

      {step === "health" && <>
        <p>{say("setup.health.text")}</p>
        <ul className={css.ticks}>{([1, 2, 3, 4, 5, 6] as const).map((q, k) => <li key={q}><button type="button" role="checkbox" aria-checked={yesOf(profile).includes(k)} data-line="" onClick={() => save((now) => tickHealth(now, k))}><i aria-hidden="true" />{say(`setup.health.${q}`)}</button>
          {flow && q === 5 && <div className={css.sore} data-line=""><small id="sore">{ask("ask.sore")}</small>{sore}</div>}
        </li>)}</ul>
        {flow && <i className={css.last} data-last="" aria-hidden="true" />}
      </>}

      {step === "more" && <>
        {screenOf(profile)[1] && <><h2>{say("setup.more.which")}</h2>{chips(WHICH, (w) => hasConcern(profile, w), (w) => say(`setup.more.${w}`), (w) => save((now) => toggle(now, "condition", w)))}</>}
        {screenOf(profile)[4] && <><h2>{flow && parts.length > 0 ? ask("ask.where", { what: parts.map((w) => bodyName(w, say)).join(", ") }) : say("setup.more.where")}</h2>{chips(WHERE, (w) => hasConcern(profile, w), (w) => say(`body.${w}` as WordKey), (w) => { save((now) => toggle(now, "injury", w)); if (!hasConcern(profile, w)) light?.(w); })}
          <Tick on={hasConcern(profile, "recent_operation")} onTap={() => save((now) => toggle(now, "injury", "recent_operation"))}>{say("setup.more.operation")}</Tick></>}
        <Tick on={profile.setup.doctor_agreed === true} onTap={() => set((now) => ({ doctor_agreed: !now.doctor_agreed }))}>{say("setup.more.agreed")}</Tick>
      </>}

      {step === "active" && <>
        <p>{say("setup.active.text")}</p>
        {pick(["yes", "no"] as const, screenOf(profile)[7] === null ? undefined : screenOf(profile)[7] ? "yes" : "no", (a) => say(`setup.active.${a}`), (a) => save((now) => answerActive(now, a === "yes")), true)}
      </>}

      {step === "medicines" && <>
        <p>{say("setup.medicines.text")}</p>
        <Medicines draft={draft} hear={hear} onTyping={flow?.onTyping} list={profile.medicines} onChange={(m: Medicine[]) => save((now) => answerMedicines(now, m))} />
        <PaperPhoto profile={profile} save={heard} />
        <Cautions medicines={profile.medicines} />
      </>}

      {step === "about" && <>
        <Field label={say("setup.about.name")} value={profile.name ?? ""} auto="given-name" enter={flow && "next"} hear={hear} onSave={(t) => save(() => ({ name: t.trim().slice(0, 80) || null }))} />
        <Year profile={profile} save={save} enter={flow && "done"} onWrong={onWrong} />
        {!young && <Weight profile={profile} save={save} />}
      </>}

      {step === "person" && <PersonStep short={Boolean(flow)} look={profile.look ?? FIRST_LOOK.woman} onChange={(l) => save(() => ({ look: l }))} />}
    </>
  );
}

/** A finger or a mouse. From a keyboard nothing moves on by itself: there the answer and going on are two things. */
const byHand = (e: MouseEvent) => e.detail > 0;
/** The second half of a question, which comes with the first answer. On a small phone it would open below the edge, so it comes into view. */
function Next({ follow, plain, children }: { follow: boolean; /** Where it stands in a longer page, nothing moves. */ plain?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), now = useRef(follow);
  useEffect(() => { if (now.current) box.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }); }, []);
  return plain ? children : <div ref={box} className={css.next}>{children}</div>;
}
function Tick({ on, onTap, children }: { on: boolean; onTap: () => void; children: React.ReactNode }) {
  return <ul className={css.ticks}><li><button type="button" role="checkbox" aria-checked={on} onClick={onTap}><i aria-hidden="true" />{children}</button></li></ul>;
}
/** Saves when it is left, so half a word is never kept, and never a danger sign: then the help stands in the place of the form. */
function Field({ label, hint, value, auto, enter, here, hear, onSave }: { label: string; hint?: string; value: string; auto?: string; /** What the keyboard's own key does: on to the next box, or away. */ enter?: "next"; /** It was just asked for, so it can be typed in at once. */ here?: boolean; hear: Hear; onSave: (text: string) => void }) {
  const [text, setText] = useState(value), kept = useRef(value);
  const keep = () => { if (text === kept.current) return true; if (hear(text)) { setText(kept.current); return false; } kept.current = text; onSave(text); return true; };
  const box = useRef<HTMLInputElement>(null), now = useRef(here);
  useEffect(() => { if (now.current) box.current?.focus(); }, []);
  const on = () => { const all = [...document.querySelectorAll<HTMLInputElement>("#words input")]; all[all.indexOf(box.current!) + 1]?.focus(); };
  return <label className={css.field}><span>{label}</span><input ref={box} enterKeyHint={enter} value={text} placeholder={hint} maxLength={120} autoComplete={auto ?? "off"} onChange={(e) => setText(e.target.value)} onBlur={keep} onKeyDown={(e) => { if (e.key === "Enter" && keep() && enter) on(); }} /></label>;
}
/** What Taal does about each medicine, in fixed words. Never advice about the medicine itself. */
function Cautions({ medicines }: { medicines: Medicine[] }) {
  const { say } = useWords(), on = [...new Map(cautions(medicines).map((c) => [c.id, c])).values()], clash = placeMeals(medicines).ask.length > 0;
  if (!on.length) return null;
  return <ul className={css.cautions}>{on.map((c) => <li key={c.id}><b>{c.name}.</b> {say(`medicine.${c.id}` as WordKey)}</li>)}{clash && <li>{say("medicine.clash")}</li>}</ul>;
}
