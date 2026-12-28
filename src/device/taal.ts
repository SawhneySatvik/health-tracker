"use client";
import type { Card } from "@taal/cards";
import type { Small } from "@taal/rules";
import { addDays, dayOf, type DeviceStore, type Entry, type PlanItem, type Profile } from "@taal/store";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { orEnglish, shownNow } from "@/screens/shell/languages";
import { useWords } from "@/screens/shell/words";
import { SWITCHES } from "@/switches";
import { EXAMPLE, inExample } from "./example";
import { newWeek, onlyHere, remake, weekChanges, weekIsOver, type Held } from "./person";

// One store for the whole app, opened the first time a page needs it. The try page never does, so it saves nothing.
let store: DeviceStore | null = null, opening: Promise<DeviceStore> | null = null, count = 0, failed: Taal["failed"] = false;
const tellers = new Set<() => void>(), tell = () => { count++; tellers.forEach((t) => t()); };
export const zoneHere = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function openTaal(): Promise<DeviceStore> {
  if (!opening) asExample = inExample();
  return (opening ??= import("@taal/store").then(async ({ openStore }) => {
    const example = asExample, s = store = await openStore({ zone: zoneHere, ...(example && { name: EXAMPLE }), trouble: (e) => void import("./account").then((a) => a.heard(e)) }); s.watch(tell); tell();
    if (SWITCHES.buddy || SWITCHES.push || SWITCHES.ring) void import("./buddy").then((b) => b.keepShown(s)).catch(() => {});
    // Only where someone signed in. Nobody else's app asks our server anything about an account.
    if (s.account() || !s.person().local) { news = import("./account").then((a) => a.resume(s)).catch(() => {}); caughtUp = Promise.race([news, new Promise<void>((ok) => setTimeout(ok, 6_000))]); }
    return s;
  }).catch((e) => { opening = null; failed = "store"; tell(); throw e; }));
}
/** Whose days are open on this page: nobody's yet, the made-up person's, or their own. */
export const openedStore = (): "example" | "own" | null => (!opening ? null : asExample ? "example" : "own");
let asExample = false;
/** Over once the news from someone's other device is here, or doesn't come. */
let caughtUp: Promise<void> = Promise.resolve(), news = caughtUp;
/** The same, for whoever has to wait for it. Ask once the store is open. */
export const caught = () => caughtUp;
/** And this one doesn't give up on a slow signal: for what mustn't be said before their other devices were heard. */
export const heardAll = () => news;
const watch = (t: () => void) => { tellers.add(t); return () => void tellers.delete(t); };

/** Names of dishes, and the small food changes a week can offer. */
export interface Food { dishes: Readonly<Record<string, string>>; small: Small[]; words: Readonly<Record<string, string>> }
const NO_FOOD: Food = { dishes: {}, small: [], words: {} };
const shelves = new Map<string, readonly Card[]>(), foods = new Map<string, Food>(), asked = new Set<string>();
const get = <T,>(url: string): Promise<T> => fetch(url).then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(String(r.status)))));
/** Every movement there is, in this language. Kept by the browser, so it is there with no signal after the first time. */
export function useCards(): readonly Card[] {
  const { language } = useWords(), l = orEnglish(language);
  useSyncExternalStore(watch, () => count, () => 0);
  useEffect(() => {
    if (asked.has(l)) return;
    asked.add(l);
    // The plan can be made without the food words, so they never hold it up for long.
    const food = get<Food>(`/api/food/${l}`).then((f) => { foods.set(l, f); }).catch(() => {});
    get<Card[]>(`/api/cards/${l}`).then(async (all) => { await Promise.race([food, new Promise((r) => setTimeout(r, 1_500))]); shelves.set(l, all); if (failed === "moves") failed = false; tell(); void food.then(tell); }).catch(() => { asked.delete(l); failed ||= "moves"; tell(); });
  }, [l]);
  return shelves.get(l) ?? shelves.get("en") ?? NONE;
}
const NONE: readonly Card[] = [];
/** False while the movements are still on their way. A site where none is approved yet has them, and has none. */
export const arrived = (cards: readonly Card[]) => cards !== NONE;
/** The food words that came with the cards. */
export function useFood(): Food {
  const { language } = useWords();
  useSyncExternalStore(watch, () => count, () => 0);
  return foods.get(orEnglish(language)) ?? foods.get("en") ?? NO_FOOD;
}

export interface Taal { store: DeviceStore | null; profile: Profile | null; entries: Entry[]; plan: PlanItem[]; ready: boolean; /** What didn't open: the store on this device, or the movements from the server. */ failed: false | "store" | "moves" }
const NO_ENTRIES: Entry[] = [], NO_PLAN: PlanItem[] = [];
export function useTaal(): Taal {
  const n = useSyncExternalStore(watch, () => count, () => 0);
  useEffect(() => { openTaal().catch(() => {}); }, []);
  return useMemo(() => ({ store: n && store ? store : null, profile: n && store ? store.profile() : null, entries: store?.all() ?? NO_ENTRIES, plan: store?.week() ?? NO_PLAN, ready: Boolean(n && store), failed }), [n]);
}
/** Everything the plan rules need, or null while it is still being read. */
export const heldBy = (t: Taal, cards: readonly Card[], now = new Date()): Held | null => (t.profile && arrived(cards) ? { profile: t.profile, entries: t.entries, now, zone: zoneHere(), cards, small: [...foods.values()][0]?.small } : null);

/** The minute it is now, so that a page left open stays true. */
export function useMinute(): Date {
  const [at, set] = useState(() => new Date());
  useEffect(() => { const look = () => set(new Date()), t = setInterval(look, 60_000); addEventListener("focus", look); return () => { clearInterval(t); removeEventListener("focus", look); }; }, []);
  return at;
}

let making = false;
/** Keeps a plan ready: when the last one has run out, the next seven days are made by the rules, on this device. */
export function usePlan(held: Held | null, taal: Taal) {
  useEffect(() => {
    if (!held || !taal.store || !held.profile.ready_at || making) return;
    const day = dayOf(held.now, held.zone);
    if (!weekIsOver(taal.plan, day)) {
      // Not while the movements are still those of the language before.
      const own = shelves.get(shownNow()) === held.cards ? onlyHere(held, taal.plan) : null;
      if (own) { making = true; void taal.store.savePlan(own).finally(() => { making = false; }); }
      return;
    }
    if (!newWeek(held).length) return; // nothing is approved yet. Saving an empty week would ask for a new one at once
    making = true;
    const s = taal.store;
    // Their other device may have made this week already.
    void caughtUp.then(async () => { if (weekIsOver(s.week(), day)) await s.savePlan([...s.week().filter((i) => i.day >= addDays(day, -90)), ...newWeek({ ...held, profile: s.profile(), entries: s.all() })]); }).finally(() => { making = false; });
  }, [held, taal]);
}

let telling: Promise<unknown> = Promise.resolve();
/** Saves something about the person, one change after another, and makes the days to come again if they would now be different. Says whether it did. */
export function tellTaal(change: (now: Profile) => Partial<Profile>, held: Held): Promise<boolean> {
  const next = telling.then(async () => {
    const s = await openTaal(), before = { ...held, profile: s.profile(), now: new Date() }, after = { ...before, profile: await s.saveProfile(change(s.profile())) };
    if (!after.profile.ready_at || !weekChanges(before, after)) return false;
    await s.savePlan(remake(after, s.week()));
    return true;
  });
  telling = next.catch(() => {});
  return next;
}
