"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import type { Session, Shown } from "@/coach/session";
import { SWITCHES } from "@/switches";
import flows from "../../../content/words/new/flows.json";
import type { CoachTry } from "../coach";
import { useMore } from "../shell/more";

const Eyes = dynamic(() => import("./Eyes").then((m) => m.Eyes), { ssr: false });
/**
 * The camera beside a squat lesson. It is one of the coach's own choices, so a keyboard and a screen reader reach it, and it goes on by that tap alone.
 * `may`: they do the squat themselves today. `deep`: nothing speaks against asking them to go lower. It is off again when the squat is over, after a danger sign, and when the page is left.
 */
export function useEyes(session: Session | null | undefined, shown: Shown | null, { may, deep }: { may: boolean; deep: boolean }) {
  const [on, setOn] = useState(false), [name, setName] = useState(""), { say } = useMore(flows);
  const here = SWITCHES.camera && may && session && shown?.card.id === "squat" && shown.step !== "done" && !shown.danger && !["away", "arriving", "leaving", "danger"].includes(shown.state);
  // Gone with the squat. The next time it takes another tap.
  if (on && !here) setOn(false);
  /** Three steps away nobody reads a long list, and the picture needs the room. */
  const far = (id: string) => ["stop", "carry_on", "done", "next", "end"].includes(id) || (id === "skip" && (!SWITCHES.flows || shown?.step === "rest"));
  return {
    near: <T extends string>(ids: readonly T[]) => (here && on ? ids.filter(far) : [...ids]),
    // There from the first moment of the squat, before the camera's own code has come. A tap waits for it.
    tries: (here ? [{ id: "watch", name: name || say("flows.watch") }] : []) as CoachTry[],
    turn: (to = !on) => setOn(to),
    view: here ? <Eyes session={session} seen={shown.eyes} on={on} deep={deep} onTurn={setOn} onName={setName} /> : null,
  };
}
