"use client";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Kind } from "@/buddy/shapes";
import { allow, apple, browserHere, canPush, kindsHere, pushOpen, setKinds, type Side } from "@/device/push";
import table from "../../../content/words/new/notify.json";
import { Button, ButtonLink } from "../parts";
import { useMore } from "../shell/more";
import { Flip } from "./Flip";
import css from "./buddy.module.css";

// They may come back from the settings with another answer, so the browser is looked at again then, and after its own question.
let answered = () => {};
const watchBrowser = (tell: () => void) => { answered = tell; addEventListener("focus", tell); return () => removeEventListener("focus", tell); }, canNow = () => canPush(browserHere()), unknown = () => null;
/**
 * The reason first, then the browser's own question, and only then a switch for each kind, all off. Whatever can't work on this device is said before anybody taps.
 * `offer` says which kinds make sense here. `onTime`: whether our server can send something at a given hour.
 */
export function NotifySwitches({ side, offer, inside, onSwitched }: { side: Side; offer: (onTime: boolean) => Kind[]; /** What belongs under a switch that is on. */ inside?: Partial<Record<Kind, ReactNode>>; onSwitched?: () => Promise<boolean> }) {
  const { say } = useMore(table), can = useSyncExternalStore(watchBrowser, canNow, unknown), [open, setOpen] = useState<Awaited<ReturnType<typeof pushOpen>> | null>(null), [on, setOn] = useState<Kind[]>(() => kindsHere(side)), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false), possible = can !== null && can !== "no" && can !== "install";
  useEffect(() => { if (!possible) return; let here = true; void pushOpen().then((o) => { if (here) setOpen(o); }); return () => { here = false; }; }, [possible]);
  const calendar = !side && <p>{say("notify.calendar")}</p>, step = (n: 1 | 2 | 3) => <li key={n}>{say(`notify.install.${n}`)}</li>;

  if (can === "install") return side ? <p>{say("notify.link.phone")}</p> : <><p>{say("notify.install")}</p><ol className={css.steps}>{([1, 2, 3] as const).map(step)}</ol>{calendar}</>;
  if (can === "no") return <><p>{say("notify.none")}</p>{calendar}</>;
  if (open === null || can === null) return <p aria-busy="true">{say("notify.why")}</p>;
  if (open === "closed") return <><p>{say("notify.closed")}</p>{calendar}</>;
  if (open === "out") return <><p>{say("notify.out")}</p><div className={css.do}><ButtonLink small href="/account">{say("near.row.go")}</ButtonLink></div></>;
  if (typeof open === "string") return <p>{say("notify.away")}</p>;
  if (can === "refused") return <><p>{say(apple(browserHere()) ? "notify.refused.phone" : "notify.refused")}</p>{calendar}</>;
  if (can === "ask") return <><p>{say("notify.why")}</p><div className={css.do}><Button small main onClick={() => void allow().then(() => answered())}>{say("notify.ask")}</Button></div></>;

  const flip = async (kind: Kind, to: boolean) => {
    if (busy) return; setBusy(true); setFailed(false);
    const next = to ? [...on, kind] : on.filter((k) => k !== kind), why = await setKinds(next, side);
    if (!why) setOn(next); setFailed(Boolean(why) || !(await (onSwitched?.() ?? true))); setBusy(false);
  };
  return (
    <>
      <p>{say("notify.choose")}</p>
      <ul className={css.flips}>{offer(open.on_time).map((k) => <Flip key={k} busy={busy} on={on.includes(k)} name={say(`notify.${k}`)} text={say(`notify.${k}.text`)} onFlip={(to) => void flip(k, to)}>{on.includes(k) && inside?.[k]}</Flip>)}</ul>
      <p className={css.note} role="status">{failed && say("notify.failed")}</p>
    </>
  );
}
