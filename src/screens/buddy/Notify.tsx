"use client";
import { useState, useSyncExternalStore } from "react";
import type { Kind } from "@/buddy/shapes";
import { useBuddy } from "@/device/buddy";
import { kindsHere, sendTimes, watchKinds, workoutAt } from "@/device/push";
import { useTaal } from "@/device/taal";
import { SWITCHES } from "@/switches";
import table from "../../../content/words/new/notify.json";
import form from "../setup/setup.module.css";
import { useMore } from "../shell/more";
import { NotifySwitches } from "./NotifySwitches";

const kinds = () => kindsHere(null).join(), none = () => "";
/** The row's name and what is on, for the page about you. */
export function useNotifyRow(): { name: string; value: string } {
  const { say } = useMore(table), on = useSyncExternalStore(watchKinds, kinds, none).split(",").filter(Boolean) as Kind[];
  return { name: say("notify.row"), value: on.map((k) => say(`notify.${k}`)).join(", ") || say("notify.row.none") };
}

/** Everything that may ring on this phone while Taal is closed, for somebody who is signed in. */
export function Notify() {
  const { say } = useMore(table), { store, profile } = useTaal(), { standing } = useBuddy(), pair = standing?.in ? standing.pair : null, [at, setAt] = useState(workoutAt), [night, setNight] = useState(false);
  const medicines = profile?.medicines.some((m) => m.active && m.times.length > 0) ?? false;
  const offer = (onTime: boolean): Kind[] => [...(SWITCHES.buddy ? ["nudge" as const] : []), ...(pair?.them ? ["quiet" as const] : []), "back", ...(onTime ? ["workout" as const] : []), ...(onTime && medicines ? ["medicine" as const] : [])];
  const send = async (time: string) => { const why = store ? await sendTimes(store, time) : null; setNight(why === "night"); return !why || why === "night"; };
  const clock = <label className={form.field}><span>{say("notify.time")}</span><input type="time" value={at} onChange={(e) => { setAt(e.target.value); if (e.target.value) void send(e.target.value); }} />{night && <small role="alert">{say("notify.night")}</small>}</label>;
  return <NotifySwitches side={null} offer={offer} inside={{ workout: clock }} onSwitched={() => send(at)} />;
}
