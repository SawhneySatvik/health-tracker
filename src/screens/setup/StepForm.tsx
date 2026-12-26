"use client";
import { cautions, placeMeals } from "@taal/rules";
import type { Medicine, Profile } from "@taal/store";
import { useRef, useState, type Ref } from "react";
import { useWords, type WordKey } from "../shell/words";
import { PaperPhoto } from "../paper/PaperPhoto";
import { Medicines, type Draft } from "./Medicines";
import { FIRST_LOOK, PersonStep } from "./PersonStep";
import css from "./setup.module.css";
import { answerActive, answerAllergies, answerMedicines, hasConcern, screenOf, toggle, tooYoung, WHERE, WHICH, type Step } from "./steps";

const GOALS = ["move", "stronger", "lose", "calm", "manage"] as const, PLACES = ["home", "gym", "outside"] as const, FOODS = ["veg", "egg", "all", "jain", "vegan"] as const;
const KIT = [["dumbbells", ["dumbbell", "dumbbells"]], ["step", ["step"]], ["bench", ["bench"]]] as const, MINUTES = [10, 15, 20, 30, 45, 60];

type Setup = Profile["setup"];
interface Props { step: Exclude<Step, "week">; profile: Profile; /** One change after another. Each is worked out from what is on the device by then, so two quick taps never undo each other. */ save: (change: (now: Profile) => Partial<Profile>) => void; ticks: readonly number[]; onTicks: (ticks: number[]) => void; draft?: Ref<Draft>; /** Lights a part of the body on the stage. */ light?: (part: string) => void }
/** What is asked at one step. Setup shows them one by one, and the page about you opens any of them again. */
export function StepForm({ step, profile, save, ticks, onTicks, draft, light }: Props) {
  const { say } = useWords(), young = tooYoung(profile.birth_year), set = (change: Partial<Setup> | ((now: Setup) => Partial<Setup>)) => save((now) => ({ setup: { ...now.setup, ...(typeof change === "function" ? change(now.setup) : change) } }));
  const pick = <T extends string>(all: readonly T[], chosen: T | undefined, word: (t: T) => string, on: (t: T) => void) => <div className={css.picks} role="group">{all.map((t) => <button key={t} type="button" aria-pressed={chosen === t} onClick={() => on(t)}><i aria-hidden="true" />{word(t)}</button>)}</div>;
  const chips = <T extends string | number>(all: readonly T[], on: (t: T) => boolean, word: (t: T) => string, tap: (t: T) => void, label?: string) => <div className={css.chips} role="group" aria-label={label}>{all.map((t) => <button key={t} type="button" aria-pressed={on(t)} onClick={() => tap(t)}>{word(t)}</button>)}</div>;

  return (
    <>
      {step === "goal" && pick(GOALS, profile.setup.goal, (g) => say(`setup.goal.${g}`), (goal) => set({ goal }))}

      {step === "time" && <>
        <h2>{say("setup.time.days")}</h2>
        <div className={css.days} role="group" aria-label={say("setup.time.days")}>{[1, 2, 3, 4, 5, 6, 7].map((d) => <button key={d} type="button" aria-label={String(d)} aria-pressed={profile.setup.days === d} data-on={d <= (profile.setup.days ?? 0) || undefined} onClick={() => set({ days: d })}>{d}</button>)}</div>
        <h2>{say("setup.time.minutes")}</h2>
        {chips(MINUTES, (m) => profile.setup.minutes === m, String, (minutes) => set({ minutes }), say("setup.time.minutes"))}
        <small>{say("setup.time.small")}</small>
      </>}

      {step === "place" && <>
        {pick(PLACES, profile.setup.place, (p) => say(`setup.place.${p}`), (place) => set({ place }))}
        {profile.setup.place && profile.setup.place !== "gym" && <>
          <h2>{say("setup.place.kit")}</h2>
          {chips(KIT.map(([id]) => id), (id) => KIT.find(([k]) => k === id)![1].every((k) => profile.setup.kit?.includes(k as "step")), (id) => say(`setup.kit.${id}`), (id) => {
            const mine = KIT.find(([k]) => k === id)![1] as readonly ("dumbbell" | "dumbbells" | "step" | "bench")[];
            set(({ kit = [] }) => ({ kit: mine.every((k) => kit.includes(k)) ? kit.filter((k) => !mine.includes(k as "step")) : [...new Set([...kit, ...mine])] }));
          }, say("setup.place.kit"))}
          <small>{say("setup.place.small")} {say("setup.kit.none")}</small>
        </>}
      </>}

      {step === "food" && <>
        {pick(FOODS, profile.setup.food_type, (f) => say(`setup.food.${f}`), (food_type) => set({ food_type }))}
        <Field label={say("setup.food.allergy")} hint={say("setup.food.allergy.hint")} value={profile.concerns.filter((c) => c.kind === "allergy").map((c) => c.what).join(", ")} onSave={(t) => save((now) => answerAllergies(now, t))} />
      </>}

      {step === "health" && <>
        <p>{say("setup.health.text")}</p>
        <ul className={css.ticks}>{([1, 2, 3, 4, 5, 6] as const).map((q, k) => <li key={q}><button type="button" role="checkbox" aria-checked={ticks.includes(k)} onClick={() => onTicks(ticks.includes(k) ? ticks.filter((x) => x !== k) : [...ticks, k])}><i aria-hidden="true" />{say(`setup.health.${q}`)}</button></li>)}</ul>
      </>}

      {step === "more" && <>
        {screenOf(profile)[1] && <><h2>{say("setup.more.which")}</h2>{chips(WHICH, (w) => hasConcern(profile, w), (w) => say(`setup.more.${w}`), (w) => save((now) => toggle(now, "condition", w)))}</>}
        {screenOf(profile)[4] && <><h2>{say("setup.more.where")}</h2>{chips(WHERE, (w) => hasConcern(profile, w), (w) => say(`body.${w}` as WordKey), (w) => { save((now) => toggle(now, "injury", w)); if (!hasConcern(profile, w)) light?.(w); })}
          <Tick on={hasConcern(profile, "recent_operation")} onTap={() => save((now) => toggle(now, "injury", "recent_operation"))}>{say("setup.more.operation")}</Tick></>}
        <Tick on={profile.setup.doctor_agreed === true} onTap={() => set((now) => ({ doctor_agreed: !now.doctor_agreed }))}>{say("setup.more.agreed")}</Tick>
      </>}

      {step === "active" && <>
        <p>{say("setup.active.text")}</p>
        {pick(["yes", "no"] as const, screenOf(profile)[7] === null ? undefined : screenOf(profile)[7] ? "yes" : "no", (a) => say(`setup.active.${a}`), (a) => save((now) => answerActive(now, a === "yes")))}
      </>}

      {step === "medicines" && <>
        <p>{say("setup.medicines.text")}</p>
        <Medicines draft={draft} list={profile.medicines} onChange={(m: Medicine[]) => save((now) => answerMedicines(now, m))} />
        <PaperPhoto profile={profile} save={save} />
        <Cautions medicines={profile.medicines} />
      </>}

      {step === "about" && <>
        <Field label={say("setup.about.name")} value={profile.name ?? ""} auto="given-name" onSave={(t) => save(() => ({ name: t.trim().slice(0, 80) || null }))} />
        <Field label={say("setup.about.year")} value={profile.birth_year ? String(profile.birth_year) : ""} numeric onSave={(t) => { const y = Number(t); save(() => ({ birth_year: y >= 1900 && y <= new Date().getFullYear() ? y : null })); }} />
        <small role={young ? "alert" : undefined} data-stop={young || undefined}>{say("setup.about.adult")}</small>
      </>}

      {step === "person" && <PersonStep look={profile.look ?? FIRST_LOOK.woman} onChange={(l) => save(() => ({ look: l }))} />}
    </>
  );
}

