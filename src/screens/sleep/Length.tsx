"use client";
import { useState } from "react";
import table from "../../../content/words/new/sleep.json";
import { Button } from "../parts";
import { useMore } from "../shell/more";
import soon from "../soon/soon.module.css";
import css from "./sleep.module.css";

const HOURS = Array.from({ length: 24 }, (_, h) => h), FIVES = Array.from({ length: 12 }, (_, m) => m * 5);
/** How long someone slept, in their own numbers. The hours start empty, so that nothing they didn't choose can be written down. */
export function Length({ first, busy, onKeep, onBack }: { first: number | null; busy: boolean; onKeep: (minutes: number) => void; onBack: () => void }) {
  const { say } = useMore(table), [h, setH] = useState(first === null ? "" : String(Math.floor(first / 60))), [m, setM] = useState((first ?? 0) % 60);
  const minutes = [...new Set([...FIVES, (first ?? 0) % 60])].sort((a, b) => a - b);
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (h !== "") onKeep(Number(h) * 60 + m); }}>
      <div className={css.length}>
        <label><span>{say("sleep.hours")}</span><select value={h} onChange={(e) => setH(e.target.value)}>{h === "" && <option value="" />}{HOURS.map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        <label><span>{say("sleep.minutes")}</span><select value={m} onChange={(e) => setM(Number(e.target.value))}>{minutes.map((n) => <option key={n} value={n}>{String(n).padStart(2, "0")}</option>)}</select></label>
      </div>
      <div className={soon.do}><Button main type="submit" disabled={busy || h === ""}>{say("sleep.write")}</Button><Button disabled={busy} onClick={onBack}>{say("sleep.back")}</Button></div>
    </form>
  );
}
