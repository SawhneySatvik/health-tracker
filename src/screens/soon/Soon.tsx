"use client";
import { useLayoutEffect, useRef } from "react";
import { useField, type PlaceId } from "@/field";
import { Button, ButtonLink, LightSwitch, Mark } from "../parts";
import { useWords, type WordKey } from "../shell/words";
import css from "./soon.module.css";

type Page = "try" | "progress" | "you" | "missing" | "broken";
const PLACE: Record<Page, PlaceId | null> = { try: "lake", progress: "reeds", you: "temple", missing: "bank", broken: null };

/** A page that isn't built yet, or isn't there, or fell over. It says so plainly and gives a way out. */
export function Soon({ page, again }: { page: Page; again?: () => void }) {
  const field = useField(), { say } = useWords(), words = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!field) return;
    void field.go(PLACE[page]);
    field.keep(() => { const box = words.current!.getBoundingClientRect(); return field.tall ? box.top - 6 : box.right + 12; });
    return () => field.keep(null);
  }, [field, page]);
  const title: WordKey = `soon.${page}.title`, text: WordKey = `soon.${page}.text`, home = page === "progress" || page === "you";
  return (
    <div className={css.page}>
      <header><Mark /><LightSwitch /></header>
      <main id="words" ref={words}>
        <h1>{say(title)}</h1>
        <p>{say(text)}</p>
        <div>{again && <Button main onClick={again}>{say("state.try_again")}</Button>}<ButtonLink main={!again} href={home ? "/home" : "/"}>{say(home ? "soon.to_home" : "app.back_home")}</ButtonLink></div>
      </main>
    </div>
  );
}
