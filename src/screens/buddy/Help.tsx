"use client";
import type { Language } from "@taal/cards";
import { help, lowersSugar, saysSugar, sort, type Medicine, type Sign } from "@taal/rules";
import { useEffect } from "react";
import { useField } from "@/field";
import { CallLinks } from "../amma/Calls";
import { Button } from "../parts";
import { useWords } from "../shell/words";
import css from "./buddy.module.css";

/** Which sign it was, and never the words. `sugar`: shaking and sweating can be low sugar for them. */
export interface Found { sign: Sign; sugar: boolean }
/** A name is the only thing that is typed here, and it can say "I want to die". It is asked for all that was typed, before anything is cut off it and before anything is sent. */
export function dangerIn(typed: string, medicines: Medicine[] = []): Found | null { const s = sort(typed); return s.is === "danger" ? { sign: s.sign, sugar: lowersSugar(medicines) || saysSugar(typed) } : null; }

/** The help that belongs to it, in the place of the form. What was typed is gone with the form. */
export function Help({ found: { sign, sugar }, onBack }: { found: Found; onBack: () => void }) {
  const { say, language } = useWords(), field = useField(), h = help(sign, language as Language, sugar);
  useEffect(() => { field?.calm(true); return () => field?.calm(false); }, [field]);
  return (
    <>
      <h1 tabIndex={-1}>{say("try.rest.title")}</h1>
      <p className={css.help} role="alert">{h.words}</p>
      {h.call.length > 0 && <div className={css.do}><CallLinks calls={h.call} className={css.call} /></div>}
      <div className={css.do}><Button onClick={onBack}>{say("try.go.back")}</Button></div>
    </>
  );
}
