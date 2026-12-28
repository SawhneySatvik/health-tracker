import type { DeviceStore } from "@taal/store";
import { EXAMPLE, inExample } from "./example";
import { openTaal } from "./taal";

/** Whether this browser has a store of ours. Asking makes none: one that would only begin now is called off. */
const hasStore = (name: string) => new Promise<boolean>((ok) => {
  try {
    const r = indexedDB.open(name);
    r.onupgradeneeded = () => { r.transaction?.abort(); }; r.onerror = () => ok(false); r.onsuccess = () => { r.result.close(); ok(true); };
  } catch { ok(false); }
});
/** A mark alone, as a danger sign leaves on a home page that nobody has set up, is nobody's days. */
export const noDays = (s: Pick<DeviceStore, "holds" | "profile">) => { const h = s.holds(); return h.logs + h.things === s.profile().marks.length; };
/** Whether somebody already has their days on this device, or is signed in. An empty store counts as nobody: every visit to the home page makes one. */
export async function somebodyHere(): Promise<boolean> {
  if (!(await hasStore(inExample() ? EXAMPLE : "taal"))) return false;
  const s = await openTaal(), h = s.holds(); return Boolean(s.account() || !s.person().local || h.logs + h.things);
}
