"use client";
import type { DeviceStore, Sender } from "@taal/store";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { stageOf, type Answer, type Stage } from "./accountStage";
import { keepAmma } from "./amma";
import { forgetShop } from "./shop";
import { inExample, leaveExample } from "./example";
import { SWITCHES } from "@/switches";
import { noDays } from "./here";
import { forgetLent } from "./lent";
import { openTaal, useTaal } from "./taal";

// The account, as this device sees it. The browser only ever talks to our own server, and holds no key and no token a script could read.
// Someone who never signed in makes no request here at all.

/** Which words they said yes to. Change it when what goes up, or who can read it, changes, and everyone is asked again only if we say so. */
const WORDS = "1";
const REST = 10 * 60_000;

/** Our server's no, with the reason in one word. */
export class Refused extends Error { constructor(readonly why: string) { super(`The account said no: ${why}`); } }
const json = (body: object): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
/** Every call says whose device this is, so that a tab where someone else signed in meanwhile can't mix two people up. */
function senderFor(person: string): Sender {
  const ask = async <T>(body: object): Promise<T> => {
    const r = await fetch("/api/sync", json({ person, ...body }));
    if (!r.ok) throw new Refused(((await r.json().catch(() => null)) as { why?: string } | null)?.why ?? "away");
    return r.json() as Promise<T>;
  };
  return {
    send: (lines) => ask({ do: "send", lines }), since: (mark) => ask({ do: "since", mark }), share: (changes, mark) => ask({ do: "share", changes, mark }), settings: (changed) => ask({ do: "settings", changed }),
    everything: () => ask({ do: "everything" }), deleteEverything: async () => { await ask({ do: "delete" }); },
  };
}

/** Which ways in there are doesn't change with who is signed in. */
const ways = () => ({ google: answer?.google, email: answer?.email });
let answer: Answer | null = null, away = false, count = 0, ticking = false;
const tellers = new Set<() => void>(), tell = () => { count++; tellers.forEach((t) => t()); }, watch = (t: () => void) => { tellers.add(t); return () => void tellers.delete(t); };
const stageIn = (s: DeviceStore, a: Answer): Stage => stageOf(a, { ...s.person(), name: s.account()?.name ?? null, gone: s.account()?.gone, empty: noDays(s) });

/** Asks our server how things stand, or tells it something first. True when it answered. */
async function look(say?: object): Promise<boolean> {
  // The made-up days of the example never meet an account.
  if (inExample()) return false;
  const s = await openTaal(), r = await fetch("/api/account", say ? json(say) : undefined).catch(() => null);
  // Where there are no accounts at all, such as the public preview, the address itself is missing.
  const next = !r ? null : r.ok || r.status === 401 || r.status === 410 ? await (r.json() as Promise<Answer & { why?: string }>).catch(() => null) : r.status === 404 || r.status === 501 ? { ready: false, in: false } : null;
  away = !next;
  if (next) { answer = "why" in next ? { ...ways(), ready: true, in: false, gone: next.why === "gone" } : next; await settle(s, answer); }
  tell(); return !away;
}
/** Joins or parts, whichever the answer means. Anything that needs asking waits for the page. */
async function settle(s: DeviceStore, a: Answer) {
  const stage = stageIn(s, a);
  if (stage !== "on" && stage !== "fetch") s.disconnect();
  if (stage === "on" || stage === "fetch") await connect(s, a);
  else if (a.in && s.person().local) await s.saveAccount({ name: a.name ?? null });
  else if (!a.in && s.person().local && s.account()) await s.saveAccount(null);
  else if (stage === "gone" && !s.account()?.gone) await s.saveAccount({ name: s.account()?.name ?? null, gone: true });
  // A voice from home goes with the sign-in. Its sounds have no place on a device nobody is signed in on.
  if (a.in) keepUp(); else await forgetLent();
}
async function connect(s: DeviceStore, a: Answer) {
  if (s.account()?.name !== a.name) await s.saveAccount({ name: a.name ?? null });
  if (!s.connected()) await s.connect(a.id!, senderFor(a.id!));
  await s.sync();
}
/** Now and then, and whenever this window is looked at again: brings news from the other device, and keeps the longer talk time. */
function keepUp() {
  if (ticking) return; ticking = true;
  const go = () => { if (document.visibilityState === "hidden" || !store) return; if (store.connected()) void store.sync(); else if (store.account()) void look(); };
  setInterval(go, REST); addEventListener("focus", go); addEventListener("online", go);
}
let store: DeviceStore | null = null;
/** When the app opens on a device where someone is signed in. Ends when their news has come, so that nothing is planned twice. */
export async function resume(s: DeviceStore): Promise<void> { store = s; await look(); keepUp(); }
/** A send failed for a reason that waiting doesn't mend: signed out, deleted, or the yes was taken back on another device. */
export function heard(e: unknown) { if (e instanceof Refused && e.why !== "away" && store) { store.disconnect(); void look(); } }

