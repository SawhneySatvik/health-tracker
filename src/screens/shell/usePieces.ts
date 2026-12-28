"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { pieces } from "@/coach/pieces";

/**
 * Gets the coach's code once the page has settled. Without it a tap with no signal did nothing at all, and typing has to work then.
 * `begin` runs a start that may fail, and `stuck` says that it did. While one is under way a second tap starts nothing: two lessons would pull at the same body.
 */
export function usePieces(): { stuck: boolean; begin: (start: Promise<unknown> | (() => Promise<unknown>)) => void } {
  const [stuck, setStuck] = useState(false), busy = useRef(false);
  useEffect(() => { const wait = setTimeout(() => void pieces().catch(() => {}), 1200); return () => clearTimeout(wait); }, []);
  const begin = useCallback((start: Promise<unknown> | (() => Promise<unknown>)) => {
    if (typeof start === "function") { if (busy.current) return; busy.current = true; start = start().finally(() => { busy.current = false; }); }
    setStuck(false); start.catch((e: unknown) => { console.error(e); setStuck(true); });
  }, []);
  return { stuck, begin };
}
