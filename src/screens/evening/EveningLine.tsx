"use client";
import { useEffect, useState } from "react";
import { useAccount } from "@/device/account";
import { standing } from "@/device/eveningNow";
import { ButtonLink } from "../parts";
import { useWords } from "../shell/words";

/** From six in the evening, by the person's own clock, until the day is over. */
const FROM = 18;
/** One quiet line on the home page, for someone who may have an evening talk now. Someone who isn't signed in makes no request for it. */
export function EveningLine({ now, className }: { now: Date; className?: string }) {
  const { say } = useWords(), signedIn = Boolean(useAccount().answer?.in), evening = now.getHours() >= FROM, [open, setOpen] = useState(false);
  useEffect(() => { if (!signedIn || !evening) return; let on = true; void standing().then((is) => { if (on) setOpen(is === "ready"); }); return () => { on = false; }; }, [signedIn, evening]);
  if (!open || !evening) return null;
  return <section className={className}><p>{say("evening.line")}</p><ButtonLink whole small href="/evening">{say("evening.line.go")}</ButtonLink></section>;
}