export interface Account {
  /** Null while it is being asked. */
  stage: Stage | null; away: boolean; answer: Answer | null;
  /** Whose days this device holds, if it belongs to an account. */
  owner: string | null;
}
/** `ask`: look now, for the account page. Other pages only show what is known. */
export function useAccount(ask = false): Account & { store: DeviceStore | null } {
  const taal = useTaal(), n = useSyncExternalStore(watch, () => count, () => 0);
  useEffect(() => { if (!ask) return; if (inExample()) return leaveExample("/account"); void openTaal().then((s) => { store = s; return look(); }).catch(() => {}); }, [ask]);
  return useMemo(() => ({ store: taal.store, away: n > 0 && away, answer: n ? answer : null, stage: n && answer && taal.store ? stageIn(taal.store, answer) : null, owner: taal.store?.account()?.name ?? null }), [n, taal]);
}

// What the page can do

/** A whole new page, because Google's own page comes next. */
export const signIn = () => { window.location.href = "/api/account/google"; }; // eslint-disable-line @next/next/no-location-assign-relative-destination -- our server sends them on from there
/** With an email address and a password. Null when it worked, else why not, in a word. */
export async function signInWith(how: "in" | "new", email: string, password: string): Promise<string | null> {
  const s = await openTaal(), r = await fetch("/api/account", json({ do: how, email, password })).catch(() => null), said = r ? await (r.json() as Promise<Answer & { why?: string }>).catch(() => null) : null;
  if (!r?.ok || !said) return said?.why ?? (r?.status === 400 ? "check" : "away");
  answer = said; away = false; store = s; await settle(s, answer); tell(); return null;
}
export const again = () => look();
export const sayYes = () => look({ do: "yes", words: WORDS });
/** A voice from home goes with it: the server deletes it, and its sounds leave this device. */
export async function takeBack() { const done = await look({ do: "no" }); if (done) { await forgetLent(); await noMorePush(); } return done; }
/** Everything of the last person leaves this device, and so does who they would ring. */
async function clear(s: DeviceStore) { await s.leave(true); await forgetPerson(); }
/** What is kept beside their days: who they would ring, the quiet after a danger sign, and their notifications. */
async function forgetPerson() { keepAmma(null); forgetShop(); await noMorePush(); await import("./buddy").then((b) => b.forgetHold()).catch(() => {}); }
/** Notifications for this person end on this browser. It never stands in the way of what comes after. */
const noMorePush = async () => { if (SWITCHES.push) await import("./push").then((p) => p.pushGone()).catch(() => {}); };
/** After the yes: what is on this device is theirs and goes along, or it isn't, and is cleared before theirs comes down. */
export async function join(mine: boolean) {
  const s = await openTaal(); if (!answer?.in || !answer.agreed) return;
  if (!mine) await clear(s);
  await connect(s, answer); tell();
}
/** Sends what still waits, and says how many things didn't get through. */
export async function sendLast(): Promise<number> { const s = await openTaal(); if (s.connected()) await s.sync(); return s.notSent(); }
/**
 * Out of this browser first. If that can't be done nothing is cleared, so nobody walks away from a device that would fill up again.
 * Only a device that was joined to this very account is cleared. What a guest wrote, or someone else, isn't this account's to take.
 */
export async function signOut(): Promise<boolean> {
  const s = await openTaal(), stage = answer && stageIn(s, answer); await noMorePush();
  const r = await fetch("/api/account", json({ do: "out" })).catch(() => null); if (!r?.ok) return false;
  if (s.person().local) await s.saveAccount(null); else if (stage !== "other") await clear(s);
  await forgetLent(); answer = { ...ways(), ready: answer?.ready ?? true, in: false }; tell(); void look(); return true;
}
/** Clears a device that holds someone else's days, or those of an account that is no more. The sign-in stays. */
export async function clearHere() { const s = await openTaal(); await clear(s); await look(); }
/** The account and its record go. What is here stays here. */
export async function keepHere() {
  const s = await openTaal(), stage = answer && stageIn(s, answer);
  await s.keepHereOnly(stage === "gone" || !answer?.in ? undefined : senderFor(answer.id!));
  if (stage !== "gone") answer = { ...ways(), ready: answer?.ready, in: false };
  await forgetLent();
  tell(); await look();
}
/** One file. The record's part goes in only where this device and the account are surely the same person's. */
export async function downloadAll() {
  const s = await openTaal(), stage = answer && stageIn(s, answer);
  return s.download(stage === "on" || stage === "paused" ? senderFor(answer!.id!) : undefined);
}
/** The record, the sign-in and this device. Throws, and deletes nothing, when the record can't be reached or isn't theirs to delete. */
export async function deleteAll() {
  const s = await openTaal();
  if (s.account() && !answer) await look();
  if (s.account() && away) throw new Refused("away");
  const stage = answer && stageIn(s, answer);
  if (stage === "ended" || stage === "other") throw new Refused("out");
  await noMorePush();
  if (stage === "gone") await s.leave(true); else await s.deleteEverything(answer?.in ? senderFor(answer.id!) : undefined);
  await forgetPerson(); await forgetLent(); answer = { ...ways(), ready: answer?.ready, in: false }; tell();
}
