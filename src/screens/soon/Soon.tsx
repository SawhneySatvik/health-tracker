"use client";
import { useLayoutEffect, useRef } from "react";
import { useField, type PlaceId } from "@/field";
import { Button, ButtonLink, Cells, LightSwitch, Mark } from "../parts";
import { PREVIEW } from "../shell/preview";
import { useWords, type WordKey } from "../shell/words";
import { lock, LOCK_SIZE, lost, LOST_SIZE } from "./art";
import css from "./soon.module.css";

type Page = "try" | "missing" | "broken" | "locked";
const PLACE: Record<Page, PlaceId | null> = { try: "lake", missing: "bank", broken: null, locked: "temple" };

/** A page that isn't open yet, or isn't there, or fell over. It says so plainly and gives a way out. */
export function Soon({ page, again }: { page: Page; again?: () => void }) {
  const field = useField(), { say } = useWords(), words = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!field) return;
    void field.go(PLACE[page]);
    field.keep(() => { const box = words.current!.getBoundingClientRect(); return field.tall ? box.top - 6 : box.right + 12; });
    return () => field.keep(null);
  }, [field, page]);
  const title: WordKey = `soon.${page}.title`, text: WordKey = `soon.${page}.text`, open = page === "locked" || (page === "missing" && PREVIEW);
  return (
    <div className={css.page}>
      <header><Mark /><LightSwitch /></header>
      <main id="words" ref={words}>
        {page === "locked" && <div className={css.art}><Cells {...LOCK_SIZE} size={6} gap={2} cell={lock} moving /></div>}
        {page === "missing" && <div className={css.art}><Cells {...LOST_SIZE} size={11} gap={3} cell={lost} moving /></div>}
        <h1>{say(title)}</h1>
        <p>{say(text)}</p>
        <div className={css.do}>
          {again && <Button main onClick={again}>{say("state.try_again")}</Button>}
          {open && <ButtonLink main href="/move">{say("soon.moves")}</ButtonLink>}
          <ButtonLink main={!again && !open} href="/">{say("app.back_home")}</ButtonLink>
        </div>
      </main>
    </div>
  );
}
