"use client";
import { useSyncExternalStore } from "react";
import { SWITCHES } from "@/switches";

// The example: the whole app with a made-up person in it. Their days are in a store of their own, and only this tab knows about it,
// so nothing in it can meet what is really on this device, in an account, or with a buddy.
const FLAG = "taal.example";
export const EXAMPLE = "taal-example";

/** This tab is showing the example. Its own page counts from the first moment, before anything has been opened. */
export const inExample = (): boolean => { if (!SWITCHES.front || typeof window === "undefined") return false; if (location.pathname === "/example") return true; try { return sessionStorage.getItem(FLAG) === "1"; } catch { return false; } };
const nothing = () => () => {};
export const useExample = (): boolean => useSyncExternalStore(nothing, inExample, () => false);

/** From here on this tab belongs to the example. False where the browser keeps nothing, not even for one tab. */
export function enterExample(): boolean { try { sessionStorage.setItem(FLAG, "1"); return sessionStorage.getItem(FLAG) === "1"; } catch { return false; } }
/** Takes the made-up days away, and opens the page anew, because the store that is open now is the example's. */
export function leaveExample(to = "/") {
  try { sessionStorage.removeItem(FLAG); indexedDB.deleteDatabase(EXAMPLE); } catch { /* nothing was kept */ }
  location.assign(to);
}
