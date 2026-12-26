"use client";
import { useCallback, useEffect, useState } from "react";
import { pieces } from "@/coach/pieces";

/**
 * Gets the coach's code once the page has settled. Without it a tap with no signal did nothing at all, and typing has to work then.
 * `begin` runs a start that may fail, and `stuck` says that it did.
 */
export function usePieces(): { stuck: boolean; begin: (start: Promise<unknown>) => void } {
  const [stuck, setStuck] = useState(false);
  useEffect(() => { const wait = setTimeout(() => void pieces().catch(() => {}), 1200); return () => clearTimeout(wait); }, []);
  const begin = useCallback((start: Promise<unknown>) => { setStuck(false); start.catch((e: unknown) => { console.error(e); setStuck(true); }); }, []);
  return { stuck, begin };
}
