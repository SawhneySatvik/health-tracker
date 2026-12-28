"use client";
import { newId, type Medicine } from "@taal/store";
import { useImperativeHandle, useState, type Ref } from "react";
import { Button, IconButton } from "../parts";
import { useWords } from "../shell/words";
import css from "./setup.module.css";
import type { Hear } from "./useDanger";

const FOOD = ["any", "before", "with", "after"] as const;
/** What is typed but not added yet. */
export interface Draft { take: () => Medicine | null }
/** The strip's own words, the times, and food. Taal fills in none of it. */
export function Medicines({ list, onChange, hear, draft, onTyping }: { list: readonly Medicine[]; onChange: (all: Medicine[]) => void; hear: Hear; draft?: Ref<Draft>; /** Whether a name stands there that isn't added yet. */ onTyping?: (is: boolean) => void }) {
  const { say } = useWords(), [name, setName] = useState(""), [times, setTimes] = useState<string[]>([""]), [food, setFood] = useState<Medicine["food"]>("any");
  const take = (): Medicine | null => (name.trim() ? { id: newId(), name: name.trim().slice(0, 120), ingredient: "", strength: null, times: [...new Set(times.filter(Boolean))].sort().slice(0, 8), food, active: true } : null);
  // Read as soon as the box is left, and once more before it is added. What is a danger sign is not a medicine, and goes from the box.
  const danger = () => { if (!hear(name, [...list])) return false; setName(""); onTyping?.(false); return true; };
  const add = () => { if (danger()) return; const m = take(); if (m) onChange([...list, m]); setName(""); setTimes([""]); setFood("any"); onTyping?.(false); };
  useImperativeHandle(draft, () => ({ take }));
  return (
    <>
      {list.length > 0 && <ul className={css.list}>{list.map((m) => <li key={m.id}><b>{m.name}</b><span>{[m.strength, m.times.join(", "), m.food !== "any" && say(`setup.medicines.food.${m.food}`)].filter(Boolean).join(", ")}</span><IconButton plain icon="close" name={say("setup.medicines.remove", { name: m.name })} onClick={() => onChange(list.filter((x) => x.id !== m.id))} /></li>)}</ul>}
      <form className={css.medicine} onSubmit={(e) => { e.preventDefault(); add(); }}>
        <label className={css.field}><span>{say("setup.medicines.name")}</span><input value={name} maxLength={120} autoComplete="off" onChange={(e) => { setName(e.target.value); onTyping?.(Boolean(e.target.value.trim())); }} onBlur={danger} /></label>
        {name.trim() && <>
          <h2>{say("setup.medicines.time")}</h2>
          <div className={css.times}>{times.map((t, k) => <input key={k} type="time" aria-label={say("setup.medicines.time")} value={t} onChange={(e) => setTimes(times.map((x, j) => (j === k ? e.target.value : x)))} />)}{times.length < 4 && times.every(Boolean) && <button type="button" className={css.skip} onClick={() => setTimes([...times, ""])}>{say("setup.medicines.add_time")}</button>}</div>
          <h2>{say("setup.medicines.food")}</h2>
          <div className={css.chips} role="group" aria-label={say("setup.medicines.food")}>{FOOD.map((f) => <button key={f} type="button" aria-pressed={food === f} onClick={() => setFood(f)}>{say(`setup.medicines.food.${f}`)}</button>)}</div>
          <Button small type="submit">{say("setup.medicines.add")}</Button>
        </>}
      </form>
    </>
  );
}
