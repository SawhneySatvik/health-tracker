"use client";
import Link from "next/link";
import table from "../../../content/words/new/plain.json";
import { useMore } from "../shell/more";
import { PREVIEW } from "../shell/preview";

const PLAIN = [["/features", "plain.features"], ["/safety", "plain.safety"], ["/privacy", "plain.privacy"], ["/about", "plain.about"]] as const;
/** The way to the four plain pages, for the foot of the first page, of You, and of each other. */
export function PlainLinks({ but }: { but?: string }) {
  const { say } = useMore(table);
  if (PREVIEW) return null;
  return <>{PLAIN.filter(([to]) => to !== but).map(([to, name]) => <Link key={to} href={to} prefetch={false}>{say(name)}</Link>)}</>;
}
