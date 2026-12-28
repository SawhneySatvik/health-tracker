"use client";
import { useState } from "react";
import table from "../../../content/words/new/amma.json";
import { ammaOf, keepAmma, NAME_MOST, useAmma } from "@/device/amma";
import { Button } from "../parts";
import form from "../setup/setup.module.css";
import { useMore } from "../shell/more";
import you from "../you/you.module.css";

/** The row's name and what stands beside it, for the page about you. */
export function useAmmaLine() { const amma = useAmma(), { say } = useMore(table); return { name: say("amma.row"), value: amma?.name ?? say("amma.none") }; }

/** One name and one number, kept in this browser after a yes. */
export function AmmaRow() {
  const amma = useAmma(), { say } = useMore(table);
  const [name, setName] = useState(amma?.name ?? ""), [number, setNumber] = useState(amma?.number ?? ""), [note, setNote] = useState<"amma.wrong" | "amma.kept" | "amma.failed" | null>(null);
  const keep = () => { const it = ammaOf(name, number); setNote(!it ? "amma.wrong" : keepAmma(it) ? "amma.kept" : "amma.failed"); };
  return (
    <><p>{say("amma.text")}</p><form onSubmit={(e) => { e.preventDefault(); keep(); }}>
      <label className={form.field}><span>{say("amma.name")}</span><input value={name} placeholder={say("amma.example")} maxLength={NAME_MOST} autoComplete="off" onChange={(e) => { setName(e.target.value); setNote(null); }} /></label>
      <label className={form.field}><span>{say("amma.number")}</span><input value={number} type="tel" inputMode="tel" maxLength={24} autoComplete="off" onChange={(e) => { setNumber(e.target.value); setNote(null); }} /></label>
      <div className={you.do}><Button small main type="submit">{say("amma.keep")}</Button>{amma && <Button small type="button" onClick={() => { keepAmma(null); setName(""); setNumber(""); setNote(null); }}>{say("amma.away")}</Button>}</div>
      <small role="status">{say(note ?? "amma.stays")}</small>
    </form></>
  );
}
