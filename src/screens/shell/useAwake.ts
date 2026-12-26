"use client";
import { useEffect } from "react";

/** Keeps a phone's screen on for as long as `on`. */
export function useAwake(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: { release(): Promise<void> } | null = null, off = false;
    const get = () => { if (document.visibilityState === "visible") void navigator.wakeLock.request("screen").then((l) => { if (off) void l.release(); else lock = l; }).catch(() => {}); };
    get(); document.addEventListener("visibilitychange", get);
    return () => { off = true; document.removeEventListener("visibilitychange", get); void lock?.release().catch(() => {}); };
  }, [on]);
}
