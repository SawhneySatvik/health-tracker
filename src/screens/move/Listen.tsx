"use client";
import { useEffect, useRef } from "react";
import flows from "../../../content/words/new/flows.json";
import { Button } from "../parts";
import help from "../parts/help.module.css";
import { useMore } from "../shell/more";

const KEY = "taal.listen";
/** Whether the coach may listen while somebody moves: what they said the last time, or what their browser already allows. Null: nobody has asked them yet. */
export async function mayListen(): Promise<boolean | null> {
  try { const said = localStorage.getItem(KEY); if (said) return said === "yes"; } catch { /* a private window asks each time */ }
  // Not every browser can say. Then we ask.
  const is = await navigator.permissions?.query({ name: "microphone" as PermissionName }).then((p) => p.state, () => null);
  return is === "granted" ? true : is === "denied" ? false : null;
}
/** What the microphone is for, before the browser asks. No is a good answer: everything can be tapped. */
export function Listen({ onAnswer, onClose }: { onAnswer: (yes: boolean) => void; onClose: () => void }) {
  const { say } = useMore(flows), box = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = box.current; if (d && !d.open) d.showModal(); }, []);
  const answer = (yes: boolean) => { try { localStorage.setItem(KEY, yes ? "yes" : "no"); } catch { /* then only this once */ } onAnswer(yes); };
  return (
    <dialog ref={box} className={help.sheet} aria-labelledby="listen-title" onClose={onClose}>
      <div>
        <h2 id="listen-title">{say("flows.listen.title")}</h2>
        <p>{say("flows.listen.text")}</p>
        <p>{say("flows.listen.where")}</p>
        <div className={help.two}><Button main onClick={() => answer(true)}>{say("flows.listen.yes")}</Button><Button onClick={() => answer(false)}>{say("flows.listen.no")}</Button></div>
      </div>
    </dialog>
  );
}
