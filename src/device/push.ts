"use client";
import type { DeviceStore, PlanItem, Profile } from "@taal/store";
import type { z } from "zod";
import type * as shape from "@/buddy/shapes";
import type { Address, Kind, PushAsk, PushStanding, Why } from "@/buddy/shapes";
import { askServer } from "@/screens/buddy/ask";
import { shownNow } from "@/screens/shell/languages";
import { SWITCHES } from "@/switches";

// Notifications, as this browser sees them. A friend's light page uses this too, so nothing here loads the store.
// Which kinds are on is known here as well as on the server, so that a browser with none never asks our server anything.

/** `yes`: allowed already. `ask`: a tap may ask. `install`: an iPhone gives them only to an app on the home screen. */
export type Can = "yes" | "ask" | "refused" | "install" | "no";
export interface Browser { agent: string; touch: number; alone: boolean; able: boolean; permission?: string }
/** An iPad says it is a Mac, and gives itself away by its touch screen. Before 16.4 not even an app on the home screen could. */
export const apple = (b: Pick<Browser, "agent" | "touch">) => /iPhone|iPad|iPod/.test(b.agent) || (/Macintosh/.test(b.agent) && b.touch > 1);
export function canPush(b: Browser): Can {
  const [, major, minor] = /OS (\d+)_(\d+)/.exec(b.agent) ?? [];
  if (apple(b) && !b.alone) return major && Number(major) + Number(minor) / 10 < 16.4 ? "no" : "install";
  return !b.able ? "no" : b.permission === "granted" ? "yes" : b.permission === "denied" ? "refused" : "ask";
}
export const browserHere = (): Browser => ({
  agent: navigator.userAgent, touch: navigator.maxTouchPoints, alone: matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
  able: "serviceWorker" in navigator && "PushManager" in window && "Notification" in window, permission: "Notification" in window ? Notification.permission : undefined,
});

// ---- what this browser is told about

/** The person who is signed in, or somebody who holds a link. */
export type Side = { token: string } | null;
const KEY = (side: Side) => (side ? "taal.push.with" : "taal.push"), TIME = "taal.push.time";
const read = <T>(key: string, none: T): T => { try { return (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? none; } catch { return none; } };
const keep = (key: string, value: unknown) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); } catch { /* a private window: the switches last until it closes, the address stays with the server */ } tellers.forEach((t) => t()); };
export const kindsHere = (side: Side): Kind[] => read<Kind[]>(KEY(side), []);
const tellers = new Set<() => void>();
/** Tells whoever shows the switches that one of them has changed. */
export const watchKinds = (t: () => void) => { tellers.add(t); return () => void tellers.delete(t); };
/** When someone trains, as they said it. Until then, six in the evening, as in the calendar file. */
export const workoutAt = () => read(TIME, "18:00");

type PushOpen = z.infer<typeof shape.PushOpen>;
const tellMe = (a: PushAsk) => askServer<PushStanding>("/api/push", a), tellLink = (a: z.infer<typeof shape.PushWithAsk>) => askServer<z.infer<typeof shape.PushWith>>("/api/push/with", a);

/** What our server may send at all. Asked before the button, so that nobody allows something that then can't come. */
export async function pushOpen(): Promise<PushOpen | Why> { const a = await askServer<PushOpen>("/api/push"); return "why" in a ? a.why : a.ok.key ? a.ok : "closed"; }

const LONG = 12_000, inTime = <T>(p: Promise<T>): Promise<T> => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error("too long")), LONG))]);
/** The browser's own question. Call it straight from the tap: Safari refuses it otherwise. */
export async function allow(): Promise<Can> { try { await Notification.requestPermission(); } catch { /* an old Safari answers another way. The next line knows */ } return canPush(browserHere()); }

const bytes = (key: string) => { const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(raw, (c) => c.charCodeAt(0)); };
const same = (a: ArrayBuffer | null, b: Uint8Array) => { const x = a && new Uint8Array(a); return Boolean(x && x.length === b.length && x.every((v, i) => v === b[i])); };
const helper = async () => { await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }); return navigator.serviceWorker.ready; };
/** This browser's address at its push service. One made with other keys of ours is given up, because nothing could be sent to it any more. */
async function addressOf(key: string): Promise<Address> {
  const { pushManager } = await inTime(helper()), wanted = bytes(key), had = await pushManager.getSubscription();
  if (had && !same(had.options.applicationServerKey, wanted)) await had.unsubscribe();
  const s = (await pushManager.getSubscription()) ?? (await inTime(pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted })));
  const { endpoint, keys } = s.toJSON();
  return { endpoint: endpoint!, keys: { p256dh: keys!.p256dh, auth: keys!.auth } };
}
const had = async () => ("serviceWorker" in navigator ? (await (await navigator.serviceWorker.getRegistration("/"))?.pushManager?.getSubscription()) ?? null : null);

