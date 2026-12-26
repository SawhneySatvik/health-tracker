"use client";
import { useSyncExternalStore } from "react";

/** Every screen is drawn in all seven. */
export const STATES = ["normal", "empty", "loading", "offline", "error", "no_microphone", "gentle"] as const;
export type ScreenState = (typeof STATES)[number];

const isState = (s: string | null): s is ScreenState => STATES.includes(s as ScreenState);
const nothing = () => () => {};

/** `?state=offline` shows a screen in that state. Only while building: on the live site it does nothing. */
const asked = () => { const s = new URLSearchParams(location.search).get("state"); return isState(s) ? s : null; };
export const useAskedState = (): ScreenState | null => useSyncExternalStore(nothing, process.env.NODE_ENV === "production" ? () => null : asked, () => null);

function onLine(tell: () => void) {
  addEventListener("online", tell);
  addEventListener("offline", tell);
  return () => { removeEventListener("online", tell); removeEventListener("offline", tell); };
}
export const useOnline = () => useSyncExternalStore(onLine, () => navigator.onLine, () => true);

// ---- the microphone: refused, missing, or fine. Nothing is asked for here, only looked up.
let mic: "ready" | "refused" | "none" = "ready", looked = false;
const micTold = new Set<() => void>();
async function look() {
  looked = true;
  const set = (to: typeof mic) => { mic = to; micTold.forEach((tell) => tell()); };
  if (!navigator.mediaDevices?.getUserMedia) return set("none");
  try {
    const answer = await navigator.permissions.query({ name: "microphone" as PermissionName });
    const read = () => set(answer.state === "denied" ? "refused" : "ready");
    answer.addEventListener("change", read);
    read();
  } catch { /* this browser won't say, so we find out when it is used */ }
}
function onMic(tell: () => void) {
  micTold.add(tell);
  if (!looked) void look();
  return () => { micTold.delete(tell); };
}
export const useMicrophone = () => useSyncExternalStore(onMic, () => mic, () => "ready" as const);