function Tick({ on, onTap, children }: { on: boolean; onTap: () => void; children: React.ReactNode }) {
  return <ul className={css.ticks}><li><button type="button" role="checkbox" aria-checked={on} onClick={onTap}><i aria-hidden="true" />{children}</button></li></ul>;
}
/** Saves when it is left, so half a word is never kept. */
function Field({ label, hint, value, numeric, auto, onSave }: { label: string; hint?: string; value: string; numeric?: boolean; auto?: string; onSave: (text: string) => void }) {
  const [text, setText] = useState(value), kept = useRef(value);
  const keep = () => { if (text !== kept.current) { kept.current = text; onSave(text); } };
  return <label className={css.field}><span>{label}</span><input value={text} placeholder={hint} inputMode={numeric ? "numeric" : undefined} maxLength={numeric ? 4 : 120} autoComplete={auto ?? "off"} onChange={(e) => { const t = numeric ? e.target.value.replace(/\D/g, "") : e.target.value; setText(t); if (numeric && (t.length === 4 || !t)) { kept.current = t; onSave(t); } }} onBlur={keep} onKeyDown={(e) => { if (e.key === "Enter") keep(); }} /></label>;
}
/** What Taal does about each medicine, in fixed words. Never advice about the medicine itself. */
function Cautions({ medicines }: { medicines: Medicine[] }) {
  const { say } = useWords(), on = [...new Map(cautions(medicines).map((c) => [c.id, c])).values()], clash = placeMeals(medicines).ask.length > 0;
  if (!on.length) return null;
  return <ul className={css.cautions}>{on.map((c) => <li key={c.id}><b>{c.name}.</b> {say(`medicine.${c.id}` as WordKey)}</li>)}{clash && <li>{say("medicine.clash")}</li>}</ul>;
}
