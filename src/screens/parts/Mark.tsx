"use client";
import Link from "next/link";
import { useExample } from "@/device/example";
import mark from "../../../content/words/new/example.json";
import { useMore } from "../shell/more";
import { useWords } from "../shell/words";
import css from "./parts.module.css";

/** The seven beats, 3, 2, 2, stacked. */
export const BEATS = "M0 0h4v4H0zM6 0h4v4H6zM12 0h4v4h-4zM0 6h4v4H0zM6 6h4v4H6zM0 12h4v4H0zM6 12h4v4H6z";

// Not fetched ahead: that would load the first page's picture on every other page.
export function Mark({ href = "/", whole }: { href?: string; whole?: boolean }) {
  const { say } = useWords(), { say: more } = useMore(mark), example = useExample();
  // In the example its name stands where ours does, on every page, and leads to where one can leave.
  if (example) return <Link className={`${css.mark} ${css.example}`} href="/example" prefetch={false}><svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d={BEATS} /></svg><span>{more("example.mark")}</span></Link>;
  const inside = <><svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d={BEATS} /></svg><span>{say("app.name")}</span></>;
  return whole ? <a className={css.mark} href={href}>{inside}</a> : <Link className={css.mark} href={href} prefetch={false}>{inside}</Link>;
}
