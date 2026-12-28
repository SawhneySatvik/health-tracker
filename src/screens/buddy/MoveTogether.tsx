"use client";
import { SWITCHES } from "@/switches";
import table from "../../../content/words/new/together.json";
import { ButtonLink } from "../parts";
import { useMore } from "../shell/more";
import css from "./buddy.module.css";

/** The way to the three minutes that both do at the same time. `me`: this is somebody's own Taal, not a friend's link. */
export function MoveTogether({ me }: { me?: boolean }) {
  const { say } = useMore(table);
  if (!SWITCHES.together) return null;
  return <section className={css.send}><h2>{say("together.go")}</h2><p>{say("together.go.text")}</p><div className={css.do}><ButtonLink href={me ? "/together?me" : "/together"}>{say("together.go")}</ButtonLink></div></section>;
}
