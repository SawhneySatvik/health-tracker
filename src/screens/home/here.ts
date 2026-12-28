import { useSyncExternalStore } from "react";

const KEY = "taal.here", nothing = () => () => {};
/** Remembers only that somebody has a day of their own on this device, so the first page can lead back to it without opening what is kept. */
export const setHere = (yes: boolean) => { try { if (yes) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* a private window: then the first page is the one for somebody new */ } };
const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
export const useHere = () => useSyncExternalStore(nothing, read, () => false);
