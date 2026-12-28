"use client";
import table from "../../../content/words/new/sleep.json";
import type { Held } from "@/device/person";
import { written } from "@/device/sleep";
import { SWITCHES } from "@/switches";
import { ButtonLink } from "../parts";
import { useMore } from "../shell/more";

/** From when a day turns over until the evening has its own line. */
const FROM = 4, TO = 18;
/** One quiet line on the home page, while nothing is written down for last night. It asks nobody anything: only the page behind it does, after a tap. */
export function SleepAsk({ held, className }: { held: Held; className?: string }) {
  const { say } = useMore(table), hour = held.now.getHours();
  if (!SWITCHES.sleep || hour < FROM || hour >= TO || written(held.entries, held)) return null;
  return <section className={className}><p>{say("sleep.ask")}</p><ButtonLink small href="/sleep">{say("sleep.ask.go")}</ButtonLink></section>;
}
