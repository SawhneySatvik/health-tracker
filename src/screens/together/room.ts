"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Room, Step, Why } from "@/buddy/shapes";
import { startHere } from "./run";

/** While they wait, and while they move. The other one counts as here for 20 seconds. */
const WAIT = 3_000, MOVE = 15_000, LOST = 40_000;
export type AskRoom = (step: Step) => Promise<{ ok: Room } | { why: Why }>;
export interface Standing { room: Room | null; /** When it starts, by the clock of this device. */ start: number | null; why: Why | null; /** Nothing was heard from our server for a while, so nothing is said about the other one. */ quiet: boolean }

/** The room both of them are in. Only "ready" and "still here" go out, never what somebody is doing. When it is `over`, nothing goes out any more, or the other one would think that they are still there. */
export function useRoom(ask: AskRoom, state: "wait" | "move" | "over") {
  const [now, setNow] = useState<Standing>({ room: null, start: null, why: null, quiet: false }), heard = useRef(0), turn = useRef(0), last = useRef(0), gone = useRef(false), started = useRef<number | null>(null);
  const step = useCallback(async (what: Step) => {
    if (gone.current) return;
    const mine = ++turn.current, asked = Date.now(), a = await ask(what), came = Date.now();
    if (gone.current || mine < last.current) return;
    last.current = mine;
    if ("why" in a) return setNow((n) => ({ ...n, why: a.why, quiet: came - heard.current > LOST }));
    heard.current = came;
    // The first answer that names a start is the one that counts. A later one would shift it by however long the signal took.
    const start = startHere(a.ok, asked, came);
    if (start !== null && (started.current === null || Math.abs(start - started.current) > 5_000)) started.current = start;
    setNow({ room: a.ok, start: started.current, why: null, quiet: false });
  }, [ask]);
  const moving = state === "move", over = state === "over";
  useEffect(() => {
    if (over) return;
    gone.current = false;
    const here = () => { if (document.visibilityState === "visible" || moving) void step("here"); };
    if (!moving) here();
    // A page that comes back with "back" is the same one that said goodbye.
    const back = (e: PageTransitionEvent) => { if (e.persisted) { gone.current = false; here(); } };
    const timer = setInterval(here, moving ? MOVE : WAIT); addEventListener("online", here); addEventListener("pageshow", back);
    return () => { clearInterval(timer); removeEventListener("online", here); removeEventListener("pageshow", back); };
  }, [moving, over, step]);
  /** Says goodbye once, also when the page is closed. */
  const leave = useCallback(() => { if (gone.current) return; gone.current = true; void ask("leave"); }, [ask]);
  useEffect(() => { addEventListener("pagehide", leave); return () => { removeEventListener("pagehide", leave); leave(); }; }, [leave]);
  return { ...now, step, leave };
}
