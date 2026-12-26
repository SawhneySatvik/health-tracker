"use client";
import { dayOf, type PlanItem } from "@taal/store";
import Link from "next/link";
import { useLent, voiceIn } from "@/device/lent";
import { personOf, type Held } from "@/device/person";
import { lentWords } from "@/lend-turn";
import { Button } from "../parts";
import { useWords } from "../shell/words";
import css from "./lend.module.css";
import { usePlay } from "./usePlay";

/**
 * In Today: "time to move" in the lent voice, only when it is tapped, and only while something to do still waits. Never on a day that a danger sign has ended.
 */
export function FromHome({ held, plan }: { held: Held; plan: readonly PlanItem[] }) {
  const today = dayOf(held.now, held.zone), waits = plan.some((i) => i.kind === "move" && i.day === today && i.state === "to_do");
  return waits && !personOf(held).facts.marks.includes("today_over") ? <Row /> : null;
}
function Row() {
  const { say, language } = useWords(), voice = voiceIn(useLent("if_any")), l = lentWords(language) ? language : "en", { on, missing, play, stop } = usePlay(voice, l);
  if (!voice) return null;
  return (
    <section className={css.home}>
      <p>{missing ? say("lend.silent") : <Link href="/account/voice" prefetch={false}>{say("lend.machine", { speaker: voice.speaker })}</Link>}</p>
      <Button small aria-pressed={on !== null} onClick={() => (on ? stop() : void play("time_to_move"))}>{say("lend.home", { speaker: voice.speaker })}</Button>
    </section>
  );
}
