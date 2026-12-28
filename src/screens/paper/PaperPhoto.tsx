"use client";
import type { Medicine, Profile } from "@taal/store";
import { useEffect, useRef, useState } from "react";
import { readPaper, type Paper } from "@/device/paper";
import type { PaperMedicine, PaperRead } from "@/paper-turn";
import { Button, Icon, IconButton } from "../parts";
import form from "../setup/setup.module.css";
import { useOnline } from "../shell/state";
import { useWords } from "../shell/words";
import { back, backMeals, fillIn, isOpen, medicineOf, onList, yes, yesMeals } from "./drafts";
import css from "./paper.module.css";

interface Props { profile: Profile; /** The one way anything here is kept. Only a yes calls it. */ save: (change: (now: Profile) => Partial<Profile>) => void }
type Step = { is: "ask" } | { is: "reading" } | PaperRead | { is: Exclude<Paper["is"], "read"> };

/** "Photo of a prescription or diet chart", beside the medicines, and the page it opens. */
export function PaperPhoto(props: Props) {
  const { say } = useWords(), [open, setOpen] = useState(false);
  return <>
    <button type="button" className={css.open} aria-haspopup="dialog" onClick={() => setOpen(true)}><Icon name="camera" size={22} />{say("paper.open")}</button>
    {open && <Sheet {...props} onClose={() => setOpen(false)} />}
  </>;
}

