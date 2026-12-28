"use client";
// Last night's sleep, on this device: what the person said, what Google Health said, and which of the two counts.
import { dayOf, newId, type DataOf, type DeviceStore, type Entry } from "@taal/store";
import type { Held } from "./person.ts";
import { Answer, type Night } from "@/screens/sleep/answer.ts";

type Slept = Entry<"sleep">;
type Look = Pick<Held, "now" | "zone">;
const isSleep = (e: Entry): e is Slept => e.kind === "sleep";
/** A night that came from Google Health, changed by the person or not. */
export const fromGoogle = (e: Entry): boolean => isSleep(e) && e.source === "google_health";
/** The person without anything Google told us. Whatever is sent to a language model is made from this. */
export const withoutGoogle = <H extends Pick<Held, "entries">>(held: H): H => ({ ...held, entries: held.entries.filter((e) => !fromGoogle(e)) });

const clock = (at: Date | string, zone: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zone }).format(new Date(at));
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const date = (at: Date | string, zone: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: zone, dateStyle: "short" }).format(new Date(at));
/** Did this sleep end on the day we are in? Someone who woke at half past three slept last night too, though the day of a log only turns at four. */
export const isLastNight = (night: Pick<Night, "to">, { now, zone }: Look): boolean => [dayOf(night.to, zone), date(night.to, zone)].includes(dayOf(now, zone));
/** It is still before four, and this sleep ended after midnight. The day it belongs to hasn't begun, and it must not take the place of the night before. */
export const isEarly = (night: Pick<Night, "to">, { now, zone }: Look): boolean => date(now, zone) !== dayOf(now, zone) && date(night.to, zone) === date(now, zone);

const HOUR = 3_600_000;
/** An hour after lunch isn't the night. The talk writes a night down at seven or at the hour someone woke, so before noon is the night, and so is anything near the time Google gives. */
const isNight = (at: string, zone: string, woke?: string) => minutes(clock(at, zone)) < 720 || (woke !== undefined && Math.abs(Date.parse(at) - Date.parse(woke)) <= 3 * HOUR);
/** What is written down for last night already, whoever it is from. */
export const written = (entries: readonly Entry[], { now, zone }: Look, woke?: string): Slept | null => entries.filter(isSleep).filter((e) => !e.gone && e.sure !== "guess" && e.day === dayOf(now, zone) && (fromGoogle(e) || isNight(e.happened_at, zone, woke))).at(-1) ?? null;
/** The person's own word for it. One of Google's that they only nodded to doesn't count as that. */
export const own = (e: Slept | null): Slept | null => (e && !(fromGoogle(e) && e.sure === "confirmed") ? e : null);

/** Two digits are enough to give every whole minute back. */
const hoursOf = (m: number): number => Math.round((m / 60) * 100) / 100;
export const minutesIn = (e: Slept): number => Math.round(e.data.hours * 60);

type New = { data: DataOf["sleep"]; source: Entry["source"]; sure: Entry["sure"]; happened_at: string };
/** Writes a night down for today, in the place of the one that was there. The old line stays under it, as with every fix. */
async function put(store: Pick<DeviceStore, "keep" | "person">, n: New, day: string, instead: Entry | null): Promise<Entry> {
  const e = { ...n, id: newId(), person_id: store.person().id, kind: "sleep", day, replaces: instead?.id ?? null, gone: false } as Entry;
  await store.keep([e]); return e;
}
type Store = Pick<DeviceStore, "keep" | "person" | "all" | "remove">;
/** What was written down, and what it took the place of, for a change of mind. */
export interface Kept { entry: Entry; before: Slept | null }

/** The night from Google Health, once the person has said yes to it. With other minutes it is their word, and later the one that wins. It still says where it came from. */
export async function keepNight(store: Store, night: Night, m: number, { now, zone }: Look): Promise<Kept> {
  const as = m === night.minutes, before = written(store.all(), { now, zone }, night.to);
  // The two times belong to Google's number only.
  const data = { hours: hoursOf(m), ...(as && { from: clock(night.from, zone), to: clock(night.to, zone) }) };
  return { before, entry: await put(store, { data, source: "google_health", sure: as ? "confirmed" : "said", happened_at: new Date(Math.min(Date.parse(night.to), +now)).toISOString() }, dayOf(now, zone), before) };
}
/** The night in the person's own numbers, with nothing from Google. At seven in the morning, where the talk puts it too. */
export async function sayNight(store: Store, m: number, { now, zone }: Look): Promise<Kept> {
  const before = written(store.all(), { now, zone }), at = minutes(clock(now, zone)), since = at < 240 ? at + 1440 : at;
  return { before, entry: await put(store, { data: { hours: hoursOf(m) }, source: "tap", sure: "said", happened_at: new Date(+now - Math.max(0, since - 420) * 60_000).toISOString() }, dayOf(now, zone), before) };
}
/** Takes it back. What stood there before stands there again. */
export async function takeBack(store: Store, { entry, before }: Kept): Promise<void> {
  await store.remove(entry.id);
  if (before) await store.keep([{ ...before, id: newId(), replaces: null }]);
}

type Log = Parameters<DeviceStore["add"]>[0];
/** Adds a log the talk heard. A night someone tells takes the place of Google's for the same night: what a person says wins, also when they say it later. */
export async function addSaid(store: Pick<DeviceStore, "add" | "keep" | "person" | "all">, log: Log, zone: string): Promise<Entry> {
  const at = log.happened_at, day = at && dayOf(at, zone), google = log.kind === "sleep" && at ? store.all().filter(isSleep).findLast((e) => !e.gone && fromGoogle(e) && e.day === day && isNight(at, zone, e.happened_at)) : null;
  if (!google) return store.add(log);
  // Half heard, it waits beside Google's for a yes. It stands a second later, so that with the yes it is the one that counts.
  if (log.sure === "guess") return store.add({ ...log, happened_at: new Date(Math.max(Date.parse(at!), Date.parse(google.happened_at) + 1_000)).toISOString() });
  return put(store, { data: log.data as DataOf["sleep"], source: log.source, sure: log.sure, happened_at: at! }, day!, google);
}

/** Asks our server what came back from Google. It says it once. */
export async function askNight(): Promise<Answer> {
  try {
    const r = await fetch("/api/sleep/night", { method: "POST", cache: "no-store", signal: AbortSignal.timeout(10_000) });
    return r.ok ? Answer.parse(await r.json()) : { is: "away" };
  } catch { return { is: "away" }; }
}
