"use client";
import { foodTarget } from "@taal/rules";
import type { Profile } from "@taal/store";
import { useState, type ReactNode } from "react";
import table from "../../../content/words/new/plan.json";
import { personOf } from "@/device/person";
import { zoneHere } from "@/device/taal";
import { SWITCHES } from "@/switches";
import { useMore } from "../shell/more";
import css from "./setup.module.css";
import { toggle } from "./steps";

/** Kept in these words, which the rules know, and shown in the language on screen. A word nobody can check would rule out every dish. */
const ALLERGIES = ["milk", "peanuts", "nuts", "wheat", "egg", "fish"] as const;
type Known = (typeof ALLERGIES)[number];
export const isKnown = (what: string): what is Known => SWITCHES.replan && (ALLERGIES as readonly string[]).includes(what);
/** An allergy that was tapped, in the language on screen. One that was typed stays as it was typed. */
export function useAllergyName() { const { say } = useMore(table); return (what: string) => (isKnown(what) ? say(`allergy.${what}`).toLowerCase() : what); }

type Save = (change: (now: Profile) => Partial<Profile>) => void;
/** The common ones to tap. Anything else is still typed below. */
export function Allergies({ profile, save, label, children }: { profile: Profile; save: Save; label: string; children?: ReactNode }) {
  const { say } = useMore(table);
  if (!SWITCHES.replan) return null;
  return <div className={css.chips} role="group" aria-label={label}>{ALLERGIES.map((a) => <button key={a} type="button" aria-pressed={profile.concerns.some((c) => c.kind === "allergy" && c.what === a)} onClick={() => save((now) => toggle(now, "allergy", a))}>{say(`allergy.${a}`)}</button>)}{children}</div>;
}

/** Weight may be asked only of someone we could work out food for, and never once talk of weight is off. */
export function mayAskWeight(profile: Profile, now = new Date()): boolean {
  if (!SWITCHES.replan) return false;
  const t = foodTarget(personOf({ profile, entries: [], now, zone: zoneHere(), cards: [] }));
  return t.ok || t.rule === "ask:height_weight" || t.rule === "ask:birth_year" || t.rule === "ask:sex";
}
/** Not saying it is as easy as saying it: the two stand beside each other, the same size. */
export function Weight({ profile, save }: { profile: Profile; save: Save }) {
  const { say } = useMore(table), kept = profile.setup.weight_kg, [text, setText] = useState(kept ? String(kept) : ""), [no, setNo] = useState(false);
  if (!mayAskWeight(profile)) return null;
  const keep = (kg: number | null) => save((now) => ({ setup: { ...now.setup, weight_kg: kg } }));
  const leave = () => { const n = Number(text.replace(",", ".")); if (!text.trim()) return kept && keep(null); if (n >= 20 && n <= 400) { if (n !== kept) keep(n); } else setText(kept ? String(kept) : ""); };
  return (
    <fieldset className={css.weight}>
      <legend>{say("weight.ask")}</legend>
      <label data-on={Boolean(text) || undefined}><input value={text} inputMode="decimal" autoComplete="off" maxLength={5} aria-label={say("weight.ask")} onChange={(e) => { setText(e.target.value.replace(/[^\d.,]/g, "")); setNo(false); }} onBlur={leave} /><span>{say("weight.kg")}</span></label>
      <button type="button" aria-pressed={no} onClick={() => { setNo(true); setText(""); if (kept) keep(null); }}>{say("weight.skip")}</button>
      <small>{say("weight.text")}</small>
    </fieldset>
  );
}
