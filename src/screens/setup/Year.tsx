"use client";
import type { Profile } from "@taal/store";
import { useEffect, useRef, useState } from "react";
import table from "../../../content/words/new/setup.json";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import css from "./setup.module.css";
import { digits, tooYoung, yearOf } from "./steps";

/** Time to think while typing, before the box says that a year can't be right. */
const THINK = 1_000;
/** The year someone was born. It may stay empty, and it always says who Taal is for. A year that can't be is said right here, and `onWrong` holds the page until it is gone. */
export function Year({ profile, save, enter, onWrong }: { profile: Profile; save: (change: (now: Profile) => Partial<Profile>) => void; enter?: "done"; onWrong?: (is: boolean) => void }) {
  const { say } = useWords(), { say: ask } = useMore(table), kept = profile.birth_year ? String(profile.birth_year) : "", [text, setText] = useState(kept), [told, setTold] = useState(false);
  const box = useRef<HTMLInputElement>(null), wrong = yearOf(text) === "no", young = tooYoung(profile.birth_year);
  useEffect(() => { onWrong?.(wrong); return () => onWrong?.(false); }, [wrong]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!wrong) return; const t = setTimeout(() => setTold(true), THINK); return () => clearTimeout(t); }, [text, wrong]);
  // What the box has to say stands under it, and on a small phone that is behind the buttons.
  const says = useRef<HTMLDivElement>(null), speaks = young || (told && wrong);
  useEffect(() => { if (speaks) says.current?.scrollIntoView({ block: "nearest" }); }, [speaks]);
  const type = (typed: string) => {
    const t = digits(typed).slice(0, 4), year = yearOf(t); setText(t); setTold(t.length === 4);
    // An empty box doesn't take back a year under 18. Only another year does.
    if (year !== "no") save((now) => (year === null && tooYoung(now.birth_year) ? {} : { birth_year: year }));
  };
  const leave = () => { if (!text && young) setText(kept); setTold(wrong); };
  return (
    <>
      <label className={css.field}><span>{say("setup.about.year")}</span><input ref={box} value={text} inputMode="numeric" enterKeyHint={enter} autoComplete="off" aria-describedby="year-says" aria-invalid={speaks || undefined} onChange={(e) => type(e.target.value)} onBlur={leave} onKeyDown={(e) => { if (e.key === "Enter") { leave(); if (enter) box.current?.blur(); } }} /></label>
      <div id="year-says" ref={says} className={css.next}>
        {told && wrong && <small role="alert" data-stop="">{ask("year.wrong")}</small>}
        <small role={young ? "alert" : undefined} data-stop={young || undefined}>{say("setup.about.adult")}{young && <> {ask("young.text")}</>}</small>
      </div>
    </>
  );
}
