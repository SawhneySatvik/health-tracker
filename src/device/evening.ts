"use client";
import type { Sign } from "@taal/rules";
import { dayOf } from "@taal/store";
import { z } from "zod";
import { EveningFound } from "@/evening/turn";
import { LogLine } from "@/home-turn";
import { usualOf } from "./logs";
import type { Held } from "./person";

// The evening talk, as this device asks for it. The address of the talk itself is asked for by the agent's own code, in src/evening/agent.ts, and whether there is one now in eveningNow.ts.

const send = (path: string, body: object, more: RequestInit = {}) => fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), ...more });

/** Our server's danger check. Anything but a clear answer throws. */
export async function check(words: string): Promise<EveningFound> {
  // The newest words matter most, and an answer this long is already strange.
  const r = await send("/api/evening/check", { words: words.slice(-2000) }, { signal: AbortSignal.timeout(6_000) }); if (!r.ok) throw new Error(`check ${r.status}`);
  return EveningFound.parse(await r.json());
}
/** Goes out even while the page is closing. */
export const tellOver = () => void send("/api/evening/end", {}, { keepalive: true }).catch(() => {});

const Ask = z.object({ words: z.string(), piece: z.string(), choices: z.array(z.object({ words: z.string(), lines: z.array(LogLine) })).optional() });
const Read = z.union([
  z.object({ danger: z.object({ sign: z.string() }) }),
  z.object({ unread: z.literal(true) }),
  z.object({ lines: z.array(LogLine), ask: Ask.optional(), left: z.array(z.string()).optional() }),
]);
export type Question = z.infer<typeof Ask>;
export type DayRead = { is: "danger"; sign: Sign } | { is: "unread" } | { is: "lines"; lines: LogLine[]; ask: Question | null; left: string[] };
/** Their own words, read the same way as words typed on the home page: danger first, then lines. Nothing is written down here. */
export async function readDay(told: readonly string[], held: Held, language: string): Promise<DayRead> {
  try {
    const now = new Date(), { profile, entries, zone } = held, words = told.map((t) => t.trim().replace(/[.!?।]*$/, ".")).join(" ").slice(0, 2000);
    const r = await send("/api/log", { words, language, now: now.toISOString(), zone, medicines: profile.medicines, usual: usualOf(entries, dayOf(now, zone)), meals: profile.setup.meal_times ?? null }, { signal: AbortSignal.timeout(28_000) });
    const read = r.ok ? Read.parse(await r.json()) : { unread: true as const };
    if ("danger" in read) return { is: "danger", sign: read.danger.sign as Sign };
    return "lines" in read ? { is: "lines", lines: read.lines, ask: read.ask ?? null, left: read.left ?? [] } : { is: "unread" };
  } catch { return { is: "unread" }; }
}
