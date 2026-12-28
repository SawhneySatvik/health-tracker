"use client";
import { useEffect, useSyncExternalStore } from "react";
import type { Home } from "@/coach/session";
import { LENT_LINES, lentWords, VOICE_HEADER, type LendAsk, type LendBack, type LendNow, type LendNumber, type LentLine, type LentVoice } from "@/lend-turn";
import { wav } from "@/voice/wav";
import { inExample } from "./example";
import { openTaal } from "./taal";

// A voice from home, as this device sees it. Its few sounds are kept here once they are made, and only as long as our server says that the voice is still lent to this person.
// Without a word from the server there is no such voice, so one that was taken back on another device is silent here too.

export type Lent = LendNow | { away: true };
/** Not one of the service worker's own names, or it would clear it. */
const BOX = "lent", LONGEST = 4, LONGEST_WHOSE = 9;
export type LentSound = LentLine | "whose";

let now: Lent | null = null; const tellers = new Set<() => void>();
const set = (next: Lent | null) => { now = next; tellers.forEach((t) => t()); };
export const voiceIn = (n: Lent | null): LentVoice | null => (n && "voice" in n ? n.voice : null);
const open = () => (typeof caches === "undefined" ? Promise.resolve(null) : caches.open(BOX).catch(() => null));
/** Leaves only the sounds of this voice. With none, nothing is left. */
async function tidy(id: string | null) {
  if (typeof caches === "undefined") return;
  if (!id) { await caches.delete(BOX).catch(() => {}); return; }
  const box = await open(); for (const k of (await box?.keys()) ?? []) if (!new URL(k.url).pathname.startsWith(`/lent/${id}/`)) await box!.delete(k);
}
const json = (body: object): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** Asks our server whose voice there is, if any. Where there is no such server, such as the public preview, it isn't open. */
export async function lookLent(): Promise<Lent> {
  if (inExample()) return { open: false };
  const r = await fetch("/api/lend", { cache: "no-store" }).catch(() => null), next: Lent = r?.ok ? await (r.json() as Promise<LendNow>).catch(() => ({ away: true as const })) : r?.status === 404 ? { open: false } : { away: true };
  // An answer that didn't come says nothing about what was kept. It is silent, and stays until there is one.
  if (!("away" in next)) await tidy(voiceIn(next)?.id ?? null);
  set(next); return next;
}
/** Nothing of it is left on this device. For signing out, and for every way an account ends. */
export async function forgetLent() { set(null); await tidy(null); }
/** Whether asking is worth it: this device is joined to an account, or a voice was lent or found here, for then its box is there. Everyone else asks our server nothing. */
export const mayHear = async () => !inExample() && (Boolean((await openTaal()).account()) || (typeof caches !== "undefined" && (await caches.has(BOX).catch(() => false))));
/** `ask`: look now, for its own page. "if_any": only where there may be one. */
export function useLent(ask: boolean | "if_any" = false): Lent | null {
  useEffect(() => { if (ask === true) void lookLent(); else if (ask) void mayHear().then((may) => { if (may) void lookLent(); }); }, [ask]);
  return useSyncExternalStore((t) => { tellers.add(t); return () => void tellers.delete(t); }, () => now, () => null);
}

const say = async <T>(r: Promise<Response>): Promise<T | "resting" | null> => { const a = await r.catch(() => null), b = (await a?.json().catch(() => null)) as (T & { resting?: string }) | null; return a?.ok ? b : b?.resting ? "resting" : null; };
/** The sentence to read, with a new number in it. Null when it can't be had now. */
export const newNumber = (speaker: string, person: string, language: string) => say<LendNumber>(fetch("/api/lend", json({ do: "number", speaker, person, language } satisfies LendAsk)));
/** Sends what was read. The recording lives only in this call. */
export async function sendReading(ticket: string, samples: Float32Array): Promise<LendBack | "resting" | null> {
  const form = new FormData(); form.set("ticket", ticket); form.set("sound", new Blob([wav(samples)], { type: "audio/wav" }));
  const back = await say<LendBack>(fetch("/api/lend/yes", { method: "POST", body: form }));
  if (back && back !== "resting" && "voice" in back) { await tidy(back.voice.id); set({ open: true, in: true, rests: false, leaving: false, voice: back.voice }); }
  return back;
}
/** Silent on this device at once. `leaving`: Sarvam couldn't be reached yet, and is asked again until it is gone there too. Null when our own server didn't answer. */
export async function deleteLent(): Promise<{ leaving: boolean } | null> {
  const was = now; await forgetLent();
  const back = await say<{ voice: null; leaving: boolean }>(fetch("/api/lend", json({ do: "delete" } satisfies LendAsk)));
  if (!back || back === "resting") { set(was); return null; }
  set({ open: true, in: true, rests: was !== null && "rests" in was && was.rests, ...back }); return back;
}

const wordsOf = (what: LentSound, v: LentVoice, language: string) => { const w = lentWords(language)!; return what === "whose" ? w.whose.replace("{speaker}", () => v.speaker) : w.lines[what]; };
/** One sound: from this device, or made now and kept here. Null when it can't be had, or when the voice is gone meanwhile. */
export async function lentSound(v: LentVoice, language: string, what: LentSound): Promise<ArrayBuffer | null> {
  if (!lentWords(language)) return null;
  const key = `/lent/${v.id}/${language}/${encodeURIComponent(wordsOf(what, v, language))}`, box = await open(), here = () => voiceIn(now)?.id === v.id;
  const had = await box?.match(key).catch(() => null); if (had) return here() ? had.arrayBuffer() : null;
  const r = await fetch(what === "whose" ? "/api/lend/whose" : "/api/lend/line", json(what === "whose" ? { language } : { line: what, language })).catch(() => null);
  if (r?.status === 404 && here()) void lookLent();
  if (!r?.ok || r.headers.get(VOICE_HEADER) !== v.id) return null;
  const sound = await r.arrayBuffer().catch(() => null); if (!sound || !here()) return null;
  await box?.put(key, new Response(sound.slice(0), { headers: { "content-type": r.headers.get("content-type") ?? "audio/mpeg" } })).catch(() => {});
  // Deleted while it was being put down.
  if (!here()) { await tidy(voiceIn(now)?.id ?? null); return null; }
  return sound;
}

type Have = (url: string, sound: ArrayBuffer) => Promise<number | null>;
/**
 * For a lesson: comes at once when there is a voice, and fills up as its sounds arrive. Null for everyone who can't have one, without asking anyone.
 * The words are asked of it each time, so that one deleted meanwhile is silent.
 */
export async function lentHome(language: string, have: Have): Promise<Home | null> {
  if (!lentWords(language) || !(await mayHear())) return null;
  const v = voiceIn(await lookLent()); if (!v) return null;
  const got = new Map<LentSound, { url: string; words: string; seconds: number }>(), wanted: LentSound[] = ["whose", ...LENT_LINES.filter((x) => x !== "time_to_move")];
  const next = async () => {
    for (let what = wanted.shift(); what; what = wanted.shift()) {
      const sound = await lentSound(v, language, what), url = `lent:${v.id}:${language}:${what}`, seconds = sound && (await have(url, sound));
      // One that runs on would hold the lesson up.
      if (seconds && seconds <= (what === "whose" ? LONGEST_WHOSE : LONGEST)) got.set(what, { url, words: wordsOf(what, v, language), seconds });
    }
  };
  void next(); void next();
  return { speaker: v.speaker, language, sound: (what) => (voiceIn(now)?.id === v.id ? got.get(what) ?? null : null) };
}
