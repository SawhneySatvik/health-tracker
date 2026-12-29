"use client";
import type { Shown } from "@/buddy/shapes";
import table from "../../../content/words/new/buddy.json";
import { dayWords } from "../progress/dates";
import { shortDays, webName } from "../shell/languages";
import { useMore } from "../shell/more";
import { Day } from "./Day";
import css from "./buddy.module.css";

const DAY = 86_400_000, before = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) - n * DAY).toISOString().slice(0, 10);

/**
 * What one person sees of the other, and all of it. "This is what they see" is drawn by the very same lines, so it can't say anything else.
 * A day with neither a movement nor a rest is an empty square, and no word is said about it.
 */
export function Seen({ shown, page, title }: { shown: Shown; /** It is what the page is about, so the name is its heading. */ page?: boolean; /** Where the name is said already. */ title?: false }) {
  const { say, language } = useMore(table), name = shortDays(language), long = (all: string[]) => new Intl.ListFormat(webName(language), { type: "conjunction" }).format(all.map((d) => dayWords(d, language, { weekday: "long" })));
  const week = shown.week, did = (day: string) => week?.find((w) => w.day === day)?.what, of = (what: "moved" | "rest") => week?.filter((w) => w.what === what).map((w) => w.day) ?? [];
  const said = [of("moved").length && say("seen.week.moved", { days: long(of("moved")) }), of("rest").length && say("seen.week.rest", { days: long(of("rest")) })].filter(Boolean).join(". ") || say("seen.none"), Name = page ? "h1" : "h3";
  return (
    <div className={css.seen}>
      {title !== false && <Name tabIndex={page ? -1 : undefined}>{shown.name}</Name>}
      <p className={css.today}><i data-day={shown.today} aria-hidden="true" />{say(`seen.${shown.today}`)}</p>
      <Day shown={shown} />
      {week && <div className={css.week} role="img" aria-label={`${say("seen.week")}. ${said}`}>{Array.from({ length: 7 }, (_, n) => before(shown.day, 6 - n)).map((day) => <span key={day} data-now={day === shown.day || undefined}><i data-day={did(day)} />{name.format(new Date(`${day}T12:00:00Z`))}</span>)}</div>}
      {(shown.plan || shown.last !== undefined || shown.cheers !== undefined) && <dl className={css.more}>
        {shown.plan && <div><dt>{say("seen.plan")}</dt><dd>{shown.plan.length ? shown.plan.map((d) => dayWords(d, language, { weekday: "long" })).join(", ") : say("seen.none")}</dd></div>}
        {shown.last !== undefined && <div><dt>{say("seen.last")}</dt><dd>{shown.last?.name ?? say("seen.none")}</dd></div>}
        {shown.cheers !== undefined && <div><dt>{say("seen.cheers")}</dt><dd>{shown.cheers || say("seen.none")}</dd></div>}
      </dl>}
    </div>
  );
}
