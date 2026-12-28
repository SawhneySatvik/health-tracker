"use client";
import table from "../../../content/words/new/about.json";
import { ButtonLink } from "../parts";
import { useMore } from "../shell/more";
import { Part, Plain } from "./Plain";
import { ABOUT_PARTS, CODE, ISSUES, type Counts } from "./pages";
import css from "./plain.module.css";

/** /about: the problem, who it is for, who built it, and where to report something. */
export function AboutPage({ counts }: { counts: Counts }) {
  const { say } = useMore(table), after = {
    "about.made": <p><a href={CODE} rel="noreferrer">{say("about.made.go")}</a></p>,
    "about.report": <div className={css.do}><ButtonLink small main href={ISSUES}>{say("about.report.go")}</ButtonLink></div>,
  } as Record<string, React.ReactNode>;
  return (
    <Plain here="/about" place="bank" title={say("about.title")} lead={say("about.lead")}>
      {ABOUT_PARTS.map((s) => <Part key={s.title} id={s.title.split(".")[1]} title={say(s.title)} lines={s.lines.map((l) => say(l, { n: counts.languages }))}>{after[s.title]}</Part>)}
    </Plain>
  );
}
