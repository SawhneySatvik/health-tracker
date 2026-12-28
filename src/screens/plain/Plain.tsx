"use client";
import Link from "next/link";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import table from "../../../content/words/new/plain.json";
import { useField, type PlaceId } from "@/field";
import { Header } from "../parts";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import { PlainLinks } from "./Links";
import css from "./plain.module.css";

/** One of the four pages that say plainly what Taal is: features, safety, privacy, about. Words on the left, a quiet place beside them, and the way to the other three at the end. */
export function Plain({ here, place, title, lead, wide, children }: { here: string; place: PlaceId; title: string; lead: string; /** For pictures side by side: no place beside them on a wide screen. */ wide?: boolean; children: ReactNode }) {
  const field = useField(), { say } = useWords(), { say: plain, language } = useMore(table), words = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!field) return;
    void field.go(wide && !field.tall ? null : place);
    // on a phone the place goes up with the words, as if it were printed on the page
    field.keep(() => { const box = words.current!.getBoundingClientRect(); return field.tall ? box.top - 6 : box.right + 12; });
    return () => field.keep(null);
  }, [field, place, wide]);
  return (
    <div className={css.page} data-wide={wide || undefined}>
      <Header back="/" always />
      <main id="words">
        <section ref={words}>
          <h1>{title}</h1>
          <p className={css.lead}>{lead}</p>
          {children}
          {language !== "en" && <small className={css.fine}>{plain("plain.translated")}</small>}
        </section>
        <nav className={css.end} aria-label={plain("plain.more")}><PlainLinks but={here} /><Link href="/credits" prefetch={false}>{say("you.credits")}</Link></nav>
      </main>
    </div>
  );
}

/** A heading with short lines under it, and one thing to do. `not`: what isn't so has an empty square. */
export function Part({ title, id, lines, not, first, children }: { title: string; id?: string; lines: string[]; not?: boolean; /** Before the lines. */ first?: ReactNode; children?: ReactNode }) {
  return <section className={css.part} id={id}><h2>{title}</h2>{first}{lines.length > 1 ? <ul className={css.list} data-not={not || undefined}>{lines.map((l) => <li key={l}><span>{l}</span></li>)}</ul> : lines.map((l) => <p key={l}>{l}</p>)}{children}</section>;
}
