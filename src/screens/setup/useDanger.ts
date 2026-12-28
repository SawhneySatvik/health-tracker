"use client";
import type { Medicine } from "@taal/rules";
import { useCallback, useRef, useState } from "react";
import { markDanger } from "@/device/danger";
import { dangerIn, type Found } from "../buddy/Help";

/** Says whether what was typed is a danger sign. Then it must not be kept, and the help stands on the page already. */
export type Hear = (typed: string, medicines?: Medicine[]) => boolean;
/** For every box somebody can type into: people write "I want to die" where a name or a medicine is asked for. The check is the one the whole app uses. */
export function useDanger() {
  const [found, setFound] = useState<Found | null>(null), now = useRef(false);
  const hear = useCallback<Hear>((typed, medicines) => {
    const it = typed.trim() ? dangerIn(typed, medicines) : null; if (!it) return false;
    now.current = true; setFound(it); void markDanger(it.sign).catch(() => {}); return true;
  }, []);
  const close = useCallback(() => { now.current = false; setFound(null); }, []);
  // A box is read when it is left. Safari on a phone doesn't leave it by itself when a button is tapped.
  const left = useCallback(() => { const on = document.activeElement; if (on instanceof HTMLInputElement) on.blur(); return !now.current; }, []);
  return { found, hear, close, /** Leaves the box that is being typed in, and says whether it is fine to go on. */ left };
}
