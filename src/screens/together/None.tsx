"use client";
import buddy from "../../../content/words/new/buddy.json";
import table from "../../../content/words/new/together.json";
import { Frame, Waiting } from "../buddy/Frame";
import css from "../buddy/buddy.module.css";
import { ButtonLink } from "../parts";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";

/** Nobody to move with yet, or our server can't be reached. */
export function None({ at, home }: { at: "wait" | "away" | "none"; home: string }) {
  const { say } = useMore(table), { say: other } = useMore(buddy), { say: word } = useWords();
  return (
    <Frame place="lake" at={at} home="/">
      {at === "wait" ? <Waiting words={word("home.loading")} /> : <>
        <h1 tabIndex={-1}>{at === "away" ? other("buddy.away") : say("together.none")}</h1>
        <p>{at === "away" ? other("buddy.away.text") : say("together.none.text")}</p>
        <div className={css.do}><ButtonLink main href={home}>{other("buddy.title")}</ButtonLink></div>
      </>}
    </Frame>
  );
}
