"use client";
import type { ReactNode } from "react";
import table from "../../../content/words/new/amma.json";
import { useAmma, withAmma, type Amma } from "@/device/amma";
import { useMore } from "../shell/more";

interface Call { name: string; number: string }
/** The numbers of a danger screen, and then the person's own one, if they chose somebody. `own` is true for that last one: its name says more than its number. */
export function useCalls(calls: readonly Call[]): { name: string; number: string; own: boolean }[] {
  const amma = useAmma(), { say } = useMore(table), all: (Call | Amma)[] = withAmma(calls, amma);
  return all.map((c) => (c === amma ? { name: say("amma.call", { name: amma.name }), number: c.number, own: true } : { ...c, own: false }));
}
/** The same as links in a row, for the page that stands after a danger screen. */
export function CallLinks({ calls, className, children }: { calls: readonly Call[]; className?: string; children?: ReactNode }) {
  const all = useCalls(calls);
  return <>{all.map((c) => <a key={c.number} className={className} data-own={c.own || undefined} href={`tel:${c.number}`}>{c.own ? c.name : <><b>{c.number}</b> {c.name}</>}</a>)}{children}</>;
}