/** Switches the kinds for this browser, all at once. With none left its address is taken off our server. Null when it worked. */
export async function setKinds(kinds: Kind[], side: Side): Promise<Why | "failed" | null> {
  try {
    const token = side?.token ?? "";
    if (!kinds.length) {
      const s = await had(), a = s && (side ? await tellLink({ do: "off", token, endpoint: s.endpoint }) : await tellMe({ do: "off", endpoint: s.endpoint }));
      if (a && "why" in a && a.why !== "nothing" && a.why !== "out") return a.why;
      keep(KEY(side), null);
      // the same address may still serve the other side of this browser
      if (!kindsHere(side ? null : { token: "" }).length) await s?.unsubscribe().catch(() => false);
      return null;
    }
    const open = await pushOpen(); if (typeof open === "string") return open;
    const address = await addressOf(open.key!), language = shownNow(), zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const a = side ? await tellLink({ do: "on", token, address, kinds: kinds.filter((k) => k === "nudge" || k === "quiet"), language, zone }) : await tellMe({ do: "on", address, kinds, language, zone });
    if ("why" in a) return a.why;
    const first = !side && !kindsHere(null).length; keep(KEY(side), kinds);
    if (first) await import("./buddy").then((b) => b.holdAgain()).catch(() => {});
    return null;
  } catch { return "failed"; }
}

// ---- once a day: browsers change the address now and then, and the server has to know when to send what

/** When to remind: the hour for a workout on the weekdays that hold one, and the hours of the medicines. Hours only, never a name. */
export function timesOf(p: Pick<Profile, "medicines">, plan: readonly PlanItem[], today: string, at: string, kinds: readonly Kind[]): Extract<PushAsk, { do: "times" }> {
  const days = [...new Set(plan.filter((i) => i.kind === "move" && i.day >= today && i.state !== "let_go" && i.state !== "moved").map((i) => new Date(`${i.day}T12:00:00Z`).getUTCDay()))].sort();
  return { do: "times", workout: kinds.includes("workout") && days.length ? { at, days } : null, medicine: kinds.includes("medicine") ? [...new Set(p.medicines.filter((m) => m.active).flatMap((m) => m.times))].sort().slice(0, 12) : [] };
}
let last = { times: "", days: "", day: "" };
/** Called by `keepShown` after every change on this device, and does nothing where nothing is new. `still`: they were told to be still, so our server has to hear when they move again, also from a device with no notifications. */
export async function keepPush(s: DeviceStore, days: Extract<PushAsk, { do: "days" }>["days"], still = false): Promise<void> {
  const kinds = kindsHere(null), known = JSON.stringify(days); if (!SWITCHES.push) return;
  if (!kinds.length || canPush(browserHere()) !== "yes") { if (still && last.days !== known && "ok" in (await tellMe({ do: "days", days }))) last.days = known; return; }
  const today = new Date().toDateString();
  if (last.day !== today && !(await setKinds(kinds, null))) last.day = today;
  if (last.days !== known && "ok" in (await tellMe({ do: "days", days }))) last.days = known;
  await sendTimes(s);
}
/** The hours, if one of the two kinds is on and they are not what was sent last. Null when all is well. */
export async function sendTimes(s: DeviceStore, at = workoutAt()): Promise<Why | null> {
  const kinds = kindsHere(null), body = timesOf(s.profile(), s.week(), new Date().toLocaleDateString("sv-SE"), at, kinds), text = JSON.stringify(body);
  if (last.times === text || (!last.times && !body.workout && !body.medicine.length)) return null;
  const a = await tellMe(body); if ("why" in a) return a.why;
  last.times = text; keep(TIME, at); return null;
}
/** The same for a friend's page, when it opens. */
export async function freshenLink(token: string): Promise<void> { const kinds = kindsHere({ token }); if (SWITCHES.push && kinds.length && canPush(browserHere()) === "yes") await setKinds(kinds, { token }); }
/** Before signing out: this browser gets nothing more for that person. It never stands in the way of signing out. */
export async function pushGone(): Promise<void> { if (!SWITCHES.push) return; if (kindsHere(null).length) await setKinds([], null); keep(KEY(null), null);
  // Without signal our server couldn't be told. Then the address dies here, and the server takes it off at the next try.
  if (!kindsHere({ token: "" }).length) await had().then((s) => s?.unsubscribe()).catch(() => {});
  keep(TIME, null); last = { times: "", days: "", day: "" }; }