/** A photo of a paper, read once and thrown away. Everything in it is a draft that waits for its own yes. */
function Sheet({ profile, save, onClose }: Props & { onClose: () => void }) {
  const { say } = useWords(), online = useOnline(), box = useRef<HTMLDialogElement>(null), title = useRef<HTMLHeadingElement>(null), asked = useRef<AbortController | null>(null);
  const [step, setStep] = useState<Step>({ is: "ask" }), [picture, setPicture] = useState<string | null>(null), [big, setBig] = useState(false);
  useEffect(() => { const d = box.current; if (d && !d.open) d.showModal(); return () => asked.current?.abort(); }, []);
  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture); }, [picture]);
  useEffect(() => { title.current?.focus({ preventScroll: true }); box.current?.scrollTo({ top: 0 }); }, [step.is]);

  const again = () => { asked.current?.abort(); setPicture(null); setBig(false); setStep({ is: "ask" }); };
  const take = async (file: File | undefined) => {
    if (!file) return;
    asked.current?.abort(); const mine = new AbortController(); asked.current = mine;
    setPicture(URL.createObjectURL(file)); setBig(false); setStep({ is: "reading" });
    const paper = await readPaper(file, mine.signal); if (mine.signal.aborted) return;
    if (paper.is !== "read") setPicture(null);
    setStep(paper);
  };
  // On a phone the first opens the camera. On a laptop both open the files, so there is only one.
  const choose = (camera: boolean) => (
    <label className={css.choose} data-camera={camera || undefined}>
      <input type="file" accept="image/*" {...(camera && { capture: "environment" as const })} onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />{say(camera ? "paper.take" : "paper.pick")}
    </label>
  );
  const close = () => box.current?.close(), head = (text: string, role?: "status") => <h1 ref={title} tabIndex={-1}>{role ? <span role={role}>{text}</span> : text}</h1>, write = <Button onClick={close}>{say("paper.type")}</Button>;
  const note = <p className={css.note}>{say("paper.note")}</p>;

  return (
    <dialog ref={box} className={css.sheet} data-step={step.is} aria-label={say("paper.open")} onClose={(e) => { if (e.target === box.current) onClose(); }}>
      <div className={css.column}>
        <header className={css.header}><IconButton plain icon="close" name={say("paper.close")} onClick={close} />{step.is === "read" && <Button small onClick={() => setBig(!big)}>{say(big ? "paper.smaller" : "paper.bigger")}</Button>}</header>
        {picture && (step.is === "reading" || step.is === "read") && <figure className={css.photo} data-big={big || undefined} data-busy={step.is === "reading" || undefined}>
          {/* Their own photo, on this device only. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <div tabIndex={big ? 0 : undefined}><img src={picture} alt={say("paper.photo")} /></div>
        </figure>}
        <section key={step.is} className={css.all}>
          {step.is === "ask" && !online ? <>{head(say("paper.title"))}<p role="status">{say("paper.offline")}</p><div className={css.do}>{write}</div></>
            : step.is === "ask" ? <>{head(say("paper.title"))}<p>{say("paper.text")}</p>{note}<div className={css.do}>{choose(true)}{choose(false)}</div><small>{say("paper.tip")}</small></>
            : step.is === "reading" ? <>{head(say("paper.reading"), "status")}<p>{say("paper.reading.text")}</p><div className={css.do}><Button onClick={again}>{say("paper.stop")}</Button></div></>
            : step.is === "read" ? <Drafts paper={step} profile={profile} save={save} title={head(say("paper.read"))} onDone={close} onAgain={again} />
            : <>{head(say("paper.title"))}<p role="alert">{say(`paper.${step.is}`)}</p>{["unread", "blurred", "other", "lost"].includes(step.is) && <>{note}<div className={css.do}>{choose(true)}{choose(false)}{write}</div></>}{(step.is === "offline" || step.is === "resting") && <div className={css.do}>{write}</div>}</>}
        </section>
      </div>
    </dialog>
  );
}

function Drafts({ paper, profile, save, title, onDone, onAgain }: Props & { paper: PaperRead; title: React.ReactNode; onDone: () => void; onAgain: () => void }) {
  const { say } = useWords(), { medicines, unsure, stop, meals, chart } = paper, had = useRef(profile.setup.meal_times), times = profile.setup.meal_times, planned = Boolean(meals && times && meals.breakfast === times.breakfast && meals.lunch === times.lunch && meals.dinner === times.dinner);
  const lines = (all: string[]) => <ul className={css.lines}>{all.map((l) => <li key={l}>{l}</li>)}</ul>;
  return <>
    {title}
    {paper.sample && <p className={css.sample}>{say("paper.sample")}</p>}
    {medicines.length > 0 && <p>{say("paper.read.text")}</p>}
    {paper.part && <p>{say("paper.part")}</p>}
    {medicines.length > 0 && <ul className={css.drafts}>{medicines.map((m) => <Draft key={m.name} draft={m} profile={profile} save={save} />)}</ul>}
    {unsure.length > 0 && <><h2>{say("paper.unsure")}</h2>{lines(unsure)}<small>{say("paper.unsure.text")}</small></>}
    {stop.length > 0 && <><h2>{say("paper.stopped")}</h2>{lines(stop)}<small>{say("paper.stopped.text")}</small></>}
    {meals && <><h2>{say("paper.meals")}</h2><p role="status">{say(planned ? "paper.meals.kept" : "paper.meals.text", { ...meals })}</p>
      <div className={css.do}>{planned ? <Button small onClick={() => save(backMeals(had.current))}>{say("paper.back")}</Button> : <Button small main onClick={() => save(yesMeals(meals))}>{say("paper.meals.yes")}</Button>}</div></>}
    {chart.length > 0 && <><h2>{say("paper.chart")}</h2>{lines(chart)}<small>{say("paper.chart.text")}</small></>}
    <div className={css.end}><Button main onClick={onDone}>{say("paper.done")}</Button><Button onClick={onAgain}>{say("paper.again")}</Button></div>
  </>;
}

/** One medicine on the paper. What it says is shown as it stands there, and never carried over: how much and when are empty until the person fills them in. */
function Draft({ draft, profile, save }: Props & { draft: PaperMedicine }) {
  const { say } = useWords(), [mine] = useState(() => medicineOf(draft)), [before] = useState(() => ({ there: onList(profile, draft.name), open: isOpen(profile) })), [no, setNo] = useState(false);
  const kept = profile.medicines.find((m) => m.id === mine.id), name = kept?.name ?? draft.name;
  return (
    <li data-kept={Boolean(kept) || undefined} data-no={no || undefined}>
      <p className={css.says}><span>{say("paper.says")}</span>{draft.words}</p>
      <h2>{name}</h2>
      {before.there ? <p>{say("paper.there", { name })}</p>
        : kept ? <><p role="status" className={css.on}><Icon name="check" size={18} />{say("paper.added", { name })}</p><FillIn medicine={kept} save={save} /><button type="button" className={form.skip} aria-label={say("paper.back.of", { name })} onClick={() => save(back(mine.id, before.open))}>{say("paper.back")}</button></>
        : no ? <><p role="status">{say("paper.left", { name })}</p><button type="button" className={form.skip} aria-label={say("paper.back.of", { name })} onClick={() => setNo(false)}>{say("paper.back")}</button></>
        : <><p>{draft.row ? draft.ingredient ? say("paper.known_as", { name: draft.ingredient.replace(/^./, (c) => c.toUpperCase()) }) : say("paper.known") : say("paper.unknown")}</p>
          <div className={css.do}><Button small main aria-label={say("paper.yes.of", { name })} onClick={() => save(yes(mine))}>{say("paper.yes")}</Button><Button small aria-label={say("paper.no.of", { name })} onClick={() => setNo(true)}>{say("paper.no")}</Button></div></>}
    </li>
  );
}

const FOOD = ["any", "before", "with", "after"] as const;
/** The rest, from the strip. Each part is kept when it is left, like everywhere in setup. No answer about food looks chosen until it is: the paper beside it may say something else. */
function FillIn({ medicine: m, save }: { medicine: Medicine; save: Props["save"] }) {
  const { say } = useWords(), [name, setName] = useState(m.name), [dose, setDose] = useState(m.strength ?? ""), [times, setTimes] = useState<string[]>(m.times.length ? m.times : [""]), [fed, setFed] = useState(m.food !== "any");
  const at = (all: string[]) => { setTimes(all); save(fillIn(m.id, { times: [...new Set(all.filter(Boolean))].sort().slice(0, 8) })); };
  return (
    <div className={css.fill}>
      <p>{say("paper.yours")}</p>
      <label className={form.field}><span>{say("paper.name")}</span><input value={name} maxLength={120} autoComplete="off" onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim()) save(fillIn(m.id, { name: name.trim() })); else setName(m.name); }} /></label>
      <label className={form.field}><span>{say("paper.dose")}</span><input value={dose} maxLength={60} autoComplete="off" onChange={(e) => setDose(e.target.value)} onBlur={() => save(fillIn(m.id, { strength: dose.trim() || null }))} /></label>
      <h3>{say("setup.medicines.time")}</h3>
      <div className={form.times}>{times.map((t, k) => <input key={k} type="time" aria-label={say("setup.medicines.time")} value={t} onChange={(e) => at(times.map((x, j) => (j === k ? e.target.value : x)))} />)}{times.length < 4 && times.every(Boolean) && <button type="button" className={form.skip} onClick={() => setTimes([...times, ""])}>{say("setup.medicines.add_time")}</button>}</div>
      <h3>{say("setup.medicines.food")}</h3>
      <div className={form.chips} role="group" aria-label={say("setup.medicines.food")}>{FOOD.map((f) => <button key={f} type="button" aria-pressed={fed && m.food === f} onClick={() => { setFed(true); save(fillIn(m.id, { food: f })); }}>{say(`setup.medicines.food.${f}`)}</button>)}</div>
    </div>
  );
}
