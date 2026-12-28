"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Nudge, Pair } from "@/buddy/shapes";
import { freshNudges, nudgeBuddy, sawNudges } from "@/device/buddy";
import table from "../../../content/words/new/notify.json";
import lines from "../../../content/words/new/nudges.json";
import { Button } from "../parts";
import { useMore } from "../shell/more";
import { offered } from "./offered";
import css from "./buddy.module.css";

/** The line itself. The button says the very words it sends, the one that fits their day best. */
export function Near({ pair, className }: { pair: Pair; className?: string }) {
  const { say } = useMore(table), { say: line } = useMore(lines), [sent, setSent] = useState<Nudge | null>(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const name = pair.other ?? say("near.someone"), came = freshNudges(pair)[0], first = offered(pair.can, pair.them, came ? [{ ...came, seen: false }] : [])[0];
  const unseen = pair.nudges.filter((n) => !n.seen).map((n) => n.id).join();
  useEffect(() => { if (unseen && document.visibilityState === "visible") void sawNudges(unseen.split(",")); }, [unseen]);
  if (!pair.them && !came) return null;
  const send = async () => { if (busy || !first) return; setBusy(true); const why = await nudgeBuddy(first); setFailed(Boolean(why)); if (!why) setSent(first); setBusy(false); };
  return (
    <section className={className} data-buddy="">
      <p><Link href="/buddy" prefetch={false} className={css.near}>{came ? <>{name}: <b>{line(`nudge.${came.what}`)}</b></> : say(`near.${pair.them!.today}`, { name })}</Link></p>
      {sent ? <p role="status">{say("near.sent")}</p> : first && pair.left > 0 && <Button small className={css.wrap} aria-disabled={busy} onClick={() => void send()}>{line(`nudge.${first}`)}</Button>}
      {failed && <p role="alert">{say("near.failed")}</p>}
    </section>
  );
}
