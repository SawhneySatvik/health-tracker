"use client";
import Link from "next/link";
import table from "../../../content/words/new/features.json";
import { SWITCHES } from "@/switches";
import { Icon } from "../parts";
import { useMore } from "../shell/more";
import { Plain } from "./Plain";
import { featuresOf, nameOf, textOf, type Counts } from "./pages";
import css from "./plain.module.css";

/** /features: one picture and one way in for each thing that is open. The pictures are the app's own screens, with made-up days on them. */
export function FeaturesPage({ counts }: { counts: Counts }) {
  const { say } = useMore(table);
  return (
    <Plain here="/features" place="lake" wide title={say("features.title")} lead={say("features.lead")}>
      <ul className={css.can}>{featuresOf(SWITCHES).map((f) => {
        const name = say(nameOf(f), f.count && { n: counts[f.count] });
        return (
          <li key={f.id}>
            {/* Both lights are written down, and only the one that shows is loaded. They are small and already as they should be, so nothing has to make them over. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {(["night", "day"] as const).map((light) => <img key={light} data-is={light} src={`/features/${f.id}-${light}.avif`} alt="" width={800} height={500} loading="lazy" decoding="async" />)}
            <h2>{name}</h2>
            <p>{say(textOf(f), f.count && { n: counts[f.count] })} {f.after && <small>{say("features.after")}</small>}</p>
            <Link href={f.href} prefetch={false}>{say("features.try")}<span className="unseen">: {name}</span><Icon name="back" size={14} /></Link>
          </li>
        );
      })}</ul>
    </Plain>
  );
}
